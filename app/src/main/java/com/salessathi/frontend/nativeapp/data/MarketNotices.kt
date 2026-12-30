package com.salessathi.frontend.nativeapp.data

import java.io.IOException
import java.math.BigDecimal
import java.time.Instant
import java.time.OffsetDateTime
import java.util.Collections
import java.util.Locale
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/** Privacy-minimal grouped projection: never exposes buyer contact or chat body. */
class MarketNotices private constructor(@JvmField val asOf: Instant, rows: List<Row>) {
    enum class Kind { ORDER, MESSAGE, STOCK }
    class Row(
        @JvmField val kind: Kind,
        @JvmField val id: Long,
        @JvmField val thread: String?,
        @JvmField val status: String,
        @JvmField val count: Long,
        @JvmField val date: Instant?
    )
    @JvmField val rows: List<Row> = Collections.unmodifiableList(rows)
    @JvmField val unreadThreads: Int
    @JvmField val unreadMessages: Long
    init {
        var t = 0
        var m = 0L
        for (r in rows) if (r.kind == Kind.MESSAGE && r.count > 0) {
            t++
            m = Math.addExact(m, r.count)
        }
        unreadThreads = t
        unreadMessages = m
    }

    companion object {
        @JvmStatic fun date(s: String?): Instant? = try { OffsetDateTime.parse(s).toInstant() } catch (_: Exception) { null }
        @JvmStatic fun thread(s: String?): Boolean = try { UUID.fromString(s).toString().equals(s, ignoreCase = true) } catch (_: Exception) { false }
        @JvmStatic fun integer(o: JSONObject?, key: String): Long = try {
            val x = o?.opt(key)
            if (x is Number) BigDecimal(x.toString()).longValueExact() else -1L
        } catch (_: Exception) { -1L }
        @JvmStatic @Throws(IOException::class)
        fun parse(feed: JSONObject?, conv: JSONArray?): MarketNotices {
            if (feed == null || conv == null || !feed.optString("scope").matches(Regex("(?i)[0-9a-f]{64}")))
                throw IOException("Invalid notification scope")
            val asOf = date(feed.optString("as_of")) ?: throw IOException("Invalid notification feed")
            val orders = feed.optJSONArray("orders") ?: throw IOException("Invalid notification feed")
            val msgs = feed.optJSONArray("messages") ?: throw IOException("Invalid notification feed")
            val stock = feed.optJSONArray("low_stock") ?: throw IOException("Invalid notification feed")
            val rows = linkedMapOf<String, Row>()
            val recent = hashSetOf<String>()
            for (i in 0 until minOf(msgs.length(), 50)) {
                val m = msgs.optJSONObject(i) ?: continue
                if (thread(m.optString("thread_id"))) recent.add(m.optString("thread_id").lowercase(Locale.ROOT))
            }
            for (i in 0 until minOf(orders.length(), 50)) {
                val o = orders.optJSONObject(i) ?: continue
                val id = integer(o, "id")
                val state = o.optString("status")
                val at = date(o.optString("created_at"))
                if (id > 0 && at != null && state in setOf("pending", "confirmed", "cancelled"))
                    rows["o:$id"] = Row(Kind.ORDER, id, null, state, 0, at)
            }
            for (i in 0 until conv.length()) {
                val t = conv.optJSONObject(i) ?: continue
                val id = t.optString("id").lowercase(Locale.ROOT)
                val latest = integer(t, "last_buyer_message_id")
                val count = integer(t, "unread_count")
                val at = date(t.optString("last_message_at"))
                if (!thread(id) || latest <= 0 || count < 0 || count > 1000000000L || at == null || (count == 0L && id !in recent)) continue
                val k = "m:$id"
                val old = rows[k]
                if (old == null || latest >= old.id) rows[k] = Row(Kind.MESSAGE, latest, id, if (count > 0) "unread" else "read", count, at)
            }
            for (i in 0 until minOf(stock.length(), 550)) {
                val p = stock.optJSONObject(i) ?: continue
                val id = integer(p, "id")
                val qty = integer(p, "stock")
                val rev = integer(p, "revision")
                if (id > 0 && qty in 0L..5L && rev >= 0) rows["s:$id"] = Row(Kind.STOCK, id, null, "low_stock", qty, null)
            }
            val out = ArrayList(rows.values)
            out.sortWith { x, y ->
                when {
                    x.kind == Kind.STOCK && y.kind == Kind.STOCK -> x.count.compareTo(y.count).let { if (it != 0) it else x.id.compareTo(y.id) }
                    x.kind == Kind.STOCK -> 1
                    y.kind == Kind.STOCK -> -1
                    else -> requireNotNull(y.date).compareTo(requireNotNull(x.date)).let { if (it != 0) it else y.id.compareTo(x.id) }
                }
            }
            return MarketNotices(asOf, out)
        }
    }
    fun filtered(kind: Kind?, onlyUnread: Boolean): List<Row> =
        ArrayList(rows.filter { (kind == null || it.kind == kind) && (!onlyUnread || (it.kind == Kind.MESSAGE && it.count > 0)) })
}
