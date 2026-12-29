package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.*;
import java.time.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
/** Sample COD coupon admin. No direct payment integrations or customer actions. */
final class CouponScreen {
    final NativeControllerActivity a;private JSONArray coupons=new JSONArray();private JSONObject edit;private final RequestKey keys=new RequestKey();
    CouponScreen(NativeControllerActivity a){this.a=a;}
    void reset(){coupons=new JSONArray();edit=null;keys.clear();}
    void show(){View v=a.layout(R.layout.native_screen_coupons);click(v,R.id.native_coupon_back,a::back);click(v,R.id.native_coupon_refresh,()->load(v));click(v,R.id.native_coupon_new,()->{edit=null;keys.clear();a.go(ControllerNavigation.Route.COUPON_EDIT);});paint(v);load(v);}
    private void load(View v){if(!a.isBusy())a.request(()->(JSONArray)a.api.read("account_coupons",new JSONObject()),rows->{if(a.route()!=ControllerNavigation.Route.COUPONS)return;coupons=rows;paint(v);});}
    private void paint(View v){LinearLayout list=list(v,R.id.native_coupon_rows);list.removeAllViews();for(int i=0;i<coupons.length();i++){JSONObject c=coupons.optJSONObject(i);if(c==null)continue;LinearLayout b=card(list);line(b,c.optString("code")+" · "+(c.optBoolean("active")?"Enabled":"Disabled"),true);line(b,c.optString("kind")+" "+c.optString("value")+" · min ৳"+c.optString("min_subtotal")+(c.isNull("max_discount")?"":" · cap ৳"+c.optString("max_discount")),false);line(b,c.optString("starts_on")+" → "+c.optString("ends_on")+" · "+c.optInt("uses")+"/"+c.optInt("max_uses")+" uses · প্রতি buyer "+c.optInt("per_buyer_limit"),false);
            button(b,"সম্পাদনা",()->{edit=c;keys.clear();a.go(ControllerNavigation.Route.COUPON_EDIT);});button(b,c.optBoolean("active")?"Disable coupon":"Enable coupon",()->{try{save(CouponPolicy.toggle(c),false,v);}catch(Exception e){a.notice("Coupon নতুন করে রিফ্রেশ করুন।");}});}
        if(list.getChildCount()==0)line(list,"কোনো coupon নেই।",false);}
    void showEditor(){View v=a.layout(R.layout.native_screen_coupon_edit);JSONObject c=edit;boolean fresh=c==null;LocalDate today=LocalDate.now(NativeAnalytics.DHAKA);
        text(v,R.id.native_coupon_code,fresh?"":value(c,"code"));((EditText)v.findViewById(R.id.native_coupon_code)).setEnabled(fresh);
        Spinner kind=v.findViewById(R.id.native_coupon_kind);kind.setAdapter(new ArrayAdapter<>(a,android.R.layout.simple_spinner_dropdown_item,new String[]{"Fixed BDT","Percent"}));kind.setSelection(!fresh&&"percent".equals(c.optString("kind"))?1:0);
        text(v,R.id.native_coupon_value,fresh?"":value(c,"value"));text(v,R.id.native_coupon_min,fresh?"0":value(c,"min_subtotal"));text(v,R.id.native_coupon_max,fresh?"":value(c,"max_discount"));text(v,R.id.native_coupon_start,fresh?today.toString():value(c,"starts_on"));text(v,R.id.native_coupon_end,fresh?today.plusDays(30).toString():value(c,"ends_on"));text(v,R.id.native_coupon_uses,fresh?"10":value(c,"max_uses"));text(v,R.id.native_coupon_per_buyer,fresh?"1":value(c,"per_buyer_limit"));CheckBox active=v.findViewById(R.id.native_coupon_active);active.setChecked(!fresh&&c.optBoolean("active"));
        click(v,R.id.native_coupon_edit_back,a::back);click(v,R.id.native_coupon_save,()->{try{JSONObject row=CouponPolicy.build(text(v,R.id.native_coupon_code),kind.getSelectedItemPosition()==0?"fixed":"percent",text(v,R.id.native_coupon_value),text(v,R.id.native_coupon_min),text(v,R.id.native_coupon_max),text(v,R.id.native_coupon_start),text(v,R.id.native_coupon_end),text(v,R.id.native_coupon_uses),text(v,R.id.native_coupon_per_buyer),active.isChecked(),fresh?0:c.getLong("revision"));save(row,true,v);}catch(Exception error){a.notice(error instanceof java.io.IOException?error.getMessage():"Coupon-এর ঘরগুলো যাচাই করুন।");}});
    }
    private void save(JSONObject data,boolean editor,View v){String summary=data.optString("code")+" · "+data.optString("kind")+" "+data.optString("value")+" · min ৳"+data.optString("min_subtotal")+" · cap "+(data.isNull("max_discount")?"none":data.optString("max_discount"))+"\n"+data.optString("starts_on")+" → "+data.optString("ends_on")+" · max "+data.optInt("max_uses")+", per buyer "+data.optInt("per_buyer_limit")+" · "+(data.optBoolean("active")?"Enabled":"Disabled");
        a.confirm("Sample COD coupon পরিবর্তন",summary,()->{String key=keys.get(data.toString());a.request(()->a.api.saveCoupon(data,key),receipt->{keys.clear();edit=null;if(editor){a.markFormClean();a.go(ControllerNavigation.Route.COUPONS);}else load(v);a.notice("Coupon সেভ হয়েছে: "+receipt.optString("code"));});});}
}
