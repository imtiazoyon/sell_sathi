package com.salessathi.frontend.nativeapp.data

import org.json.JSONObject
import java.io.IOException
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Locale

/** Exact currently deployed Market coupon payload, preview-only COD. */
object CouponPolicy {
    private fun integer(s: String?, min: Long, max: Long, label: String): Long = try {
        val n = requireNotNull(s).trim { it <= ' ' }.map { if (it in '০'..'৯') ('0' + (it - '০')) else it }.joinToString("")
        require(n.matches(Regex("[0-9]{1,15}")))
        val v = java.lang.Long.parseLong(n)
        require(v in min..max)
        v
    } catch (_: Exception) { throw IOException("$label $min–$max এর পূর্ণসংখ্যা দিন।") }

    @JvmStatic @Throws(Exception::class)
    fun build(code: String, kind: String?, value: String?, min: String?, max: String, start: String?, end: String?,
              uses: String?, buyer: String?, active: Boolean, revision: Long): JSONObject {
        val c = code.trim { it <= ' ' }.uppercase(Locale.ROOT)
        if (!c.matches(Regex("[A-Z0-9][A-Z0-9_-]{2,19}")) || kind !in setOf("fixed", "percent"))
            throw IOException("Coupon code ৩–২০ A-Z/0-9/_/- এবং সঠিক discount type দিন।")
        val v = integer(value, 1, if (kind == "percent") 100 else 100000000, "Discount")
        val mins = integer(min, 0, 100000000000L, "Minimum subtotal")
        val maximum = if (max.trim { it <= ' ' }.isEmpty()) 0L else integer(max, 1, 100000000000L, "Maximum discount")
        val (s, e) = try {
            require(start != null && end != null && start.matches(Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")) && end.matches(Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")))
            val from = LocalDate.parse(start)
            val to = LocalDate.parse(end)
            require(from.year >= 1 && !to.isBefore(from) && ChronoUnit.DAYS.between(from, to) <= 366)
            from to to
        } catch (_: Exception) { throw IOException("Valid YYYY-MM-DD dates দিন; সর্বোচ্চ ৩৬৬ দিনের range।") }
        val u = integer(uses, 1, 100, "Max uses")
        val b = integer(buyer, 1, u, "Per customer")
        val rev = integer(revision.toString(), 0, 999999999999999L, "Revision")
        return ControllerApi.obj("code", c, "kind", kind, "value", v, "min_subtotal", mins, "max_discount",
            if (maximum == 0L) JSONObject.NULL else maximum, "starts_on", s.toString(), "ends_on", e.toString(),
            "max_uses", u, "per_buyer_limit", b, "active", active, "revision", rev)
    }
    @JvmStatic @Throws(Exception::class)
    fun validate(p: JSONObject?): JSONObject {
        if (p == null || p.length() != 11 || p.opt("active") !is Boolean) throw IOException("Incomplete coupon fields")
        for (field in arrayOf("value", "min_subtotal", "max_uses", "per_buyer_limit", "revision"))
            if (p.opt(field) !is Number) throw IOException("Invalid coupon numeric shape")
        if (!p.has("max_discount") || (!p.isNull("max_discount") && p.opt("max_discount") !is Number)) throw IOException("Invalid discount cap")
        return build(p.getString("code"), p.getString("kind"), p.get("value").toString(), p.get("min_subtotal").toString(),
            if (p.isNull("max_discount")) "" else p.get("max_discount").toString(), p.getString("starts_on"), p.getString("ends_on"),
            p.get("max_uses").toString(), p.get("per_buyer_limit").toString(), p.getBoolean("active"),
            integer(p.get("revision").toString(), 0, 999999999999999L, "Revision"))
    }
    @JvmStatic @Throws(Exception::class)
    fun toggle(c: JSONObject): JSONObject =
        build(c.getString("code"), c.getString("kind"), c.get("value").toString(), c.get("min_subtotal").toString(),
            if (c.isNull("max_discount")) "" else c.get("max_discount").toString(), c.getString("starts_on"), c.getString("ends_on"),
            c.get("max_uses").toString(), c.get("per_buyer_limit").toString(), !c.getBoolean("active"), c.getLong("revision"))
}
