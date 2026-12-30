package com.salessathi.frontend.nativeapp.ui
import android.view.View
import android.widget.EditText
import android.content.Intent
import android.net.Uri
import com.salessathi.frontend.R
import org.json.JSONArray
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.button
import com.salessathi.frontend.nativeapp.ui.NativeViews.passwordEye
class LoginScreen(@JvmField val a:NativeControllerActivity){
 fun show(){
  val v=a.layout(R.layout.native_screen_login);passwordEye(v,R.id.native_password,R.id.native_password_eye)
  v.findViewById<View>(R.id.native_restore).visibility=if(a.hasSavedSession())View.VISIBLE else View.GONE
  click(v,R.id.native_restore,a::restoreSession)
  click(v,R.id.native_login){
   val e=text(v,R.id.native_email);val input=v.findViewById<EditText>(R.id.native_password);val p=input.text.toString()
   if(!android.util.Patterns.EMAIL_ADDRESS.matcher(e).matches()||p.isEmpty()){a.notice("ইমেইল ও পাসওয়ার্ড দিন।");return@click}
   input.setText("");a.login(e,p)
  }
  click(v,R.id.native_recover){
   try{a.startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("https://sell-sathi.imtiazahmedoyon.workers.dev/")))}catch(e:Exception){a.notice("ব্রাউজার পাওয়া যায়নি।")}
  }
 }
 fun shops(rows:JSONArray){
  val v=a.layout(R.layout.native_screen_shops);val box=list(v,R.id.native_shop_list)
  if(rows.length()==0)line(box,"Owner shop পাওয়া যায়নি। আবার লগইন করুন অথবা অনুমতি যাচাই করুন।",false)
  for(i in 0 until rows.length()){val s=rows.optJSONObject(i)?:continue;button(box,s.optString("name")){a.selectShop(s.optLong("id"))}}
  click(v,R.id.native_shop_back,a::signInAgain)
 }
 fun connect(){
  val v=a.layout(R.layout.native_screen_connect);passwordEye(v,R.id.native_market_password,R.id.native_market_password_eye);text(v,R.id.native_connect_owner,a.api.email())
  click(v,R.id.native_connect){val p=v.findViewById<EditText>(R.id.native_market_password);val pass=p.text.toString();if(pass.isEmpty()){a.notice("Market password দিন।");return@click};p.setText("");a.connect(pass)}
  v.findViewById<View>(R.id.native_connect_retry).visibility=if(a.hasSavedSession())View.VISIBLE else View.GONE
  click(v,R.id.native_connect_retry,a::restoreSession);click(v,R.id.native_connect_back,a::back)
 }
}
