package com.salessathi.frontend.nativeapp.data

import org.json.*
import java.io.IOException
import java.util.Locale
import java.util.UUID
import java.util.LinkedHashMap
import java.util.function.LongSupplier
import java.time.Instant
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.Base64

/** Existing separate, permission-checked main shop, Market and owner-agent transports. */
class ControllerApi(private val transport:Transport,private val clock:LongSupplier) {
    enum class Project { MAIN, MARKET, BRAIN }
    fun interface Transport {
        @Throws(Exception::class) fun call(project:Project,path:String,body:JSONObject?,token:String?,marketToken:String?):Any?
    }
    class HttpError(@JvmField val status:Int,@JvmField val code:String):IOException(when(status){
        429->"অনেক অনুরোধ হয়েছে, পরে চেষ্টা করুন।"
        401,403->"সেশন বা অনুমতি যাচাই করুন।"
        else->"সার্ভার অনুরোধ সম্পন্ন করেনি।"
    })
    enum class RecoveryStage { LOGIN, SHOPS, CONNECT, READY }
    class Recovery(@JvmField val stage:RecoveryStage,@JvmField val shops:JSONArray,@JvmField val snapshot:JSONObject?)
    companion object {
        @JvmStatic @Throws(JSONException::class)
        fun obj(vararg fields:Any?):JSONObject {
            val o=JSONObject()
            for(i in fields.indices step 2)o.put(fields[i] as String,fields[i+1])
            return o
        }
        private val READS=setOf("market_chat_customer_profile","market_chat_list","market_chat_history","market_chat_customer_history","market_notification_feed","controller_finance_report","controller_ai_usage_report","account_coupons","controller_staff_owner_list")
        private val ACTIONS=setOf("product_add","product_edit","product_hide","product_delete","site_update")
        private val ORDERS=setOf("confirm","cancel","pay","pack","ship","deliver","receive_return","refund_preview")
        private val invalidCodes=setOf("invalid_grant","refresh_token_not_found","refresh_token_already_used","session_not_found","bad_jwt","invalid_token")
        private fun invalidRefresh(e:HttpError)=e.status==401&&e.code.isEmpty()||e.status in setOf(400,401)&&e.code in invalidCodes
    }
    private var main:JSONObject?=null
    private var market:JSONObject?=null
    private var uid:String?=null
    private var email:String?=null
    private var marketUid:String?=null
    private var marketWorkspace:String?=null
    private var verifiedShops=JSONArray()
    private var proofUnavailable=false
    private val bulkAttempts=LinkedHashMap<String,String>()
    private var shop=0L
    private var snapshot:JSONObject?=null
    private var invalidated=false
    private var lastCallRoleProof=Long.MIN_VALUE
    private fun session(value:Any?):JSONObject{
        val o=value as JSONObject
        val a=o.getString("access_token");val r=o.getString("refresh_token")
        val expires=o.optLong("expires_at",clock.asLong/1000+o.optLong("expires_in",3600))
        if(a.isEmpty()||r.isEmpty()||expires<=0)throw IOException("Invalid session")
        return SessionRecord.tokens(obj("access_token",a,"refresh_token",r,"expires_at",expires))
    }
    private fun invalidate(p:Project){if(p==Project.MAIN)clear()else disconnectLocal();invalidated=true}
    private fun refreshToken(p:Project,s:JSONObject):JSONObject{
        try{
            val next=session(transport.call(p,"/auth/v1/token?grant_type=refresh_token",obj("refresh_token",s.getString("refresh_token")),null,null))
            if(p==Project.MAIN)main=next else market=next;return next
        }catch(e:HttpError){if(invalidRefresh(e))invalidate(p);throw e}
    }
    private fun access(p:Project):String{
        if(p==Project.BRAIN)throw IOException("No session for AI origin")
        var s=(if(p==Project.MAIN)main else market)?:throw IOException("লগইন প্রয়োজন।")
        if(s.getLong("expires_at")<=clock.asLong/1000+60)s=refreshToken(p,s)
        return s.getString("access_token")
    }
    private fun verifiedUser(p:Project):JSONObject{
        val token=access(p)
        val u=try{transport.call(p,"/auth/v1/user",null,token,null) as JSONObject}catch(first:HttpError){
            if(first.status!=401){if(first.status==403)invalidate(p);throw first}
            val latest=refreshToken(p,(if(p==Project.MAIN)main else market)?:throw first)
            try{transport.call(p,"/auth/v1/user",null,latest.getString("access_token"),null) as JSONObject}
            catch(second:HttpError){if(second.status==401||second.status==403)invalidate(p);throw second}
        }
        if(u.optString("id").isEmpty()||u.optString("email").isEmpty()||u.isNull("email_confirmed_at")||u.optString("email_confirmed_at").isEmpty()){
            invalidate(p);throw IOException("যাচাইকৃত ইমেইল প্রয়োজন।")
        }
        return u
    }
    @Throws(Exception::class) fun login(email:String,password:String):JSONArray{
        clear()
        try{
            main=session(transport.call(Project.MAIN,"/auth/v1/token?grant_type=password",obj("email",email,"password",password),null,null))
            val u=verifiedUser(Project.MAIN);uid=u.getString("id");this.email=u.getString("email").lowercase(Locale.ROOT)
            val shops=owners();if(shops.length()==0)throw IOException("Owner shop পাওয়া যায়নি।");return shops
        }catch(e:Exception){if(!hasMainCredentials())clear();throw e}
    }
    private fun owners():JSONArray{
        val list=transport.call(Project.MAIN,"/rest/v1/rpc/ss_shops",obj(),access(Project.MAIN),null) as JSONArray
        val result=JSONArray()
        for(i in 0 until list.length()){val s=list.getJSONObject(i);if(s.optString("role")=="owner"&&s.optLong("id")>0)result.put(s)}
        verifiedShops=result;return result
    }
    @Throws(Exception::class) fun selectShop(id:Long){
        if(id<=0)throw IOException("Invalid shop")
        verifyMainIdentity();val allowed=owners();var found=false
        for(i in 0 until allowed.length())if(allowed.getJSONObject(i).optLong("id")==id)found=true
        if(!found)throw IOException("Owner permission নেই।")
        disconnectLocal();shop=id;invalidated=false
    }
    private fun verifyMainIdentity(){
        val u=verifiedUser(Project.MAIN)
        if(uid!=u.getString("id")||email==null||!email.equals(u.getString("email"),ignoreCase=true)){invalidate(Project.MAIN);throw IOException("Owner identity changed.")}
    }
    private fun hasSelectedShop(rows:JSONArray):Boolean{
        for(i in 0 until rows.length())if(rows.optJSONObject(i)?.optLong("id")==shop&&shop>0)return true
        return false
    }
    private fun checkOwner(){
        verifyMainIdentity();if(hasSelectedShop(owners()))return
        disconnectLocal();shop=0;invalidated=true;throw IOException("Owner shop permission নেই। অন্য দোকান নির্বাচন করুন।")
    }
    @Throws(Exception::class) fun connectMarket(password:String):JSONObject{
        checkOwner();disconnectLocal();invalidated=false
        try{
            market=session(transport.call(Project.MARKET,"/auth/v1/token?grant_type=password",obj("email",email,"password",password),null,null))
            val u=verifiedUser(Project.MARKET)
            if(!email.equals(u.getString("email"),ignoreCase=true)){invalidate(Project.MARKET);throw IOException("Market email mismatch.")}
            marketUid=u.getString("id");return refresh()
        }catch(e:Exception){if(marketUid==null)disconnectLocal();throw e}
    }
    private fun checkMarket(){
        checkOwner();val u=verifiedUser(Project.MARKET)
        if(marketUid!=u.getString("id")||!email.equals(u.getString("email"),ignoreCase=true)){invalidate(Project.MARKET);throw IOException("Market account changed.")}
    }
    private fun marketCall(rpc:String,args:JSONObject):Any?=transport.call(Project.MARKET,"/rest/v1/rpc/"+rpc,args,access(Project.MARKET),null)
    @Throws(Exception::class) fun refresh():JSONObject{checkMarket();verifyMarketRole(true);return snapshot?:throw IOException("Market data incomplete; refresh again.")}
    private fun fetchAdminSnapshot():JSONObject{
        val next=try{marketCall("account_snapshot",obj()) as JSONObject}catch(error:HttpError){if(error.status==401||error.status==403||error.code=="42501")invalidate(Project.MARKET);throw error}
        if(next.optString("role")!="admin"||!email.equals(next.optString("email"),ignoreCase=true)){invalidate(Project.MARKET);throw IOException("Verified Market administrator প্রয়োজন।")}
        if(next.optJSONArray("products")==null||next.optJSONArray("orders")==null)throw IOException("Market data incomplete; refresh again.")
        snapshot=next;return next
    }
    private fun verifyMarketRole(loadSnapshot:Boolean){
        if(proofUnavailable){fetchAdminSnapshot();return}
        try{
            val proof=marketCall("controller_connector_identity",obj()) as JSONObject
            val w=proof.optString("workspace_id")
            var valid=proof.optString("protocol")=="salessathi-market-controller"&&proof.optInt("version")==1
            try{valid=valid&&UUID.fromString(w).toString().equals(w,ignoreCase=true)}catch(_:Exception){valid=false}
            if(!valid||marketWorkspace!=null&&!marketWorkspace.equals(w,ignoreCase=true)){invalidate(Project.MARKET);throw IOException("Market workspace mismatch বা protocol অজানা। আবার সংযোগ করুন।")}
            marketWorkspace=w.lowercase(Locale.ROOT);if(loadSnapshot||snapshot==null)fetchAdminSnapshot()
        }catch(error:HttpError){
            val missing=error.status==404&&error.code=="PGRST202"
            if(missing&&marketWorkspace==null){proofUnavailable=true;fetchAdminSnapshot();return}
            if(error.status==401||error.status==403||error.code=="42501"||error.code=="55000"||missing)invalidate(Project.MARKET)
            throw error
        }
    }
    @Throws(Exception::class) fun read(rpc:String,args:JSONObject):Any?{
        if(rpc !in READS)throw IOException("Unsupported read")
        refreshRole();val result=marketCall(rpc,args)
        if(rpc=="market_chat_list"&&result is JSONArray)for(i in 0 until result.length()){
            val row=result.optJSONObject(i);if(row==null||!row.has("unread_count")){invalidate(Project.MARKET);throw IOException("Admin Inbox permission changed.")}
        }
        return result
    }
    @Throws(Exception::class) fun staffSave(email:String,inventory:Boolean,orders:Boolean,user:String?,revision:Long?):JSONObject{
        val args=StaffPolicy.grant(email,inventory,orders,user,revision);refreshRole()
        val r=marketCall("controller_staff_save",args) as? JSONObject?:throw IOException("Staff receipt unknown")
        val rev=MarketNotices.integer(r,"revision")
        if(rev<1||revision!=null&&rev<revision||!r.optBoolean("active")&&!r.optBoolean("unchanged"))throw IOException("Staff receipt mismatch")
        return r
    }
    @Throws(Exception::class) fun staffRevoke(user:String,revision:Long):JSONObject{
        UUID.fromString(user);if(revision<1||revision>Int.MAX_VALUE)throw IOException("Invalid staff revision");refreshRole()
        val r=marketCall("controller_staff_revoke",obj("p_user",user,"p_revision",revision)) as? JSONObject?:throw IOException("Staff revoke receipt unknown")
        if(MarketNotices.integer(r,"revision")<revision||!r.optBoolean("unchanged")&&(!r.has("active")||r.optBoolean("active")))throw IOException("Revoke receipt mismatch")
        return r
    }
    @Throws(Exception::class) fun recoveryBackup(pass:CharArray):ByteArray{
        refreshRole();val workspace=marketWorkspace?:throw IOException("Verified workspace pin required for backup")
        val raw=marketCall("controller_backup_snapshot",obj()) as? JSONObject?:throw IOException("Recovery snapshot unavailable")
        return RecoveryBackup.encrypt(raw,workspace,pass)
    }
    @Throws(Exception::class) fun financeReport(days:Int):FinancePolicy.Report{
        if(!FinancePolicy.period(days))throw IOException("Invalid period")
        return FinancePolicy.parse(read("controller_finance_report",obj("p_days",days)) as JSONObject,days)
    }
    @Throws(Exception::class) fun saveCost(id:Long,revision:Long,amount:String?,clear:Boolean):JSONObject{
        val p=FinancePolicy.cost(id,revision,amount,clear);refreshRole()
        val value=marketCall("controller_cost_save",p) as? JSONObject?:throw IOException("Cost receipt not verified; refresh before retry.")
        if(value.optLong("product_id",-1)!=id||value.optLong("revision",0)<maxOf(1,revision))throw IOException("Cost receipt not verified; refresh before retry.")
        return value
    }
    @Throws(Exception::class) fun addExpense(key:String,day:String?,category:String?,description:String,amount:String?):JSONObject{
        val p=FinancePolicy.expense(key,day,category,description,amount,Instant.ofEpochMilli(clock.asLong).atZone(NativeAnalytics.DHAKA).toLocalDate());refreshRole()
        val r=marketCall("controller_expense_add",p) as? JSONObject?:throw IOException("Expense receipt unknown; reuse same key")
        if(!key.equals(r.optString("id"),ignoreCase=true))throw IOException("Expense receipt unknown; reuse same key")
        return r
    }
    @Throws(Exception::class) fun voidExpense(id:String):JSONObject{
        UUID.fromString(id);refreshRole();val r=marketCall("controller_expense_void",obj("p_id",id)) as? JSONObject?:throw IOException("Void receipt unknown")
        if(!id.equals(r.optString("id"),ignoreCase=true)||!r.optBoolean("voided"))throw IOException("Void receipt unknown")
        return r
    }
    @Throws(Exception::class) fun notifications():MarketNotices{
        refreshRole();val feed=marketCall("market_notification_feed",obj()) as JSONObject;val conversations=marketCall("market_chat_list",obj()) as JSONArray
        for(i in 0 until conversations.length())if(conversations.optJSONObject(i)?.has("unread_count")!=true){invalidate(Project.MARKET);throw IOException("Admin Inbox permission changed.")}
        return MarketNotices.parse(feed,conversations)
    }
    private fun originalShopRule(rpc:String,data:JSONObject):AutomationSnapshot{
        checkOwner();data.put("p_shop",shop);return AutomationSnapshot.parse(transport.call(Project.MAIN,"/rest/v1/rpc/"+rpc,data,access(Project.MAIN),null) as JSONObject)
    }
    @Throws(Exception::class) fun automationSnapshot()=originalShopRule("ss_agent_snapshot",obj())
    @Throws(Exception::class) fun setAutomation(enabled:Boolean,threshold:Int):AutomationSnapshot{
        if(threshold<0||threshold>AutomationSnapshot.MAX_THRESHOLD)throw IOException("Invalid stock threshold")
        return originalShopRule("ss_agent_set_rules",obj("p_enabled",enabled,"p_threshold",threshold))
    }
    @Throws(Exception::class) fun runAutomation()=originalShopRule("ss_agent_run",obj())
    fun callScope():String=if(connected())"$shop|$uid|$marketUid|$marketWorkspace" else ""
    private fun callProof(force:Boolean){
        if(!connected())throw IOException("Verified Controller required")
        val now=clock.asLong
        if(force||lastCallRoleProof==Long.MIN_VALUE||now<lastCallRoleProof||now-lastCallRoleProof>=12000){refreshRole();lastCallRoleProof=now}
    }
    private fun callObject(r:Any?):JSONObject?{if(r==null||r===JSONObject.NULL)return null;return r as? JSONObject?:throw IOException("Invalid call response")}
    @Throws(Exception::class) fun callPoll(id:String?,device:String):JSONObject?{
        if(id!=null)UUID.fromString(id);UUID.fromString(device);callProof(false)
        return callObject(marketCall("market_human_call_poll",obj("p_id",id?:JSONObject.NULL,"p_device",device)))
    }
    @Throws(Exception::class) fun callCreate(id:String,thread:String,device:String):JSONObject?{
        UUID.fromString(id);UUID.fromString(thread);UUID.fromString(device);callProof(true)
        return callObject(marketCall("market_human_call_create",obj("p_id",id,"p_thread",thread,"p_device",device)))
    }
    @Throws(Exception::class) fun callAction(id:String,device:String,action:String,description:JSONObject?):JSONObject?{
        UUID.fromString(id);UUID.fromString(device)
        if(action !in setOf("accept","decline","offer","answer","connected","end","disconnect"))throw IOException("Unsupported administrator call action")
        val sdp=action=="offer"||action=="answer"
        if(if(sdp)!HumanCallPolicy.description(description,action) else description!=null)throw IOException("Invalid audio-only description")
        callProof(action=="accept"||action=="decline")
        return callObject(marketCall("market_human_call_action",obj("p_id",id,"p_device",device,"p_action",action,"p_description",description?:JSONObject.NULL)))
    }
    @Throws(Exception::class) fun readCallHistory(thread:String):JSONArray {
        UUID.fromString(thread);refreshRole();val args=obj("p_thread",thread)
        val ai=marketCall("market_voice_call_records",args) as JSONArray;val human=marketCall("market_human_call_history",args) as JSONArray
        val records=LinkedHashMap<String,JSONObject>()
        for(rows in listOf(human,ai))for(i in 0 until rows.length()){val row=rows.optJSONObject(i);if(row!=null&&row.optString("id").isNotEmpty())records[row.optString("id")]=row}
        val result=JSONArray();for(row in records.values)result.put(row);return result
    }
    @Throws(Exception::class) fun bulkCatalog(rows:JSONArray?,key:String,expectedShop:Long,expectedWorkspace:String?):JSONObject{
        UUID.fromString(key);if(expectedShop!=shop||expectedShop<=0||rows==null||rows.length()==0||rows.length()>CatalogDraft.LIMIT)throw IOException("Invalid preview scope or rows.")
        val fingerprint=Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest((expectedShop.toString()+":"+expectedWorkspace+":"+rows.toString()).toByteArray(StandardCharsets.UTF_8)))
        val prior=bulkAttempts[key]
        if(prior!=null){if(prior!=fingerprint)throw IOException("Request key reused with changed preview");refreshRole()}
        else{val fresh=refresh();if(expectedShop!=shop||expectedWorkspace!=marketWorkspace)throw IOException("Preview workspace changed.");CatalogDraft.revalidate(rows,fresh.getJSONArray("products"))}
        if(expectedShop!=shop||expectedWorkspace!=marketWorkspace)throw IOException("Preview workspace changed.")
        bulkAttempts[key]=fingerprint;while(bulkAttempts.size>12)bulkAttempts.remove(bulkAttempts.keys.iterator().next())
        val result=marketCall("account_bulk_catalog",obj("p_rows",rows,"p_key",key)) as? JSONObject?:throw IOException("Unexpected batch response; retain the same preview and retry key.")
        val updated=MarketNotices.integer(result,"updated");val created=MarketNotices.integer(result,"created");val skipped=MarketNotices.integer(result,"skipped")
        if(updated<0||created<0||skipped<0||updated+created+skipped!=rows.length().toLong())throw IOException("Batch outcome unclear; retain and verify the same request.")
        return result
    }
    @Throws(Exception::class) fun action(action:String,data:JSONObject,key:String):JSONObject?{
        if(action !in ACTIONS)throw IOException("Unsupported action");UUID.fromString(key);refreshRole()
        return marketCall("account_action",obj("p_action",action,"p_data",data,"p_key",key)) as? JSONObject
    }
    @Throws(Exception::class) fun send(thread:String,text:String,key:String):JSONObject{
        UUID.fromString(thread);UUID.fromString(key)
        if(text.trim{it<=' '}.isEmpty()||text.length>2000)throw IOException("মেসেজ ১–২০০০ অক্ষর।")
        refreshRole();val args=obj("p_thread",thread,"p_text",text,"p_key",key)
        val receipt=try{marketCall("controller_native_chat_send",args)}catch(e:HttpError){if(e.status!=404||e.code!="PGRST202")throw e;refreshRole();marketCall("market_chat_send",args)}
        return InboxPolicy.receipt(thread,text,receipt)
    }
    @Throws(Exception::class) fun markRead(thread:String,through:Long):JSONObject{
        if(through<=0)throw IOException("Invalid inbound watermark");UUID.fromString(thread);refreshRole()
        val result=marketCall("market_chat_mark_read",obj("p_thread",thread,"p_through",through)) as? JSONObject?:throw IOException("Unknown read receipt")
        if(MarketNotices.integer(result,"last_read_message_id")<through||MarketNotices.integer(result,"unread_count")<0)throw IOException("Invalid read receipt")
        return result
    }
    private fun refreshRole(){checkMarket();verifyMarketRole(false)}
    @Throws(Exception::class) fun ask(text:String,history:JSONArray):JSONObject{
        if(text.trim{it<=' '}.isEmpty()||text.length>1200)throw IOException("প্রশ্ন ১–১২০০ অক্ষর।")
        refreshRole();val result=transport.call(Project.BRAIN,"/api/agent/chat",obj("shopId",shop.toString(),"mode","owner","message",text,"history",history),access(Project.MAIN),access(Project.MARKET)) as JSONObject
        if(result.optString("mode")!="owner"||result.optString("reply").isEmpty())throw IOException("AI উত্তর পাওয়া যায়নি।")
        return result
    }
    @Throws(Exception::class) fun orderAction(action:String,data:JSONObject,expected:JSONObject,key:String):JSONObject{
        UUID.fromString(key);OrderPolicy.validate(action,data,expected);refreshRole()
        val r=marketCall("account_agent_order",obj("p_action",action,"p_data",data,"p_expected",expected,"p_key",key)) as? JSONObject?:throw IOException("Order result not verified; use same request again if necessary.")
        if(r.optLong("order_id",-1)!=data.getLong("order_id")||action!=r.optString("action"))throw IOException("Order receipt mismatch; refresh before new action.")
        return r
    }
    @Throws(Exception::class) fun saveCoupon(data:JSONObject,key:String):JSONObject{
        UUID.fromString(key);val safe=CouponPolicy.validate(data);refreshRole()
        val r=marketCall("account_coupon_save",obj("p_data",safe,"p_key",key)) as? JSONObject?:throw IOException("Coupon receipt unknown")
        if(safe.getString("code")!=r.optString("code")||r.optLong("revision",0)<=safe.getLong("revision"))throw IOException("Coupon receipt mismatch")
        return r
    }
    @Throws(Exception::class) fun approve(proposal:JSONObject){
        val action=proposal.getString("action");val key=proposal.getString("key");UUID.fromString(key);val data=proposal.getJSONObject("data")
        if(action in ORDERS){orderAction(action,data,proposal.getJSONObject("old"),key);return}
        if(action=="coupon_save"){saveCoupon(data,key);return}
        refreshRole()
        if(action=="product_variant")marketCall("account_product_variant",obj("p_id",data.get("id"),"p_revision",data.get("revision"),"p_family",data.get("family"),"p_size",data.get("size"),"p_color",data.get("color"),"p_key",key))
        else if(action in setOf("product_add","product_edit","product_hide","product_delete"))marketCall("account_action",obj("p_action",action,"p_data",data,"p_key",key))
        else throw IOException("Unsupported AI proposal")
    }
    @Throws(Exception::class) fun saveInstructions(args:JSONObject){refreshRole();marketCall("market_ai_instructions_save",args)}
    fun logout(){try{market?.let{transport.call(Project.MARKET,"/auth/v1/logout?scope=local",obj(),it.optString("access_token"),null)}}catch(_:Exception){};try{main?.let{transport.call(Project.MAIN,"/auth/v1/logout?scope=local",obj(),it.optString("access_token"),null)}}catch(_:Exception){};clear()}
    private fun disconnectLocal(){lastCallRoleProof=Long.MIN_VALUE;market=null;marketUid=null;marketWorkspace=null;snapshot=null;proofUnavailable=false;bulkAttempts.clear()}
    fun clear(){main=null;uid=null;email=null;shop=0;verifiedShops=JSONArray();invalidated=false;disconnectLocal()}
    fun hasMainCredentials()=main!=null&&!uid.isNullOrEmpty()&&!email.isNullOrEmpty()
    fun hasCredentials()=hasMainCredentials()&&market!=null&&marketUid!=null
    fun invalidated()=invalidated
    fun email()=email
    fun shop()=shop
    fun marketWorkspace()=marketWorkspace
    fun connected()=snapshot!=null&&hasCredentials()&&shop>0
    fun snapshot()=snapshot
    fun recoveryStage()=when{connected()->RecoveryStage.READY;!hasMainCredentials()->RecoveryStage.LOGIN;shop>0->RecoveryStage.CONNECT;else->RecoveryStage.SHOPS}
    fun ownerChoices()=verifiedShops
    @Throws(Exception::class) fun exportSession():JSONObject?{
        val value=obj("version",SessionRecord.VERSION,"main",main?:JSONObject.NULL,"market",if(hasCredentials())market else JSONObject.NULL,"uid",uid?:JSONObject.NULL,"email",email?:JSONObject.NULL,"marketUid",marketUid?:JSONObject.NULL,"marketWorkspace",marketWorkspace?:JSONObject.NULL,"shop",shop)
        if(!hasMainCredentials())return value
        return SessionRecord.sanitize(value)
    }
    @Throws(Exception::class) fun recover(saved:JSONObject?):Recovery{
        clear();val record=SessionRecord.sanitize(saved)?:return Recovery(RecoveryStage.LOGIN,JSONArray(),null)
        main=record.getJSONObject("main");market=record.optJSONObject("market");uid=record.getString("uid");email=record.getString("email")
        marketUid=if(record.isNull("marketUid"))null else record.optString("marketUid");marketWorkspace=if(record.isNull("marketWorkspace"))null else record.optString("marketWorkspace");shop=record.getLong("shop")
        verifyMainIdentity();val allowed=owners()
        if(!hasSelectedShop(allowed)){disconnectLocal();shop=0;return Recovery(RecoveryStage.SHOPS,allowed,null)}
        if(!hasCredentials())return Recovery(RecoveryStage.CONNECT,allowed,null)
        try{return Recovery(RecoveryStage.READY,allowed,refresh())}catch(e:Exception){if(invalidated&&hasMainCredentials())return Recovery(recoveryStage(),verifiedShops,null);throw e}
    }
    @Throws(Exception::class) fun restore(saved:JSONObject?):JSONObject?=recover(saved).snapshot
}
