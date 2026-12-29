package com.salessathi.frontend.nativeapp.data;
import java.io.IOException;
import java.util.*;
import org.json.*;

/** Pure order-state shape, available admin transitions and exact server optimistic snapshot. */
public final class OrderPolicy {
    private OrderPolicy(){}
    public static JSONObject expected(JSONObject o)throws Exception{
        JSONObject e=ControllerApi.obj("status",o.opt("status"),"paid",o.opt("paid"),"fulfillment_version",o.opt("fulfillment_version"),"fulfillment_status",o.isNull("fulfillment_status")?JSONObject.NULL:o.opt("fulfillment_status"),"refund_status",o.opt("refund_status"),"fulfillment_events",o.optJSONArray("fulfillment_events"));
        if(!valid(e))throw new IOException("অর্ডারের status অসম্পূর্ণ বা অজানা। রিফ্রেশ করুন।");return e;
    }
    public static boolean valid(JSONObject s){
        if(s==null||s.length()!=6||!(s.opt("status") instanceof String)||!(s.opt("paid") instanceof Boolean)||!(s.opt("fulfillment_version") instanceof Number)||s.optJSONArray("fulfillment_events")==null||!(s.opt("refund_status") instanceof String))return false;
        long ver=MarketNotices.integer(s,"fulfillment_version");String base=s.optString("status"),stage=s.optString("fulfillment_status"),refund=s.optString("refund_status");boolean paid=s.optBoolean("paid");
        if(!Arrays.asList("pending","confirmed","cancelled").contains(base)||paid&&!"confirmed".equals(base)||!Arrays.asList("none","pending_preview","refunded_preview").contains(refund))return false;
        if(ver==0)return s.isNull("fulfillment_status")&&refund.equals("none");
        if(ver!=1)return false;
        if("pending".equals(stage))return base.equals("pending")&&refund.equals("none");
        if(Arrays.asList("confirmed","packed","shipped","delivered","return_requested").contains(stage))return base.equals("confirmed")&&refund.equals("none");
        if("cancelled".equals(stage))return base.equals("cancelled")&&refund.equals("none");
        return "returned".equals(stage)&&base.equals("cancelled");
    }
    public static List<String> allowed(JSONObject e){List<String> result=new ArrayList<>();if(!valid(e))return result;int ver=e.optInt("fulfillment_version");String s=ver==0?e.optString("status"):e.optString("fulfillment_status");boolean paid=e.optBoolean("paid");
        if(ver==0){if(s.equals("pending"))result.add("confirm");if(s.equals("confirmed")&&!paid)result.add("pay");if(s.equals("pending")||s.equals("confirmed"))result.add("cancel");return result;}
        switch(s){case "pending":result.add("confirm");result.add("cancel");break;case "confirmed":result.add("pack");result.add("cancel");break;case "packed":result.add("ship");result.add("cancel");break;case "shipped":result.add("deliver");result.add("receive_return");break;case "delivered":if(!paid)result.add("pay");break;case "return_requested":result.add("receive_return");break;case "returned":if("pending_preview".equals(e.optString("refund_status")))result.add("refund_preview");break;}return result;}
    public static void validate(String action,JSONObject data,JSONObject expected)throws Exception{
        if(!allowed(expected).contains(action)||data==null||MarketNotices.integer(data,"order_id")<1)throw new IOException("এই status-এ action করা যাবে না।");
        boolean restock=action.equals("receive_return");if(data.length()!=(restock?2:1)||restock&&!(data.opt("restock") instanceof Boolean))throw new IOException("Return stock confirmation প্রয়োজন।");
    }
    public static String displayStatus(JSONObject o){try{JSONObject e=expected(o);return e.optInt("fulfillment_version")==0?e.optString("status")+" (legacy sample)":e.optString("fulfillment_status").replace('_',' ');}catch(Exception invalid){return "অজানা status · read only";}}
    public static String maskedPhone(String p){if(p==null||p.isEmpty())return "";return p.length()<=4?"••••":"•••••••"+p.substring(p.length()-4);}
}
