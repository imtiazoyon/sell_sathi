package com.salessathi.frontend.nativeapp.ui

import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.*
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.view.View
import android.view.WindowManager
import android.widget.*
import android.text.InputType
import org.json.*
import java.io.*
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.dp
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.button

/** Owner-only staff and encrypted operational backup screen; no server restore. */
class SecurityScreen(@JvmField val a:NativeControllerActivity){
 private var staff:JSONObject?=null;private var pending:ByteArray?=null;private var scope:String?=null;private var staffView:View?=null
 fun reset(){staff=null;staffView=null;cancelFile()}
 fun cancelFile(){pending?.fill(0);pending=null;scope=null}
 fun staff(){
  val v=a.layout(R.layout.native_screen_staff);staffView=v
  click(v,R.id.native_staff_refresh){load(v)};click(v,R.id.native_staff_back,a::back);click(v,R.id.native_staff_add){edit(v,null)}
  paint(v);load(v)
 }
 fun load(v:View){
  if(a.isBusy())return
  a.request({a.api.read("controller_staff_owner_list",JSONObject()) as JSONObject},{r->if(a.route()!=ControllerNavigation.Route.STAFF||v!==staffView)return@request;staff=r;paint(v)})
 }
 fun paint(v:View){
  val box=list(v,R.id.native_staff_members);val events=list(v,R.id.native_staff_events)
  box.removeAllViews();events.removeAllViews();v.findViewById<View>(R.id.native_staff_add).isEnabled=staff!=null
  val snapshot=staff?:run{line(box,"যাচাইকৃত staff তথ্য এখনও পাওয়া যায়নি।",false);return}
  val members=snapshot.optJSONArray("members")
  if(members!=null)for(i in 0 until minOf(members.length(),100)){
   val m=members.optJSONObject(i)?:continue;val c=card(box);line(c,m.optString("email"),true)
   line(c,(if(m.optBoolean("active"))"Active"else "Revoked")+" · "+(if(m.optBoolean("inventory_read"))"Inventory "else "")+(if(m.optBoolean("orders_read"))"Order status"else "")+(if(m.optBoolean("account_eligible"))" · Verified"else " · Not eligible"),false)
   if(m.optBoolean("account_eligible"))button(c,"Read-only permission বদলান"){edit(v,m)}
   if(m.optBoolean("active"))button(c,"Permission revoke"){a.confirm("Staff access revoke",m.optString("email")+"-এর read-only access বন্ধ হবে।"){
    a.request({a.api.staffRevoke(m.getString("user_id"),m.getLong("revision"))},{staff=null;paint(v);load(v)})
   }}
  }
  if(box.childCount==0)line(box,"কোনো staff member নেই।",false)
  for(key in listOf("staff_events","commerce_actions")){
   val rows=snapshot.optJSONArray(key);line(events,if(key=="staff_events")"Staff permission audit"else "Website activity audit",true)
   if(rows==null)continue
   for(i in 0 until minOf(100,rows.length())){val e=rows.optJSONObject(i)?:continue;line(events,e.optString("kind")+" · "+e.optString("created_at")+" · "+e.optString("actor")+if(key=="staff_events")" → "+e.optString("target")else "",false)}
  }
 }
 fun edit(v:View,prior:JSONObject?){
  if(a.isBusy()||staff==null)return
  val rows=LinearLayout(a).apply{orientation=LinearLayout.VERTICAL;setPadding(dp(a,20),dp(a,4),dp(a,20),dp(a,8))}
  val email=EditText(a).apply{inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS;hint="Existing verified email";isSaveEnabled=false;if(prior!=null){setText(prior.optString("email"));isEnabled=false}}
  rows.addView(email)
  val inventory=CheckBox(a).apply{text="Inventory read-only";isChecked=prior?.optBoolean("inventory_read")==true};rows.addView(inventory)
  val orders=CheckBox(a).apply{text="Order status read-only (customer PII নয়)";isChecked=prior?.optBoolean("orders_read")==true};rows.addView(orders)
  val d=AlertDialog.Builder(a).setTitle("Staff permission").setView(rows).setNegativeButton("বাতিল",null).setPositiveButton("Review",null).create()
  d.show();d.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
  d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
   try{
    val e=email.text.toString();val inv=inventory.isChecked;val ord=orders.isChecked;val user=prior?.getString("user_id");val revision=prior?.getLong("revision")
    val args=StaffPolicy.grant(e,inv,ord,user,revision);d.dismiss()
    a.confirm("Staff access নিশ্চিত করুন",args.getString("p_email")+" · "+(if(inv)"Inventory "else "")+(if(ord)"Order status"else "")+" read-only। কোনো invitation বা admin access নয়।"){
     a.request({a.api.staffSave(e,inv,ord,user,revision)},{staff=null;paint(v);load(v)})
    }
   }catch(e:Exception){a.notice(e.message)}
  }
 }
 fun interface PassAction{fun accept(pass:CharArray)}
 private fun passDialog(confirm:Boolean,action:PassAction){
  val box=LinearLayout(a).apply{orientation=LinearLayout.VERTICAL;setPadding(dp(a,20),0,dp(a,20),0)}
  val one=EditText(a);val two=EditText(a)
  for(t in listOf(one,two)){t.inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD;t.isSaveEnabled=false;t.minHeight=dp(a,48)}
  one.hint="Backup passphrase (১২–১২৮ অক্ষর)";box.addView(one);if(confirm){two.hint="একই passphrase আবার";box.addView(two)}
  val d=AlertDialog.Builder(a).setTitle(if(confirm)"Encrypt recovery file"else "Verify recovery file").setMessage("Password server-এ যায় না; হারালে backup খোলা যাবে না।").setView(box).setNegativeButton("বাতিল",null).setPositiveButton("Continue",null).create()
  d.show();d.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
  d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{
   val p=one.text.toString()
   if(p.length !in 12..128||(confirm&&!p.contentEquals(two.text))){one.error="১২–১২৮ অক্ষর ও matching passphrase দিন";return@setOnClickListener}
   val chars=p.toCharArray();one.setText("");two.setText("");d.dismiss();action.accept(chars)
  }
 }
 fun backup(){
  val v=a.layout(R.layout.native_screen_backup)
  click(v,R.id.native_backup_back){cancelFile();a.back()}
  click(v,R.id.native_backup_export){
   if(a.isBusy())return@click
   passDialog(true){pass->
    cancelFile();val selected=a.api.callScope()
    a.request({try{a.api.recoveryBackup(pass)}finally{pass.fill('\u0000')}},{bytes->
     if(a.route()!=ControllerNavigation.Route.BACKUP||selected!=a.api.callScope()){bytes.fill(0);return@request}
     pending=bytes;scope=selected
     try{val intent=Intent(Intent.ACTION_CREATE_DOCUMENT).apply{type="application/json";addCategory(Intent.CATEGORY_OPENABLE);putExtra(Intent.EXTRA_TITLE,"salessathi-market-recovery.encrypted.json")};a.startActivityForResult(intent,721)}
     catch(_:Exception){cancelFile();a.notice("File destination unavailable")}
    })
   }
  }
  click(v,R.id.native_backup_verify){
   if(a.isBusy())return@click
   try{val intent=Intent(Intent.ACTION_OPEN_DOCUMENT).apply{type="*/*";addCategory(Intent.CATEGORY_OPENABLE)};a.startActivityForResult(intent,722)}
   catch(_:Exception){a.notice("File picker unavailable")}
  }
 }
 fun saveBackup(uri:Uri){
  val bytes=pending
  if(bytes==null||scope!=a.api.callScope()){cancelFile();a.notice("Backup scope changed. আবার export করুন।");return}
  pending=null;scope=null
  a.request({try{a.contentResolver.openOutputStream(uri,"wt")?.use{it.write(bytes)}?:throw IOException("File destination unavailable");true}finally{bytes.fill(0)}},{a.notice("Encrypted recovery file সেভ হয়েছে।")})
 }
 fun verifyBackup(uri:Uri){
  passDialog(false){pass->
   a.request({
    val buf=ByteArray(8192)
    try{
     val input=a.contentResolver.openInputStream(uri)?:throw IOException("File unavailable")
     input.use{stream->ByteArrayOutputStream().use{out->
      while(true){val n=stream.read(buf);if(n==-1)break;if(out.size()+n>RecoveryBackup.MAX_FILE)throw IOException("Backup file too large");out.write(buf,0,n)}
      val f=out.toByteArray();try{RecoveryBackup.verify(f,pass)}finally{f.fill(0)}
     }}
    }finally{buf.fill(0);pass.fill('\u0000')}
   },{r->
    if(a.route()!=ControllerNavigation.Route.BACKUP)return@request
    AlertDialog.Builder(a).setTitle("Recovery integrity verified").setMessage("Products "+r.optLong("products")+" · Orders "+r.optLong("orders")+" · Items "+r.optLong("items")+"\nExported "+r.optString("exportedAt")+"\nকোনো server restore বা data change হয়নি।").setPositiveButton("বন্ধ",null).show()
   })
  }
 }
}
