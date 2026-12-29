import com.salessathi.frontend.nativeapp.data.ControllerApi;
import com.salessathi.frontend.nativeapp.data.ControllerApi.Project;
import java.io.IOException;
import org.json.*;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;

public final class NativeControllerApiTest {
    static void yes(boolean value,String label){if(!value)throw new AssertionError(label);}
    interface Work{void run()throws Exception;}
    static void blocked(Work work,String label)throws Exception{boolean denied=false;try{work.run();}catch(Exception e){denied=true;}yes(denied,label);}
    static final class Fake implements ControllerApi.Transport {
        String email="owner@example.test",marketEmail=email,role="admin",mainRole="owner";
        boolean failRefresh=false,denyRead=false,denyAuth=false,proofMissing=false,proofTemporary=false,authOnce=false,ownersOffline=false,snapshotDenied=false;long now=100000;
        String workspace="00000000-0000-4000-8000-000000000006";int snapshots=0,proofs=0,refreshes=0;
        int writes=0,ai=0,productRevision=2,productStock=3;String bulkKey=null;boolean loseBulkResponse=false;JSONArray bulkRows=null;String lastRpc,lastKey;JSONObject last;
        @Override public Object call(Project project,String path,JSONObject body,String token,String marketToken)throws Exception{
            String prefix=project==Project.MAIN?"M":project==Project.MARKET?"E":"B";
            if(path.contains("grant_type=password")){yes(token==null&&marketToken==null,"login no credentials header");return obj("access_token",prefix+"tok","refresh_token",prefix+"ref","expires_at",now+300);}
            if(path.contains("grant_type=refresh_token")){refreshes++;if(failRefresh)throw new IOException("Network");yes((prefix+"ref").equals(body.getString("refresh_token")),"refresh token separation");return obj("access_token",prefix+"tok","refresh_token",prefix+"ref","expires_at",now+300);}
            if(project==Project.BRAIN){yes("Mtok".equals(token)&&"Etok".equals(marketToken),"Worker receives matched distinct tokens");
                yes("owner".equals(body.getString("mode"))&&"7".equals(body.getString("shopId")),"owner mode scoped");
                ai++;return obj("mode","owner","reply","প্রস্তাব", "proposal",obj("action","product_edit","description","Edit","key","00000000-0000-4000-8000-000000000001","data",obj("id",42,"revision",2,"stock",5)));}
            yes((prefix+"tok").equals(token)&&marketToken==null,"project token");
            if(path.equals("/auth/v1/user")&&(denyAuth||authOnce)){authOnce=false;throw new ControllerApi.HttpError(401,"bad_jwt");}
            if(path.equals("/auth/v1/user"))return obj("id",prefix+"uid","email",project==Project.MAIN?email:marketEmail,"email_confirmed_at","2026-12-01");
            if(path.endsWith("ss_agent_snapshot")||path.endsWith("ss_agent_set_rules")||path.endsWith("ss_agent_run")){yes(project==Project.MAIN&&marketToken==null&&body.getLong("p_shop")==7,"original shop rule only MAIN");return obj("role","owner","enabled",path.endsWith("ss_agent_set_rules")&&body.optBoolean("p_enabled"),"threshold",body.optInt("p_threshold",5),"metrics",obj("low_stock",new JSONArray()),"last_run",JSONObject.NULL);}
            if(path.endsWith("ss_shops")&&ownersOffline)throw new IOException("Temporary network");
            if(path.endsWith("ss_shops"))return new JSONArray().put(obj("id",7,"role",mainRole,"name","Store")).put(obj("id",8,"role","staff"));
            if(path.endsWith("controller_connector_identity")){proofs++;if(proofMissing)throw new ControllerApi.HttpError(404,"PGRST202");if(proofTemporary)throw new ControllerApi.HttpError(429,"rate_limit");if(!"admin".equals(role))throw new ControllerApi.HttpError(403,"42501");return obj("protocol","salessathi-market-controller","version",1,"workspace_id",workspace);}
            if(path.endsWith("account_snapshot")){snapshots++;if(snapshotDenied)throw new ControllerApi.HttpError(403,"42501");return obj("role",role,"email",marketEmail,"products",new JSONArray().put(obj("id",42,"revision",productRevision,"stock",productStock,"title","Fixture","category","fixture","description","","price",10,"active",true)),"orders",new JSONArray());}
            if(path.contains("logout"))return JSONObject.NULL;
            if(path.endsWith("account_bulk_catalog")){String key=body.getString("p_key");JSONArray rows=body.getJSONArray("p_rows");if(key.equals(bulkKey)){yes(rows.similar(bulkRows),"exact retry payload");return obj("updated",1,"created",0,"skipped",0);}bulkKey=key;bulkRows=rows;productRevision++;productStock=rows.getJSONObject(0).getInt("stock");writes++;if(loseBulkResponse){loseBulkResponse=false;throw new IOException("response lost");}return obj("updated",1,"created",0,"skipped",0);}
            if(path.endsWith("market_chat_list")){if(denyRead)throw new ControllerApi.HttpError(403,"42501");return new JSONArray();}
            if(path.endsWith("market_chat_history"))return obj("messages",new JSONArray(),"has_more",false);
            if(path.endsWith("market_voice_call_records"))return new JSONArray().put(obj("id","same","duration_seconds",5));
            if(path.endsWith("market_human_call_history"))return new JSONArray().put(obj("id","same","kind","ai")).put(obj("id","other","kind","human","direction","admin"));
            if(path.endsWith("controller_native_chat_send"))throw new ControllerApi.HttpError(404,"PGRST202");lastRpc=path;last=body;lastKey=body.optString("p_key");writes++;if(path.endsWith("market_chat_send"))return obj("thread_id",body.getString("p_thread"),"sender_role","admin","body",body.getString("p_text"),"id",1,"sent_at","2026-12-29T00:00:00Z");if(path.endsWith("account_agent_order"))return obj("order_id",body.getJSONObject("p_data").getLong("order_id"),"action",body.getString("p_action"));if(path.endsWith("account_coupon_save"))return obj("code",body.getJSONObject("p_data").getString("code"),"revision",body.getJSONObject("p_data").getLong("revision")+1);return obj("ok",true);
        }
    }
    public static void main(String[] args)throws Exception {
        Fake f=new Fake();ControllerApi api=new ControllerApi(f,()->f.now*1000);
        blocked(()->api.read("market_chat_list",obj()),"unauthenticated read");
        yes(api.login(f.email,"sample").length()==1,"staff filtered");
        blocked(()->api.selectShop(8),"staff shop denied");api.selectShop(7);
        f.role="buyer";blocked(()->api.connectMarket("sample"),"buyer denied");
        f.role="admin";f.marketEmail="different@example.test";blocked(()->api.connectMarket("sample"),"mismatched email denied");
        f.marketEmail=f.email;yes(api.connectMarket("sample").getJSONArray("products").length()==1,"Market source");
        blocked(()->api.read("arbitrary_rpc",obj()),"read allowlist");
        blocked(()->api.action("pay",obj(),"00000000-0000-4000-8000-000000000001"),"direct unguarded order denied");
        blocked(()->api.action("checkout",obj(),"00000000-0000-4000-8000-000000000001"),"buyer-style mutation denied");
        yes(!api.automationSnapshot().enabled,"original automation default off");yes(api.setAutomation(true,3).enabled,"owner-scoped automation setup");
        JSONObject reply=api.ask("স্টক ৫ করো",new JSONArray());yes(f.ai==1&&f.writes==0,"ask does not mutate");
        api.approve(reply.getJSONObject("proposal"));yes(f.writes==1&&f.lastRpc.endsWith("account_action")&&f.last.getJSONObject("p_data").getInt("revision")==2,"exact approved revision");
        JSONObject before=obj("status","pending","paid",false,"fulfillment_version",1,"fulfillment_status","pending","refund_status","none","fulfillment_events",new JSONArray());
        api.approve(obj("action","confirm","key","00000000-0000-4000-8000-000000000002","data",obj("order_id",12),"old",before));
        yes(f.lastRpc.endsWith("account_agent_order")&&f.last.getJSONObject("p_expected").similar(before),"guarded order");
        blocked(()->api.approve(obj("action","pay","key","00000000-0000-4000-8000-000000000003","data",obj("order_id",1))),"no unguarded AI approval");
        api.send("00000000-0000-4000-8000-000000000007","Human reply","00000000-0000-4000-8000-000000000004");yes(f.lastRpc.endsWith("market_chat_send")&&"Human reply".equals(f.last.getString("p_text"))&&!f.last.has("sender_role"),"human sender server-derived");
        JSONArray records=api.readCallHistory("00000000-0000-4000-8000-000000000005");
        yes(records.length()==2&&records.getJSONObject(0).optInt("duration_seconds")==5,"read-only call history de-duplicates AI records");
        blocked(()->api.readCallHistory("not-uuid"),"reject invalid thread identifier");
        int snapshotsBefore=f.snapshots;api.read("market_chat_list",obj());yes(f.snapshots==snapshotsBefore,"narrow admin preflight avoids full catalog download");
        f.denyRead=true;blocked(()->api.read("market_chat_list",obj()),"business permission denial");yes(api.connected(),"business 403 does not erase healthy session");f.denyRead=false;
        JSONObject saved=api.exportSession();yes(!saved.toString().contains("sample"),"no password exported");
        ControllerApi restored=new ControllerApi(f,()->f.now*1000);restored.restore(saved);yes(restored.connected(),"restore revalidates identities");
        f.mainRole="staff";int beforeWrites=f.writes;blocked(()->restored.approve(reply.getJSONObject("proposal")),"revoked owner denied");
        yes(beforeWrites==f.writes,"no revoked mutation");f.mainRole="owner";restored.restore(saved);
        f.now+=500;f.failRefresh=true;blocked(restored::refresh,"temporary network error");yes(restored.exportSession().optJSONObject("main")!=null,"network failure retains session");
        f.failRefresh=false;restored.refresh();yes(restored.connected(),"refresh recovers");
        f.denyAuth=true;blocked(restored::refresh,"auth endpoint invalid token");yes(restored.invalidated()&&!restored.hasCredentials(),"confirmed authentication failure invalidates session");f.denyAuth=false;
        restored.restore(saved);
        f.proofTemporary=true;blocked(()->restored.read("market_chat_list",obj()),"temporary proof failure");yes(restored.hasCredentials()&&restored.connected(),"temporary failure retains session");f.proofTemporary=false;
        int calls=f.refreshes;f.authOnce=true;restored.read("market_chat_list",obj());yes(f.refreshes==calls+1&&restored.connected(),"server-expired token: GET retried once");
        f.role="buyer";beforeWrites=f.writes;blocked(()->restored.send("00000000-0000-4000-8000-000000000007","x","00000000-0000-4000-8000-000000000009"),"revoked Market role blocks buyer-shaped write");yes(f.writes==beforeWrites&&restored.hasMainCredentials()&&!restored.hasCredentials(),"main owner preserved, market revoked");f.role="admin";
        ControllerApi partial=new ControllerApi(f,()->f.now*1000);ControllerApi.Recovery stage=partial.recover(restored.exportSession());yes(stage.stage==ControllerApi.RecoveryStage.CONNECT&&partial.hasMainCredentials(),"partial verified owner recovered to Market connect");
        partial.connectMarket("sample");f.workspace="00000000-0000-4000-8000-000000000008";blocked(()->partial.read("market_chat_list",obj()),"workspace pin mismatch");yes(partial.hasMainCredentials()&&!partial.hasCredentials(),"wrong workspace safely disconnected");f.workspace="00000000-0000-4000-8000-000000000006";
        f.proofMissing=true;ControllerApi legacy=new ControllerApi(f,()->f.now*1000);legacy.login(f.email,"sample");legacy.selectShop(7);legacy.connectMarket("sample");int old=f.snapshots;legacy.read("market_chat_list",obj());yes(f.snapshots==old+1,"missing narrow preflight falls back to role snapshot");f.role="buyer";blocked(()->legacy.read("market_chat_list",obj()),"legacy revoked admin denied");f.role="admin";f.proofMissing=false;
        f.ownersOffline=true;ControllerApi loginWait=new ControllerApi(f,()->f.now*1000);blocked(()->loginWait.login(f.email,"sample"),"owner list connection down");yes(loginWait.hasMainCredentials(),"verified main token retained on list failure");f.ownersOffline=false;yes(loginWait.recover(loginWait.exportSession()).stage==ControllerApi.RecoveryStage.SHOPS,"partial owner selection resumes");
        restored.restore(saved);f.snapshotDenied=true;blocked(restored::refresh,"snapshot admin permission denied");yes(restored.hasMainCredentials()&&!restored.hasCredentials(),"definitive admin snapshot denial clears Market only");f.snapshotDenied=false;
        restored.restore(saved);JSONArray proposed=new JSONArray().put(obj("id",42,"revision",2,"title","Fixture","category","fixture","description","","price",10,"stock",5,"active",true,"expected_stock",3));String batchKey="00000000-0000-4000-8000-000000000042";int bulkBefore=f.writes;f.loseBulkResponse=true;blocked(()->restored.bulkCatalog(proposed,batchKey,7,restored.marketWorkspace()),"lost response");yes(f.writes==bulkBefore+1&&f.productStock==5,"first batch actually committed");yes(restored.bulkCatalog(proposed,batchKey,7,restored.marketWorkspace()).optInt("updated")==1&&f.writes==bulkBefore+1,"exact key recovery not duplicate");
        JSONArray changed=new JSONArray().put(new JSONObject(proposed.getJSONObject(0).toString()).put("stock",6));blocked(()->restored.bulkCatalog(changed,batchKey,7,restored.marketWorkspace()),"same key changed payload refused");
        restored.logout();blocked(restored::refresh,"logout removes auth");
        System.out.println("PASS native authenticated project separation, mismatched/guest/staff denial, guarded approval, chat attribution, refresh recovery, logout");
    }
}
