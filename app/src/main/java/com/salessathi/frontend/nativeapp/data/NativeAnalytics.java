package com.salessathi.frontend.nativeapp.data;

import org.json.*;
import java.time.*;
import java.util.*;

/** Read-only analytics over the same authorized Market snapshot as the web controller. */
public final class NativeAnalytics {
    private NativeAnalytics(){}
    public static final ZoneId DHAKA=ZoneId.of("Asia/Dhaka");
    public static String status(JSONObject order){
        return order.optInt("fulfillment_version")==1?order.optString("fulfillment_status",order.optString("status")):order.optString("status");
    }
    public static String orderGroup(JSONObject order){
        String stage=status(order),base=order.optString("status");
        if("cancelled".equals(stage)||"returned".equals(stage)||"cancelled".equals(base))return "cancelled";
        if(Arrays.asList("confirmed","packed","shipped","delivered","return_requested").contains(stage)||"confirmed".equals(base))return "confirmed";
        return "pending";
    }
    public static boolean paid(JSONObject order){
        return order.optBoolean("paid")&&"confirmed".equals(order.optString("status"))&&
            !Arrays.asList("cancelled","returned").contains(status(order));
    }
    public static LocalDate payDate(JSONObject order,JSONArray audit){
        JSONArray events=order.optJSONArray("fulfillment_events");String time="";
        if(events!=null)for(int i=0;i<events.length();i++){
            JSONObject event=events.optJSONObject(i);
            if(event!=null&&"cod_recorded_preview".equals(event.optString("event"))){time=event.optString("at");break;}
        }
        if(time.isEmpty()&&audit!=null)for(int i=0;i<audit.length();i++){
            JSONObject a=audit.optJSONObject(i);JSONObject r=a==null?null:a.optJSONObject("result");
            if(r!=null&&"pay".equals(a.optString("kind"))&&r.optLong("order_id",-1)==order.optLong("id",-2)){
                time=a.optString("created_at");break;
            }
        }
        try{return OffsetDateTime.parse(time).atZoneSameInstant(DHAKA).toLocalDate();}catch(Exception e){return null;}
    }
    static double nonNegative(double value){return Double.isFinite(value)?Math.max(0,value):0;}
    public static double merchandise(JSONObject order){
        double total=nonNegative(order.optDouble("total",0));
        return Math.max(0,total-nonNegative(order.optDouble("discount_amount",0)));
    }
    public static final class Sku {
        public final long id; public final String title;
        public long units; public double gross;
        Sku(long id,String title){this.id=id;this.title=title;}
    }
    public static final class Sales {
        public final LocalDate from,to;public final List<Sku> high,low;
        public final long maxUnits;public final int unrecorded,undated;
        Sales(LocalDate from,LocalDate to,List<Sku> high,List<Sku> low,long max,int unrecorded,int undated){
            this.from=from;this.to=to;this.high=high;this.low=low;this.maxUnits=max;this.unrecorded=unrecorded;this.undated=undated;
        }
    }
    public static Sales sales(JSONArray orders,JSONArray products,JSONArray audit,int days,LocalDate to){
        if(!Arrays.asList(7,30,90).contains(days))days=30;
        LocalDate from=to.minusDays(days-1L);Map<Long,Sku> bySku=new HashMap<>();int missing=0;
        for(int i=0;i<orders.length();i++){
            JSONObject o=orders.optJSONObject(i);if(o==null||!paid(o))continue;
            LocalDate d=payDate(o,audit);if(d==null){missing++;continue;}if(d.isBefore(from)||d.isAfter(to))continue;
            JSONArray items=o.optJSONArray("items");if(items==null)continue;
            for(int j=0;j<items.length();j++){
                JSONObject item=items.optJSONObject(j);if(item==null)continue;
                long id=item.optLong("product_id"),quantity=item.optLong("quantity");if(id<1||quantity<1)continue;
                Sku row=bySku.get(id);if(row==null){row=new Sku(id,item.optString("title","Product"));bySku.put(id,row);}
                row.units+=quantity;row.gross+=nonNegative(item.optDouble("price",0))*quantity;
            }
        }
        List<Sku> rows=new ArrayList<>(bySku.values());
        rows.sort(Comparator.comparingLong((Sku x)->x.units).reversed().thenComparing(Comparator.comparingDouble((Sku x)->x.gross).reversed()).thenComparingLong(x->x.id));
        int h=Math.min(5,(rows.size()+1)/2);List<Sku> high=new ArrayList<>(rows.subList(0,h));
        List<Sku> low=new ArrayList<>(rows.subList(Math.max(h,rows.size()-5),rows.size()));Collections.reverse(low);
        int unrecorded=0;for(int i=0;i<products.length();i++){JSONObject p=products.optJSONObject(i);if(p!=null&&p.optBoolean("active")&&!bySku.containsKey(p.optLong("id")))unrecorded++;}
        return new Sales(from,to,high,low,rows.isEmpty()?1:Math.max(1,rows.get(0).units),unrecorded,missing);
    }
}
