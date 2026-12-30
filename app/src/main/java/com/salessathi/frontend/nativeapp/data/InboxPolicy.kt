package com.salessathi.frontend.nativeapp.data

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.time.Instant
import java.text.Normalizer
import java.util.Locale
import java.util.UUID

/** Strict website thread scope; no cross-customer fallback. */
object InboxPolicy {
    enum class Filter { ALL, UNREAD, HUMAN, AI_WAIT, BUYER_LAST }
    class Page(@JvmField val rows: JSONArray, @JvmField val more: Boolean)

    @JvmStatic fun uuid(s: String?): Boolean = try {
        UUID.fromString(s).toString().equals(s, ignoreCase = true)
    } catch (_: Exception) { false }
    @JvmStatic fun norm(s: String): String =
        Normalizer.normalize(s, Normalizer.Form.NFKC).lowercase(Locale.ROOT).trim { it <= ' ' }
    @JvmStatic fun matches(t: JSONObject?, q: String, f: Filter, now: Instant): Boolean {
        if (t == null || !uuid(t.optString("id")) || MarketNotices.integer(t, "unread_count") < 0) return false
        if (!norm(t.optString("buyer_name") + " " + t.optString("preview") + " " + t.optString("id")).contains(norm(q))) return false
        val human = MarketNotices.date(t.optString("human_until"))
        val wait = MarketNotices.date(t.optString("ai_wait_until"))
        return when (f) {
            Filter.UNREAD -> t.optLong("unread_count") > 0
            Filter.HUMAN -> human != null && human.isAfter(now)
            Filter.AI_WAIT -> wait != null
            Filter.BUYER_LAST -> t.optString("last_role") == "buyer"
            Filter.ALL -> true
        }
    }
    @JvmStatic @Throws(Exception::class)
    fun history(thread: String?, before: Long?, r: JSONObject?): Page {
        if (!uuid(thread) || r == null || !r.optString("thread_id").equals(thread, ignoreCase = true) || r.opt("has_more") !is Boolean)
            throw IOException("Conversation response mismatch")
        val a = r.optJSONArray("messages")
        if (a == null || a.length() > 50) throw IOException("Invalid history page")
        var last = 0L
        for (i in 0 until a.length()) {
            val m = a.optJSONObject(i) ?: throw IOException("Invalid history message")
            val id = MarketNotices.integer(m, "id")
            if (id <= last || (before != null && id >= before) || m.optString("sender_role") !in setOf("buyer", "admin", "ai") ||
                m.opt("body") !is String || MarketNotices.date(m.optString("sent_at")) == null) throw IOException("Invalid history message")
            last = id
        }
        if (a.length() == 0 && r.optBoolean("has_more")) throw IOException("Invalid history cursor")
        return Page(a, r.optBoolean("has_more"))
    }
    @JvmStatic @Throws(IOException::class)
    fun receipt(thread: String, body: String, result: Any?): JSONObject {
        val r = result as? JSONObject ?: throw IOException("Message receipt unknown; retry same request")
        if (!thread.equals(r.optString("thread_id"), ignoreCase = true) || r.optString("sender_role") != "admin" ||
            body.trim { it <= ' ' } != r.optString("body") || MarketNotices.integer(r, "id") <= 0 ||
            MarketNotices.date(r.optString("sent_at")) == null) throw IOException("Admin message receipt mismatch")
        return r
    }
}
