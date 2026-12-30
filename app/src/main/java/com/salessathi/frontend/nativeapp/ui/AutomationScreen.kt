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
class AutomationScreen(@JvmField val a:NativeControllerActivity){
 private var data:AutomationSnapshot?=null
 fun reset(){data=null}
 fun show(){
  val v=a.layout(R.layout.native_screen_automation);click(v,R.id.native_automation_back,a::back)
  click(v,R.id.native_automation_refresh){if(a.hasUnsavedForm())a.confirm("Unsaved rule","সেভ না করা threshold বাদ দিয়ে server snapshot রিফ্রেশ করবেন?"){load(v)} else load(v)}
  click(v,R.id.native_automation_save){
   if(data==null||a.isBusy())return@click
   try{
    val threshold=AutomationSnapshot.threshold(text(v,R.id.native_automation_threshold));val enabled=v.findViewById<CheckBox>(R.id.native_automation_enabled).isChecked
    a.confirm("Original shop automation",(if(enabled)"মূল দোকানের server-side ঘণ্টাভিত্তিক internal alert চালু করবেন?" else "মূল দোকানের ঘণ্টাভিত্তিক alert বন্ধ করবেন?")+"\nMarket-এর পণ্য বা order বদলাবে না।"){
     a.request({a.api.setAutomation(enabled,threshold)},{next->data=next;paint(v);a.notice("Rule সেভ হয়েছে।")})
    }
   }catch(e:Exception){a.notice(e.message)}
  }
  click(v,R.id.native_automation_run){
   if(data==null||a.isBusy())return@click
   a.confirm("মূল দোকান এখন যাচাই","সেভ করা threshold দিয়ে server-এর internal snapshot আবার তৈরি করবেন? কোনো মেসেজ/অর্ডার পাঠানো হবে না।"){
    a.request(a.api::runAutomation,{next->data=next;paint(v);a.notice("Server check সম্পন্ন।")})
   }
  }
  paint(v);load(v)
 }
 private fun load(v:View){if(a.isBusy())return;a.request(a.api::automationSnapshot,{next->if(a.route()==ControllerNavigation.Route.AUTOMATION){data=next;paint(v)}})}
 private fun paint(v:View){
  val l=list(v,R.id.native_automation_rows);l.removeAllViews();val controls=intArrayOf(R.id.native_automation_enabled,R.id.native_automation_threshold,R.id.native_automation_save,R.id.native_automation_run)
  val current=data
  for(id in controls)v.findViewById<View>(id).isEnabled=current!=null
  if(current==null){text(v,R.id.native_automation_state,"যাচাইকৃত server snapshot এখনও পাওয়া যায়নি।");a.markFormClean();return}
  v.findViewById<CheckBox>(R.id.native_automation_enabled).isChecked=current.enabled;text(v,R.id.native_automation_threshold,current.threshold.toString())
  text(v,R.id.native_automation_state,if(current.enabled)"সেভ করা rule: চালু" else "সেভ করা rule: বন্ধ")
  if(current.checkedAt==null)line(l,"Server-এ এখনও কোনো check রেকর্ড করা নেই।",false)else line(l,"সর্বশেষ রেকর্ড করা check: "+DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm:ss",Locale.ROOT).withZone(NativeAnalytics.DHAKA).format(current.checkedAt)+" (বাংলাদেশ সময়; manual/cron আলাদা জানা নেই)",true)
  line(l,"সক্রিয় পণ্য "+current.metrics.optLong("product_count")+" · স্টক "+current.metrics.optLong("stock_units")+" · Pending "+current.metrics.optLong("pending_orders"),false)
  val low=current.metrics.optJSONArray("low_stock");line(l,"বর্তমান threshold-এর মধ্যে "+(low?.length()?:0)+"টি SKU",true)
  if(low!=null)for(i in 0 until minOf(low.length(),30)){val p=low.optJSONObject(i)?:continue;line(l,p.optString("name")+" · stock "+p.optInt("stock"),false)}
  if(low!=null&&low.length()>30)line(l,"প্রথম ৩০টি দেখানো হয়েছে।",false)
  current.alerts?.let{val previous=it.optJSONArray("low_stock");line(l,"শেষ check-এর stored alerts: "+(previous?.length()?:0)+" low stock · "+it.optInt("old_pending")+" পুরনো pending",false)}
  a.markFormClean()
 }
}
