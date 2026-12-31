package com.salessathi.frontend.nativeapp.ui

import android.app.AlertDialog
import android.view.View
import android.widget.*
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.ControllerApi
import org.json.*
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.money
import com.salessathi.frontend.nativeapp.ui.NativeViews.value

class SettingsScreen(@JvmField val a:NativeControllerActivity){
 @JvmField val keys=RequestKey()
 private var reportTitle="";private var report:Any?=null
 private val profileKeys=arrayOf("language","tone","detail","layout","next_step")
 private val profileChoices=arrayOf(arrayOf("auto","bn","en"),arrayOf("natural","friendly","professional"),arrayOf("balanced","brief","expanded"),arrayOf("spacious","paragraphs","bullets"),arrayOf("as_needed","suggest"))
 private val profileFields=arrayOf(intArrayOf(R.id.native_owner_language,R.id.native_owner_tone,R.id.native_owner_detail,R.id.native_owner_layout,R.id.native_owner_next_step),intArrayOf(R.id.native_customer_language,R.id.native_customer_tone,R.id.native_customer_detail,R.id.native_customer_layout,R.id.native_customer_next_step))
 fun reset(){reportTitle="";report=null;keys.clear()}
 fun show(){
  val v=a.layout(R.layout.native_screen_settings);text(v,R.id.native_settings_account,a.api.email()+"\nSalesSathi Market • Verified owner")
  click(v,R.id.native_settings_site){a.go(ControllerNavigation.Route.SITE)}
  click(v,R.id.native_settings_instructions){a.go(ControllerNavigation.Route.INSTRUCTIONS)}
  click(v,R.id.native_settings_usage){days("AI usage","controller_ai_usage_report")}
  click(v,R.id.native_settings_coupons){a.go(ControllerNavigation.Route.COUPONS)}
  click(v,R.id.native_settings_channels){reportTitle="Channel status";report=null;a.go(ControllerNavigation.Route.REPORT)}
  click(v,R.id.native_settings_staff){a.go(ControllerNavigation.Route.STAFF)}
  click(v,R.id.native_settings_backup){a.go(ControllerNavigation.Route.BACKUP)}
  click(v,R.id.native_settings_logout,a::logout)
 }
 fun showSite(){
  val v=a.layout(R.layout.native_screen_site);val s=a.data()?.optJSONObject("settings")
  text(v,R.id.native_site_connection,"SalesSathi Market · Verified owner\nhttps://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/\nআলাদা Market database, original shop নয়।")
  text(v,R.id.native_site_hero,value(s,"hero_title"));text(v,R.id.native_site_subtitle,value(s,"hero_subtitle"));text(v,R.id.native_site_announcement,value(s,"announcement"))
  val maintenance=v.findViewById<CheckBox>(R.id.native_site_maintenance);maintenance.isChecked=s?.optBoolean("maintenance")==true
  click(v,R.id.native_site_back,a::back);click(v,R.id.native_site_audit){a.go(ControllerNavigation.Route.STAFF)}
  click(v,R.id.native_site_save){
   try{
    val hero=text(v,R.id.native_site_hero);val subtitle=text(v,R.id.native_site_subtitle);val announce=text(v,R.id.native_site_announcement)
    if(hero.isEmpty()||subtitle.isEmpty()||announce.isEmpty())throw IllegalArgumentException()
    val data=ControllerApi.obj("hero_title",hero,"hero_subtitle",subtitle,"announcement",announce,"maintenance",maintenance.isChecked)
    a.confirm("Website settings","Storefront banner ও checkout setting পরিবর্তন করবেন?"){val key=keys.get(data.toString());a.change({a.api.action("site_update",data,key);keys.clear();true},ControllerNavigation.Route.SETTINGS)}
   }catch(_:Exception){a.notice("সব ঘর পূরণ করুন।")}
  }
 }
 fun showInstructions(){
  val v=a.layout(R.layout.native_screen_instructions);val i=a.data()?.optJSONObject("ai_instructions")
  if(i==null){a.notice("AI Instructions পাওয়া যায়নি।");v.findViewById<View>(R.id.native_instructions_save).isEnabled=false}
  for(m in 0..1){
   val profile=i?.optJSONObject(if(m==0)"owner"else "customer")
   for(f in profileKeys.indices){val spinner=v.findViewById<Spinner>(profileFields[m][f]);spinner.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,profileChoices[f]);if(profile!=null){val idx=profileChoices[f].indexOf(profile.optString(profileKeys[f]));if(idx>=0)spinner.setSelection(idx)}}
  }
  click(v,R.id.native_instructions_back,a::back)
  click(v,R.id.native_instructions_save){
   if(i==null)return@click
   try{
    val profiles=Array(2){JSONObject()}
    for(m in 0..1)for(f in profileKeys.indices){profiles[m].put(profileKeys[f],v.findViewById<Spinner>(profileFields[m][f]).selectedItem.toString())}
    val args=ControllerApi.obj("p_revision",i.getInt("revision"),"p_owner",profiles[0],"p_customer",profiles[1])
    a.confirm("AI Instructions","Owner ও Customer AI-এর কথা বলার ধরন সেভ করবেন?"){a.change({a.api.saveInstructions(args);true},ControllerNavigation.Route.SETTINGS)}
   }catch(_:Exception){a.notice("Instructions পুনরায় রিফ্রেশ করুন।")}
  }
 }
 fun days(title:String,rpc:String){AlertDialog.Builder(a).setTitle(title).setItems(arrayOf("7 দিন","30 দিন")){_,i->try{report(title,rpc,ControllerApi.obj("p_days",if(i==0)7 else 30))}catch(_:Exception){}}.show()}
 fun report(title:String,rpc:String,args:JSONObject){a.request({a.api.read(rpc,args)},{value->reportTitle=title;report=value;a.go(ControllerNavigation.Route.REPORT)})}
 fun showReport(){
  val v=a.layout(R.layout.native_screen_report);text(v,R.id.native_report_title,reportTitle);val list=list(v,R.id.native_report_rows);click(v,R.id.native_report_back,a::back)
  val o=report as? JSONObject
  when{
   reportTitle=="Channel status"->{
    line(list,"Website: verified Market connection",true);line(list,"SalesSathi Market-এর catalog, order ও Inbox source; Controller original shop automation আলাদা।",false)
    line(list,"MarketPro (নতুন multi-vendor): আলাদা local QA project, এই Controller-এ সংযুক্ত নয়।",false)
    line(list,"Facebook/Messenger: pilot approval ও real incoming message test বাকি। Instagram/WhatsApp: production connection নেই।",false)
    line(list,"Payment: sample COD/online preview, বাস্তব charge নয়। Courier: REDX sandbox token ও real integration বাকি।",false)
    line(list,"Native Human Call: foreground test; cross-network audio ও route handset যাচাই বাকি। Native AI demo disabled, web Gemini model আলাদাভাবে চলে।",false)
    line(list,"Bulk ৫৫০ batch rows ও server total cap; recovery ২০০০ products / ৮ MiB সীমা। Current store count আলাদা যাচাই প্রয়োজন। n8n ব্যবহার করা হয়নি।",false)
   }
   reportTitle=="Finance summary"&&o!=null->{
    line(list,o.optString("from")+" → "+o.optString("to")+" · Sample records",false)
    for(k in arrayOf("net_sales","delivery_fees","known_cogs","expenses","net_result","refunds_recorded","pending_refunds")){val b=card(list);line(b,k.replace('_',' '),true);line(b,if(o.isNull(k))"অজানা (data অসম্পূর্ণ)"else money(o.optDouble(k,0.0)),false)}
    line(list,"Missing cost lines: "+o.optInt("missing_cost_lines")+" · Undated payment: "+o.optInt("undated_paid"),false)
   }
   reportTitle=="AI usage"&&o!=null->{
    line(list,o.optString("from")+" → "+o.optString("to"),false);line(list,"Requests ও provider calls; অবশিষ্ট Neurons বা billing নয়। টেলিমেট্রি best-effort।",false)
    o.optJSONObject("utc_today")?.let{line(list,"UTC quota day "+it.optString("day")+" · requests "+it.optLong("requests")+" · provider "+it.optLong("provider_calls"),false)}
    line(list,"First recorded "+o.optString("first_recorded_at","Unknown")+" · Last "+o.optString("last_recorded_at","Unknown"),false)
    val rows=o.optJSONArray("rows");if(rows!=null)for(i in 0 until rows.length()){val r=rows.optJSONObject(i)?:continue;val b=card(list);line(b,r.optString("day")+" · "+r.optString("mode"),true);line(b,"Requests "+r.optLong("requests")+" · Provider calls "+r.optLong("provider_calls")+" · failed "+r.optLong("failed")+" · drafts "+r.optLong("drafts"),false);val n=r.optLong("requests");line(b,if(n>0)"Recorded average "+(r.optLong("total_elapsed_ms")/n)+" ms · no model "+r.optLong("without_model")else "No recorded requests",false)}
   }
   reportTitle=="Notifications"&&o!=null->{
    for(k in arrayOf("orders","messages","low_stock")){val rows=o.optJSONArray(k);line(list,k.replace('_',' ')+" · "+(rows?.length()?:0),true);if(rows!=null)for(i in 0 until minOf(rows.length(),50)){val r=rows.optJSONObject(i)?:continue;line(list,"#"+r.optString("id")+" · "+when(k){"low_stock"->"stock "+r.optInt("stock");"messages"->if(r.optBoolean("seen"))"Read"else "Unread";else->r.optString("status")},false)}}
   }
   reportTitle=="Coupons"&&report is JSONArray->{
    val rows=report as JSONArray;for(i in 0 until rows.length()){val r=rows.optJSONObject(i)?:continue;val b=card(list);line(b,r.optString("code"),true);line(b,(if(r.optBoolean("active"))"Active"else "Inactive")+" · "+r.optString("kind")+" "+r.optString("value"),false)}
   }
  }
  if(list.childCount==0)line(list,"কোনো তথ্য নেই।",false)
 }
}
