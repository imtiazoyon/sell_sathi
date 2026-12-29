import com.salessathi.frontend.nativeapp.data.NativeAnalytics;
import org.json.*;
import java.time.LocalDate;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;
public final class NativeAnalyticsTest {
    static void yes(boolean v,String label){if(!v)throw new AssertionError(label);}
    static JSONObject order(long id,String status,String stage,boolean paid,String at,JSONArray items)throws Exception{
        return obj("id",id,"status",status,"fulfillment_version",1,"fulfillment_status",stage,"paid",paid,
            "total",100,"discount_amount",10,"items",items,"fulfillment_events",at==null?new JSONArray():new JSONArray().put(obj("event","cod_recorded_preview","at",at)));
    }
    static JSONObject item(int id,long n)throws Exception{return obj("product_id",id,"title","SKU "+id,"quantity",n,"price",10);}
    public static void main(String[] args)throws Exception{
        LocalDate now=LocalDate.of(2026,12,28);
        JSONObject a=order(9,"confirmed","delivered",true,"2026-12-21T18:01:00Z",new JSONArray().put(item(1,8)).put(item(2,2)));
        JSONObject b=order(10,"confirmed","delivered",true,null,new JSONArray().put(item(3,6)));
        JSONObject c=order(11,"confirmed","returned",true,"2026-12-26T01:00:00Z",new JSONArray().put(item(4,100)));
        JSONObject d=order(12,"pending","pending",false,null,new JSONArray().put(item(5,200)));
        JSONObject e=order(13,"confirmed","delivered",true,null,new JSONArray().put(item(6,2)));
        JSONObject f=order(14,"confirmed","delivered",true,"2026-12-21T17:59:00Z",new JSONArray().put(item(7,300)));
        JSONArray orders=new JSONArray().put(a).put(b).put(c).put(d).put(e).put(f);
        JSONArray audit=new JSONArray().put(obj("kind","pay","result",obj("order_id",10),"created_at","2026-12-25T12:00:00Z"));
        JSONArray products=new JSONArray();for(int i=1;i<=7;i++)products.put(obj("id",i,"active",true));
        NativeAnalytics.Sales sale=NativeAnalytics.sales(orders,products,audit,7,now);
        yes(sale.high.size()==2&&sale.high.get(0).id==1&&sale.high.get(0).units==8,"paid date Dhaka and units");
        yes(sale.high.get(1).id==3&&sale.low.size()==1&&sale.low.get(0).id==2,"audit fallback, disjoint chart");
        yes(sale.unrecorded==4&&sale.undated==1,"unknown payment and no-sample sales separately counted");
        yes(NativeAnalytics.sales(orders,products,audit,30,now).high.get(0).id==7,"range selector");
        yes(NativeAnalytics.merchandise(a)==90,"discount handling");
        yes(NativeAnalytics.orderGroup(a).equals("confirmed")&&NativeAnalytics.orderGroup(d).equals("pending")&&NativeAnalytics.orderGroup(c).equals("cancelled"),"3 groups");
        yes(NativeAnalytics.orderGroup(obj("status","unknown")).equals("pending"),"unknown status remains visible");
        System.out.println("PASS native order tabs, Asia/Dhaka paid-date chart, return exclusion, discount, undated/zero-sales warnings");
    }
}
