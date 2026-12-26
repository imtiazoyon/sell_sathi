import com.salessathi.frontend.nativeapp.data.ControllerApi;
import com.salessathi.frontend.nativeapp.data.ControllerApi.Project;
import java.util.*;
import java.io.IOException;
import org.json.*;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;

public final class NativeControllerApiTest {
    static void yes(boolean value,String label){if(!value)throw new AssertionError(label);}
    interface Work{void run()throws Exception;}
    static void blocked(Work work,String label)throws Exception{boolean denied=false;try{work.run();}catch(Exception e){denied=true;}yes(denied,label);}
    static final class Fake implements ControllerApi.Transport {
        String email="owner@example.test",marketEmail=email,role="admin",mainRole="owner";
        boolean failRefresh=false;long now=100000;
        int writes=0,ai=0;String lastRpc,lastKey;JSONObject last;
        @Override public Object call(Project project,String path,JSONObject body,String token,String marketToken)throws Exception{
            String prefix=project==Project.MAIN?"M":project==Project.MARKET?"E":"B";
            if(path.contains("grant_type=password")){yes(token==null&&marketToken==null,"login no credentials header");return obj("access_token",prefix+"tok","refresh_token",prefix+"ref","expires_at",now+300);}
            if(path.contains("grant_type=refresh_token")){if(failRefresh)throw new IOException("Network");yes((prefix+"ref").equals(body.getString("refresh_token")),"refresh token separation");return obj("access_token",prefix+"tok","refresh_token",prefix+"ref","expires_at",now+300);}
            if(project==Project.BRAIN){yes("Mtok".equals(token)&&"Etok".equals(marketToken),"Worker receives matched distinct tokens");
                yes("owner".equals(body.getString("mode"))&&"7".equals(body.getString("shopId")),"owner mode scoped");
                ai++;return obj("mode","owner","reply","প্রস্তাব", "proposal",obj("action","product_edit","description","Edit","key","00000000-0000-4000-8000-000000000001","data",obj("id",42,"revision",2,"stock",5)));}
            yes((prefix+"tok").equals(token)&&marketToken==null,"project token");
            if(path.equals("/auth/v1/user"))return obj("id",prefix+"uid","email",project==Project.MAIN?email:marketEmail,"email_confirmed_at","2026-12-01");
            if(path.endsWith("ss_shops"))return new JSONArray().put(obj("id",7,"role",mainRole,"name","Store")).put(obj("id",8,"role","staff"));
            if(path.endsWith("account_snapshot"))return obj("role",role,"email",marketEmail,"products",new JSONArray().put(obj("id",42,"revision",2,"stock",3)),"orders",new JSONArray());
            if(path.contains("logout"))return JSONObject.NULL;
            if(path.endsWith("market_chat_list"))return new JSONArray();
            if(path.endsWith("market_chat_history"))return obj("messages",new JSONArray(),"has_more",false);
            lastRpc=path;last=body;lastKey=body.optString("p_key");writes++;return obj("ok",true);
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
        blocked(()->api.action("checkout",obj(),"00000000-0000-4000-8000-000000000001"),"buyer-style mutation denied");
        JSONObject reply=api.ask("স্টক ৫ করো",new JSONArray());yes(f.ai==1&&f.writes==0,"ask does not mutate");
        api.approve(reply.getJSONObject("proposal"));yes(f.writes==1&&f.lastRpc.endsWith("account_action")&&f.last.getJSONObject("p_data").getInt("revision")==2,"exact approved revision");
        JSONObject before=obj("status","pending","paid",false,"fulfillment_version",1,"fulfillment_status","pending","refund_status","none","fulfillment_events",new JSONArray());
        api.approve(obj("action","confirm","key","00000000-0000-4000-8000-000000000002","data",obj("order_id",12),"old",before));
        yes(f.lastRpc.endsWith("account_agent_order")&&f.last.getJSONObject("p_expected").similar(before),"guarded order");
        blocked(()->api.approve(obj("action","pay","key","00000000-0000-4000-8000-000000000003","data",obj("order_id",1))),"no unguarded AI approval");
        api.send("thread","Human reply","00000000-0000-4000-8000-000000000004");yes(f.lastRpc.endsWith("market_chat_send")&&"Human reply".equals(f.last.getString("p_text"))&&!f.last.has("sender_role"),"human sender server-derived");
        JSONObject saved=api.exportSession();yes(!saved.toString().contains("sample"),"no password exported");
        ControllerApi restored=new ControllerApi(f,()->f.now*1000);restored.restore(saved);yes(restored.connected(),"restore revalidates identities");
        f.mainRole="staff";int beforeWrites=f.writes;blocked(()->restored.approve(reply.getJSONObject("proposal")),"revoked owner denied");
        yes(beforeWrites==f.writes,"no revoked mutation");f.mainRole="owner";restored.restore(saved);
        f.now+=500;f.failRefresh=true;blocked(restored::refresh,"temporary network error");yes(restored.exportSession().optJSONObject("main")!=null,"network failure retains session");
        f.failRefresh=false;restored.refresh();yes(restored.connected(),"refresh recovers");
        restored.logout();blocked(restored::refresh,"logout removes auth");
        System.out.println("PASS native authenticated project separation, mismatched/guest/staff denial, guarded approval, chat attribution, refresh recovery, logout");
    }
}
