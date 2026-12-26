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
    private String uid, email, marketUid;
    private long shop;
    private JSONObject snapshot;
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
        return obj("access_token",a,"refresh_token",r,"expires_at",expires);
    }
    private String access(Project p) throws Exception {
        JSONObject s = p == Project.MAIN ? main : market;
        if (s == null) throw new IOException("লগইন প্রয়োজন।");
        if (s.getLong("expires_at") <= clock.getAsLong()/1000 + 60) {
            try {
                s = session(transport.call(p, "/auth/v1/token?grant_type=refresh_token",
                    obj("refresh_token",s.getString("refresh_token")),null,null));
                if (p == Project.MAIN) main=s; else market=s;
            } catch (HttpError e) {
                if (e.status==401 || Arrays.asList("invalid_grant","refresh_token_not_found","refresh_token_already_used","session_not_found").contains(e.code)) {
                    if (p == Project.MAIN) clear(); else disconnectLocal();
                }
                throw e;
            }
        }
        return s.getString("access_token");
    }
    private JSONObject verifiedUser(Project p) throws Exception {
        JSONObject u=(JSONObject) transport.call(p,"/auth/v1/user",null,access(p),null);
        if (u.optString("id").isEmpty() || u.optString("email").isEmpty() ||
            u.isNull("email_confirmed_at") || u.optString("email_confirmed_at").isEmpty())
            throw new IOException("যাচাইকৃত ইমেইল প্রয়োজন।");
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
        } catch(Exception e) { clear(); throw e; }
    }
    private JSONArray owners() throws Exception {
        JSONArray list=(JSONArray) transport.call(Project.MAIN,"/rest/v1/rpc/ss_shops",obj(),access(Project.MAIN),null);
        JSONArray result=new JSONArray();
        for(int i=0;i<list.length();i++) {
            JSONObject s=list.getJSONObject(i);
            if ("owner".equals(s.optString("role")) && s.optLong("id")>0) result.put(s);
        }
        return result;
    }
    public void selectShop(long id) throws Exception {
        if(id<=0) throw new IOException("Invalid shop");
        JSONArray allowed=owners();boolean found=false;for(int i=0;i<allowed.length();i++)if(allowed.getJSONObject(i).optLong("id")==id)found=true;
        if(!found)throw new IOException("Owner permission নেই।");
        disconnectLocal();shop=id;
        try {checkOwner();}catch(Exception e){shop=0;throw e;}
    }
    private void checkOwner() throws Exception {
        JSONObject u=verifiedUser(Project.MAIN);
        if (!Objects.equals(uid,u.getString("id")) || email==null || !email.equalsIgnoreCase(u.getString("email"))) {clear();throw new IOException("Owner changed.");}
        JSONArray rows=owners();
        for(int i=0;i<rows.length();i++) if(rows.getJSONObject(i).optLong("id")==shop) return;
        clear();throw new IOException("Owner permission নেই।");
    }
    public JSONObject connectMarket(String password) throws Exception {
        checkOwner(); disconnectLocal();
        try {
            market=session(transport.call(Project.MARKET,"/auth/v1/token?grant_type=password",obj("email",email,"password",password),null,null));
            JSONObject u=verifiedUser(Project.MARKET);
            if (!email.equalsIgnoreCase(u.getString("email"))) throw new IOException("Market email mismatch.");
            marketUid=u.getString("id");
            return refresh();
        } catch(Exception e) { disconnectLocal(); throw e; }
    }
    private void checkMarket() throws Exception {
        checkOwner();
        JSONObject u=verifiedUser(Project.MARKET);
        if (!Objects.equals(marketUid,u.getString("id")) || !email.equalsIgnoreCase(u.getString("email"))) {
            disconnectLocal(); throw new IOException("Market account changed.");
        }
    }
    private Object marketCall(String rpc, JSONObject args) throws Exception {
        try{return transport.call(Project.MARKET,"/rest/v1/rpc/"+rpc,args,access(Project.MARKET),null);}
        catch(HttpError e){if(e.status==401||e.status==403)disconnectLocal();throw e;}
    }
    public JSONObject refresh() throws Exception {
        checkMarket();
        JSONObject next=(JSONObject)marketCall("account_snapshot",obj());
        if (!"admin".equals(next.optString("role")) || !email.equalsIgnoreCase(next.optString("email")) ||
            next.optJSONArray("products")==null || next.optJSONArray("orders")==null) {
            disconnectLocal(); throw new IOException("Verified Market administrator প্রয়োজন।");
        }
        return snapshot=next;
    }
    private static final Set<String> READS=new HashSet<>(Arrays.asList("market_chat_list","market_chat_history","market_chat_customer_history",
        "market_notification_feed","controller_finance_report","controller_ai_usage_report","account_coupons","controller_staff_owner_list"));
    public Object read(String rpc, JSONObject args) throws Exception {
        if (!READS.contains(rpc)) throw new IOException("Unsupported read");
        checkMarket();
        if(snapshot==null) refresh();
        return marketCall(rpc,args);
    }
    private static final Set<String> ACTIONS=new HashSet<>(Arrays.asList("product_add","product_edit","product_hide","product_delete",
        "confirm","cancel","pay","pack","ship","deliver","receive_return","refund_preview","site_update"));
    public void action(String action, JSONObject data, String key) throws Exception {
        if(!ACTIONS.contains(action)) throw new IOException("Unsupported action");
        refresh();
        marketCall("account_action",obj("p_action",action,"p_data",data,"p_key",key));
    }
    public void send(String thread, String text, String key) throws Exception {
        if(text.trim().isEmpty() || text.length()>2000) throw new IOException("মেসেজ ১–২০০০ অক্ষর।");
        refreshRole();
        marketCall("market_chat_send",obj("p_thread",thread,"p_text",text,"p_key",key));
    }
    public void markRead(String thread,long through) throws Exception {
        if(through<=0)return;
        refreshRole();
        marketCall("market_chat_mark_read",obj("p_thread",thread,"p_through",through));
    }
    private void refreshRole() throws Exception { checkMarket(); if(snapshot==null)refresh(); }
    public JSONObject ask(String text, JSONArray history) throws Exception {
        if(text.trim().isEmpty() || text.length()>1200) throw new IOException("প্রশ্ন ১–১২০০ অক্ষর।");
        refresh();
        JSONObject result=(JSONObject)transport.call(Project.BRAIN,"/api/agent/chat",
            obj("shopId",String.valueOf(shop),"mode","owner","message",text,"history",history),access(Project.MAIN),access(Project.MARKET));
        if(!"owner".equals(result.optString("mode")) || result.optString("reply").isEmpty()) throw new IOException("AI উত্তর পাওয়া যায়নি।");
        return result;
    }
    private static final Set<String> ORDERS=new HashSet<>(Arrays.asList("confirm","cancel","pay","pack","ship","deliver","receive_return","refund_preview"));
    public void approve(JSONObject proposal) throws Exception {
        String action=proposal.getString("action"),key=proposal.getString("key");
        UUID.fromString(key);
        JSONObject data=proposal.getJSONObject("data");
        refresh(); // Revalidate both identities and the owner-selected shop before any write.
        if(ORDERS.contains(action)) {
            JSONObject old=proposal.getJSONObject("old");
            if(!(old.get("status") instanceof String) || !(old.get("paid") instanceof Boolean) ||
                !(old.get("fulfillment_version") instanceof Number) || old.optJSONArray("fulfillment_events")==null)
                throw new IOException("Invalid order snapshot");
            marketCall("account_agent_order",obj("p_action",action,"p_data",data,"p_expected",old,"p_key",key));
        } else if("coupon_save".equals(action)) marketCall("account_coupon_save",obj("p_data",data,"p_key",key));
        else if("product_variant".equals(action)) marketCall("account_product_variant",obj("p_id",data.get("id"),"p_revision",data.get("revision"),
            "p_family",data.get("family"),"p_size",data.get("size"),"p_color",data.get("color"),"p_key",key));
        else if(Arrays.asList("product_add","product_edit","product_hide","product_delete").contains(action))
            marketCall("account_action",obj("p_action",action,"p_data",data,"p_key",key));
        else throw new IOException("Unsupported AI proposal");
    }
    public void saveInstructions(JSONObject args) throws Exception {
        refresh(); marketCall("market_ai_instructions_save",args);
    }
    public void logout() {
        try { if(market!=null)transport.call(Project.MARKET,"/auth/v1/logout?scope=local",obj(),market.optString("access_token"),null); }catch(Exception ignored){}
        try { if(main!=null)transport.call(Project.MAIN,"/auth/v1/logout?scope=local",obj(),main.optString("access_token"),null); }catch(Exception ignored){}
        clear();
    }
    private void disconnectLocal(){ market=null; marketUid=null; snapshot=null; }
    public void clear(){main=null; uid=null; email=null; shop=0; disconnectLocal();}
    public String email(){ return email; }
    public long shop(){return shop;}
    public boolean connected(){return snapshot!=null && main!=null && market!=null;}
    public JSONObject snapshot(){return snapshot;}
    public JSONObject exportSession() throws Exception {
        return obj("main",main==null?JSONObject.NULL:main,"market",market==null?JSONObject.NULL:market,
            "uid",uid==null?JSONObject.NULL:uid,"email",email==null?JSONObject.NULL:email,"marketUid",marketUid==null?JSONObject.NULL:marketUid,"shop",shop);
    }
    public JSONObject restore(JSONObject saved) throws Exception {
        clear(); main=saved.optJSONObject("main"); market=saved.optJSONObject("market");
        uid=saved.optString("uid"); email=saved.optString("email"); marketUid=saved.optString("marketUid"); shop=saved.optLong("shop");
        try {return refresh();} catch(Exception e){snapshot=null; throw e;}
    }
}
