package com.salessathi.frontend.nativeapp.data

import java.math.BigDecimal
import java.time.LocalDate
import java.time.YearMonth
import org.json.JSONArray
import org.json.JSONObject

/** Read-only monthly metrics using the same exact monetary validation as before. */
class DashboardMetrics private constructor(
    @JvmField val active: Int, @JvmField val low: Int, @JvmField val orders: Int,
    @JvmField val pending: Int, @JvmField val undated: Int, @JvmField val invalidAmount: Int,
    @JvmField val stock: Long, @JvmField val sales: BigDecimal
) {
    companion object {
        private fun monetary(o: JSONObject, k: String, optional: Boolean): BigDecimal? {
            val n = o.opt(k)
            if (n == null || n === JSONObject.NULL) return if (optional) BigDecimal.ZERO else null
            return try {
                val d = BigDecimal(n.toString())
                if (d.signum() < 0 || d.precision() > 30 || d.scale() > 2) null else d
            } catch (_: Exception) { null }
        }
        @JvmStatic fun of(products: JSONArray, orders: JSONArray, audit: JSONArray?, today: LocalDate): DashboardMetrics {
            var a = 0; var l = 0; var p = 0; var u = 0; var bad = 0; var total = 0
            var stock = 0L
            var sales = BigDecimal.ZERO
            for (i in 0 until products.length()) {
                val x = products.optJSONObject(i) ?: continue
                if (!x.optBoolean("active")) continue
                a++
                val s = MarketNotices.integer(x, "stock")
                if (s < 0) continue
                stock = Math.addExact(stock, s)
                if (s <= 5) l++
            }
            for (i in 0 until orders.length()) {
                val o = orders.optJSONObject(i) ?: continue
                total++
                if (o.optString("status") == "pending") p++
                if (!NativeAnalytics.paid(o)) continue
                val paid = NativeAnalytics.payDate(o, audit)
                if (paid == null) { u++; continue }
                if (YearMonth.from(paid) != YearMonth.from(today) || paid.isAfter(today)) continue
                val amount = monetary(o, "total", false)
                val discount = monetary(o, "discount_amount", true)
                if (amount == null || discount == null) { bad++; continue }
                sales = sales.add(amount.subtract(discount).max(BigDecimal.ZERO))
            }
            return DashboardMetrics(a, l, total, p, u, bad, stock, sales)
        }
    }
}
