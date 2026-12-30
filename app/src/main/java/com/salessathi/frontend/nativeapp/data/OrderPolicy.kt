package com.salessathi.frontend.nativeapp.data

import org.json.JSONObject
import java.io.IOException

/** Pure order-state shape, available admin transitions and exact server CAS snapshot. */
object OrderPolicy {
    @JvmStatic @Throws(Exception::class)
    fun expected(o: JSONObject): JSONObject {
        val e = ControllerApi.obj("status", o.opt("status"), "paid", o.opt("paid"),
            "fulfillment_version", o.opt("fulfillment_version"),
            "fulfillment_status", if (o.isNull("fulfillment_status")) JSONObject.NULL else o.opt("fulfillment_status"),
            "refund_status", o.opt("refund_status"), "fulfillment_events", o.optJSONArray("fulfillment_events"))
        if (!valid(e)) throw IOException("অর্ডারের status অসম্পূর্ণ বা অজানা। রিফ্রেশ করুন।")
        return e
    }
    @JvmStatic fun valid(s: JSONObject?): Boolean {
        if (s == null || s.length() != 6 || s.opt("status") !is String || s.opt("paid") !is Boolean ||
            s.opt("fulfillment_version") !is Number || s.optJSONArray("fulfillment_events") == null || s.opt("refund_status") !is String) return false
        val ver = MarketNotices.integer(s, "fulfillment_version")
        val base = s.optString("status")
        val stage = s.optString("fulfillment_status")
        val refund = s.optString("refund_status")
        val paid = s.optBoolean("paid")
        if (base !in setOf("pending", "confirmed", "cancelled") || (paid && base != "confirmed") ||
            refund !in setOf("none", "pending_preview", "refunded_preview")) return false
        if (ver == 0L) return s.isNull("fulfillment_status") && refund == "none"
        if (ver != 1L) return false
        return when (stage) {
            "pending" -> base == "pending" && refund == "none"
            "confirmed", "packed", "shipped", "delivered", "return_requested" -> base == "confirmed" && refund == "none"
            "cancelled" -> base == "cancelled" && refund == "none"
            "returned" -> base == "cancelled"
            else -> false
        }
    }
    @JvmStatic fun allowed(e: JSONObject?): List<String> {
        val result = arrayListOf<String>()
        if (e == null || !valid(e)) return result
        val ver = e.optInt("fulfillment_version")
        val s = if (ver == 0) e.optString("status") else e.optString("fulfillment_status")
        val paid = e.optBoolean("paid")
        if (ver == 0) {
            if (s == "pending") result.add("confirm")
            if (s == "confirmed" && !paid) result.add("pay")
            if (s == "pending" || s == "confirmed") result.add("cancel")
            return result
        }
        when (s) {
            "pending" -> result.addAll(listOf("confirm", "cancel"))
            "confirmed" -> result.addAll(listOf("pack", "cancel"))
            "packed" -> result.addAll(listOf("ship", "cancel"))
            "shipped" -> result.addAll(listOf("deliver", "receive_return"))
            "delivered" -> if (!paid) result.add("pay")
            "return_requested" -> result.add("receive_return")
            "returned" -> if (e.optString("refund_status") == "pending_preview") result.add("refund_preview")
        }
        return result
    }
    @JvmStatic @Throws(Exception::class)
    fun validate(action: String?, data: JSONObject?, expected: JSONObject?) {
        if (action == null || action !in allowed(expected) || data == null || MarketNotices.integer(data, "order_id") < 1)
            throw IOException("এই status-এ action করা যাবে না।")
        val restock = action == "receive_return"
        if (data.length() != (if (restock) 2 else 1) || (restock && data.opt("restock") !is Boolean))
            throw IOException("Return stock confirmation প্রয়োজন।")
    }
    @JvmStatic fun displayStatus(o: JSONObject?): String = try {
        val e = expected(requireNotNull(o))
        if (e.optInt("fulfillment_version") == 0) e.optString("status") + " (legacy sample)"
        else e.optString("fulfillment_status").replace('_', ' ')
    } catch (_: Exception) { "অজানা status · read only" }
    @JvmStatic fun maskedPhone(p: String?): String =
        if (p.isNullOrEmpty()) "" else if (p.length <= 4) "••••" else "•••••••" + p.takeLast(4)
}
