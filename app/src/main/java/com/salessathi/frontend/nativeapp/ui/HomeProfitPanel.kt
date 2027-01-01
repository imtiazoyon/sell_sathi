package com.salessathi.frontend.nativeapp.ui

import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.*
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.FinancePolicy
import com.salessathi.frontend.nativeapp.data.FinancePolicy.money
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.label
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.dp
import java.math.BigDecimal
import java.math.RoundingMode

/** Uses the same verified, order-time amounts as the Finance screen. */
internal class HomeProfitPanel(private val a: NativeControllerActivity, parent: LinearLayout) {
    private val panel = card(parent)
    private val periods = listOf(7, 30, 90)
    private var days = 30
    private val body = LinearLayout(a).apply { orientation = LinearLayout.VERTICAL }
    private val tabs = LinearLayout(a)
    private val details = Button(a)

    init {
        line(panel, "লাভ–ক্ষতি", true)
        panel.addView(tabs)
        periods.forEach { period ->
            val tab = Button(a).apply {
                text = "$period দিন"
                minWidth = 0
                minimumWidth = 0
                setPadding(0, 0, 0, 0)
                setOnClickListener { if (!a.isBusy()) load(period) }
            }
            tabs.addView(tab, LinearLayout.LayoutParams(0, -2, 1f).apply { setMargins(3, 0, 3, 0) })
        }
        panel.addView(body)
        details.text = "আয়, খরচ ও ক্রয়মূল্যের বিস্তারিত"
        details.setOnClickListener {
            if (!a.isBusy()) {
                a.finance.selectPeriod(days)
                a.go(ControllerNavigation.Route.FINANCE)
            }
        }
        panel.addView(details, LinearLayout.LayoutParams(-1, -2))
        // Allow the navigation-triggered catalog refresh to run first.
        panel.post { if (panel.isAttachedToWindow && !a.isBusy()) load(days) }
    }

    private fun load(period: Int) {
        days = period
        periods.forEachIndexed { index, value ->
            val tab = tabs.getChildAt(index) as Button
            tab.isSelected = value == period
            if (tab.isSelected) NativeDesign.primary(tab) else NativeDesign.action(tab)
        }
        body.removeAllViews()
        line(body, "রিপোর্ট না এলে সময়সীমা বেছে আবার চেষ্টা করুন।", false)
        a.request({ a.api.financeReport(period) }, { report ->
            if (panel.isAttachedToWindow && days == period && a.route() == ControllerNavigation.Route.HOME) {
                display(report)
            }
        })
    }

    private fun display(report: FinancePolicy.Report) {
        body.removeAllViews()
        val data = report.data
        fun amount(key: String) = requireNotNull(FinancePolicy.reportAmount(data, key))
        val sales = amount("net_sales")
        val delivery = amount("delivery_fees")
        val cost = amount("known_cogs")
        val expenses = amount("expenses")
        val income = sales + delivery
        val net = report.net
        line(body, "${report.from} — ${report.to}  ·  ঢাকা", false)
        val hero = LinearLayout(a).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundResource(R.drawable.ss_banner)
            setPadding(dp(a, 14), dp(a, 10), dp(a, 14), dp(a, 10))
        }
        body.addView(hero)
        fun highlight(text: String, size: Int) {
            hero.addView(label(a, text, size, size > 16).apply { setTextColor(a.getColor(R.color.ss_white)) })
        }
        highlight("নথিভুক্ত হিসাব  •  ${data.optLong("paid_orders")}টি পরিশোধিত অর্ডার", 14)
        if (net != null && report.complete) {
            val title = when (net.signum()) {
                -1 -> "ক্ষতি"
                1 -> "লাভ"
                else -> "লাভ–ক্ষতি"
            }
            highlight("$title  ${money(net.abs())}", 24)
            if (income.signum() > 0) {
                val margin = net.movePointRight(2).divide(income, 1, RoundingMode.HALF_UP)
                highlight("মোট আয়ের ওপর মার্জিন  $margin%", 15)
            }
        } else {
            highlight("হিসাব অসম্পূর্ণ", 20)
            val reasons = listOf("missing_cost_units" to "ইউনিটের ক্রয়মূল্য নেই",
                "undated_paid" to "অর্ডারের তারিখ নেই", "return_orders" to "রিটার্ন বা রিফান্ড")
            for ((key, reason) in reasons) {
                if (data.optLong(key) > 0) highlight("${data.optLong(key)} $reason", 14)
            }
        }
        val scale = income.max(cost + expenses)
        bar("মোট আয়", income, scale, R.color.ss_green)
        bar(if (report.complete) "মোট ব্যয়" else "জানা ব্যয়", cost + expenses, scale, R.color.ss_danger)
        line(body, "আয় ও ব্যয়ের খাত", true)
        bar("নিট বিক্রি", sales, scale, R.color.ss_green)
        bar("ডেলিভারি চার্জ", delivery, scale, R.color.ss_green)
        bar("বিক্রীত পণ্যের জানা ক্রয়মূল্য", cost, scale, R.color.ss_danger)
        bar("ব্যবসার অন্যান্য খরচ", expenses, scale, R.color.ss_danger)
        line(body, "শুধু নথিভুক্ত লেনদেন ও অর্ডারের সময়ের ক্রয়মূল্য ধরা হয়েছে।", false)
    }

    private fun bar(title: String, amount: BigDecimal, scale: BigDecimal, color: Int) {
        val caption = label(a, "$title   ${money(amount)}", 15, false)
        body.addView(caption)
        val track = FrameLayout(a)
        fun rounded(id: Int) = GradientDrawable().apply {
            cornerRadius = dp(a, 5).toFloat()
            setColor(a.getColor(id))
        }
        track.background = rounded(R.color.ss_paper)
        val fill = View(a).apply { background = rounded(color) }
        track.addView(fill, FrameLayout.LayoutParams(0, -1, Gravity.START))
        val ratio = if (scale.signum() == 0) 0.0 else amount.divide(scale, 8, RoundingMode.HALF_UP).toDouble()
        track.addOnLayoutChangeListener { _, left, _, right, _, _, _, _, _ ->
            val width = ((right - left) * ratio).toInt()
            if (fill.layoutParams.width != width) fill.layoutParams = FrameLayout.LayoutParams(width, -1, Gravity.START)
        }
        body.addView(track, LinearLayout.LayoutParams(-1, dp(a, 9)).apply { bottomMargin = dp(a, 9) })
    }
}
