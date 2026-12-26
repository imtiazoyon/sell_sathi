package com.salessathi.frontend.nativeapp.ui;
import android.view.*;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.ControllerApi;
import org.json.*;
import java.util.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class InboxScreen {
    final NativeControllerActivity a;String thread;private String name="";private JSONArray threads=new JSONArray();
    private final TreeMap<Long,JSONObject> messages=new TreeMap<>();private boolean more;private long lastRead;private View chatView;
    private String draft="";private final RequestKey keys=new RequestKey();
    InboxScreen(NativeControllerActivity a){this.a=a;}
    boolean composing(){return !draft.isEmpty();}
    void reset(){thread=null;name="";threads=new JSONArray();messages.clear();lastRead=0;draft="";keys.clear();chatView=null;}
    void show(){
        View v=a.layout(R.layout.native_screen_inbox);watch(v.findViewById(R.id.native_inbox_search),()->paintThreads(v));
        click(v,R.id.native_inbox_refresh,()->loadThreads(v));
        paintThreads(v);loadThreads(v);
    }
    private void loadThreads(View v){
        a.request(()->(JSONArray)a.api.read("market_chat_list",new JSONObject()),next->{threads=next;if(a.route()==NativeControllerActivity.Route.INBOX)paintThreads(v);});
    }
    private void paintThreads(View v){
        LinearLayout list=list(v,R.id.native_inbox_list);list.removeAllViews();String q=normalized(text(v,R.id.native_inbox_search));
        for(int i=0;i<threads.length();i++){JSONObject t=threads.optJSONObject(i);if(t==null)continue;
            String buyer=t.optString("buyer_name"),preview=t.optString("preview"),id=t.optString("id");
            if(!q.isEmpty()&&!normalized(buyer+" "+preview+" "+id).contains(q))continue;
            LinearLayout b=card(list);line(b,buyer+" · "+t.optInt("unread_count")+" unread",true);line(b,preview,false);
            button(b,"চ্যাট খুলুন",()->{if(!id.equals(thread)){messages.clear();lastRead=0;draft="";keys.clear();}thread=id;name=buyer;a.go(NativeControllerActivity.Route.CHAT);});
        }
        if(list.getChildCount()==0)line(list,"কোনো কথোপকথন নেই।",false);
    }
    void showChat(){
        if(thread==null){a.go(NativeControllerActivity.Route.INBOX);return;}
        View v=a.layout(R.layout.native_screen_chat);chatView=v;text(v,R.id.native_chat_title,name);text(v,R.id.native_chat_text,draft);
        watch(v.findViewById(R.id.native_chat_text),()->draft=text(v,R.id.native_chat_text));
        click(v,R.id.native_chat_back,()->a.go(NativeControllerActivity.Route.INBOX));
        click(v,R.id.native_chat_refresh,()->refreshChat(false));
        click(v,R.id.native_chat_older,()->refreshChat(true));
        click(v,R.id.native_chat_send,()->{
            String body=text(v,R.id.native_chat_text),id=thread;if(body.isEmpty()||body.length()>2000){a.notice("মেসেজ লিখুন।");return;}
            String key=keys.get(id+"\n"+body);
            a.request(()->{a.api.send(id,body,key);return true;},ok->{keys.clear();draft="";text(v,R.id.native_chat_text,"");refreshChat(false);});
        });
        paintChat(v);refreshChat(false);
    }
    void refreshChat(boolean older){
        if(a.isBusy()||thread==null||chatView==null)return;
        String id=thread;View v=chatView;Object before=older&&!messages.isEmpty()?messages.firstKey():JSONObject.NULL;
        a.request(()->(JSONObject)a.api.read("market_chat_history",ControllerApi.obj("p_thread",id,"p_before",before)),result->{
            if(a.route()!=NativeControllerActivity.Route.CHAT||!id.equals(thread)||v!=chatView)return;
            JSONArray rows=result.optJSONArray("messages");if(rows==null)return;
            for(int i=0;i<rows.length();i++){JSONObject m=rows.optJSONObject(i);if(m!=null)messages.put(m.optLong("id"),m);}
            if(older||messages.size()<=rows.length())more=result.optBoolean("has_more");
            paintChat(v);
            long through=0;for(JSONObject m:messages.values())if("buyer".equals(m.optString("sender_role")))through=Math.max(through,m.optLong("id"));
            if(through>lastRead){long last=through;a.request(()->{a.api.markRead(id,last);return true;},ok->{if(id.equals(thread))lastRead=last;},true);}
        },!older);
    }
    private void paintChat(View v){
        LinearLayout list=list(v,R.id.native_chat_messages);list.removeAllViews();
        v.findViewById(R.id.native_chat_older).setVisibility(more?View.VISIBLE:View.GONE);
        for(JSONObject m:messages.values()){
            String role=m.optString("sender_role");boolean seller="ai".equals(role)||"admin".equals(role);
            LinearLayout bubble=card(list);LinearLayout.LayoutParams lp=(LinearLayout.LayoutParams)bubble.getLayoutParams();
            lp.width=(int)(a.getResources().getDisplayMetrics().widthPixels*.72f);lp.gravity=seller?Gravity.END:Gravity.START;bubble.setLayoutParams(lp);
            if(seller){android.graphics.drawable.GradientDrawable bg=new android.graphics.drawable.GradientDrawable();bg.setColor(0xffdcefe3);bg.setCornerRadius(dp(a,14));bubble.setBackground(bg);}
            line(bubble,m.optString("body"),false);JSONObject od=m.optJSONObject("order_draft");if(od!=null)line(bubble,"Sample order draft · "+od.optString("status")+" · Customer must confirm.",false);
            line(bubble,("ai".equals(role)?"SalesSathi AI":"admin".equals(role)?"Human":"Customer")+" · "+m.optString("sent_at").replace('T',' '),false);
        }
    }
}
