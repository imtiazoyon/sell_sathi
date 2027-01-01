package com.salessathi.frontend.nativeapp.data

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId

/** Read-only analytics over the authorized Market snapshot. */
object NativeAnalytics {
    @JvmField val DHAKA: ZoneId = ZoneId.of("Asia/Dhaka")
    @JvmStatic fun status(order: JSONObject): String = if (order.optInt("fulfillment_version") == 1) order.optString("fulfillment_status", order.optString("status")) else order.optString("status")
    @JvmStatic fun orderGroup(order: JSONObject): String {
        val stage = status(order); val base = order.optString("status")
        if (stage == "cancelled" || stage == "returned" || base == "cancelled") return "cancelled"
        if (stage in listOf("confirmed", "packed", "shipped", "delivered", "return_requested") || base == "confirmed") return "confirmed"
        return "pending"
    }
    @JvmStatic fun paid(order: JSONObject): Boolean = order.optBoolean("paid") && order.optString("status") == "confirmed" && status(order) !in listOf("cancelled", "returned")
    @JvmStatic fun payDate(order: JSONObject, audit: JSONArray?): LocalDate? {
        val events = order.optJSONArray("fulfillment_events")
        var time = ""
        if (events != null) for (i in 0 until events.length()) {
            val event = events.optJSONObject(i)
            if (event?.optString("event") == "cod_recorded_preview") { time = event.optString("at"); break }
        }
        if (time.isEmpty() && audit != null) for (i in 0 until audit.length()) {
            val a = audit.optJSONObject(i); val r = a?.optJSONObject("result")
            if (a != null && r != null && a.optString("kind") == "pay" && r.optLong("order_id", -1) == order.optLong("id", -2)) {
                time = a.optString("created_at"); break
            }
        }
        return try { OffsetDateTime.parse(time).atZoneSameInstant(DHAKA).toLocalDate() } catch (_: Exception) { null }
    }
    @JvmStatic fun nonNegative(value: Double): Double = if (value.isFinite()) Math.max(0.0, value) else 0.0
    @JvmStatic fun merchandise(order: JSONObject): Double = Math.max(0.0, nonNegative(order.optDouble("total", 0.0)) - nonNegative(order.optDouble("discount_amount", 0.0)))
    class Sku(@JvmField val id: Long, @JvmField val title: String) {
        @JvmField var units: Long = 0
        @JvmField var gross: Double = 0.0
    }
    class Sales(@JvmField val from: LocalDate, @JvmField val to: LocalDate,
                @JvmField val high: List<Sku>, @JvmField val low: List<Sku>,
                @JvmField val maxUnits: Long, @JvmField val unrecorded: Int, @JvmField val undated: Int,
                @JvmField val dailyUnits: LongArray)
    @JvmStatic fun sales(orders: JSONArray, products: JSONArray, audit: JSONArray?, days: Int, to: LocalDate): Sales {
        val span = if (days in listOf(7, 30, 90)) days else 30
        val dailyUnits = LongArray(span)
        val from = to.minusDays(span - 1L); val bySku = HashMap<Long, Sku>(); var missing = 0
        for (i in 0 until orders.length()) {
            val o = orders.optJSONObject(i) ?: continue
            if (!paid(o)) continue
            val d = payDate(o, audit)
            if (d == null) { missing++; continue }
            if (d.isBefore(from) || d.isAfter(to)) continue
            val items = o.optJSONArray("items") ?: continue
            for (j in 0 until items.length()) {
                val item = items.optJSONObject(j) ?: continue
                val id = item.optLong("product_id"); val quantity = item.optLong("quantity")
                if (id < 1 || quantity < 1) continue
                val row = bySku.getOrPut(id) { Sku(id, item.optString("title", "Product")) }
                dailyUnits[(d.toEpochDay() - from.toEpochDay()).toInt()] += quantity
                row.units += quantity; row.gross += nonNegative(item.optDouble("price", 0.0)) * quantity
            }
        }
        val rows = bySku.values.sortedWith(compareByDescending<Sku> { it.units }.thenByDescending { it.gross }.thenBy { it.id })
        val h = minOf(5, (rows.size + 1) / 2)
        val high = ArrayList(rows.subList(0, h))
        val low = ArrayList(rows.subList(maxOf(h, rows.size - 5), rows.size)); low.reverse()
        var unrecorded = 0
        for (i in 0 until products.length()) {
            val p = products.optJSONObject(i)
            if (p != null && p.optBoolean("active") && !bySku.containsKey(p.optLong("id"))) unrecorded++
        }
        return Sales(from, to, high, low, if (rows.isEmpty()) 1L else maxOf(1L, rows[0].units), unrecorded, missing, dailyUnits)
    }
}
