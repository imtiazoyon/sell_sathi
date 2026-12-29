package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class NotificationScreen {
    final NativeControllerActivity a;private MarketNotices feed;private MarketNotices.Kind kind;private boolean unread;private int limit=25;
    NotificationScreen(NativeControllerActivity a){this.a=a;}
    void reset(){feed=null;kind=null;unread=false;limit=25;}
    void show(){View v=a.layout(R.layout.native_screen_notifications);
        Spinner filter=v.findViewById(R.id.native_notice_filter);filter.setAdapter(new ArrayAdapter<>(a,android.R.layout.simple_spinner_dropdown_item,new String[]{"সব","অর্ডার","কথোপকথন","কম স্টক"}));filter.setSelection(kind==null?0:kind.ordinal()+1);
        filter.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){public void onNothingSelected(AdapterView<?> p){}public void onItemSelected(AdapterView<?> p,View x,int i,long id){kind=i==0?null:MarketNotices.Kind.values()[i-1];limit=25;paint(v);}});
        CheckBox check=v.findViewById(R.id.native_notice_unread);check.setChecked(unread);check.setOnCheckedChangeListener((b,yes)->{unread=yes;limit=25;paint(v);});
        click(v,R.id.native_notice_back,a::back);click(v,R.id.native_notice_refresh,()->load(v));click(v,R.id.native_notice_more,()->{limit+=25;paint(v);});
        paint(v);load(v);
    }
    private void load(View v){if(a.isBusy())return;a.request(()->a.api.notifications(),next->{if(a.route()!=ControllerNavigation.Route.NOTIFICATIONS)return;feed=next;paint(v);});}
    private static String when(Instant t){return t==null?"":DateTimeFormatter.ofPattern("dd MMM · HH:mm",Locale.ROOT).withZone(NativeAnalytics.DHAKA).format(t);}
    private void paint(View v){LinearLayout list=list(v,R.id.native_notice_rows);list.removeAllViews();View more=v.findViewById(R.id.native_notice_more);more.setVisibility(View.GONE);
        if(feed==null){text(v,R.id.native_notice_asof,"যাচাইকৃত Market feed এখনও পাওয়া যায়নি।");return;}
        text(v,R.id.native_notice_asof,"Market · "+feed.unreadThreads+"টি অপঠিত কথোপকথন ("+feed.unreadMessages+"টি বার্তা) · "+when(feed.asOf)+" বাংলাদেশ সময়");
        java.util.List<MarketNotices.Row> rows=feed.filtered(kind,unread);
        for(int i=0;i<Math.min(limit,rows.size());i++){MarketNotices.Row x=rows.get(i);LinearLayout b=card(list);
            switch(x.kind){
                case MESSAGE:line(b,"কাস্টমারের কথোপকথন",true);line(b,x.count>0?x.count+"টি অপঠিত বার্তা · "+when(x.date):"পঠিত · "+when(x.date),false);button(b,"চ্যাট খুলুন",()->a.inbox.openFromNotice(x.thread));break;
                case ORDER:line(b,"নমুনা অর্ডার #"+x.id,true);line(b,x.status+" · "+when(x.date),false);button(b,"অর্ডার খুলুন",()->a.orders.openFromNotice(x.id,x.status));break;
                case STOCK:line(b,"SKU #"+x.id+" · "+(x.count==0?"স্টক শেষ":"কম স্টক"),true);line(b,"স্টক "+x.count,false);button(b,"পণ্য খুলুন",()->a.products.openFromNotice(x.id));break;
            }
        }
        if(rows.isEmpty())line(list,"এই ফিল্টারে কোনো নোটিফিকেশন নেই।",false);
        more.setVisibility(rows.size()>limit?View.VISIBLE:View.GONE);
    }
}
