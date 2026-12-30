package com.salessathi.frontend.nativeapp.data

import org.json.JSONObject
import java.io.IOException
import java.util.Locale

/** Read-only staff permissions; the server checks existing verified accounts. */
object StaffPolicy {
    @JvmStatic @Throws(Exception::class)
    fun grant(email: String, inventory: Boolean, orders: Boolean, user: String?, revision: Long?): JSONObject {
        val e = email.trim { it <= ' ' }.lowercase(Locale.ROOT)
        if (e.length > 254 || !e.matches(Regex("""[^\s@]+@[^\s@]+""")) || (!inventory && !orders) ||
            (user == null) != (revision == null) || (user != null && (!InboxPolicy.uuid(user) || revision == null || revision !in 1L..Int.MAX_VALUE.toLong())))
            throw IOException("Existing verified account and read-only permissions required")
        return ControllerApi.obj("p_email", e, "p_inventory", inventory, "p_orders", orders,
            "p_user", user ?: JSONObject.NULL, "p_revision", revision ?: JSONObject.NULL)
    }
}
