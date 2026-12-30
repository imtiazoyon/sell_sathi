package com.salessathi.frontend.nativeapp.data

import org.json.JSONObject
import java.io.IOException
import java.util.Locale
import java.util.UUID

/** Bounded encrypted-session schema; no persistence or network action here. */
object SessionRecord {
    const val VERSION = 2

    private fun bounded(o: JSONObject, key: String, n: Int): String {
        val s = o.opt(key) as? String ?: throw IOException("Invalid saved session")
        if (s.isEmpty() || s.length > n || s.contains('\r') || s.contains('\n') || s.contains('\u0000'))
            throw IOException("Invalid saved session")
        return s
    }
    private fun identity(o: JSONObject, key: String): String {
        val s = bounded(o, key, 128)
        if (!s.matches(Regex("[A-Za-z0-9_-]+"))) throw IOException("Invalid saved identity")
        return s
    }
    @JvmStatic @Throws(Exception::class)
    fun tokens(o: JSONObject?): JSONObject {
        if (o == null) throw IOException("Missing saved tokens")
        val a = bounded(o, "access_token", 16384)
        val r = bounded(o, "refresh_token", 16384)
        if (!a.matches(Regex("[!-~]+")) || !r.matches(Regex("[!-~]+"))) throw IOException("Invalid token")
        if (o.opt("expires_at") !is Number || o.getLong("expires_at") <= 0) throw IOException("Invalid token expiration")
        return ControllerApi.obj("access_token", a, "refresh_token", r, "expires_at", o.getLong("expires_at"))
    }
    @JvmStatic @Throws(Exception::class)
    fun sanitize(input: JSONObject?): JSONObject? {
        if (input == null) return null
        val version = input.optInt("version", 1)
        if (version != 1 && version != VERSION) throw IOException("Unsupported saved session version")
        val main = tokens(input.optJSONObject("main") ?: return null)
        val uid = identity(input, "uid")
        val email = bounded(input, "email", 254).lowercase(Locale.ROOT)
        if (!email.contains("@") || email.contains(" ")) throw IOException("Invalid saved email")
        val shop = input.optLong("shop", 0)
        if (shop < 0) throw IOException("Invalid shop")
        var market = input.optJSONObject("market")
        var marketUid: String? = null
        var workspace: String? = null
        if (market != null) {
            if (shop == 0L) throw IOException("Market requires owner shop")
            market = tokens(market)
            marketUid = identity(input, "marketUid")
            if (!input.isNull("marketWorkspace") && input.has("marketWorkspace")) {
                workspace = bounded(input, "marketWorkspace", 36)
                try { UUID.fromString(workspace) } catch (_: Exception) { throw IOException("Invalid saved workspace") }
            }
        }
        return ControllerApi.obj("version", VERSION, "main", main, "market", market ?: JSONObject.NULL,
            "uid", uid, "email", email, "marketUid", marketUid ?: JSONObject.NULL,
            "marketWorkspace", workspace ?: JSONObject.NULL, "shop", shop)
    }
}
