package com.salessathi.frontend.nativeapp.ui

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.*
import android.view.*
import android.widget.*
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.*
import com.salessathi.frontend.nativeapp.ui.ControllerNavigation.Route
import java.security.MessageDigest
import java.nio.charset.StandardCharsets
import java.util.concurrent.*
import java.io.IOException
import org.json.*

/** Native Controller activity: serial UI, recovery, owner scope and explicit approvals. */
class NativeControllerActivity:Activity(){
 private val navigation=ControllerNavigation()
 @JvmField val api=ControllerApi(HttpsTransport(),System::currentTimeMillis)
 private lateinit var vault:SessionVault
 private val io=Executors.newSingleThreadExecutor()
 private val handler=Handler(Looper.getMainLooper())
 private lateinit var slot:FrameLayout
 private var route=Route.LOGIN
 private var busy=false;private var keepVaultOnFailure=false
 @Volatile private var foreground=false
 private var formBaseline:ByteArray?=null
 private var formSaved=false
 private val navIds=intArrayOf(R.id.native_nav_home,R.id.native_nav_inbox,R.id.native_nav_agent,R.id.native_nav_orders,R.id.native_nav_settings)
 private val navRoutes=arrayOf(Route.HOME,Route.INBOX,Route.AGENT,Route.ORDERS,Route.SETTINGS)
 @Volatile private var data:JSONObject?=null
 private var shops=JSONArray()
 @JvmField val home=HomeScreen(this)
 @JvmField val agent=AgentScreen(this)
 @JvmField val inbox=InboxScreen(this)
 @JvmField val products=ProductsScreen(this)
 @JvmField val orders=OrdersScreen(this)
 @JvmField val settings=SettingsScreen(this)
 @JvmField val notifications=NotificationScreen(this)
 @JvmField val automation=AutomationScreen(this)
 @JvmField val bulk=BulkScreen(this)
 @JvmField val coupons=CouponScreen(this)
 @JvmField val finance=FinanceScreen(this)
 @JvmField val restock=RestockScreen(this)
 @JvmField val calls=NativeControllerCalls(this)
 @JvmField val security=SecurityScreen(this)
 private val poll=object:Runnable{
  override fun run(){if(foreground&&!busy&&!calls.active()&&route==Route.CHAT&&inbox.thread!=null&&!inbox.composing())inbox.refreshChat(false);if(foreground)handler.postDelayed(this,12000)}
 }
 fun interface Done<T>{@Throws(Exception::class) fun accept(value:T)}
 override fun onCreate(state:Bundle?){
  super.onCreate(state);window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);setContentView(R.layout.activity_native_controller);slot=findViewById(R.id.native_slot);vault=SessionVault(this)
  findViewById<View>(R.id.native_header_notifications).setOnClickListener {
   if(data!=null && !busy && route!=Route.NOTIFICATIONS) go(Route.NOTIFICATIONS)
  }
  for(i in navIds.indices){val r=navRoutes[i];findViewById<View>(navIds[i]).setOnClickListener{navigate(r,true)}}
  go(Route.LOGIN);if(vault.hasSaved())restoreSession()
 }
 fun hasSavedSession()=::vault.isInitialized&&vault.hasSaved()
 fun restoreSession(){
  keepVaultOnFailure=true
  request({
   val saved=try{vault.load()}catch(_:Exception){throw IOException("সংরক্ষিত সেশন পড়া যায়নি। আবার চেষ্টা করুন অথবা নতুন লগইন করুন।")}
   if(saved==null){api.clear();null}else api.recover(saved)
  },::applyRecovery)
 }
 private fun applyRecovery(recovery:ControllerApi.Recovery?){
  if(recovery==null){data=null;render(Route.LOGIN);return}
  shops=recovery.shops
  when(recovery.stage){
   ControllerApi.RecoveryStage.READY->{data=recovery.snapshot;render(ControllerNavigation.safeRememberedRoot(getPreferences(MODE_PRIVATE).getString("root_tab","HOME")))}
   ControllerApi.RecoveryStage.CONNECT->{data=null;render(Route.CONNECT)}
   ControllerApi.RecoveryStage.SHOPS->{data=null;render(Route.SHOPS)}
   else->{data=null;render(Route.LOGIN)}
  }
 }
 private fun clearPrivateUi(){calls.localFinish(false);security.reset();data=null;inbox.reset();agent.reset();products.reset();settings.reset();notifications.reset();automation.reset();bulk.reset();coupons.reset();finance.reset();restock.reset();orders.reset();rememberHome()}
 private fun recoverAfterInvalidation(){
  clearPrivateUi();shops=api.ownerChoices()
  when(api.recoveryStage()){ControllerApi.RecoveryStage.CONNECT->render(Route.CONNECT);ControllerApi.RecoveryStage.SHOPS->render(Route.SHOPS);else->render(Route.LOGIN)}
 }
 override fun onResume(){super.onResume();foreground=true;calls.resume();if(data!=null&&!busy&&route==Route.HOME)refresh();handler.removeCallbacks(poll);handler.postDelayed(poll,12000)}
 override fun onPause(){foreground=false;calls.pause();handler.removeCallbacks(poll);NativeViews.maskPassword(this,R.id.native_password,R.id.native_password_eye);NativeViews.maskPassword(this,R.id.native_market_password,R.id.native_market_password_eye);super.onPause()}
 override fun onDestroy(){calls.destroy();handler.removeCallbacksAndMessages(null);io.shutdown();super.onDestroy()}
 fun isForeground()=foreground
 fun callIo(work:Runnable){io.execute{try{work.run()}finally{try{if(::vault.isInitialized)vault.save(api.exportSession())}catch(_:Exception){}}}}
 fun handleCallRevocation(){if(api.invalidated()||(data!=null&&!api.connected()))recoverAfterInvalidation()}
 override fun onRequestPermissionsResult(request:Int,permissions:Array<out String>,results:IntArray){super.onRequestPermissionsResult(request,permissions,results);calls.permissionResult(request,results)}
 fun route()=route
 fun data():JSONObject?=data
 fun acceptSnapshot(next:JSONObject?){data=next}
 fun array(name:String):JSONArray=data?.optJSONArray(name)?:JSONArray()
 fun isBusy()=busy
 private fun setBusy(value:Boolean){busy=value;findViewById<View>(R.id.native_busy).visibility=if(value)View.VISIBLE else View.GONE;updateNavigation()}
 fun notice(text:String?){val n=findViewById<TextView>(R.id.native_notice);n.text=text;n.visibility=if(text.isNullOrEmpty())View.GONE else View.VISIBLE}
 fun <T> request(work:Callable<T>,complete:Done<T>)=request(work,complete,false)
 fun <T> request(work:Callable<T>,complete:Done<T>,quiet:Boolean){
  if(busy||isFinishing||isDestroyed){keepVaultOnFailure=false;return}
  val preserving=keepVaultOnFailure;keepVaultOnFailure=false;setBusy(true);if(!quiet)notice("অপেক্ষা করুন…")
  io.execute{
   var value:T?=null;var error:Exception?=null
   try{value=work.call()}catch(e:Exception){error=e}
   var saved=true
   try{if(!preserving||error==null||api.hasMainCredentials()||api.invalidated())vault.save(api.exportSession())}catch(_:Exception){saved=false}
   val result=value;val failure=error;val persisted=saved
   runOnUiThread{
    if(isFinishing||isDestroyed)return@runOnUiThread
    setBusy(false)
    if(failure!=null){
     if(api.invalidated()||(data!=null&&!api.connected()))recoverAfterInvalidation()else if(route==Route.LOGIN&&preserving)go(Route.LOGIN)
     notice(if(failure is IOException&&failure.message!=null)failure.message else "অনুরোধ সম্পন্ন হয়নি। আবার চেষ্টা করুন।");return@runOnUiThread
    }
    try{
     if(!quiet)notice("")
     @Suppress("UNCHECKED_CAST")
     complete.accept(result as T)
     if(!persisted)notice("এই সেশন নিরাপদে সংরক্ষণ হয়নি; অ্যাপ বন্ধ করলে আবার লগইন করুন।")
    }catch(_:Exception){notice("ডেটা দেখাতে সমস্যা হয়েছে।")}
   }
  }
 }
 fun layout(layout:Int):View {
  slot.removeAllViews()
  val chat = layout == R.layout.native_screen_chat
  val scroll = findViewById<ScrollView>(R.id.native_scroll)
  val chatSlot = findViewById<FrameLayout>(R.id.chat_slot)
  scroll.visibility = if (chat) View.GONE else View.VISIBLE
  chatSlot.visibility = if (chat) View.VISIBLE else View.GONE
  slot = if (chat) chatSlot else findViewById(R.id.native_slot)
  val view = layoutInflater.inflate(layout,slot,false)
  slot.addView(view)
  scroll.scrollTo(0,0)
  return view
 }
 fun rememberHome(){getPreferences(MODE_PRIVATE).edit().remove("root_tab").apply()}
 private fun updateNavigation(){
  findViewById<View>(R.id.native_header_notifications).apply {
   visibility=if(data!=null) View.VISIBLE else View.GONE
   isEnabled=!busy
  }
  val active=navigation.activeRoot();findViewById<View>(R.id.native_nav).visibility=if(data!=null)View.VISIBLE else View.GONE;for(i in navIds.indices)NativeDesign.nav(findViewById<Button>(navIds[i]),data!=null&&navRoutes[i]==active,!busy&&data!=null)}
 private fun formDigest():ByteArray=try{val d=MessageDigest.getInstance("SHA-256");captureForm(slot,d);d.digest()}catch(_:Exception){byteArrayOf()}
 private fun captureForm(v:View,digest:MessageDigest){
  if(v is EditText){digest.update(1.toByte());digest.update(v.text.toString().toByteArray(StandardCharsets.UTF_8));digest.update(0.toByte())}
  if(v is Spinner){digest.update(2.toByte());digest.update(v.selectedItemPosition.toString().toByteArray(StandardCharsets.UTF_8));digest.update(0.toByte())}
  if(v is CheckBox){digest.update(3.toByte());digest.update(if(v.isChecked)1.toByte() else 0.toByte())}
  if(v is ViewGroup)for(i in 0 until v.childCount)captureForm(v.getChildAt(i),digest)
 }
 fun markFormClean(){formBaseline=formDigest();formSaved=false}
 fun hasUnsavedForm()=dirty()
 private fun dirty():Boolean{if(route==Route.BULK)return bulk.hasDraft();return !formSaved&&ControllerNavigation.isEditor(route)&&formBaseline!=null&&(!formBaseline.contentEquals(formDigest())||(route==Route.PRODUCT_EDIT&&products.hasPendingPhoto())||(route==Route.CHAT&&inbox.composing()))}
 private fun discardForm(){if(route==Route.BULK)bulk.reset();if(route==Route.CHAT)inbox.discardDraft();if(route==Route.PRODUCT_EDIT)products.discardPhoto()}
 private fun navigate(next:Route,fromTab:Boolean){
  if(busy){notice("অনুরোধ শেষ হওয়া পর্যন্ত অপেক্ষা করুন।");return}
  if(next==route&&fromTab)return
  val open=Runnable{if(route==Route.BULK&&next!=route)bulk.reset();render(next);if(fromTab&&(route==Route.HOME||route==Route.ORDERS)&&!busy)refresh()}
  if(next!=route&&dirty())AlertDialog.Builder(this).setTitle("অসম্পূর্ণ পরিবর্তন").setMessage(if(route==Route.BULK&&bulk.hasSubmittedDraft())"আগের batch-এর ফল নিশ্চিত নাও হতে পারে। একই preview পুনরায় যাচাই করুন, অথবা fresh catalog দেখে তারপর নতুন batch করুন। এখন বের হবেন?"else "সংরক্ষণ না করে এই পেজ থেকে বের হবেন?").setNegativeButton("এখানেই থাকুন",null).setPositiveButton("বাতিল করে যান"){_,_->discardForm();open.run()}.show()
  else open.run()
 }
 fun go(next:Route){navigate(next,false)}
 private fun render(next:Route){
  if(busy)return;route=navigation.open(next,data!=null)
  if(data!=null&&ControllerNavigation.isRoot(route))getPreferences(MODE_PRIVATE).edit().putString("root_tab",route.name).apply()
  formBaseline=null;formSaved=false;updateNavigation()
  notice("")
  when(route){
   Route.LOGIN->LoginScreen(this).show();Route.SHOPS->LoginScreen(this).shops(shops);Route.CONNECT->LoginScreen(this).connect()
   Route.HOME->home.show();Route.PRODUCTS->products.show();Route.ORDERS->orders.show();Route.INBOX->inbox.show();Route.CHAT->inbox.showChat()
   Route.AGENT->agent.show();Route.SETTINGS->settings.show();Route.SITE->settings.showSite();Route.REPORT->settings.showReport();Route.PRODUCT_EDIT->products.showEditor();Route.VARIANT->products.showVariant()
   Route.INSTRUCTIONS->settings.showInstructions();Route.NOTIFICATIONS->notifications.show();Route.AUTOMATION->automation.show();Route.BULK->bulk.show();Route.COUPONS->coupons.show();Route.COUPON_EDIT->coupons.showEditor()
   Route.FINANCE->finance.show();Route.COST_EDIT->finance.editCost();Route.EXPENSE_EDIT->finance.editExpense();Route.RESTOCK->restock.show();Route.STAFF->security.staff();Route.BACKUP->security.backup()
  };if(ControllerNavigation.isEditor(route))formBaseline=formDigest()
 }
 fun login(email:String,password:String){if(busy)return;rememberHome();keepVaultOnFailure=hasSavedSession();request({api.login(email,password)},{rows->shops=rows;if(rows.length()==1)selectShop(rows.getJSONObject(0).getLong("id"))else go(Route.SHOPS)})}
 fun selectShop(id:Long){request({api.selectShop(id);true},{go(Route.CONNECT)})}
 fun connect(password:String){request({api.connectMarket(password)},{snapshot->clearPrivateUi();data=snapshot;render(Route.HOME)})}
 fun refresh(){if(ControllerNavigation.isEditor(route))return;request(api::refresh,{next->data=next;render(route)})}
 fun change(action:Callable<*>,destination:Route){
  request({action.call();true},{
   formSaved=true;render(destination)
   request({try{api.refresh()}catch(error:Exception){throw IOException("সেভ হয়েছে, নতুন তথ্য পাওয়া যায়নি। আবার রিফ্রেশ করুন।",error)}},{next->data=next;render(destination);notice("সেভ হয়েছে।")})
  })
 }
 fun confirm(title:String,description:String,run:Runnable){if(busy)return;AlertDialog.Builder(this).setTitle(title).setMessage(description).setNegativeButton("বাতিল",null).setPositiveButton("নিশ্চিত"){_,_->if(!busy)run.run()else notice("অপেক্ষা করুন এবং আবার চেষ্টা করুন।")}.show()}
 fun logout(){confirm("লগআউট","এই ডিভাইসের দুইটি সেশন বন্ধ করবেন?"){vault.clear();rememberHome();request({api.logout();true},{clearPrivateUi();shops=JSONArray();render(Route.LOGIN)})}}
 fun signInAgain(){confirm("অন্য অ্যাকাউন্ট","বর্তমান লগইন সেশন বন্ধ করে অন্য অ্যাকাউন্ট ব্যবহার করবেন?"){vault.clear();rememberHome();request({api.logout();true},{clearPrivateUi();shops=JSONArray();render(Route.LOGIN)})}}
 override fun onActivityResult(request:Int,result:Int,intent:Intent?){
  super.onActivityResult(request,result,intent);val uri=intent?.data
  if(result==RESULT_OK&&uri!=null){when(request){718->if(route==Route.PRODUCT_EDIT)products.acceptPhoto(uri);719->if(route==Route.BULK)bulk.acceptImport(uri);720->if(route==Route.BULK)bulk.acceptExport(uri);721->if(route==Route.BACKUP)security.saveBackup(uri);722->if(route==Route.BACKUP)security.verifyBackup(uri)}}
  else if(request==720)bulk.cancelExport()else if(request==721||request==722)security.cancelFile()
 }
 fun back(){
  if(busy){notice("অনুরোধ শেষ হওয়া পর্যন্ত অপেক্ষা করুন।");return}
  val previous=navigation.previous(data!=null,shops.length()>0);if(previous!=null){navigate(previous,false);return}
  AlertDialog.Builder(this).setTitle("অ্যাপ থেকে বের হবেন?").setMessage("অ্যাপ পেছনে যাবে, লগইন সেশন বন্ধ হবে না।").setNegativeButton("থাকুন",null).setPositiveButton("বের হোন"){_,_->moveTaskToBack(true)}.show()
 }
 override fun onBackPressed(){back()}
}
