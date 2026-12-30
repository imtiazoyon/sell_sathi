package com.salessathi.frontend.nativeapp.data

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.math.BigDecimal
import java.util.Collections
import java.util.Locale
import java.util.UUID

/** Validated atomic batch tied to exact current Market SKU revision and stock. */
class CatalogDraft private constructor(changes: List<Change>, errors: List<String>,
    @JvmField val added: Int, @JvmField val unchanged: Int, @JvmField val key: String) {
    class Change(@JvmField val row: JSONObject, @JvmField val old: JSONObject?, fields: List<String>, @JvmField val inputRow: Int) {
        @JvmField val fields: List<String> = Collections.unmodifiableList(fields)
    }
    @JvmField val changes: List<Change> = Collections.unmodifiableList(changes)
    @JvmField val errors: List<String> = Collections.unmodifiableList(errors)
    fun canApply(): Boolean = changes.isNotEmpty() && errors.isEmpty()
    @Throws(Exception::class) fun payload(): JSONArray {
        if (!canApply()) throw IOException("No valid catalog preview")
        return JSONArray().also { rows -> changes.forEach { rows.put(JSONObject(it.row.toString())) } }
    }
    companion object {
        const val LIMIT = 550
        @JvmField val MUTABLE = arrayOf("title", "category", "description", "price", "stock", "active")
        @JvmStatic @Throws(IOException::class) fun number(raw: String?, lo: Int, hi: Int, field: String): Int {
            try {
                val s = raw!!.trim { it <= ' ' }
                if (!s.matches(Regex("[0-9]{1,9}"))) throw IllegalArgumentException()
                val n = s.toInt()
                if (n !in lo..hi) throw IllegalArgumentException()
                return n
            } catch (_: Exception) { throw IOException(field + " " + lo + "–" + hi + " পূর্ণসংখ্যা হতে হবে।") }
        }
        @JvmStatic @Throws(IOException::class) fun plain(raw: String?, max: Int, required: Boolean): String {
            var s = raw ?: ""; if (required) s = s.trim { it <= ' ' }
            if ((required && s.isEmpty()) || s.codePointCount(0, s.length) > max) throw IOException("পণ্যের লেখা সীমা অতিক্রম করেছে।")
            if (s.any { it.code < 32 && it !in charArrayOf('\t', '\r', '\n') }) throw IOException("Invalid text character")
            val t = s.trim { it <= ' ' }
            if (t.isNotEmpty() && t[0] in charArrayOf('=', '+', '@', '-')) throw IOException("Formula-like text গ্রহণযোগ্য নয়।")
            return s
        }
        @JvmStatic @Throws(IOException::class) fun bool(x: String): Boolean = when (x.trim { it <= ' ' }.lowercase(Locale.ROOT)) {
            "true", "1" -> true
            "false", "0" -> false
            else -> throw IOException("active: TRUE বা FALSE লিখুন।")
        }
        @JvmStatic @Throws(Exception::class) fun normalize(raw: Array<String?>?): JSONObject {
            if (raw == null || raw.size != 9) throw IOException("Nine columns required")
            val fresh = raw[0]!!.trim { it <= ' ' }.isEmpty()
            if (fresh && (raw[1]!!.trim { it <= ' ' }.isNotEmpty() || raw[8]!!.trim { it <= ' ' }.isNotEmpty()))
                throw IOException("নতুন পণ্যের ID, revision ও expected_stock ফাঁকা রাখুন।")
            return ControllerApi.obj("id", if (fresh) JSONObject.NULL else number(raw[0], 1, 999999999, "ID"),
                "revision", if (fresh) JSONObject.NULL else number(raw[1], 1, 999999999, "revision"),
                "title", plain(raw[2], 120, true), "category", plain(raw[3], 60, true), "description", plain(raw[4], 500, false),
                "price", number(raw[5], 1, 100000000, "price"), "stock", number(raw[6], 0, 100000, "stock"), "active", bool(raw[7]!!),
                "expected_stock", if (fresh) JSONObject.NULL else number(raw[8], 0, 100000, "expected_stock"))
        }
        @JvmStatic fun exportRow(p: JSONObject): Array<String> =
            arrayOf(p.optString("id"), p.optString("revision"), p.optString("title"), p.optString("category"), p.optString("description", ""),
                p.optString("price"), p.optString("stock"), p.optBoolean("active").toString(), p.optString("stock"))
        @JvmStatic fun stage(raw: List<Array<String?>?>?, products: JSONArray): CatalogDraft = stage(raw, products, UUID.randomUUID().toString())
        private fun stage(raw: List<Array<String?>?>?, products: JSONArray, key: String): CatalogDraft {
            val changes = ArrayList<Change>(); val errors = ArrayList<String>(); val current = HashMap<Long, JSONObject>(); val seen = HashSet<Int>()
            var newCount = 0; var unchanged = 0
            for (i in 0 until products.length()) products.optJSONObject(i)?.let { current[it.optLong("id")] = it }
            if (raw == null || raw.size > LIMIT) {
                errors.add("এক ব্যাচে সর্বোচ্চ ৫৫০টি সারি।"); return CatalogDraft(changes, errors, 0, 0, key)
            }
            for (i in raw.indices) try {
                val row = normalize(raw[i]); var old: JSONObject? = null
                if (row.isNull("id")) newCount++
                else {
                    val id = row.getInt("id")
                    if (!seen.add(id)) throw IOException("একই SKU একাধিকবার রয়েছে।")
                    old = current[id.toLong()]
                    if (old == null || old.optLong("revision") != row.getInt("revision").toLong() || old.optLong("stock") != row.getInt("expected_stock").toLong())
                        throw IOException("SKU revision/stock বদলেছে। নতুন export নিন।")
                }
                val changed = ArrayList<String>()
                for (f in MUTABLE) if (old == null || !equalField(old, row, f)) changed.add(f)
                if (changed.isEmpty()) unchanged++ else changes.add(Change(row, old?.let { oldFields(it) }, changed, i + 2))
            } catch (e: Exception) { errors.add("সারি " + (i + 2) + ": " + if (e is IOException) e.message else "অকার্যকর তথ্য") }
            if (changes.isNotEmpty() && current.size + newCount > LIMIT)
                errors.add("বর্তমান server bulk limit ৫৫০টি পণ্য; এই catalog-এর batch এখন সেভ করা যাবে না।")
            return CatalogDraft(changes, errors, newCount, unchanged, key)
        }
        private fun oldFields(old: JSONObject): JSONObject = JSONObject().also { o ->
            for (k in CatalogSheet.HEADERS) if (k != "expected_stock") o.put(k, old.opt(k))
        }
        private fun sameRow(a: JSONObject, b: JSONObject): Boolean {
            if (a.length() != 9 || b.length() != 9) return false
            for (k in CatalogSheet.HEADERS) {
                val x = a.opt(k); val y = b.opt(k)
                if (x is Number && y is Number) try {
                    if (BigDecimal(x.toString()).compareTo(BigDecimal(y.toString())) != 0) return false
                } catch (_: Exception) { return false }
                else if (x != y) return false
            }
            return true
        }
        private fun equalField(old: JSONObject, next: JSONObject, f: String): Boolean = when(f) {
            "price", "stock" -> old.optLong(f, -1) == next.optLong(f, -2)
            "active" -> old.optBoolean(f) == next.optBoolean(f)
            else -> old.optString(f, "") == next.optString(f, "")
        }
        @JvmStatic @Throws(Exception::class) fun revalidate(rows: JSONArray?, fresh: JSONArray) {
            if (rows == null || rows.length() == 0 || rows.length() > LIMIT) throw IOException("Invalid batch")
            val raw = ArrayList<Array<String?>?>()
            for (i in 0 until rows.length()) {
                val p = rows.getJSONObject(i)
                if (p.length() != 9) throw IOException("Unexpected catalog field")
                val values = arrayOfNulls<String>(9)
                for (j in 0 until 9) {
                    val h = CatalogSheet.HEADERS[j]
                    if (!p.has(h)) throw IOException("Missing catalog field")
                    values[j] = if (p.isNull(h)) "" else p.get(h).toString()
                }
                raw.add(values)
            }
            val check = stage(raw, fresh)
            if (!check.canApply() || check.changes.size != rows.length()) throw IOException("Market catalog বদলেছে; নতুন preview নিন।")
            val normalized = check.payload()
            for (i in 0 until rows.length()) if (!sameRow(rows.getJSONObject(i), normalized.getJSONObject(i))) throw IOException("Preview row mismatch")
        }
    }
}
