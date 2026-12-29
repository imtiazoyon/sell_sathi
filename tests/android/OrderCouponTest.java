import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;
public final class OrderCouponTest {
    interface Work{void run()throws Exception;}static void deny(Work w)throws Exception{try{w.run();throw new AssertionError("unexpected allow");}catch(java.io.IOException expected){}}
    static void yes(boolean b,String s){if(!b)throw new AssertionError(s);}
    static JSONObject e(String status,String fulfillment,boolean paid,String refund)throws Exception{return obj("status",status,"paid",paid,"fulfillment_version",1,"fulfillment_status",fulfillment,"refund_status",refund,"fulfillment_events",new JSONArray());}
    public static void main(String[] args)throws Exception{
        JSONObject pending=e("pending","pending",false,"none");OrderPolicy.validate("confirm",obj("order_id",1),pending);deny(()->OrderPolicy.validate("pay",obj("order_id",1),pending));deny(()->OrderPolicy.validate("confirm",obj("order_id",1,"restock",true),pending));
        JSONObject shipped=e("confirmed","shipped",false,"none");OrderPolicy.validate("receive_return",obj("order_id",1,"restock",false),shipped);deny(()->OrderPolicy.validate("receive_return",obj("order_id",1),shipped));
        JSONObject returned=e("cancelled","returned",false,"pending_preview");OrderPolicy.validate("refund_preview",obj("order_id",1),returned);deny(()->OrderPolicy.validate("cancel",obj("order_id",1),returned));yes(OrderPolicy.allowed(e("pending","delivered",false,"none")).isEmpty(),"inconsistent state fails closed");
        yes(OrderPolicy.allowed(obj("status","unknown","paid",false,"fulfillment_version",0,"fulfillment_status",JSONObject.NULL,"refund_status","none","fulfillment_events",new JSONArray())).isEmpty(),"unknown order read only");yes(OrderPolicy.maskedPhone("01712345678").equals("•••••••5678"),"default mask");
        JSONObject c=CouponPolicy.build("sale10","percent","১০","100","50","2026-12-29","2027-01-29","10","1",false,0);yes("SALE10".equals(c.optString("code"))&&c.optInt("value")==10&&!c.optBoolean("active"),"strict Bangla digits and default off");yes(CouponPolicy.validate(c).similar(c),"exact safe coupon fields");
        deny(()->CouponPolicy.build("BAD","percent","101","0","","2026-12-29","2027-01-29","1","2",true,0));deny(()->CouponPolicy.build("BAD","fixed","10","0","","2026-02-30","2027-01-29","1","1",true,0));deny(()->CouponPolicy.build("BAD","fixed","0","0","","2026-12-29","2027-01-29","1","1",true,0));deny(()->CouponPolicy.validate(new JSONObject(c.toString()).put("coupon_owner","unauthorized")));
        System.out.println("PASS true order transition, exact expected/restock guards, masked delivery, strict sample coupon fields and invalid dates/caps");
    }
}
