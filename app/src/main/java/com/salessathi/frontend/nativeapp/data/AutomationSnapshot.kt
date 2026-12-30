package com.salessathi.frontend.nativeapp.data

import org.json.JSONObject
import java.io.IOException
import java.time.Instant

/** Original SalesSathi shop deterministic server rule, not Market or AI. */
class AutomationSnapshot private constructor(
    @JvmField val enabled: Boolean, @JvmField val threshold: Int, @JvmField val metrics: JSONObject,
    @JvmField val alerts: JSONObject?, @JvmField val checkedAt: Instant?
) {
    companion object {
        const val MAX_THRESHOLD = 1000000
        @JvmStatic @Throws(IOException::class) fun threshold(raw: String?): Int {
            try {
                val ascii = raw!!.trim { it <= ' ' }.map { c -> if (c in '০'..'৯') '0' + (c - '০') else c }.joinToString("")
                if (!ascii.matches(Regex("[0-9]{1,7}"))) throw IllegalArgumentException()
                val n = ascii.toInt()
                if (n > MAX_THRESHOLD) throw IllegalArgumentException()
                return n
            } catch (_: Exception) { throw IOException("০ থেকে ১০,০০,০০০ এর মধ্যে পূর্ণসংখ্যা দিন।") }
        }
        @JvmStatic @Throws(IOException::class) fun parse(value: JSONObject?): AutomationSnapshot {
            if (value == null || value.optString("role") != "owner" || value.opt("enabled") !is Boolean)
                throw IOException("Original owner permission required")
            val t = MarketNotices.integer(value, "threshold")
            val metrics = value.optJSONObject("metrics")
            if (t !in 0L..MAX_THRESHOLD.toLong() || metrics == null || metrics.optJSONArray("low_stock") == null)
                throw IOException("Invalid automation snapshot")
            var checked: Instant? = null
            var alerts: JSONObject? = null
            val last = value.optJSONObject("last_run")
            if (last != null) {
                checked = MarketNotices.date(last.optString("checked_at"))
                alerts = last.optJSONObject("alerts")
                if (checked == null || alerts == null) throw IOException("Invalid last check record")
            }
            return AutomationSnapshot(value.optBoolean("enabled"), t.toInt(), metrics, alerts, checked)
        }
    }
}
