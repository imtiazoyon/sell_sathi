package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.ControllerApi;
import org.json.*;
import java.util.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class AgentScreen {
    final NativeControllerActivity a;private final ArrayList<JSONObject> messages=new ArrayList<>();private JSONObject proposal;
    AgentScreen(NativeControllerActivity a){this.a=a;}
    void reset(){messages.clear();proposal=null;}
    void show(){
        View v=a.layout(R.layout.native_screen_agent);paint(v);
        click(v,R.id.native_agent_new,()->{if(!a.isBusy()){reset();paint(v);}});
        click(v,R.id.native_agent_send,()->{
            if(a.isBusy())return;String q=text(v,R.id.native_agent_text);
            if(q.isEmpty()||q.length()>1200){a.notice("প্রশ্ন লিখুন।");return;}
            JSONArray history=new JSONArray();for(int i=Math.max(0,messages.size()-6);i<messages.size();i++)history.put(messages.get(i));
            proposal=null;paint(v);
            // Keep the typed prompt until a verified answer arrives; no duplicate history on failed request.
            a.request(()->a.api.ask(q,history),result->{if(a.route()!=ControllerNavigation.Route.AGENT)return;add("user",q);add("assistant",result.optString("reply"));proposal=result.optJSONObject("proposal");text(v,R.id.native_agent_text,"");a.markFormClean();paint(v);});
        });
    }
    private void add(String role,String text){try{messages.add(ControllerApi.obj("role",role,"text",text));while(messages.size()>20)messages.remove(0);}catch(Exception ignored){}}
    private void paint(View v){
        LinearLayout list=list(v,R.id.native_agent_messages);list.removeAllViews();
        if(messages.isEmpty())line(list,"পণ্যের স্টক, দাম বা sample order সম্পর্কে বাংলায় প্রশ্ন করুন।",false);
        for(JSONObject m:messages){LinearLayout b=card(list);line(b,"user".equals(m.optString("role"))?"আপনি":"SalesSathi AI",true);line(b,m.optString("text"),false);}
        LinearLayout approvals=list(v,R.id.native_agent_proposal);approvals.removeAllViews();
        JSONObject p=proposal;if(p==null)return;
        LinearLayout box=card(approvals);line(box,"পরিবর্তনের প্রস্তাব • এখনও সেভ হয়নি",true);line(box,p.optString("description"),false);
        button(box,"অনুমোদন",()->a.confirm("Agent-এর প্রস্তাব",p.optString("description"),()->{
            if(p!=proposal)return;
            a.request(()->{a.api.approve(p);return true;},ok->{proposal=null;add("assistant","অনুমোদিত পরিবর্তন সেভ হয়েছে।");paint(v);a.request(a.api::refresh,next->{a.acceptSnapshot(next);},true);});
        }));
        button(box,"বাতিল",()->{if(!a.isBusy()){proposal=null;add("assistant","প্রস্তাব বাতিল হয়েছে।");paint(v);}});
    }
}
