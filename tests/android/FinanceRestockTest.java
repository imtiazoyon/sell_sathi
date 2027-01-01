import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import java.time.*;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;
public final class FinanceRestockTest {
 static void yes(boolean b,String s){if(!b)throw new AssertionError(s);}
 interface Work{void run()throws Exception;}
 static void deny(Work w)throws Exception{try{w.run();throw new AssertionError("unexpected allow");}catch(java.io.IOException expected){}}
 static JSONObject order(int id,int ver,String status,String refund,String... times)throws Exception{JSONArray events=new JSONArray();for(String t:times)events.put(obj("event","cod_recorded_preview","at",t));return obj("id",id,"status","confirmed","paid",true,"fulfillment_version",ver,"fulfillment_status",status,"refund_status",refund,"fulfillment_events",events,"items",new JSONArray().put(obj("product_id",1,"quantity",2)));}
 public static void main(String[] args)throws Exception{
  yes(FinancePolicy.inputAmount("১০০.২৫",false).toPlainString().equals("100.25"),"Bangla exact cents");deny(()->FinancePolicy.inputAmount("1e5",true));deny(()->FinancePolicy.inputAmount("0",false));deny(()->FinancePolicy.inputAmount("100000000.01",true));yes(FinancePolicy.reportAmount(obj("x","1E+100"),"x")==null,"huge exponent rejected");yes(FinancePolicy.cost(1,0,"",true).isNull("p_cost"),"clear remains null");
  JSONObject r=obj("days",7,"from","2026-12-23","to","2026-12-29","products",new JSONArray(),"expense_rows",new JSONArray(),"net_sales",500,"delivery_fees",60,"known_cogs","100.25","expenses",50,"refunds_recorded",0,"pending_refunds",0,"missing_cost_lines",0,"missing_cost_units",0,"paid_orders",1,"undated_paid",0,"return_orders",0,"expense_count",1,"net_result","409.75");
  for (int days : new int[]{7,30,90}) {
   JSONObject sample = new JSONObject(r.toString());
   sample.put("days",days).put("from",LocalDate.parse("2026-12-29").minusDays(days-1).toString());
   yes(FinancePolicy.parse(sample,days).net.toPlainString().equals("409.75"),"profit by period");
   sample.put("expenses",500).put("net_result","-40.25");
   yes(FinancePolicy.parse(sample,days).net.signum()<0,"loss by period");
   sample.put("net_sales",0).put("delivery_fees",0).put("known_cogs",0).put("expenses",0).put("net_result",0);
   yes(FinancePolicy.parse(sample,days).net.signum()==0,"zero income");
   for(String flag:new String[]{"missing_cost_lines","undated_paid","return_orders"}){
    sample.put(flag,1);
    yes(FinancePolicy.parse(sample,days).net==null,"incomplete: "+flag);
    sample.put(flag,0);
   }
  }
  yes(FinancePolicy.parse(r,7).complete,"complete exact result");r.put("net_result",400);deny(()->FinancePolicy.parse(r,7));r.put("missing_cost_lines",1);yes(FinancePolicy.parse(r,7).net==null,"missing costs suppressed");deny(()->FinancePolicy.expense("11000000-0000-4000-8000-000000000001","2026-12-30","rent","test","10",LocalDate.of(2026,12,29)));
  JSONArray orders=new JSONArray().put(order(1,1,"delivered","none","2026-12-22T18:00:00Z")).put(order(2,1,"delivered","none","2026-12-28T18:00:00Z")).put(order(3,1,"delivered","none","2026-12-21T17:59:59Z")).put(order(4,1,"delivered","none","2026-12-30T01:00:00Z")).put(order(5,1,"delivered","none","2026-12-24T00:00:00Z","2026-12-24T00:00:01Z")).put(order(6,1,"returned","pending_preview","2026-12-24T00:00:00Z")).put(order(7,0,"","none"));
  JSONArray audit=new JSONArray().put(obj("kind","pay","created_at","2026-12-24T00:00:00Z","result",obj("order_id",7))).put(obj("kind","pay","created_at","2026-12-24T00:01:00Z","result",obj("order_id",7)));
  JSONObject s=obj("products",new JSONArray().put(obj("id",1,"title","Fixture","active",true,"stock",5)).put(obj("id",2,"title","Unknown","active",true,"stock",JSONObject.NULL)),"orders",orders,"audit",audit);
  RestockAnalysis a=RestockAnalysis.build(s,7,Instant.parse("2026-12-29T05:00:00Z"));yes(a.units==2&&a.previous==2&&a.partialToday==2&&a.undatedOrders==3&&a.unresolved==1,"closed window, prior, today, ambiguous/future/refund");yes(a.rows.get(0).flag==RestockAnalysis.Flag.REVIEW&&a.rows.get(0).pace==null,"review not forecast");
  System.out.println("PASS exact finance decimals and unknown result, strict inputs, Bangladesh closed-day restock windows, future/ambiguous/refund exclusion");
 }
}
