package com.salessathi.frontend.nativeapp.data

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Collections

/** Closed-day sales comparison and stock-review flags, not purchase forecasts. */
class RestockAnalysis private constructor(
    @JvmField val days: Int, @JvmField val today: LocalDate, rows: List<Row>, @JvmField val series: LongArray,
    @JvmField val previous: Long, @JvmField val partialToday: Long, @JvmField val recorded: Int,
    @JvmField val undatedOrders: Int, @JvmField val invalidItems: Int, @JvmField val unresolved: Int
) {
    enum class Flag { REVIEW, LOW, UNKNOWN, MONITOR }
    class Row(@JvmField val id: Long, @JvmField val title: String, @JvmField val category: String,
              @JvmField val stock: Long?, days: Int) {
        @JvmField val series = LongArray(days)
        @JvmField var units = 0L; @JvmField var prior = 0L; @JvmField var today = 0L; @JvmField var undated = 0L
        @JvmField var saleDays = 0; @JvmField var pace: Double? = null; @JvmField var flag: Flag? = null
    }
    @JvmField val from: LocalDate = today.minusDays(days.toLong())
    @JvmField val to: LocalDate = today.minusDays(1)
    @JvmField val rows: List<Row> = Collections.unmodifiableList(rows)
    @JvmField val units: Long = series.sum()
    companion object {
        private fun id(o: JSONObject, k: String): Long = MarketNotices.integer(o, k)
        private fun time(value: String): Instant? = MarketNotices.date(value)
        @JvmStatic fun build(snapshot: JSONObject, period: Int, now: Instant): RestockAnalysis {
            val days = if (FinancePolicy.period(period)) period else 30
            val today = now.atZone(NativeAnalytics.DHAKA).toLocalDate()
            val from = today.minusDays(days.toLong()); val previousFrom = today.minusDays(2L * days)
            val map = HashMap<Long, Row>()
            val products = snapshot.optJSONArray("products") ?: JSONArray()
            val orders = snapshot.optJSONArray("orders") ?: JSONArray()
            val audit = snapshot.optJSONArray("audit") ?: JSONArray()
            for (i in 0 until products.length()) {
                val p = products.optJSONObject(i) ?: continue
                if (p.opt("active") != true || !p.isNull("deleted_at") || id(p, "id") <= 0) continue
                val sku = id(p, "id"); val stock = id(p, "stock")
                map[sku] = Row(sku, p.optString("title", "Product"), p.optString("category", ""), if (stock < 0) null else stock, days)
            }
            val legacy = HashMap<Long, Instant>(); val conflicting = HashSet<Long>()
            for (i in 0 until audit.length()) {
                val a = audit.optJSONObject(i) ?: continue
                val r = a.optJSONObject("result") ?: continue
                if (a.optString("kind") != "pay" || id(r, "order_id") <= 0) continue
                val at = time(a.optString("created_at")) ?: continue
                val oid = id(r, "order_id"); val old = legacy[oid]
                if (old != null && old != at) conflicting.add(oid)
                legacy[oid] = at
            }
            val total = LongArray(days); var prior = 0L; var partial = 0L
            var recorded = 0; var undated = 0; var invalid = 0; var unresolved = 0
            for (i in 0 until orders.length()) {
                val o = orders.optJSONObject(i) ?: continue
                if (o.opt("paid") != true || o.optString("status") != "confirmed") continue
                val ver = id(o, "fulfillment_version"); val refund = o.optString("refund_status", "none")
                if (refund != "none" || (ver == 1L && o.optString("fulfillment_status") != "delivered")) { unresolved++; continue }
                if (ver != 0L && ver != 1L) continue
                var pay: Instant? = null
                if (ver == 0L) { val oid = id(o, "id"); if (oid !in conflicting) pay = legacy[oid] }
                else {
                    val events = o.optJSONArray("fulfillment_events"); var n = 0
                    if (events != null) for (j in 0 until events.length()) {
                        val e = events.optJSONObject(j)
                        if (e?.optString("event") == "cod_recorded_preview") { n++; pay = time(e.optString("at")) }
                    }
                    if (n != 1) pay = null
                }
                val day = if (pay == null || pay.isAfter(now)) null else pay.atZone(NativeAnalytics.DHAKA).toLocalDate()
                if (day == null) undated++
                if (day != null && !day.isBefore(from) && day.isBefore(today)) recorded++
                val items = o.optJSONArray("items")
                if (items == null) { invalid++; continue }
                for (j in 0 until items.length()) {
                    val item = items.optJSONObject(j)
                    if (item == null || id(item, "product_id") <= 0 || id(item, "quantity") !in 1L..99L) { invalid++; continue }
                    val row = map[id(item, "product_id")] ?: continue
                    val qty = id(item, "quantity")
                    when {
                        day == null -> row.undated += qty
                        day == today -> { row.today += qty; partial += qty }
                        !day.isBefore(from) && day.isBefore(today) -> {
                            val at = ChronoUnit.DAYS.between(from, day).toInt()
                            row.series[at] += qty; row.units += qty; total[at] += qty
                        }
                        !day.isBefore(previousFrom) && day.isBefore(from) -> { row.prior += qty; prior += qty }
                    }
                }
            }
            val rows = ArrayList(map.values)
            for (r in rows) {
                r.saleDays = r.series.count { it > 0 }
                val observed = r.saleDays >= 3 && r.undated == 0L
                val pace = if (observed) r.units.toDouble() / days else null
                r.pace = pace
                val stock = r.stock
                r.flag = when {
                    stock == null -> { r.pace = null; Flag.UNKNOWN }
                    (stock <= 5 && r.units + r.today > 0) || (pace != null && pace > 0 && stock < 7 * pace) -> Flag.REVIEW
                    stock <= 5 -> Flag.LOW
                    !observed -> Flag.UNKNOWN
                    else -> Flag.MONITOR
                }
            }
            rows.sortWith(compareBy<Row> { it.flag!!.ordinal }.thenByDescending { it.units + it.today }
                .thenBy { it.stock ?: Long.MAX_VALUE }.thenBy { it.id })
            return RestockAnalysis(days, today, rows, total, prior, partial, recorded, undated, invalid, unresolved)
        }
    }
}
