package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.ControllerApi;
import org.json.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class SettingsScreen {
    final NativeControllerActivity a;final RequestKey keys=new RequestKey();
    private String reportTitle="";private Object report;
    SettingsScreen(NativeControllerActivity a){this.a=a;}
    void reset(){reportTitle="";report=null;keys.clear();}
    void show(){
        View v=a.layout(R.layout.native_screen_settings);
        text(v,R.id.native_settings_account,a.api.email()+"\nSalesSathi Market • Verified owner");
        click(v,R.id.native_settings_site,()->a.go(ControllerNavigation.Route.SITE));
        click(v,R.id.native_settings_instructions,()->a.go(ControllerNavigation.Route.INSTRUCTIONS));
        click(v,R.id.native_settings_usage,()->days("AI usage","controller_ai_usage_report"));
        click(v,R.id.native_settings_coupons,()->a.go(ControllerNavigation.Route.COUPONS));
        click(v,R.id.native_settings_channels,()->{reportTitle="Channel status";report=null;a.go(ControllerNavigation.Route.REPORT);});
        click(v,R.id.native_settings_staff,()->a.go(ControllerNavigation.Route.STAFF));
        click(v,R.id.native_settings_backup,()->a.go(ControllerNavigation.Route.BACKUP));
        click(v,R.id.native_settings_logout,a::logout);
    }
    void showSite(){
        View v=a.layout(R.layout.native_screen_site);JSONObject s=a.data().optJSONObject("settings");
        text(v,R.id.native_site_connection,"SalesSathi Market · Verified owner\nhttps://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/\nআলাদা Market database, original shop নয়।");
        text(v,R.id.native_site_hero,value(s,"hero_title"));text(v,R.id.native_site_subtitle,value(s,"hero_subtitle"));text(v,R.id.native_site_announcement,value(s,"announcement"));
        ((CheckBox)v.findViewById(R.id.native_site_maintenance)).setChecked(s!=null&&s.optBoolean("maintenance"));
        click(v,R.id.native_site_back,a::back);
        click(v,R.id.native_site_audit,()->a.go(ControllerNavigation.Route.STAFF));
        click(v,R.id.native_site_save,()->{
            try{
                String hero=text(v,R.id.native_site_hero),subtitle=text(v,R.id.native_site_subtitle),announce=text(v,R.id.native_site_announcement);
                if(hero.isEmpty()||subtitle.isEmpty()||announce.isEmpty())throw new Exception();
                JSONObject data=ControllerApi.obj("hero_title",hero,"hero_subtitle",subtitle,"announcement",announce,"maintenance",((CheckBox)v.findViewById(R.id.native_site_maintenance)).isChecked());
                a.confirm("Website settings","Storefront banner ও checkout setting পরিবর্তন করবেন?",()->{
                    String key=keys.get(data.toString());a.change(()->{a.api.action("site_update",data,key);keys.clear();return true;},ControllerNavigation.Route.SETTINGS);
                });
            }catch(Exception e){a.notice("সব ঘর পূরণ করুন।");}
        });
    }
    private static final String[] PROFILE_KEYS={"language","tone","detail","layout","next_step"};
    private static final String[][] PROFILE_CHOICES={{"auto","bn","en"},{"natural","friendly","professional"},{"balanced","brief","expanded"},{"spacious","paragraphs","bullets"},{"as_needed","suggest"}};
    private static final int[][] PROFILE_FIELDS={{R.id.native_owner_language,R.id.native_owner_tone,R.id.native_owner_detail,R.id.native_owner_layout,R.id.native_owner_next_step},
        {R.id.native_customer_language,R.id.native_customer_tone,R.id.native_customer_detail,R.id.native_customer_layout,R.id.native_customer_next_step}};
    void showInstructions(){
        View v=a.layout(R.layout.native_screen_instructions);JSONObject i=a.data().optJSONObject("ai_instructions");
        if(i==null){a.notice("AI Instructions পাওয়া যায়নি।");v.findViewById(R.id.native_instructions_save).setEnabled(false);}
        for(int m=0;m<2;m++){
            JSONObject profile=i==null?null:i.optJSONObject(m==0?"owner":"customer");
            for(int f=0;f<PROFILE_KEYS.length;f++){
                Spinner spinner=v.findViewById(PROFILE_FIELDS[m][f]);ArrayAdapter<String> adapter=new ArrayAdapter<>(a,android.R.layout.simple_spinner_dropdown_item,PROFILE_CHOICES[f]);spinner.setAdapter(adapter);
                if(profile!=null){int idx=java.util.Arrays.asList(PROFILE_CHOICES[f]).indexOf(profile.optString(PROFILE_KEYS[f]));if(idx>=0)spinner.setSelection(idx);}
            }
        }
        click(v,R.id.native_instructions_back,a::back);
        click(v,R.id.native_instructions_save,()->{
            if(i==null)return;
            try{
                JSONObject[] profiles={new JSONObject(),new JSONObject()};
                for(int m=0;m<2;m++)for(int f=0;f<PROFILE_KEYS.length;f++){Spinner spinner=v.findViewById(PROFILE_FIELDS[m][f]);profiles[m].put(PROFILE_KEYS[f],spinner.getSelectedItem().toString());}
                JSONObject args=ControllerApi.obj("p_revision",i.getInt("revision"),"p_owner",profiles[0],"p_customer",profiles[1]);
                a.confirm("AI Instructions","Owner ও Customer AI-এর কথা বলার ধরন সেভ করবেন?",()->a.change(()->{a.api.saveInstructions(args);return true;},ControllerNavigation.Route.SETTINGS));
            }catch(Exception e){a.notice("Instructions পুনরায় রিফ্রেশ করুন।");}
        });
    }
    void days(String title,String rpc){
        String[] labels={"7 দিন","30 দিন"};new android.app.AlertDialog.Builder(a).setTitle(title).setItems(labels,(d,i)->{
            try{report(title,rpc,ControllerApi.obj("p_days",i==0?7:30));}catch(Exception ignored){}
        }).show();
    }
    void report(String title,String rpc,JSONObject args){
        a.request(()->a.api.read(rpc,args),value->{reportTitle=title;report=value;a.go(ControllerNavigation.Route.REPORT);});
    }
    void showReport(){
        View v=a.layout(R.layout.native_screen_report);text(v,R.id.native_report_title,reportTitle);LinearLayout list=list(v,R.id.native_report_rows);
        click(v,R.id.native_report_back,a::back);
        if("Channel status".equals(reportTitle)){
            line(list,"Website: verified Market connection",true);line(list,"SalesSathi Market-এর catalog, order ও Inbox source; Controller original shop automation আলাদা।",false);
            line(list,"MarketPro (নতুন multi-vendor): আলাদা local QA project, এই Controller-এ সংযুক্ত নয়।",false);
            line(list,"Facebook/Messenger: pilot approval ও real incoming message test বাকি। Instagram/WhatsApp: production connection নেই।",false);
            line(list,"Payment: sample COD/online preview, বাস্তব charge নয়। Courier: REDX sandbox token ও real integration বাকি।",false);
            line(list,"Native Human Call: foreground test; cross-network audio ও route handset যাচাই বাকি। Native AI demo disabled, web Gemini model আলাদাভাবে চলে।",false);
            line(list,"Bulk ৫৫০ batch rows ও server total cap; recovery ২০০০ products / ৮ MiB সীমা। Current store count আলাদা যাচাই প্রয়োজন। n8n ব্যবহার করা হয়নি।",false);
        }else if("Finance summary".equals(reportTitle)&&report instanceof JSONObject){
            JSONObject o=(JSONObject)report;line(list,o.optString("from")+" → "+o.optString("to")+" · Sample records",false);
            for(String k:new String[]{"net_sales","delivery_fees","known_cogs","expenses","net_result","refunds_recorded","pending_refunds"}){
                LinearLayout b=card(list);line(b,k.replace('_',' '),true);line(b,o.isNull(k)?"অজানা (data অসম্পূর্ণ)":money(o.optDouble(k,0)),false);}
            line(list,"Missing cost lines: "+o.optInt("missing_cost_lines")+" · Undated payment: "+o.optInt("undated_paid"),false);
        }else if("AI usage".equals(reportTitle)&&report instanceof JSONObject){
            JSONObject o=(JSONObject)report;line(list,o.optString("from")+" → "+o.optString("to"),false);
            line(list,"Requests ও provider calls; অবশিষ্ট Neurons বা billing নয়। টেলিমেট্রি best-effort।",false);JSONObject utc=o.optJSONObject("utc_today");if(utc!=null)line(list,"UTC quota day "+utc.optString("day")+" · requests "+utc.optLong("requests")+" · provider "+utc.optLong("provider_calls"),false);line(list,"First recorded "+o.optString("first_recorded_at","Unknown")+" · Last "+o.optString("last_recorded_at","Unknown"),false);
            JSONArray rows=o.optJSONArray("rows");if(rows!=null)for(int i=0;i<rows.length();i++){JSONObject r=rows.optJSONObject(i);if(r==null)continue;LinearLayout b=card(list);line(b,r.optString("day")+" · "+r.optString("mode"),true);line(b,"Requests "+r.optLong("requests")+" · Provider calls "+r.optLong("provider_calls")+" · failed "+r.optLong("failed")+" · drafts "+r.optLong("drafts"),false);long n=r.optLong("requests");line(b,n>0?"Recorded average "+(r.optLong("total_elapsed_ms")/n)+" ms · no model "+r.optLong("without_model"):"No recorded requests",false);}
        }else if("Notifications".equals(reportTitle)&&report instanceof JSONObject){
            JSONObject o=(JSONObject)report;for(String k:new String[]{"orders","messages","low_stock"}){JSONArray rows=o.optJSONArray(k);line(list,k.replace('_',' ')+" · "+(rows==null?0:rows.length()),true);
                if(rows!=null)for(int i=0;i<Math.min(rows.length(),50);i++){JSONObject r=rows.optJSONObject(i);if(r!=null)line(list,"#"+r.optString("id")+" · "+("low_stock".equals(k)?"stock "+r.optInt("stock"):"messages".equals(k)?(r.optBoolean("seen")?"Read":"Unread"):r.optString("status")),false);}}
        }else if("Coupons".equals(reportTitle)&&report instanceof JSONArray){
            JSONArray rows=(JSONArray)report;for(int i=0;i<rows.length();i++){JSONObject r=rows.optJSONObject(i);if(r!=null){LinearLayout b=card(list);line(b,r.optString("code"),true);line(b,(r.optBoolean("active")?"Active":"Inactive")+" · "+r.optString("kind")+" "+r.optString("value"),false);}}
        }
        if(list.getChildCount()==0)line(list,"কোনো তথ্য নেই।",false);
    }
}
