package com.salessathi.frontend.nativeapp.ui

import android.view.View
import android.widget.*
import java.time.LocalDate
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.*
import org.json.*
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.button
import com.salessathi.frontend.nativeapp.ui.NativeViews.value
import com.salessathi.frontend.nativeapp.ui.NativeViews.watch
import com.salessathi.frontend.nativeapp.ui.NativeViews.normalized

/** Sample COD coupon admin. No direct payments or customer actions. */
class CouponScreen(@JvmField val a:NativeControllerActivity){
 private var coupons=JSONArray()
 private var edit:JSONObject?=null
 private val keys=RequestKey()
 fun reset(){coupons=JSONArray();edit=null;keys.clear()}
 fun show(){
  val v=a.layout(R.layout.native_screen_coupons)
  click(v,R.id.native_coupon_back,a::back);click(v,R.id.native_coupon_refresh){load(v)}
  click(v,R.id.native_coupon_new){edit=null;keys.clear();a.go(ControllerNavigation.Route.COUPON_EDIT)}
  paint(v);load(v)
 }
 private fun load(v:View){
  if(!a.isBusy())a.request({a.api.read("account_coupons",JSONObject()) as JSONArray},{rows->
   if(a.route()!=ControllerNavigation.Route.COUPONS)return@request;coupons=rows;paint(v)
  })
 }
 private fun paint(v:View){
  val list=list(v,R.id.native_coupon_rows);list.removeAllViews()
  for(i in 0 until coupons.length()){
   val c=coupons.optJSONObject(i)?:continue
   val b=card(list);line(b,c.optString("code")+" · "+if(c.optBoolean("active"))"Enabled"else "Disabled",true)
   line(b,c.optString("kind")+" "+c.optString("value")+" · min ৳"+c.optString("min_subtotal")+if(c.isNull("max_discount"))""else " · cap ৳"+c.optString("max_discount"),false)
   line(b,c.optString("starts_on")+" → "+c.optString("ends_on")+" · "+c.optInt("uses")+"/"+c.optInt("max_uses")+" uses · প্রতি buyer "+c.optInt("per_buyer_limit"),false)
   button(b,"সম্পাদনা"){edit=c;keys.clear();a.go(ControllerNavigation.Route.COUPON_EDIT)}
   button(b,if(c.optBoolean("active"))"Disable coupon"else "Enable coupon"){try{save(CouponPolicy.toggle(c),false,v)}catch(_:Exception){a.notice("Coupon নতুন করে রিফ্রেশ করুন।")}}
  }
  if(list.childCount==0)line(list,"কোনো coupon নেই।",false)
 }
 fun showEditor(){
  val v=a.layout(R.layout.native_screen_coupon_edit);val c=edit;val fresh=c==null;val today=LocalDate.now(NativeAnalytics.DHAKA)
  text(v,R.id.native_coupon_code,if(fresh)""else value(c,"code"));v.findViewById<EditText>(R.id.native_coupon_code).isEnabled=fresh
  val kind=v.findViewById<Spinner>(R.id.native_coupon_kind)
  kind.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,arrayOf("Fixed BDT","Percent"))
  kind.setSelection(if(c?.optString("kind")=="percent")1 else 0)
  text(v,R.id.native_coupon_value,if(fresh)""else value(c,"value"));text(v,R.id.native_coupon_min,if(fresh)"0"else value(c,"min_subtotal"))
  text(v,R.id.native_coupon_max,if(fresh)""else value(c,"max_discount"));text(v,R.id.native_coupon_start,if(fresh)today.toString()else value(c,"starts_on"))
  text(v,R.id.native_coupon_end,if(fresh)today.plusDays(30).toString()else value(c,"ends_on"));text(v,R.id.native_coupon_uses,if(fresh)"10"else value(c,"max_uses"))
  text(v,R.id.native_coupon_per_buyer,if(fresh)"1"else value(c,"per_buyer_limit"))
  val active=v.findViewById<CheckBox>(R.id.native_coupon_active);active.isChecked=c?.optBoolean("active")==true
  click(v,R.id.native_coupon_edit_back,a::back)
  click(v,R.id.native_coupon_save){
   try{
    val row=CouponPolicy.build(text(v,R.id.native_coupon_code),if(kind.selectedItemPosition==0)"fixed"else "percent",text(v,R.id.native_coupon_value),text(v,R.id.native_coupon_min),text(v,R.id.native_coupon_max),text(v,R.id.native_coupon_start),text(v,R.id.native_coupon_end),text(v,R.id.native_coupon_uses),text(v,R.id.native_coupon_per_buyer),active.isChecked,c?.getLong("revision")?:0L)
    save(row,true,v)
   }catch(error:Exception){a.notice(if(error is java.io.IOException)error.message else "Coupon-এর ঘরগুলো যাচাই করুন।")}
  }
 }
 private fun save(data:JSONObject,editor:Boolean,v:View){
  val summary=data.optString("code")+" · "+data.optString("kind")+" "+data.optString("value")+" · min ৳"+data.optString("min_subtotal")+" · cap "+(if(data.isNull("max_discount"))"none"else data.optString("max_discount"))+"\n"+data.optString("starts_on")+" → "+data.optString("ends_on")+" · max "+data.optInt("max_uses")+", per buyer "+data.optInt("per_buyer_limit")+" · "+if(data.optBoolean("active"))"Enabled"else "Disabled"
  a.confirm("Sample COD coupon পরিবর্তন",summary){
   val key=keys.get(data.toString());a.request({a.api.saveCoupon(data,key)},{receipt->
    keys.clear();edit=null
    if(editor){a.markFormClean();a.go(ControllerNavigation.Route.COUPONS)}else load(v)
    a.notice("Coupon সেভ হয়েছে: "+receipt.optString("code"))
   })
  }
 }
}
