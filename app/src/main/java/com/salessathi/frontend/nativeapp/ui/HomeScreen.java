package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.LinearLayout;
import com.salessathi.frontend.R;
import org.json.*;
import java.time.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class HomeScreen {
    final NativeControllerActivity a;HomeScreen(NativeControllerActivity a){this.a=a;}
    void show(){
        View v=a.layout(R.layout.native_screen_home);LinearLayout list=list(v,R.id.native_home_metrics);
        JSONArray products=a.array("products"),orders=a.array("orders");
        int active=0,low=0,pending=0,undated=0;long stock=0;double sales=0;
        ZoneId dhaka=ZoneId.of("Asia/Dhaka");YearMonth current=YearMonth.now(dhaka);
        for(int i=0;i<products.length();i++){JSONObject p=products.optJSONObject(i);if(p!=null&&p.optBoolean("active")){active++;stock+=p.optLong("stock");if(p.optLong("stock")<=5)low++;}}
        for(int i=0;i<orders.length();i++){JSONObject o=orders.optJSONObject(i);if(o==null)continue;if("pending".equals(o.optString("status")))pending++;
            if(o.optBoolean("paid")&&"confirmed".equals(o.optString("status"))&&!java.util.Arrays.asList("cancelled","returned").contains(status(o))){
                String at="";JSONArray events=o.optJSONArray("fulfillment_events");
                if(events!=null)for(int j=0;j<events.length();j++){JSONObject e=events.optJSONObject(j);if(e!=null&&"cod_recorded_preview".equals(e.optString("event"))){at=e.optString("at");break;}}
                if(at.isEmpty()){JSONArray audit=a.array("audit");for(int j=0;j<audit.length();j++){JSONObject entry=audit.optJSONObject(j);JSONObject result=entry==null?null:entry.optJSONObject("result");
                    if(result!=null&&"pay".equals(entry.optString("kind"))&&result.optLong("order_id")==o.optLong("id")){at=entry.optString("created_at");break;}}}
                try{if(YearMonth.from(OffsetDateTime.parse(at).atZoneSameInstant(dhaka)).equals(current))sales+=Math.max(0,o.optDouble("total",0)-o.optDouble("discount_amount",0));}
                catch(Exception e){undated++;}
            }}
        metric(list,"এই মাসের রেকর্ডকৃত বিক্রি (sample)",money(sales));if(undated>0)line(list,undated+"টি payment-এর তারিখ অজানা; মাসের হিসাব থেকে বাদ।",false);metric(list,"সক্রিয় পণ্য",String.valueOf(active));metric(list,"মোট স্টক",String.valueOf(stock));
        metric(list,"Pending order",String.valueOf(pending));metric(list,"মোট order",String.valueOf(orders.length()));metric(list,"কম স্টক (≤ ৫)",String.valueOf(low));
        click(v,R.id.native_home_website,()->a.go(NativeControllerActivity.Route.INBOX));
        click(v,R.id.native_home_refresh,a::refresh);
        click(v,R.id.native_home_notifications,()->a.settings.report("Notifications","market_notification_feed",new JSONObject()));
    }
    private void metric(LinearLayout list,String title,String value){LinearLayout b=card(list);line(b,title,false);line(b,value,true);}
}
