package com.salessathi.frontend.nativeapp.data;
import org.json.*;
import java.time.*;
import java.util.*;
/** Closed-day sales comparison and stock review flags, never a purchase forecast. */
public final class RestockAnalysis {
    public enum Flag{REVIEW,LOW,UNKNOWN,MONITOR}
    public static final class Row{
        public final long id;public final String title,category;public final Long stock;public final long[] series;public long units,prior,today,undated;public int saleDays;public Double pace;public Flag flag;
        Row(long id,String title,String category,Long stock,int days){this.id=id;this.title=title;this.category=category;this.stock=stock;series=new long[days];}
    }
    public final int days;public final LocalDate from,to,today;public final List<Row> rows;public final long[] series;public final long units,previous,partialToday;public final int recorded,undatedOrders,invalidItems,unresolved;
    private RestockAnalysis(int days,LocalDate today,List<Row> rows,long[] series,long prev,long partial,int rec,int undated,int invalid,int unresolved){this.days=days;this.today=today;from=today.minusDays(days);to=today.minusDays(1);this.rows=Collections.unmodifiableList(rows);this.series=series;long n=0;for(long x:series)n+=x;units=n;previous=prev;partialToday=partial;recorded=rec;undatedOrders=undated;invalidItems=invalid;this.unresolved=unresolved;}
    private static long id(JSONObject o,String k){return MarketNotices.integer(o,k);}
    private static Instant time(String value){return MarketNotices.date(value);}
    public static RestockAnalysis build(JSONObject snapshot,int period,Instant now){int days=FinancePolicy.period(period)?period:30;LocalDate today=now.atZone(NativeAnalytics.DHAKA).toLocalDate(),from=today.minusDays(days),previousFrom=today.minusDays(2L*days);
        Map<Long,Row> map=new HashMap<>();JSONArray products=snapshot.optJSONArray("products"),orders=snapshot.optJSONArray("orders"),audit=snapshot.optJSONArray("audit");if(products==null)products=new JSONArray();if(orders==null)orders=new JSONArray();if(audit==null)audit=new JSONArray();
        for(int i=0;i<products.length();i++){JSONObject p=products.optJSONObject(i);if(p==null||!Boolean.TRUE.equals(p.opt("active"))||!p.isNull("deleted_at")||id(p,"id")<=0)continue;long stock=id(p,"stock");map.put(id(p,"id"),new Row(id(p,"id"),p.optString("title","Product"),p.optString("category",""),stock<0?null:stock,days));}
        Map<Long,Instant> legacy=new HashMap<>();Set<Long> conflicting=new HashSet<>();for(int i=0;i<audit.length();i++){JSONObject a=audit.optJSONObject(i),r=a==null?null:a.optJSONObject("result");if(r==null||!"pay".equals(a.optString("kind"))||id(r,"order_id")<=0)continue;Instant at=time(a.optString("created_at"));if(at==null)continue;long oid=id(r,"order_id");Instant old=legacy.get(oid);if(old!=null&&!old.equals(at))conflicting.add(oid);legacy.put(oid,at);}
        long[] total=new long[days];long prior=0,partial=0;int recorded=0,undated=0,invalid=0,unresolved=0;
        for(int i=0;i<orders.length();i++){JSONObject o=orders.optJSONObject(i);if(o==null||!Boolean.TRUE.equals(o.opt("paid"))||!"confirmed".equals(o.optString("status")))continue;long ver=id(o,"fulfillment_version");String refund=o.optString("refund_status","none");if(!"none".equals(refund)||ver==1&&!"delivered".equals(o.optString("fulfillment_status"))){unresolved++;continue;}if(ver!=0&&ver!=1)continue;
            Instant pay=null;if(ver==0){long oid=id(o,"id");if(!conflicting.contains(oid))pay=legacy.get(oid);}else{JSONArray events=o.optJSONArray("fulfillment_events");int n=0;if(events!=null)for(int j=0;j<events.length();j++){JSONObject e=events.optJSONObject(j);if(e!=null&&"cod_recorded_preview".equals(e.optString("event"))){n++;pay=time(e.optString("at"));}}if(n!=1)pay=null;}
            LocalDate day=pay==null||pay.isAfter(now)?null:pay.atZone(NativeAnalytics.DHAKA).toLocalDate();if(day==null)undated++;if(day!=null&&!day.isBefore(from)&&day.isBefore(today))recorded++;
            JSONArray items=o.optJSONArray("items");if(items==null){invalid++;continue;}for(int j=0;j<items.length();j++){JSONObject item=items.optJSONObject(j);if(item==null||id(item,"product_id")<=0||id(item,"quantity")<1||id(item,"quantity")>99){invalid++;continue;}Row row=map.get(id(item,"product_id"));if(row==null)continue;long qty=id(item,"quantity");if(day==null)row.undated+=qty;else if(day.equals(today)){row.today+=qty;partial+=qty;}else if(!day.isBefore(from)&&day.isBefore(today)){int at=(int)java.time.temporal.ChronoUnit.DAYS.between(from,day);row.series[at]+=qty;row.units+=qty;total[at]+=qty;}else if(!day.isBefore(previousFrom)&&day.isBefore(from)){row.prior+=qty;prior+=qty;}}
        }
        List<Row> rows=new ArrayList<>(map.values());for(Row r:rows){for(long u:r.series)if(u>0)r.saleDays++;boolean observed=r.saleDays>=3&&r.undated==0;r.pace=observed?r.units/(double)days:null;if(r.stock==null){r.flag=Flag.UNKNOWN;r.pace=null;}else if((r.stock<=5&&r.units+r.today>0)||(r.pace!=null&&r.pace>0&&r.stock<7*r.pace))r.flag=Flag.REVIEW;else if(r.stock<=5)r.flag=Flag.LOW;else if(!observed)r.flag=Flag.UNKNOWN;else r.flag=Flag.MONITOR;}
        rows.sort(Comparator.comparingInt((Row r)->r.flag.ordinal()).thenComparing(Comparator.comparingLong((Row r)->r.units+r.today).reversed()).thenComparingLong(r->r.stock==null?Long.MAX_VALUE:r.stock).thenComparingLong(r->r.id));return new RestockAnalysis(days,today,rows,total,prior,partial,recorded,undated,invalid,unresolved);
    }
}
