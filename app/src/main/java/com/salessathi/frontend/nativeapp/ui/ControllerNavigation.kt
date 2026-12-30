package com.salessathi.frontend.nativeapp.ui

/** Pure navigation state; no business, login or logout operation belongs here. */
class ControllerNavigation {
    enum class Route {
        LOGIN, SHOPS, CONNECT, HOME, PRODUCTS, ORDERS, INBOX, CHAT, AGENT,
        SETTINGS, SITE, REPORT, PRODUCT_EDIT, VARIANT, INSTRUCTIONS, NOTIFICATIONS,
        AUTOMATION, BULK, COUPONS, COUPON_EDIT, FINANCE, COST_EDIT, EXPENSE_EDIT,
        RESTOCK, STAFF, BACKUP
    }

    companion object {
        @JvmStatic fun isRoot(r: Route?): Boolean =
            r == Route.HOME || r == Route.ORDERS || r == Route.INBOX || r == Route.AGENT || r == Route.SETTINGS
        @JvmStatic fun isAuth(r: Route?): Boolean = r == Route.LOGIN || r == Route.SHOPS || r == Route.CONNECT
        @JvmStatic fun isEditor(r: Route?): Boolean = r in setOf(
            Route.PRODUCT_EDIT, Route.VARIANT, Route.SITE, Route.INSTRUCTIONS, Route.CHAT,
            Route.AGENT, Route.AUTOMATION, Route.COUPON_EDIT, Route.COST_EDIT, Route.EXPENSE_EDIT
        )
        @JvmStatic fun safeRememberedRoot(raw: String?): Route {
            if (raw == null) return Route.HOME
            return try { Route.valueOf(raw).let { if (isRoot(it)) it else Route.HOME } }
            catch (_: Exception) { Route.HOME }
        }
    }

    private val trail = arrayListOf(Route.LOGIN)
    fun current(): Route = trail.last()
    fun activeRoot(): Route? = trail.asReversed().firstOrNull { isRoot(it) }
    private fun setOnly(r: Route) { trail.clear(); trail.add(r) }
    fun open(wanted: Route?, connected: Boolean): Route {
        val target = wanted ?: Route.LOGIN
        if (!connected) { setOnly(if (isAuth(target)) target else Route.LOGIN); return current() }
        if (isAuth(target)) { setOnly(target); return current() }
        if (isRoot(target)) {
            setOnly(Route.HOME)
            if (target != Route.HOME) trail.add(target)
            return current()
        }
        if (isAuth(current())) setOnly(Route.HOME)
        val existing = trail.indexOf(target)
        if (existing >= 0) {
            while (trail.size > existing + 1) trail.removeAt(trail.lastIndex)
            return current()
        }
        val parent = requiredParent(target)
        if (parent != null && current() != parent) open(parent, true)
        trail.add(target)
        return current()
    }
    private fun requiredParent(r: Route): Route? = when (r) {
        Route.PRODUCTS, Route.NOTIFICATIONS, Route.AUTOMATION, Route.FINANCE, Route.RESTOCK -> Route.HOME
        Route.PRODUCT_EDIT, Route.VARIANT, Route.BULK -> Route.PRODUCTS
        Route.CHAT -> Route.INBOX
        Route.STAFF, Route.BACKUP, Route.SITE, Route.INSTRUCTIONS, Route.COUPONS -> Route.SETTINGS
        Route.COUPON_EDIT -> Route.COUPONS
        Route.COST_EDIT, Route.EXPENSE_EDIT -> Route.FINANCE
        else -> null // Reports retain the caller's source.
    }
    /** A null destination means ask to background the app; never log out implicitly. */
    fun previous(connected: Boolean, hasShops: Boolean): Route? =
        if (!connected) {
            if (current() == Route.CONNECT && hasShops) Route.SHOPS else null
        } else if (trail.size > 1) trail[trail.size - 2] else null
}
