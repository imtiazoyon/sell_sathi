package com.salessathi.frontend.nativeapp.data

import org.json.JSONObject
import java.io.IOException
import java.math.BigDecimal
import java.text.NumberFormat
import java.time.LocalDate
import java.util.Locale
import java.util.UUID

/** Exact server decimal amounts; unknown amounts must remain unknown. */
object FinancePolicy {
    @JvmField val CATEGORIES = arrayOf("rent", "shipping", "marketing", "salary", "utilities", "other")
    @JvmStatic fun period(days: Int): Boolean = days in listOf(7, 30, 90)
    @JvmStatic @Throws(IOException::class) fun inputAmount(raw: String?, zeroAllowed: Boolean): BigDecimal {
        try {
            val s = raw!!.trim { it <= ' ' }.map { if (it in '০'..'৯') '0' + (it - '০') else it }.joinToString("")
            if (!s.matches(Regex("[0-9]{1,9}(\\.[0-9]{1,2})?"))) throw IllegalArgumentException()
            val n = BigDecimal(s)
            if (n.signum() < 0 || (!zeroAllowed && n.signum() == 0) || n > BigDecimal("100000000")) throw IllegalArgumentException()
            return n
        } catch (_: Exception) { throw IOException("সঠিক টাকা লিখুন; সর্বোচ্চ ১০ কোটি, ২ decimal।") }
    }
    @JvmStatic fun reportAmount(o: JSONObject?, key: String): BigDecimal? {
        if (o == null || o.isNull(key)) return null
        return try {
            val d = BigDecimal(o.get(key).toString())
            if (d.scale() in -18..2 && d.precision() <= 30 && d.abs() <= BigDecimal("1000000000000000000")) d else null
        } catch (_: Exception) { null }
    }
    @JvmStatic fun money(value: BigDecimal?): String {
        if (value == null) return "অজানা"
        val f = NumberFormat.getNumberInstance(Locale.US)
        f.maximumFractionDigits = 2
        return "৳" + f.format(value)
    }
    class Report(@JvmField val data: JSONObject, @JvmField val from: LocalDate, @JvmField val to: LocalDate,
                 @JvmField val complete: Boolean, @JvmField val net: BigDecimal?)
    @JvmStatic @Throws(Exception::class) fun parse(r: JSONObject?, days: Int): Report {
        if (!period(days) || r == null || MarketNotices.integer(r, "days") != days.toLong() ||
            r.optJSONArray("products") == null || r.optJSONArray("expense_rows") == null) throw IOException("Invalid finance report")
        val from: LocalDate; val to: LocalDate
        try {
            from = LocalDate.parse(r.getString("from")); to = LocalDate.parse(r.getString("to"))
            if (from.plusDays(days - 1L) != to) throw IllegalArgumentException()
        } catch (_: Exception) { throw IOException("Invalid finance dates") }
        val amounts = HashMap<String, BigDecimal>()
        for (k in arrayOf("net_sales", "delivery_fees", "known_cogs", "expenses", "refunds_recorded", "pending_refunds")) {
            val n = reportAmount(r, k)
            if (n == null || n.signum() < 0) throw IOException("Invalid finance amount")
            amounts[k] = n
        }
        for (k in arrayOf("missing_cost_lines", "missing_cost_units", "paid_orders", "undated_paid", "return_orders", "expense_count"))
            if (MarketNotices.integer(r, k) < 0) throw IOException("Invalid finance count")
        val complete = r.optLong("missing_cost_lines") == 0L && r.optLong("undated_paid") == 0L && r.optLong("return_orders") == 0L
        val n = if (complete) reportAmount(r, "net_result") else null
        if (n != null && n.compareTo(amounts.getValue("net_sales").add(amounts.getValue("delivery_fees")).subtract(amounts.getValue("known_cogs")).subtract(amounts.getValue("expenses"))) != 0)
            throw IOException("Inconsistent finance result")
        return Report(r, from, to, complete && n != null, n)
    }
    @JvmStatic @Throws(Exception::class) fun cost(product: Long, revision: Long, input: String?, clear: Boolean): JSONObject {
        if (product !in 1L..Int.MAX_VALUE.toLong() || revision !in 0L..Int.MAX_VALUE.toLong()) throw IOException("Invalid cost revision")
        return ControllerApi.obj("p_product", product, "p_revision", revision, "p_cost", if (clear) JSONObject.NULL else inputAmount(input, true))
    }
    @JvmStatic @Throws(Exception::class) fun expense(key: String, date: String?, category: String?, description: String, amount: String?, today: LocalDate): JSONObject {
        UUID.fromString(key)
        val day: LocalDate
        try {
            if (date == null || !date.matches(Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}"))) throw IllegalArgumentException()
            day = LocalDate.parse(date)
            if (day.isBefore(LocalDate.of(2000, 1, 1)) || day.isAfter(today)) throw IllegalArgumentException()
        } catch (_: Exception) { throw IOException("খরচের তারিখ বর্তমান বাংলাদেশ তারিখের পরে হতে পারবে না।") }
        val desc = description.trim { it <= ' ' }
        if (desc.isEmpty() || desc.codePointCount(0, desc.length) > 160 || category !in CATEGORIES)
            throw IOException("খরচের category ও বিবরণ (১–১৬০) যাচাই করুন।")
        return ControllerApi.obj("p_key", key, "p_date", day.toString(), "p_category", category, "p_description", desc, "p_amount", inputAmount(amount, false))
    }
}
