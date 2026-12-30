import com.salessathi.frontend.nativeapp.data.*;
import com.salessathi.frontend.nativeapp.ui.ControllerNavigation;
import com.salessathi.frontend.nativeapp.ui.ControllerNavigation.Route;
import org.json.*;
import java.io.IOException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;

public final class ControllerPolicyInteropTest {
    static void yes(boolean value,String label) { if(!value)throw new AssertionError(label); }
    interface Checked {void run()throws Exception;}
    static void rejected(Checked op,String label)throws Exception{
        try{op.run();throw new AssertionError(label);}catch(IOException expected){}
    }
    public static void main(String[] args)throws Exception{
        JSONObject main=obj("access_token","synthetic-access","refresh_token","synthetic-refresh","expires_at",1000,"password","must-not-store");
        JSONObject session=obj("main",main,"uid","fixture-owner","email","OWNER@example.invalid","shop",1,"untrusted","ignored");
        JSONObject safe=SessionRecord.sanitize(session);
        yes(safe.getInt("version")==2&&safe.getString("email").equals("owner@example.invalid")&&
            safe.getJSONObject("main").length()==3&&safe.length()==8&&!safe.toString().contains("must-not-store"),"session allowlist");
        yes(SessionRecord.sanitize(null)==null&&SessionRecord.sanitize(new JSONObject())==null,"missing session");
        rejected(()->SessionRecord.tokens(obj("access_token","bad\nheader","refresh_token","synthetic","expires_at",1000)),"reject header injection");
        rejected(()->SessionRecord.sanitize(obj("version",3)),"unsupported saved schema");
        rejected(()->SessionRecord.sanitize(obj("main",main,"uid","owner","email","owner@example.invalid","shop",0,"market",main,"marketUid","buyer")),"market must belong to a shop");

        String token="synthetic-access";
        TransportPolicy.verify(ControllerApi.Project.MAIN,"/rest/v1/rpc/ss_shops",true,token,null);
        TransportPolicy.verify(ControllerApi.Project.MARKET,"/rest/v1/rpc/account_snapshot",true,token,null);
        TransportPolicy.verify(ControllerApi.Project.BRAIN,"/api/agent/chat",true,token,"market-synthetic");
        rejected(()->TransportPolicy.verify(ControllerApi.Project.MAIN,"/rest/v1/rpc/account_snapshot",true,token,null),"cross project route");
        rejected(()->TransportPolicy.verify(ControllerApi.Project.MARKET,"/rest/v1/rpc/market_ai_claim",true,token,null),"AI writer unavailable");
        rejected(()->TransportPolicy.verify(ControllerApi.Project.BRAIN,"/api/agent/voice-demo-native",true,token,token),"native writer/mint unavailable");
        rejected(()->TransportPolicy.verify(ControllerApi.Project.MARKET,"/auth/v1/user",false,"bad\r\nheader",null),"invalid token");
        yes(ControllerNavigation.safeRememberedRoot(null)==Route.HOME&&ControllerNavigation.safeRememberedRoot("PRODUCT_EDIT")==Route.HOME,"safe restoration");
        ControllerNavigation nav=new ControllerNavigation();
        yes(nav.open(Route.PRODUCT_EDIT,false)==Route.LOGIN&&nav.previous(false,false)==null,"auth route guard");
        yes(nav.open(Route.CONNECT,false)==Route.CONNECT&&nav.previous(false,true)==Route.SHOPS,"connect back");
        yes(nav.open(Route.VARIANT,true)==Route.VARIANT&&nav.previous(true,true)==Route.PRODUCTS,"editor parent");
        yes(nav.open(Route.ORDERS,true)==Route.ORDERS&&nav.previous(true,true)==Route.HOME,"single top-level trail");
        yes(nav.open(Route.HOME,true)==Route.HOME&&nav.previous(true,true)==null,"exit not logout");

        String thread="00000000-0000-4000-8000-000000000001",now="2026-12-29T08:00:00Z";
        JSONObject row=obj("id",thread,"buyer_name","Synthetic","preview","পানি","unread_count",1,"last_buyer_message_id",5,"last_message_at",now,"human_until",now,"last_role","buyer");
        yes(InboxPolicy.matches(row,"পানি",InboxPolicy.Filter.UNREAD,Instant.parse(now)),"same scoped thread Bengali filter");
        JSONObject msg=obj("id",5,"sender_role","admin","body","OK","sent_at",now);
        JSONObject history=obj("thread_id",thread,"has_more",false,"messages",new JSONArray().put(msg));
        yes(InboxPolicy.history(thread,6L,history).rows.length()==1,"history cursor");
        rejected(()->InboxPolicy.history(thread,5L,history),"before cursor strict");
        rejected(()->InboxPolicy.history(thread,6L,obj("thread_id",thread,"has_more",true,"messages",new JSONArray())),"empty page cannot promise more");
        yes(InboxPolicy.receipt(thread," OK ",obj("thread_id",thread,"sender_role","admin","body","OK","id",6,"sent_at",now)).getLong("id")==6,"exact sent receipt");
        rejected(()->InboxPolicy.receipt(thread,"OK",obj("thread_id",thread,"sender_role","ai","body","OK","id",6,"sent_at",now)),"AI receipt not human");
        JSONObject feed=obj("scope",new String(new char[64]).replace('\0','a'),"as_of",now,"orders",new JSONArray().put(obj("id",7,"status","pending","created_at",now)),
            "messages",new JSONArray().put(obj("thread_id",thread)),"low_stock",new JSONArray().put(obj("id",42,"stock",2,"revision",1,"buyer_name","never-projected")));
        MarketNotices notices=MarketNotices.parse(feed,new JSONArray().put(row));
        yes(notices.unreadThreads==1&&notices.unreadMessages==1&&notices.rows.size()==3&&notices.rows.get(2).kind==MarketNotices.Kind.STOCK&&notices.rows.get(2).date==null,"grouped notice and stock sort");
        List<MarketNotices.Row> filtered=notices.filtered(null,true);yes(filtered.size()==1&&filtered.get(0).thread.equals(thread),"unread projection");
        filtered.clear();yes(notices.rows.size()==3,"filtered list independent");
        try{notices.rows.clear();throw new AssertionError("mutable notice projection");}catch(UnsupportedOperationException expected){}
        JSONObject invalidFeed=new JSONObject(feed.toString()).put("low_stock",new JSONArray()
            .put(obj("id",42,"stock",1.25,"revision",1)).put(obj("id",43,"stock","3","revision",1)));
        yes(MarketNotices.parse(invalidFeed,new JSONArray().put(row)).rows.size()==2,"integer JSON boundary");
        DashboardMetrics metrics=DashboardMetrics.of(new JSONArray().put(obj("active",true,"stock",2)),new JSONArray(),null,LocalDate.of(2026,12,29));
        yes(metrics.active==1&&metrics.low==1&&metrics.stock==2&&metrics.sales.signum()==0,"nullable audit and no false sales");

        JSONObject order=obj("status","confirmed","paid",false,"fulfillment_version",1,"fulfillment_status","shipped","refund_status","none","fulfillment_events",new JSONArray());
        yes(OrderPolicy.allowed(order).equals(java.util.Arrays.asList("deliver","receive_return")),"exact transitions");
        rejected(()->OrderPolicy.validate("receive_return",obj("order_id",8),order),"explicit restock choice");
        OrderPolicy.validate("receive_return",obj("order_id",8,"restock",false),order);
        yes(OrderPolicy.displayStatus(null).contains("read only")&&OrderPolicy.maskedPhone("01712341234").endsWith("1234"),"readonly fallback and masking");
        JSONObject coupon=CouponPolicy.build(" sample ","percent","২৫","০","","2026-01-01","2026-01-31","১০","২",true,0);
        yes(coupon.getLong("value")==25&&coupon.isNull("max_discount")&&!CouponPolicy.toggle(coupon).getBoolean("active"),"Bangla amount and explicit toggle");
        rejected(()->CouponPolicy.build("SAMPLE","percent","১০১","০","","2026-01-01","2026-01-31","১০","২",true,0),"percent cap");
        yes(StaffPolicy.grant(" OWNER@example.invalid ",true,false,null,null).getString("p_email").equals("owner@example.invalid"),"read-only permission scope");
        rejected(()->StaffPolicy.grant("owner@example.invalid",false,false,null,null),"invalid empty permissions");
        System.out.println("PASS controller Kotlin Java interop: session schema, route and logout guards, private inbox/notice/dash, order CAS, Bangla coupon, exact staff scope");
    }
}
