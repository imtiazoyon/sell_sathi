package com.salessathi.frontend.nativeapp.ui
import android.view.View
import android.widget.*
import android.app.AlertDialog
import android.content.res.ColorStateList
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.*
import org.json.*
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.text.NumberFormat
import java.math.BigDecimal
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.button
import com.salessathi.frontend.nativeapp.ui.NativeViews.watch
import com.salessathi.frontend.nativeapp.ui.NativeViews.normalized
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.dp
class HomeScreen(@JvmField val a:NativeControllerActivity){
 private var days=30
 fun show(){
  val v=a.layout(R.layout.native_screen_home);val l=list(v,R.id.native_home_metrics)
  HomeProfitPanel(a,l)
  val m=DashboardMetrics.of(a.array("products"),a.array("orders"),a.array("audit"),LocalDate.now(NativeAnalytics.DHAKA))
  metric(l,"এই মাসের রেকর্ডকৃত বিক্রি (sample)","৳"+NumberFormat.getNumberInstance(Locale.US).format(m.sales))
  if(m.undated>0||m.invalidAmount>0)line(l,""+m.undated+"টি payment-এর তারিখ ও "+m.invalidAmount+"টি amount অজানা; মাসের হিসাব থেকে বাদ।",false)
  metricPair(l,"সক্রিয় পণ্য",m.active.toString(),"মোট স্টক",m.stock.toString())
  metricPair(l,"Pending order",m.pending.toString(),"মোট order",m.orders.toString());metric(l,"কম স্টক (≤ ৫)",m.low.toString())
  paintSales(v);val ids=intArrayOf(R.id.native_sales_7,R.id.native_sales_30,R.id.native_sales_90);val periods=intArrayOf(7,30,90)
  for(i in ids.indices){val period=periods[i];click(v,ids[i]){days=period;paintSales(v)}}
  click(v,R.id.native_home_finance){a.go(ControllerNavigation.Route.FINANCE)}
  click(v,R.id.native_home_restock){a.go(ControllerNavigation.Route.RESTOCK)}
  click(v,R.id.native_home_products){a.go(ControllerNavigation.Route.PRODUCTS)}
  click(v,R.id.native_home_refresh,a::refresh)
  click(v,R.id.native_home_notifications){a.go(ControllerNavigation.Route.NOTIFICATIONS)}
  click(v,R.id.native_home_automation){a.go(ControllerNavigation.Route.AUTOMATION)}
 }
 private fun paintSales(v:View){
  val l=list(v,R.id.native_sales_rows);l.removeAllViews()
  val ids=intArrayOf(R.id.native_sales_7,R.id.native_sales_30,R.id.native_sales_90);val periods=intArrayOf(7,30,90)
  for(i in ids.indices){val b=v.findViewById<Button>(ids[i]);b.isSelected=periods[i]==days;b.backgroundTintList=ColorStateList.valueOf(if(periods[i]==days)0xffa9d6bb.toInt() else 0xffe7eee9.toInt())}
  val chart=NativeAnalytics.sales(a.array("orders"),a.array("products"),a.array("audit"),days,LocalDate.now(NativeAnalytics.DHAKA))
  val panel=card(l)
  val total=chart.dailyUnits.sum()
  line(panel,"মোট বিক্রি · $total ইউনিট",true)
  line(panel,"${chart.from} থেকে ${chart.to} · বাংলাদেশ সময়",false)
  if(chart.high.isNotEmpty()){
   val peak=chart.dailyUnits.maxOrNull() ?: 0L
   val date=chart.from.plusDays(chart.dailyUnits.indexOf(peak).toLong())
   panel.addView(DailySalesGraph(a,chart),LinearLayout.LayoutParams(-1,dp(a,196)))
   line(panel,"সর্বোচ্চ · $peak ইউনিট · $date",false)
  }
  line(l,"বেশি বিক্রি",true)
  if(chart.high.isEmpty())line(l,"এ সময়ে তারিখসহ কোনো paid sale নেই।",false) else for(row in chart.high)bar(l,row,chart.maxUnits,0xff23744e.toInt())
  line(l,"কম বিক্রি (বিক্রি হয়েছে এমন পণ্য)",true)
  if(chart.low.isEmpty())line(l,"তুলনার জন্য পর্যাপ্ত paid sale নেই।",false) else for(row in chart.low)bar(l,row,chart.maxUnits,0xff689c81.toInt())
  line(l,""+chart.unrecorded+"টি সক্রিয় SKU-তে এই সময়ে paid sale record নেই। এটি কম চাহিদার প্রমাণ নয়।",false)
  if(chart.undated>0)line(l,""+chart.undated+"টি order-এর তারিখ অজানা; চার্টে বাদ।",false)
 }
 private fun bar(parent:LinearLayout,row:NativeAnalytics.Sku,max:Long,tint:Int){
  line(parent,row.title+" #"+row.id+" · "+row.units+" ইউনিট",false)
  val bar=ProgressBar(a,null,android.R.attr.progressBarStyleHorizontal);bar.max=1000
  bar.progress=Math.round(1000.0*row.units/maxOf(1L,max)).toInt();bar.progressTintList=ColorStateList.valueOf(tint)
  bar.progressBackgroundTintList=ColorStateList.valueOf(0xffe7eee9.toInt());bar.contentDescription=row.title+" বিক্রি "+row.units+" ইউনিট"
  parent.addView(bar,LinearLayout.LayoutParams(-1,dp(a,11)))
 }
 private fun metric(l:LinearLayout,title:String,value:String){val b=card(l);line(b,title,false);line(b,value,true)}
 private fun metricPair(l:LinearLayout,t1:String,v1:String,t2:String,v2:String){
  if(a.resources.configuration.screenWidthDp<380||a.resources.configuration.fontScale>1.25f){metric(l,t1,v1);metric(l,t2,v2);return}
  val pair=LinearLayout(a);pair.orientation=LinearLayout.HORIZONTAL;l.addView(pair,LinearLayout.LayoutParams(-1,-2))
  for(data in arrayOf(arrayOf(t1,v1),arrayOf(t2,v2))){val b=card(pair);val lp=LinearLayout.LayoutParams(0,-2,1f);lp.setMargins(dp(a,3),0,dp(a,3),dp(a,10));b.layoutParams=lp;line(b,data[0],false);line(b,data[1],true)}
 }
}
