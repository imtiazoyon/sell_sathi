package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import java.util.*;
import java.math.BigDecimal;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class OrdersScreen {
    final NativeControllerActivity a;final RequestKey keys=new RequestKey();private String tab="pending",query="";private int limit=25;
    private final String[] groups={"pending","confirmed","cancelled"};private final String[] names={"Pending","Confirmed","Cancelled"};
    private final int[] tabs={R.id.native_orders_pending,R.id.native_orders_confirmed,R.id.native_orders_cancelled};
    OrdersScreen(NativeControllerActivity a){this.a=a;}
    void reset(){tab="pending";query="";limit=25;keys.clear();}
    void openFromNotice(long id,String state){if(id<=0)return;tab=Arrays.asList(groups).contains(state)?state:"pending";JSONObject o=find(a.array("orders"),id);if(o!=null)tab=NativeAnalytics.orderGroup(o);query="#"+id;limit=25;a.go(ControllerNavigation.Route.ORDERS);a.refresh();}
    void show(){View v=a.layout(R.layout.native_screen_orders);for(int i=0;i<tabs.length;i++){String group=groups[i];click(v,tabs[i],()->{tab=group;limit=25;paint(v);});}
        EditText search=v.findViewById(R.id.native_order_search);search.setText(query);watch(search,()->{query=search.getText().toString();limit=25;paint(v);});click(v,R.id.native_orders_more,()->{limit+=25;paint(v);});click(v,R.id.native_orders_refresh,a::refresh);paint(v);}
    private static JSONObject find(JSONArray rows,long id){for(int i=0;i<rows.length();i++){JSONObject o=rows.optJSONObject(i);if(o!=null&&o.optLong("id")==id)return o;}return null;}
    private static String due(JSONObject o){try{BigDecimal total=new BigDecimal(o.get("total").toString()),discount=new BigDecimal(o.optString("discount_amount","0")),ship=new BigDecimal(o.optString("delivery_fee","0"));if(total.signum()<0||discount.signum()<0||ship.signum()<0)return "Unknown";return "৳"+total.subtract(discount).max(BigDecimal.ZERO).add(ship).stripTrailingZeros().toPlainString();}catch(Exception e){return "Unknown amount";}}
    private void paint(View v){LinearLayout list=list(v,R.id.native_order_list);list.removeAllViews();String q=normalized(query);JSONArray rows=a.array("orders");int matched=0;
        for(int i=0;i<tabs.length;i++){int count=0;for(int j=0;j<rows.length();j++){JSONObject o=rows.optJSONObject(j);if(o!=null&&groups[i].equals(NativeAnalytics.orderGroup(o)))count++;}Button b=v.findViewById(tabs[i]);b.setText(names[i]+" ("+count+")");b.setSelected(groups[i].equals(tab));b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(groups[i].equals(tab)?a.getColor(R.color.ss_pressed):a.getColor(R.color.ss_mint)));}
        for(int i=0;i<rows.length();i++){JSONObject o=rows.optJSONObject(i);if(o==null||!tab.equals(NativeAnalytics.orderGroup(o)))continue;String id=o.optString("id");
            if(q.matches("#[0-9]+")){if(!q.substring(1).equals(id))continue;}else if(!q.isEmpty()&&!normalized("#"+id+" "+o.optString("buyer_name")).contains(q))continue;
            matched++;if(matched>limit)continue;LinearLayout b=card(list);line(b,"Order #"+id+" · "+OrderPolicy.displayStatus(o),true);line(b,(o.optBoolean("paid")?"Payment recorded (sample)":"Payment not recorded")+" · "+due(o),false);if("chat_ai".equals(o.optString("source_channel")))line(b,"AI-assisted order",false);
            JSONArray items=o.optJSONArray("items");if(items!=null)for(int j=0;j<Math.min(items.length(),20);j++){JSONObject item=items.optJSONObject(j);if(item!=null){String variant=(item.optString("variant_size","")+" "+item.optString("variant_color","")).trim();line(b,item.optString("title")+" × "+item.optInt("quantity")+(variant.isEmpty()?"":" · "+variant),false);}}
            if(items!=null&&items.length()>20)line(b,"আরও item বিস্তারিত তথ্যের মধ্যে আছে।",false);
            if(!o.isNull("coupon_code"))line(b,"Coupon: "+o.optString("coupon_code")+" · Discount ৳"+o.optString("discount_amount"),false);
            if(!o.isNull("tracking_number"))line(b,"Sample tracking: "+o.optString("tracking_number"),false);
            button(b,"অর্ডারের বিস্তারিত",()->details(o.optLong("id"),false));
            JSONObject expected;try{expected=OrderPolicy.expected(o);}catch(Exception invalid){line(b,"অজানা/অসম্পূর্ণ status; পরিবর্তন বন্ধ।",false);continue;}
            for(String action:OrderPolicy.allowed(expected)){if(action.equals("receive_return")){action(b,o,expected,action,"Receive saleable return + restock",true);action(b,o,expected,action,"Receive damaged return (no restock)",false);}else action(b,o,expected,action,label(action),null);}
        }
        if(matched==0)line(list,"কোনো অর্ডার পাওয়া যায়নি।",false);v.findViewById(R.id.native_orders_more).setVisibility(matched>limit?View.VISIBLE:View.GONE);
    }
    private String label(String action){switch(action){case "confirm":return "Confirm order";case "pack":return "Mark packed";case "ship":return "Dispatch sample courier";case "deliver":return "Mark delivered";case "pay":return "Record sample COD/payment";case "cancel":return "Cancel order";case "refund_preview":return "Record sample refund";default:return action;}}
    private void details(long id,boolean reveal){if(id<=0||a.isBusy())return;a.request(a.api::refresh,next->{a.acceptSnapshot(next);JSONObject o=find(next.getJSONArray("orders"),id);if(o==null){a.notice("অর্ডার এখন পাওয়া যায়নি।");return;}StringBuilder s=new StringBuilder("Sample order #").append(id).append("\n").append(OrderPolicy.displayStatus(o)).append("\nমোট: ").append(due(o));JSONArray rows=o.optJSONArray("items");if(rows!=null)for(int i=0;i<rows.length();i++){JSONObject p=rows.optJSONObject(i);if(p!=null)s.append("\n").append(p.optString("title")).append(" × ").append(p.optInt("quantity"));}
        if(!o.isNull("tracking_number"))s.append("\nTracking (demo): ").append(o.optString("tracking_number"));s.append("\nRefund: ").append(o.optString("refund_status","unknown"));JSONArray events=o.optJSONArray("fulfillment_events");if(events!=null){s.append("\n\nHistory:");for(int i=0;i<events.length();i++){JSONObject event=events.optJSONObject(i);if(event!=null)s.append("\n").append(event.optString("event")).append(" · ").append(event.optString("at"));}}
        JSONObject address=o.optJSONObject("delivery_address");if(address!=null){s.append("\n\nDelivery: ").append(address.optString("district")).append(" / ").append(address.optString("area")).append("\nPhone: ").append(reveal?address.optString("phone"):OrderPolicy.maskedPhone(address.optString("phone")));if(reveal)s.append("\n").append(address.optString("name")).append("\n").append(address.optString("street"));}
        android.app.AlertDialog.Builder dialog=new android.app.AlertDialog.Builder(a).setTitle("Order details").setMessage(s.toString()).setPositiveButton("বন্ধ",null);if(address!=null&&!reveal)dialog.setNeutralButton("পূর্ণ delivery তথ্য",(d,w)->details(id,true));dialog.show();});}
    private void action(LinearLayout b,JSONObject o,JSONObject expected,String action,String label,Boolean restock){button(b,label,()->a.confirm("Sample order #"+o.optString("id"),label+"? আসল টাকা বা delivery হবে না।",()->{
        try{JSONObject data=ControllerApi.obj("order_id",o.getLong("id"));if(restock!=null)data.put("restock",restock);OrderPolicy.validate(action,data,expected);String key=keys.get(action+data.toString()+expected.toString());a.change(()->{a.api.orderAction(action,data,expected,key);keys.clear();return true;},ControllerNavigation.Route.ORDERS);}catch(Exception invalid){a.notice("অর্ডার রিফ্রেশ করুন।");}}));}
}
