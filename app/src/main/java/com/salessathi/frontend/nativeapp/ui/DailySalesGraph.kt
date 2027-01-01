package com.salessathi.frontend.nativeapp.ui

import android.content.Context
import android.graphics.*
import android.view.View
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.NativeAnalytics
import java.time.format.DateTimeFormatter

/** Daily units, including zero-sale days, in the same Dhaka window as the SKU rankings. */
class DailySalesGraph(context: Context, chart: NativeAnalytics.Sales) : View(context) {
    private val units = chart.dailyUnits
    private val density = resources.displayMetrics.density
    private val green = context.getColor(R.color.ss_green)
    private val grid = context.getColor(R.color.ss_line)
    private val muted = context.getColor(R.color.ss_muted)
    private val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = 12f * resources.displayMetrics.scaledDensity
        strokeJoin = Paint.Join.ROUND
    }
    private val formatter = DateTimeFormatter.ofPattern("dd/MM")
    private val dates = units.indices.map { chart.from.plusDays(it.toLong()).format(formatter) }
    private val peak = units.maxOrNull() ?: 0L
    private val peakIndex = units.indexOf(peak)
    private val ticks = listOf(0L, peak / 2, peak).distinct()
    private val trace = Path()
    private val area = Path()
    private val plot = RectF()
    private var shade: Shader? = null

    init {
        contentDescription = units.indices.joinToString(", ") { "${dates[it]}: ${units[it]} ইউনিট" }
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    }

    private fun x(i: Int) = plot.left + plot.width() * i / units.lastIndex
    private fun y(n: Long) = plot.bottom - plot.height() * (n.toFloat() / peak.coerceAtLeast(1))

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        val halfDate = pen.measureText(dates.first()) / 2
        plot.set(maxOf(halfDate, pen.measureText(peak.toString()) + 10 * density),
            pen.textSize, w - halfDate - 3 * density, h - 2 * pen.textSize)
        trace.reset()
        trace.moveTo(x(0), y(units.first()))
        for (i in 1..units.lastIndex) trace.lineTo(x(i), y(units[i]))
        area.set(trace)
        area.lineTo(plot.right, plot.bottom)
        area.lineTo(plot.left, plot.bottom)
        area.close()
        if (!plot.isEmpty) shade = LinearGradient(0f, plot.top, 0f, plot.bottom,
            context.getColor(R.color.ss_pressed), Color.WHITE, Shader.TileMode.CLAMP)
    }

    override fun onDraw(canvas: Canvas) {
        if (plot.isEmpty) return
        pen.style = Paint.Style.FILL
        pen.shader = shade
        canvas.drawPath(area, pen)
        pen.shader = null
        pen.textAlign = Paint.Align.RIGHT
        pen.strokeWidth = density
        for (tick in ticks) {
            pen.color = grid
            canvas.drawLine(plot.left, y(tick), plot.right, y(tick), pen)
            pen.color = muted
            canvas.drawText(tick.toString(), plot.left - 7 * density, y(tick) + pen.textSize / 3, pen)
        }
        pen.textAlign = Paint.Align.CENTER
        val intervals = (plot.width() / (pen.measureText(dates.first()) + 10 * density)).toInt().coerceIn(1, 3)
        for (step in 0..intervals) {
            val i = step * units.lastIndex / intervals
            canvas.drawText(dates[i], x(i), height - density * 3, pen)
        }
        pen.style = Paint.Style.STROKE
        pen.strokeWidth = 2.5f * density
        pen.color = green
        canvas.drawPath(trace, pen)
        pen.style = Paint.Style.FILL
        for (i in units.indices) {
            if (units.size == 7 || i == units.lastIndex || i == peakIndex) {
                canvas.drawCircle(x(i), y(units[i]), 3 * density, pen)
            }
        }
    }
}
