package com.salessathi.frontend.nativeapp.data;

import org.json.*;
import java.io.IOException;
import java.util.*;
import java.util.function.LongSupplier;

/** Native client for the existing, separate, permission-checked Controller and Market APIs. */
public final class ControllerApi {
    public enum Project { MAIN, MARKET, BRAIN }
    public interface Transport {
        Object call(Project project, String path, JSONObject body, String token, String marketToken) throws Exception;
    }
    public static final class HttpError extends IOException {
        private static final long serialVersionUID=1L;
        public final int status;
        public final String code;
        public HttpError(int status, String code) {
            super(status == 429 ? "অনেক অনুরোধ হয়েছে, পরে চেষ্টা করুন।" :
                status == 401 || status == 403 ? "সেশন বা অনুমতি যাচাই করুন।" : "সার্ভার অনুরোধ সম্পন্ন করেনি।");
            this.status = status; this.code = code;
        }
    }
    private final Transport transport;
    private final LongSupplier clock;
    private JSONObject main, market;
    private String uid, email, marketUid, marketWorkspace;
    private JSONArray verifiedShops=new JSONArray();
    private boolean proofUnavailable;
    private final LinkedHashMap<String,String> bulkAttempts=new LinkedHashMap<>();
    public enum RecoveryStage { LOGIN, SHOPS, CONNECT, READY }
    public static final class Recovery {
        public final RecoveryStage stage; public final JSONArray shops; public final JSONObject snapshot;
        Recovery(RecoveryStage stage,JSONArray shops,JSONObject snapshot){this.stage=stage;this.shops=shops;this.snapshot=snapshot;}
    }
    private long shop;
    private JSONObject snapshot;
    private boolean invalidated;
    public ControllerApi(Transport transport, LongSupplier clock) {
        this.transport = transport; this.clock = clock;
    }
    public static JSONObject obj(Object... fields) throws JSONException {
        JSONObject o = new JSONObject();
        for (int i=0; i<fields.length; i+=2) o.put((String) fields[i], fields[i+1]);
        return o;
    }
    private JSONObject session(Object value) throws Exception {
        JSONObject o = (JSONObject) value;
        String a = o.getString("access_token"), r = o.getString("refresh_token");
        long expires = o.optLong("expires_at", clock.getAsLong()/1000 + o.optLong("expires_in",3600));
        if (a.isEmpty() || r.isEmpty() || expires <= 0) throw new IOException("Invalid session");
        return SessionRecord.tokens(obj("access_token",a,"refresh_token",r,"expires_at",expires));
    }
    private void invalidate(Project p){if(p==Project.MAIN)clear();else disconnectLocal();invalidated=true;}
    private static boolean invalidRefresh(HttpError e){return (e.status==401&&e.code.isEmpty())||((e.status==400||e.status==401)&&Arrays.asList("invalid_grant","refresh_token_not_found","refresh_token_already_used","session_not_found","bad_jwt","invalid_token").contains(e.code));}
    private JSONObject refreshToken(Project p,JSONObject s)throws Exception{
        try{JSONObject next=session(transport.call(p,"/auth/v1/token?grant_type=refresh_token",obj("refresh_token",s.getString("refresh_token")),null,null));
            if(p==Project.MAIN)main=next;else market=next;return next;
        }catch(HttpError e){if(invalidRefresh(e))invalidate(p);throw e;}
    }
    private String access(Project p)throws Exception{
        if(p==Project.BRAIN)throw new IOException("No session for AI origin");
        JSONObject s=p==Project.MAIN?main:market;
        if(s==null)throw new IOException("লগইন প্রয়োজন।");
        if(s.getLong("expires_at")<=clock.getAsLong()/1000+60)s=refreshToken(p,s);
        return s.getString("access_token");
    }
    private JSONObject verifiedUser(Project p)throws Exception{
        JSONObject u;
        String token=access(p);
        try{u=(JSONObject)transport.call(p,"/auth/v1/user",null,token,null);}
        catch(HttpError first){
            if(first.status!=401){if(first.status==403)invalidate(p);throw first;}
            // The server may expire an access token before the local clock anticipates it.
            // Retry only the identity GET once using the rotated token; never replay a mutation.
            JSONObject latest=refreshToken(p,p==Project.MAIN?main:market);
            try{u=(JSONObject)transport.call(p,"/auth/v1/user",null,latest.getString("access_token"),null);}
            catch(HttpError second){if(second.status==401||second.status==403)invalidate(p);throw second;}
        }
        if(u.optString("id").isEmpty()||u.optString("email").isEmpty()||u.isNull("email_confirmed_at")||u.optString("email_confirmed_at").isEmpty()){
            invalidate(p);throw new IOException("যাচাইকৃত ইমেইল প্রয়োজন।");
        }
        return u;
    }
    public JSONArray login(String email, String password) throws Exception {
        clear();
        try {
            main=session(transport.call(Project.MAIN,"/auth/v1/token?grant_type=password",obj("email",email,"password",password),null,null));
            JSONObject u=verifiedUser(Project.MAIN);
            uid=u.getString("id"); this.email=u.getString("email").toLowerCase(Locale.ROOT);
            JSONArray shops=owners();
            if (shops.length()==0) throw new IOException("Owner shop পাওয়া যায়নি।");
            return shops;
        } catch(Exception e) { if(!hasMainCredentials())clear(); throw e; }
    }
    private JSONArray owners() throws Exception {
        JSONArray list=(JSONArray) transport.call(Project.MAIN,"/rest/v1/rpc/ss_shops",obj(),access(Project.MAIN),null);
        JSONArray result=new JSONArray();
        for(int i=0;i<list.length();i++) {
            JSONObject s=list.getJSONObject(i);
            if ("owner".equals(s.optString("role")) && s.optLong("id")>0) result.put(s);
        }
        verifiedShops=result;return result;
    }
    public void selectShop(long id)throws Exception{
        if(id<=0)throw new IOException("Invalid shop");
        verifyMainIdentity();JSONArray allowed=owners();boolean found=false;
        for(int i=0;i<allowed.length();i++)if(allowed.getJSONObject(i).optLong("id")==id)found=true;
        if(!found)throw new IOException("Owner permission নেই।");
        disconnectLocal();shop=id;invalidated=false;
    }
    private void verifyMainIdentity()throws Exception{
        JSONObject u=verifiedUser(Project.MAIN);
        if(!Objects.equals(uid,u.getString("id"))||email==null||!email.equalsIgnoreCase(u.getString("email"))){invalidate(Project.MAIN);throw new IOException("Owner identity changed.");}
    }
    private boolean hasSelectedShop(JSONArray rows){for(int i=0;i<rows.length();i++)if(rows.optJSONObject(i)!=null&&rows.optJSONObject(i).optLong("id")==shop&&shop>0)return true;return false;}
    private void checkOwner()throws Exception{
        verifyMainIdentity();JSONArray rows=owners();
        if(hasSelectedShop(rows))return;
        // Lost shop permission is not a lost verified account. Remove shop-bound state only.
        disconnectLocal();shop=0;invalidated=true;throw new IOException("Owner shop permission নেই। অন্য দোকান নির্বাচন করুন।");
    }
    public JSONObject connectMarket(String password)throws Exception{
        checkOwner();disconnectLocal();invalidated=false;
        try{
            market=session(transport.call(Project.MARKET,"/auth/v1/token?grant_type=password",obj("email",email,"password",password),null,null));
            JSONObject u=verifiedUser(Project.MARKET);
            if(!email.equalsIgnoreCase(u.getString("email"))){invalidate(Project.MARKET);throw new IOException("Market email mismatch.");}
            marketUid=u.getString("id");
            return refresh();
        }catch(Exception e){if(marketUid==null)disconnectLocal();throw e;}
    }
    private void checkMarket()throws Exception{
        checkOwner();JSONObject u=verifiedUser(Project.MARKET);
        if(!Objects.equals(marketUid,u.getString("id"))||!email.equalsIgnoreCase(u.getString("email"))){invalidate(Project.MARKET);throw new IOException("Market account changed.");}
    }
    private Object marketCall(String rpc, JSONObject args) throws Exception {
        // A rejected business operation does not itself mean the session was revoked.
        // The verified identity/token refresh path handles genuine authentication failure.
        return transport.call(Project.MARKET,"/rest/v1/rpc/"+rpc,args,access(Project.MARKET),null);
    }
    public JSONObject refresh()throws Exception{
        checkMarket();verifyMarketRole(true);return snapshot;
    }
    private JSONObject fetchAdminSnapshot()throws Exception{
        JSONObject next;
        try{next=(JSONObject)marketCall("account_snapshot",obj());}catch(HttpError error){if(error.status==401||error.status==403||"42501".equals(error.code))invalidate(Project.MARKET);throw error;}
        if(!"admin".equals(next.optString("role"))||!email.equalsIgnoreCase(next.optString("email"))){invalidate(Project.MARKET);throw new IOException("Verified Market administrator প্রয়োজন।");}
        if(next.optJSONArray("products")==null||next.optJSONArray("orders")==null)throw new IOException("Market data incomplete; refresh again.");
        return snapshot=next;
    }
    /** Narrow admin-only contract from the existing backend. Missing RPC on legacy deployments
     * falls back to an authoritative admin snapshot; a denial or mismatch never falls back. */
    private void verifyMarketRole(boolean loadSnapshot)throws Exception{
        if(proofUnavailable){fetchAdminSnapshot();return;}
        try{
            JSONObject proof=(JSONObject)marketCall("controller_connector_identity",obj());
            String w=proof.optString("workspace_id");boolean valid="salessathi-market-controller".equals(proof.optString("protocol"))&&proof.optInt("version")==1;
            try{valid=valid&&UUID.fromString(w).toString().equalsIgnoreCase(w);}catch(Exception malformed){valid=false;}
            if(!valid||(marketWorkspace!=null&&!marketWorkspace.equalsIgnoreCase(w))){invalidate(Project.MARKET);throw new IOException("Market workspace mismatch বা protocol অজানা। আবার সংযোগ করুন।");}
            marketWorkspace=w.toLowerCase(Locale.ROOT);
            if(loadSnapshot||snapshot==null)fetchAdminSnapshot();
        }catch(HttpError error){
            boolean missing=error.status==404&&"PGRST202".equals(error.code);
            if(missing&&marketWorkspace==null){proofUnavailable=true;fetchAdminSnapshot();return;}
            if(error.status==401||error.status==403||"42501".equals(error.code)||"55000".equals(error.code)||missing){invalidate(Project.MARKET);}
            throw error;
        }
    }
    private static final Set<String> READS=new HashSet<>(Arrays.asList("market_chat_list","market_chat_history","market_chat_customer_history",
        "market_notification_feed","controller_finance_report","controller_ai_usage_report","account_coupons","controller_staff_owner_list"));
    public Object read(String rpc, JSONObject args) throws Exception {
        if (!READS.contains(rpc)) throw new IOException("Unsupported read");
        refreshRole();
        Object result=marketCall(rpc,args);
        if("market_chat_list".equals(rpc)&&result instanceof JSONArray){JSONArray rows=(JSONArray)result;for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);if(row==null||!row.has("unread_count")){invalidate(Project.MARKET);throw new IOException("Admin Inbox permission changed.");}}}
        return result;
    }
    public JSONObject staffSave(String email,boolean inventory,boolean orders,String user,Long revision)throws Exception{
        JSONObject args=StaffPolicy.grant(email,inventory,orders,user,revision);refreshRole();Object raw=marketCall("controller_staff_save",args);
        if(!(raw instanceof JSONObject))throw new IOException("Staff receipt unknown");JSONObject r=(JSONObject)raw;long rev=MarketNotices.integer(r,"revision");
        if(rev<1||revision!=null&&rev<revision||!r.optBoolean("active")&&!r.optBoolean("unchanged"))throw new IOException("Staff receipt mismatch");
        return r;
    }
    public JSONObject staffRevoke(String user,long revision)throws Exception{UUID.fromString(user);if(revision<1||revision>Integer.MAX_VALUE)throw new IOException("Invalid staff revision");refreshRole();Object raw=marketCall("controller_staff_revoke",obj("p_user",user,"p_revision",revision));if(!(raw instanceof JSONObject))throw new IOException("Staff revoke receipt unknown");JSONObject r=(JSONObject)raw;if(MarketNotices.integer(r,"revision")<revision||!r.optBoolean("unchanged")&&(!r.has("active")||r.optBoolean("active")))throw new IOException("Revoke receipt mismatch");return r;}
    public byte[] recoveryBackup(char[] pass)throws Exception{refreshRole();if(marketWorkspace==null)throw new IOException("Verified workspace pin required for backup");Object raw=marketCall("controller_backup_snapshot",obj());if(!(raw instanceof JSONObject))throw new IOException("Recovery snapshot unavailable");return RecoveryBackup.encrypt((JSONObject)raw,marketWorkspace,pass);}
    public FinancePolicy.Report financeReport(int days)throws Exception{if(!FinancePolicy.period(days))throw new IOException("Invalid period");return FinancePolicy.parse((JSONObject)read("controller_finance_report",obj("p_days",days)),days);}
    public JSONObject saveCost(long id,long revision,String amount,boolean clear)throws Exception{JSONObject p=FinancePolicy.cost(id,revision,amount,clear);refreshRole();Object value=marketCall("controller_cost_save",p);if(!(value instanceof JSONObject)||((JSONObject)value).optLong("product_id",-1)!=id||((JSONObject)value).optLong("revision",0)<Math.max(1,revision))throw new IOException("Cost receipt not verified; refresh before retry.");return (JSONObject)value;}
    public JSONObject addExpense(String key,String day,String category,String description,String amount)throws Exception{JSONObject p=FinancePolicy.expense(key,day,category,description,amount,java.time.Instant.ofEpochMilli(clock.getAsLong()).atZone(NativeAnalytics.DHAKA).toLocalDate());refreshRole();Object r=marketCall("controller_expense_add",p);if(!(r instanceof JSONObject)||!key.equalsIgnoreCase(((JSONObject)r).optString("id")))throw new IOException("Expense receipt unknown; reuse same key");return (JSONObject)r;}
    public JSONObject voidExpense(String id)throws Exception{UUID.fromString(id);refreshRole();Object r=marketCall("controller_expense_void",obj("p_id",id));if(!(r instanceof JSONObject)||!id.equalsIgnoreCase(((JSONObject)r).optString("id"))||!((JSONObject)r).optBoolean("voided"))throw new IOException("Void receipt unknown");return (JSONObject)r;}
    public MarketNotices notifications()throws Exception{
        refreshRole();JSONObject feed=(JSONObject)marketCall("market_notification_feed",obj());JSONArray conversations=(JSONArray)marketCall("market_chat_list",obj());
        for(int i=0;i<conversations.length();i++)if(conversations.optJSONObject(i)==null||!conversations.optJSONObject(i).has("unread_count")){invalidate(Project.MARKET);throw new IOException("Admin Inbox permission changed.");}
        return MarketNotices.parse(feed,conversations);
    }
    private AutomationSnapshot originalShopRule(String rpc,JSONObject data)throws Exception{
        checkOwner();data.put("p_shop",shop);Object value=transport.call(Project.MAIN,"/rest/v1/rpc/"+rpc,data,access(Project.MAIN),null);
        return AutomationSnapshot.parse((JSONObject)value);
    }
    public AutomationSnapshot automationSnapshot()throws Exception{return originalShopRule("ss_agent_snapshot",obj());}
    public AutomationSnapshot setAutomation(boolean enabled,int threshold)throws Exception{
        if(threshold<0||threshold>AutomationSnapshot.MAX_THRESHOLD)throw new IOException("Invalid stock threshold");return originalShopRule("ss_agent_set_rules",obj("p_enabled",enabled,"p_threshold",threshold));
    }
    public AutomationSnapshot runAutomation()throws Exception{return originalShopRule("ss_agent_run",obj());}
    private long lastCallRoleProof=Long.MIN_VALUE;
    /** Scope pin for transient foreground signalling. Never display or persist this identifier. */
    public String callScope(){return connected()?shop+"|"+uid+"|"+marketUid+"|"+marketWorkspace:"";}
    private void callProof(boolean force)throws Exception{
        if(!connected())throw new IOException("Verified Controller required");
        long now=clock.getAsLong();
        if(force||lastCallRoleProof==Long.MIN_VALUE||now<lastCallRoleProof||now-lastCallRoleProof>=12000){refreshRole();lastCallRoleProof=now;}
    }
    private JSONObject callObject(Object r)throws IOException{if(r==null||r==JSONObject.NULL)return null;if(!(r instanceof JSONObject))throw new IOException("Invalid call response");return (JSONObject)r;}
    public JSONObject callPoll(String id,String device)throws Exception{
        if(id!=null)UUID.fromString(id);UUID.fromString(device);callProof(false);
        return callObject(marketCall("market_human_call_poll",obj("p_id",id==null?JSONObject.NULL:id,"p_device",device)));
    }
    public JSONObject callCreate(String id,String thread,String device)throws Exception{
        UUID.fromString(id);UUID.fromString(thread);UUID.fromString(device);callProof(true);
        return callObject(marketCall("market_human_call_create",obj("p_id",id,"p_thread",thread,"p_device",device)));
    }
    public JSONObject callAction(String id,String device,String action,JSONObject description)throws Exception{
        UUID.fromString(id);UUID.fromString(device);
        if(!Arrays.asList("accept","decline","offer","answer","connected","end","disconnect").contains(action))throw new IOException("Unsupported administrator call action");
        boolean sdp="offer".equals(action)||"answer".equals(action);if(sdp?!HumanCallPolicy.description(description,action):description!=null)throw new IOException("Invalid audio-only description");
        callProof("accept".equals(action)||"decline".equals(action));
        return callObject(marketCall("market_human_call_action",obj("p_id",id,"p_device",device,"p_action",action,"p_description",description==null?JSONObject.NULL:description)));
    }
    public JSONArray readCallHistory(String thread) throws Exception {
        UUID.fromString(thread);
        refreshRole();
        JSONObject args=obj("p_thread",thread);
        JSONArray ai=(JSONArray)marketCall("market_voice_call_records",args);
        JSONArray human=(JSONArray)marketCall("market_human_call_history",args);
        // The SQL history avoids duplicate routed AI calls. Also handle an overlap
        // if a call ends between these sequential queries; the dedicated AI record wins.
        Map<String,JSONObject> records=new LinkedHashMap<>();
        for(JSONArray rows:Arrays.asList(human,ai))for(int i=0;i<rows.length();i++){
            JSONObject row=rows.optJSONObject(i);if(row!=null&&!row.optString("id").isEmpty())records.put(row.optString("id"),row);
        }
        JSONArray result=new JSONArray();for(JSONObject row:records.values())result.put(row);return result;
    }
    private static final Set<String> ACTIONS=new HashSet<>(Arrays.asList("product_add","product_edit","product_hide","product_delete","site_update"));
    public JSONObject bulkCatalog(JSONArray rows,String key,long expectedShop,String expectedWorkspace)throws Exception{
        UUID.fromString(key);if(expectedShop!=shop||expectedShop<=0||rows==null||rows.length()==0||rows.length()>CatalogDraft.LIMIT)throw new IOException("Invalid preview scope or rows.");
        String fingerprint=java.util.Base64.getEncoder().encodeToString(java.security.MessageDigest.getInstance("SHA-256").digest((expectedShop+":"+expectedWorkspace+":"+rows.toString()).getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        String prior=bulkAttempts.get(key);
        if(prior!=null){if(!prior.equals(fingerprint))throw new IOException("Request key reused with changed preview");refreshRole();}
        else{JSONObject fresh=refresh();if(expectedShop!=shop||!Objects.equals(expectedWorkspace,marketWorkspace))throw new IOException("Preview workspace changed.");CatalogDraft.revalidate(rows,fresh.getJSONArray("products"));}
        if(expectedShop!=shop||!Objects.equals(expectedWorkspace,marketWorkspace))throw new IOException("Preview workspace changed.");
        // Identical retry within this verified workspace uses the same key. The server checks prior
        // actor/fingerprint BEFORE its revision guards, so a lost response can be recovered safely.
        bulkAttempts.put(key,fingerprint);while(bulkAttempts.size()>12)bulkAttempts.remove(bulkAttempts.keySet().iterator().next());
        Object value=marketCall("account_bulk_catalog",obj("p_rows",rows,"p_key",key));
        if(!(value instanceof JSONObject))throw new IOException("Unexpected batch response; retain the same preview and retry key.");JSONObject result=(JSONObject)value;
        long updated=MarketNotices.integer(result,"updated"),created=MarketNotices.integer(result,"created"),skipped=MarketNotices.integer(result,"skipped");
        if(updated<0||created<0||skipped<0||updated+created+skipped!=rows.length())throw new IOException("Batch outcome unclear; retain and verify the same request.");return result;
    }
    public void action(String action, JSONObject data, String key) throws Exception {
        if(!ACTIONS.contains(action)) throw new IOException("Unsupported action");
        UUID.fromString(key);refreshRole();
        marketCall("account_action",obj("p_action",action,"p_data",data,"p_key",key));
    }
    public JSONObject send(String thread, String text, String key) throws Exception {
        UUID.fromString(thread); UUID.fromString(key);
        if(text.trim().isEmpty() || text.length()>2000) throw new IOException("মেসেজ ১–২০০০ অক্ষর।");
        refreshRole();
        JSONObject args=obj("p_thread",thread,"p_text",text,"p_key",key);Object receipt;
        try{receipt=marketCall("controller_native_chat_send",args);}catch(HttpError e){if(e.status!=404||!"PGRST202".equals(e.code))throw e;refreshRole();receipt=marketCall("market_chat_send",args);}
        return InboxPolicy.receipt(thread,text,receipt);
    }
    public JSONObject markRead(String thread,long through) throws Exception {
        if(through<=0)throw new IOException("Invalid inbound watermark");
        UUID.fromString(thread);refreshRole();
        Object value=marketCall("market_chat_mark_read",obj("p_thread",thread,"p_through",through));
        if(!(value instanceof JSONObject))throw new IOException("Unknown read receipt");JSONObject result=(JSONObject)value;if(MarketNotices.integer(result,"last_read_message_id")<through||MarketNotices.integer(result,"unread_count")<0)throw new IOException("Invalid read receipt");return result;
    }
    private void refreshRole() throws Exception { checkMarket(); verifyMarketRole(false); }
    public JSONObject ask(String text, JSONArray history) throws Exception {
        if(text.trim().isEmpty() || text.length()>1200) throw new IOException("প্রশ্ন ১–১২০০ অক্ষর।");
        refreshRole();
        JSONObject result=(JSONObject)transport.call(Project.BRAIN,"/api/agent/chat",
            obj("shopId",String.valueOf(shop),"mode","owner","message",text,"history",history),access(Project.MAIN),access(Project.MARKET));
        if(!"owner".equals(result.optString("mode")) || result.optString("reply").isEmpty()) throw new IOException("AI উত্তর পাওয়া যায়নি।");
        return result;
    }
    public JSONObject orderAction(String action,JSONObject data,JSONObject expected,String key)throws Exception{
        UUID.fromString(key);OrderPolicy.validate(action,data,expected);refreshRole();Object value=marketCall("account_agent_order",obj("p_action",action,"p_data",data,"p_expected",expected,"p_key",key));
        if(!(value instanceof JSONObject))throw new IOException("Order result not verified; use same request again if necessary.");JSONObject r=(JSONObject)value;
        if(r.optLong("order_id",-1)!=data.getLong("order_id")||!action.equals(r.optString("action")))throw new IOException("Order receipt mismatch; refresh before new action.");return r;
    }
    public JSONObject saveCoupon(JSONObject data,String key)throws Exception{
        UUID.fromString(key);JSONObject safe=CouponPolicy.validate(data);refreshRole();Object value=marketCall("account_coupon_save",obj("p_data",safe,"p_key",key));
        if(!(value instanceof JSONObject))throw new IOException("Coupon receipt unknown");JSONObject r=(JSONObject)value;if(!safe.getString("code").equals(r.optString("code"))||r.optLong("revision",0)<=safe.getLong("revision"))throw new IOException("Coupon receipt mismatch");return r;
    }
    private static final Set<String> ORDERS=new HashSet<>(Arrays.asList("confirm","cancel","pay","pack","ship","deliver","receive_return","refund_preview"));
    public void approve(JSONObject proposal) throws Exception {
        String action=proposal.getString("action"),key=proposal.getString("key");
        UUID.fromString(key);
        JSONObject data=proposal.getJSONObject("data");
        if(ORDERS.contains(action)){orderAction(action,data,proposal.getJSONObject("old"),key);return;}
        if("coupon_save".equals(action)){saveCoupon(data,key);return;}
        refreshRole();
        if("product_variant".equals(action)) marketCall("account_product_variant",obj("p_id",data.get("id"),"p_revision",data.get("revision"),
            "p_family",data.get("family"),"p_size",data.get("size"),"p_color",data.get("color"),"p_key",key));
        else if(Arrays.asList("product_add","product_edit","product_hide","product_delete").contains(action))
            marketCall("account_action",obj("p_action",action,"p_data",data,"p_key",key));
        else throw new IOException("Unsupported AI proposal");
    }
    public void saveInstructions(JSONObject args) throws Exception {
        refreshRole(); marketCall("market_ai_instructions_save",args);
    }
    public void logout() {
        try { if(market!=null)transport.call(Project.MARKET,"/auth/v1/logout?scope=local",obj(),market.optString("access_token"),null); }catch(Exception ignored){}
        try { if(main!=null)transport.call(Project.MAIN,"/auth/v1/logout?scope=local",obj(),main.optString("access_token"),null); }catch(Exception ignored){}
        clear();
    }
    private void disconnectLocal(){lastCallRoleProof=Long.MIN_VALUE;market=null;marketUid=null;marketWorkspace=null;snapshot=null;proofUnavailable=false;bulkAttempts.clear();}
    public void clear(){main=null;uid=null;email=null;shop=0;verifiedShops=new JSONArray();invalidated=false;disconnectLocal();}
    public boolean hasMainCredentials(){return main!=null&&uid!=null&&!uid.isEmpty()&&email!=null&&!email.isEmpty();}
    public boolean hasCredentials(){return hasMainCredentials()&&market!=null&&marketUid!=null;}
    public boolean invalidated(){return invalidated;}
    public String email(){return email;}
    public long shop(){return shop;}
    public String marketWorkspace(){return marketWorkspace;}
    public boolean connected(){return snapshot!=null&&hasCredentials()&&shop>0;}
    public JSONObject snapshot(){return snapshot;}
    public RecoveryStage recoveryStage(){return connected()?RecoveryStage.READY:!hasMainCredentials()?RecoveryStage.LOGIN:shop>0?RecoveryStage.CONNECT:RecoveryStage.SHOPS;}
    public JSONArray ownerChoices(){return verifiedShops;}
    public JSONObject exportSession()throws Exception{
        JSONObject value=obj("version",SessionRecord.VERSION,"main",main==null?JSONObject.NULL:main,"market",hasCredentials()?market:JSONObject.NULL,
            "uid",uid==null?JSONObject.NULL:uid,"email",email==null?JSONObject.NULL:email,"marketUid",marketUid==null?JSONObject.NULL:marketUid,
            "marketWorkspace",marketWorkspace==null?JSONObject.NULL:marketWorkspace,"shop",shop);
        if(!hasMainCredentials())return value;
        return SessionRecord.sanitize(value);
    }
    public Recovery recover(JSONObject saved)throws Exception{
        clear();JSONObject record=SessionRecord.sanitize(saved);
        if(record==null)return new Recovery(RecoveryStage.LOGIN,new JSONArray(),null);
        main=record.getJSONObject("main");market=record.optJSONObject("market");uid=record.getString("uid");email=record.getString("email");
        marketUid=record.isNull("marketUid")?null:record.optString("marketUid");marketWorkspace=record.isNull("marketWorkspace")?null:record.optString("marketWorkspace");shop=record.getLong("shop");
        verifyMainIdentity();JSONArray allowed=owners();
        if(!hasSelectedShop(allowed)){disconnectLocal();shop=0;return new Recovery(RecoveryStage.SHOPS,allowed,null);}
        if(!hasCredentials())return new Recovery(RecoveryStage.CONNECT,allowed,null);
        try{return new Recovery(RecoveryStage.READY,allowed,refresh());}
        catch(Exception e){if(invalidated&&hasMainCredentials())return new Recovery(recoveryStage(),verifiedShops,null);throw e;}
    }
    public JSONObject restore(JSONObject saved)throws Exception{return recover(saved).snapshot;}
}
