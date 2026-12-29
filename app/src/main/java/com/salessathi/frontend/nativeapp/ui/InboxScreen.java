package com.salessathi.frontend.nativeapp.ui;
import android.view.*;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.ControllerApi;
import com.salessathi.frontend.nativeapp.data.InboxPolicy;
import org.json.*;
import java.util.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class InboxScreen {
    final NativeControllerActivity a;String thread;private String name="";private JSONArray threads=new JSONArray();
    private final TreeMap<Long,JSONObject> messages=new TreeMap<>();private boolean more;private long lastRead;private View chatView;
    private JSONArray callRecords=new JSONArray();private long lastCallRefresh;
    private int filter=0,limit=20;private View threadView;
    private final LinkedHashMap<String,Cache> caches=new LinkedHashMap<>(8,.75f,true);
    private static final class Cache{final TreeMap<Long,JSONObject> rows;final JSONArray calls;final long read,fetched;final boolean more;Cache(TreeMap<Long,JSONObject> r,JSONArray c,long w,long f,boolean m){rows=new TreeMap<>(r);calls=c;read=w;fetched=f;more=m;}}
    private void keep(){if(thread==null)return;caches.put(thread,new Cache(messages,callRecords,lastRead,lastCallRefresh,more));while(caches.size()>5)caches.remove(caches.keySet().iterator().next());}
    private void select(String id,String display){if(!id.equals(thread)){keep();messages.clear();callRecords=new JSONArray();lastCallRefresh=0;lastRead=0;more=false;draft="";keys.clear();Cache c=caches.get(id);if(c!=null){messages.putAll(c.rows);callRecords=c.calls;lastRead=c.read;lastCallRefresh=c.fetched;more=c.more;}}thread=id;name=display;}
    private String draft="";private final RequestKey keys=new RequestKey();
    InboxScreen(NativeControllerActivity a){this.a=a;}
    void discardDraft(){draft="";keys.clear();}
    boolean composing(){return !draft.isEmpty();}
    void openFromNotice(String id){try{java.util.UUID.fromString(id);}catch(Exception invalid){return;}if(!id.equals(thread))select(id,"কাস্টমারের কথোপকথন");a.go(ControllerNavigation.Route.CHAT);}
    void reset(){caches.clear();filter=0;limit=20;threadView=null;more=false;thread=null;name="";threads=new JSONArray();messages.clear();callRecords=new JSONArray();lastCallRefresh=0;lastRead=0;draft="";keys.clear();chatView=null;}
    void show(){
        View v=a.layout(R.layout.native_screen_inbox);threadView=v;watch(v.findViewById(R.id.native_inbox_search),()->{limit=20;paintThreads(v);});
        Spinner spinner=v.findViewById(R.id.native_inbox_filter);spinner.setAdapter(new ArrayAdapter<>(a,android.R.layout.simple_spinner_dropdown_item,new String[]{"সব","Unread","Human priority","AI waiting","Customer last"}));spinner.setSelection(filter);spinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener(){public void onNothingSelected(AdapterView<?> p){}public void onItemSelected(AdapterView<?> p,View x,int n,long id){filter=n;limit=20;paintThreads(v);}});
        click(v,R.id.native_inbox_more,()->{limit+=20;paintThreads(v);});
        click(v,R.id.native_inbox_refresh,()->loadThreads(v));
        paintThreads(v);loadThreads(v);
    }
    private void loadThreads(View v){
        a.request(()->(JSONArray)a.api.read("market_chat_list",new JSONObject()),next->{threads=next;if(a.route()==ControllerNavigation.Route.INBOX&&threadView==v)paintThreads(v);});
    }
    private void paintThreads(View v){
        LinearLayout list=list(v,R.id.native_inbox_list);list.removeAllViews();String q=normalized(text(v,R.id.native_inbox_search));int matched=0;
        for(int i=0;i<threads.length();i++){JSONObject t=threads.optJSONObject(i);if(t==null)continue;
            String buyer=t.optString("buyer_name"),preview=t.optString("preview"),id=t.optString("id");
            if(!InboxPolicy.matches(t,q,InboxPolicy.Filter.values()[filter],java.time.Instant.now()))continue;if(++matched>limit)continue;
            LinearLayout b=card(list);line(b,buyer+" · "+t.optInt("unread_count")+" unread",true);line(b,preview,false);
            button(b,"চ্যাট খুলুন",()->{select(id,buyer);a.go(ControllerNavigation.Route.CHAT);});
        }
        if(list.getChildCount()==0)line(list,"কোনো কথোপকথন নেই।",false);v.findViewById(R.id.native_inbox_more).setVisibility(matched>limit?View.VISIBLE:View.GONE);
    }
    String displayName(String id){for(int i=0;i<threads.length();i++){JSONObject t=threads.optJSONObject(i);if(t!=null&&id.equals(t.optString("id")))return t.optString("buyer_name","Customer");}return "Customer";}
    void callEnded(){lastCallRefresh=0;new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(()->{if(a.route()==ControllerNavigation.Route.CHAT&&!a.isBusy()&&thread!=null&&chatView!=null){lastCallRefresh=0;refreshChat(false);}},1500);}
    void showChat(){
        if(thread==null){a.go(ControllerNavigation.Route.INBOX);return;}
        View v=a.layout(R.layout.native_screen_chat);chatView=v;text(v,R.id.native_chat_title,name);text(v,R.id.native_chat_text,draft);
        watch(v.findViewById(R.id.native_chat_text),()->draft=text(v,R.id.native_chat_text));
        click(v,R.id.native_chat_back,a::back);
        click(v,R.id.native_chat_call,()->a.calls.dial(thread,name));
        click(v,R.id.native_chat_refresh,()->{lastCallRefresh=0;refreshChat(false);});
        click(v,R.id.native_chat_older,()->refreshChat(true));
        click(v,R.id.native_chat_customer_history,()->{String id=thread;a.request(()->(JSONObject)a.api.read("market_chat_customer_history",ControllerApi.obj("p_thread",id)),r->{if(!id.equals(thread)||v!=chatView||a.route()!=ControllerNavigation.Route.CHAT)return;StringBuilder info=new StringBuilder("Orders "+r.optLong("total_orders")+" · pending "+r.optLong("pending_orders"));JSONArray rows=r.optJSONArray("orders");if(rows!=null)for(int i=0;i<Math.min(10,rows.length());i++){JSONObject o=rows.optJSONObject(i);if(o!=null)info.append("\n#").append(o.optLong("id")).append(" · ").append(o.optString("status")).append(" · ৳").append(o.optString("amount_due_bdt"));}new android.app.AlertDialog.Builder(a).setTitle("Customer sample orders").setMessage(info).setPositiveButton("বন্ধ",null).show();});});
        click(v,R.id.native_chat_send,()->{
            String body=text(v,R.id.native_chat_text),id=thread;if(body.isEmpty()||body.length()>2000){a.notice("মেসেজ লিখুন।");return;}
            String key=keys.get(id+"\n"+body);
            a.request(()->a.api.send(id,body,key),ok->{if(!id.equals(thread)||v!=chatView||a.route()!=ControllerNavigation.Route.CHAT)return;messages.put(ok.optLong("id"),ok);keys.clear();draft="";text(v,R.id.native_chat_text,"");a.markFormClean();paintChat(v);refreshChat(false);});
        });
        paintChat(v);refreshChat(false);
    }
    void refreshChat(boolean older){
        if(a.isBusy()||thread==null||chatView==null)return;
        String id=thread;View v=chatView;Long cursor=older&&!messages.isEmpty()?messages.firstKey():null;Object before=cursor==null?JSONObject.NULL:cursor;
        a.request(()->InboxPolicy.history(id,cursor,(JSONObject)a.api.read("market_chat_history",ControllerApi.obj("p_thread",id,"p_before",before))),result->{
            if(a.route()!=ControllerNavigation.Route.CHAT||!id.equals(thread)||v!=chatView)return;
            JSONArray rows=result.rows;
            for(int i=0;i<rows.length();i++){JSONObject m=rows.optJSONObject(i);if(m!=null)messages.put(m.optLong("id"),m);}
            if(older||messages.size()<=rows.length())more=result.more;while(messages.size()>500)messages.pollFirstEntry();
            paintChat(v);
            long through=0;for(JSONObject m:messages.values())if("buyer".equals(m.optString("sender_role")))through=Math.max(through,m.optLong("id"));
            if(through>lastRead){long last=through;a.request(()->a.api.markRead(id,last),ok->{if(id.equals(thread))lastRead=ok.optLong("last_read_message_id",last);for(int i=0;i<threads.length();i++){JSONObject t=threads.optJSONObject(i);if(t!=null&&id.equals(t.optString("id")))t.put("unread_count",ok.optLong("unread_count"));}if(!older)loadCallRecords(id,v);},true);}
            else if(!older)loadCallRecords(id,v);
        },!older);
    }
    private void loadCallRecords(String id,View v){
        if(a.route()!=ControllerNavigation.Route.CHAT||!id.equals(thread)||v!=chatView||a.isBusy()||composing())return;
        long now=android.os.SystemClock.elapsedRealtime();
        if(lastCallRefresh>0&&now-lastCallRefresh<30000)return;
        // A separate, bounded metadata refresh: text messages paint first.
        lastCallRefresh=now;
        a.request(()->a.api.readCallHistory(id),next->{
            if(a.route()!=ControllerNavigation.Route.CHAT||!id.equals(thread)||v!=chatView)return;
            callRecords=next;paintChat(v);
        },true);
    }
    private static long timestamp(JSONObject record){
        try{return java.time.OffsetDateTime.parse(record.optString("sent_at")).toInstant().toEpochMilli();}catch(Exception e){return Long.MAX_VALUE;}
    }
    private static final class Entry{final JSONObject row;final boolean call;Entry(JSONObject row,boolean call){this.row=row;this.call=call;}}
    private void paintChat(View v){
        LinearLayout list=list(v,R.id.native_chat_messages);list.removeAllViews();
        v.findViewById(R.id.native_chat_older).setVisibility(more?View.VISIBLE:View.GONE);
        List<Entry> timeline=new ArrayList<>();
        for(JSONObject m:messages.values())timeline.add(new Entry(m,false));
        for(int i=0;i<callRecords.length();i++){JSONObject c=callRecords.optJSONObject(i);if(c!=null)timeline.add(new Entry(c,true));}
        timeline.sort(Comparator.comparingLong(x->timestamp(x.row)));
        for(Entry entry:timeline){
            JSONObject m=entry.row;
            String role=m.optString("sender_role");boolean seller=entry.call?"admin".equals(m.optString("direction")):"ai".equals(role)||"admin".equals(role);
            LinearLayout bubble=card(list);LinearLayout.LayoutParams lp=(LinearLayout.LayoutParams)bubble.getLayoutParams();
            lp.width=(int)(a.getResources().getDisplayMetrics().widthPixels*.72f);lp.gravity=seller?Gravity.END:Gravity.START;bubble.setLayoutParams(lp);
            if(seller){android.graphics.drawable.GradientDrawable bg=new android.graphics.drawable.GradientDrawable();bg.setColor(0xffdcefe3);bg.setCornerRadius(dp(a,14));bubble.setBackground(bg);}
            if(entry.call){
                String kind="human".equals(m.optString("kind"))?"Human voice call":"SalesSathi AI Call";
                int sec=m.optInt("duration_seconds",-1);
                String duration=sec>=0&&sec<=300?String.format(Locale.ROOT,"%d:%02d",sec/60,sec%60):"Duration unknown";
                line(bubble,"☎ "+kind,true);line(bubble,duration+" · "+m.optString("outcome","Call ended").replace('_',' '),false);
                line(bubble,m.optString("sent_at").replace('T',' '),false);continue;
            }
            line(bubble,m.optString("body"),false);JSONObject od=m.optJSONObject("order_draft");if(od!=null)line(bubble,"Sample order draft · "+od.optString("status")+" · Customer must confirm.",false);
            line(bubble,("ai".equals(role)?"SalesSathi AI":"admin".equals(role)?"Human":"Customer")+" · "+m.optString("sent_at").replace('T',' '),false);
        }
    }
}
