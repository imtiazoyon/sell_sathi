package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class AutomationScreen {
    final NativeControllerActivity a;private AutomationSnapshot data;
    AutomationScreen(NativeControllerActivity a){this.a=a;}
    void reset(){data=null;}
    void show(){View v=a.layout(R.layout.native_screen_automation);click(v,R.id.native_automation_back,a::back);click(v,R.id.native_automation_refresh,()->{if(a.hasUnsavedForm())a.confirm("Unsaved rule","সেভ না করা threshold বাদ দিয়ে server snapshot রিফ্রেশ করবেন?",()->load(v));else load(v);});
        click(v,R.id.native_automation_save,()->{if(data==null||a.isBusy())return;try{
            int threshold=AutomationSnapshot.threshold(text(v,R.id.native_automation_threshold));boolean enabled=((CheckBox)v.findViewById(R.id.native_automation_enabled)).isChecked();
            a.confirm("Original shop automation",(enabled?"মূল দোকানের server-side ঘণ্টাভিত্তিক internal alert চালু করবেন?":"মূল দোকানের ঘণ্টাভিত্তিক alert বন্ধ করবেন?")+"\nMarket-এর পণ্য বা order বদলাবে না।",()->a.request(()->a.api.setAutomation(enabled,threshold),next->{data=next;paint(v);a.notice("Rule সেভ হয়েছে।");}));
        }catch(Exception e){a.notice(e.getMessage());}});
        click(v,R.id.native_automation_run,()->{if(data==null||a.isBusy())return;a.confirm("মূল দোকান এখন যাচাই","সেভ করা threshold দিয়ে server-এর internal snapshot আবার তৈরি করবেন? কোনো মেসেজ/অর্ডার পাঠানো হবে না।",()->a.request(a.api::runAutomation,next->{data=next;paint(v);a.notice("Server check সম্পন্ন।");}));});
        paint(v);load(v);
    }
    private void load(View v){if(a.isBusy())return;a.request(a.api::automationSnapshot,next->{if(a.route()!=ControllerNavigation.Route.AUTOMATION)return;data=next;paint(v);});}
    private void paint(View v){LinearLayout l=list(v,R.id.native_automation_rows);l.removeAllViews();int[] controls={R.id.native_automation_enabled,R.id.native_automation_threshold,R.id.native_automation_save,R.id.native_automation_run};for(int id:controls)v.findViewById(id).setEnabled(data!=null);
        if(data==null){text(v,R.id.native_automation_state,"যাচাইকৃত server snapshot এখনও পাওয়া যায়নি।");a.markFormClean();return;}
        ((CheckBox)v.findViewById(R.id.native_automation_enabled)).setChecked(data.enabled);text(v,R.id.native_automation_threshold,String.valueOf(data.threshold));
        text(v,R.id.native_automation_state,data.enabled?"সেভ করা rule: চালু":"সেভ করা rule: বন্ধ");
        if(data.checkedAt==null)line(l,"Server-এ এখনও কোনো check রেকর্ড করা নেই।",false);else line(l,"সর্বশেষ রেকর্ড করা check: "+DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm:ss",Locale.ROOT).withZone(NativeAnalytics.DHAKA).format(data.checkedAt)+" (বাংলাদেশ সময়; manual/cron আলাদা জানা নেই)",true);
        line(l,"সক্রিয় পণ্য "+data.metrics.optLong("product_count")+" · স্টক "+data.metrics.optLong("stock_units")+" · Pending "+data.metrics.optLong("pending_orders"),false);
        JSONArray low=data.metrics.optJSONArray("low_stock");line(l,"বর্তমান threshold-এর মধ্যে "+(low==null?0:low.length())+"টি SKU",true);if(low!=null)for(int i=0;i<Math.min(low.length(),30);i++){JSONObject p=low.optJSONObject(i);if(p!=null)line(l,p.optString("name")+" · stock "+p.optInt("stock"),false);}
        if(low!=null&&low.length()>30)line(l,"প্রথম ৩০টি দেখানো হয়েছে।",false);
        if(data.alerts!=null){JSONArray previous=data.alerts.optJSONArray("low_stock");line(l,"শেষ check-এর stored alerts: "+(previous==null?0:previous.length())+" low stock · "+data.alerts.optInt("old_pending")+" পুরনো pending",false);}
        a.markFormClean();
    }
}
