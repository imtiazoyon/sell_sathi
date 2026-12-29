import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import java.time.*;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;
public final class Phase4DashboardTest {
    static void yes(boolean b,String label){if(!b)throw new AssertionError(label);}
    public static void main(String[] args)throws Exception{
        String t="00000000-0000-4000-8000-000000000001",at="2026-12-29T02:00:00Z";JSONArray messages=new JSONArray();for(int i=0;i<50;i++)messages.put(obj("thread_id",t,"id",i+1));
        JSONObject feed=obj("scope", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","as_of",at,"orders",new JSONArray().put(obj("id",1,"created_at",at,"status","pending")),"messages",messages,"low_stock",new JSONArray().put(obj("id",42,"stock",2,"revision",1)));
        JSONArray conv=new JSONArray().put(obj("id",t,"last_buyer_message_id",101,"unread_count",101,"last_message_at",at,"buyer_name","Never retained","preview","Never retained"));
        MarketNotices n=MarketNotices.parse(feed,conv);yes(n.rows.size()==3&&n.unreadThreads==1&&n.unreadMessages==101,"101 messages grouped as one thread plus separate order/stock");yes(n.filtered(MarketNotices.Kind.MESSAGE,true).size()==1,"unread filter");
        JSONObject newer=obj("id",t,"last_buyer_message_id",102,"unread_count",102,"last_message_at",at);conv.put(newer);n=MarketNotices.parse(feed,conv);yes(n.unreadThreads==1&&n.unreadMessages==102,"dedup latest thread");
        yes(AutomationSnapshot.threshold("১২৩")==123,"Bangla threshold");try{AutomationSnapshot.threshold("1000001");throw new AssertionError();}catch(java.io.IOException expected){}
        AutomationSnapshot a=AutomationSnapshot.parse(obj("role","owner","enabled",true,"threshold",3,"metrics",obj("low_stock",new JSONArray()),"last_run",obj("checked_at",at,"alerts",obj("low_stock",new JSONArray()))));yes(a.enabled&&a.threshold==3&&a.checkedAt!=null,"authoritative last run");
        try{AutomationSnapshot.parse(obj("role","staff","enabled",true,"threshold",3,"metrics",obj("low_stock",new JSONArray())));throw new AssertionError();}catch(java.io.IOException expected){}
        JSONObject paid=obj("id",1,"status","confirmed","paid",true,"total",50.75,"discount_amount",0.25,"fulfillment_version",1,"fulfillment_status","delivered","fulfillment_events",new JSONArray().put(obj("event","cod_recorded_preview","at","2026-12-01T02:00:00Z")));
        JSONObject unknown=obj("id",2,"status","confirmed","paid",true,"total",99);JSONObject pending=obj("id",3,"status","pending","paid",false);
        DashboardMetrics m=DashboardMetrics.of(new JSONArray().put(obj("active",true,"stock",2)).put(obj("active",true,"stock",10)),new JSONArray().put(paid).put(unknown).put(pending),new JSONArray(),LocalDate.of(2026,12,29));yes(m.sales.toPlainString().equals("50.50")&&m.undated==1&&m.stock==12&&m.low==1&&m.pending==1,"exact decimals and recorded-date totals");
        System.out.println("PASS grouped Market notifications, exact paid monthly dashboard, original-shop rule validation and server timestamp");
    }
}
