package com.salessathi.frontend.nativeapp.data

import com.salessathi.frontend.nativeapp.data.ControllerApi.Project
import java.io.IOException

/** Explicit HTTPS origin/route/token contract; no arbitrary endpoint or writer access. */
object TransportPolicy {
    private val MAIN = setOf("ss_shops", "ss_agent_snapshot", "ss_agent_set_rules", "ss_agent_run")
    private val MARKET = setOf(
        "account_snapshot", "controller_connector_identity", "account_action", "account_agent_order",
        "account_product_variant", "account_coupons", "account_coupon_save", "market_chat_list",
        "market_chat_history", "market_chat_customer_history", "market_chat_send", "controller_native_chat_send",
        "market_chat_mark_read", "market_notification_feed", "market_voice_call_records", "market_human_call_history",
        "market_human_call_create", "market_human_call_poll", "market_human_call_action", "controller_finance_report",
        "controller_ai_usage_report", "market_ai_instructions_save", "controller_staff_owner_list", "controller_staff_save",
        "controller_staff_revoke", "account_bulk_catalog", "controller_cost_save", "controller_expense_add",
        "controller_expense_void", "controller_backup_snapshot"
    )
    private fun valid(t: String?): Boolean = t != null && t.length <= 16384 && t.matches(Regex("[!-~]+"))

    @JvmStatic @Throws(IOException::class)
    fun verify(project: Project?, path: String?, post: Boolean, token: String?, marketToken: String?) {
        if (project == null || path == null) throw IOException("Invalid destination")
        if (project == Project.BRAIN) {
            if (!post || path != "/api/agent/chat" || !valid(token) || !valid(marketToken)) throw IOException("Invalid owner AI request")
            return
        }
        if (marketToken != null) throw IOException("Wrong token destination")
        if (path == "/auth/v1/token?grant_type=password" || path == "/auth/v1/token?grant_type=refresh_token") {
            if (!post || token != null) throw IOException("Invalid token exchange")
            return
        }
        if (!valid(token)) throw IOException("Authentication required")
        if (path == "/auth/v1/user") {
            if (post) throw IOException("Invalid identity request")
            return
        }
        if (path == "/auth/v1/logout?scope=local") {
            if (!post) throw IOException("Invalid logout request")
            return
        }
        val prefix = "/rest/v1/rpc/"
        val routes = if (project == Project.MAIN) MAIN else MARKET
        if (!post || !path.startsWith(prefix) || path.substring(prefix.length) !in routes)
            throw IOException("Unknown or cross-project API route")
    }
}
