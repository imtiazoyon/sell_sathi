package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.ControllerApi;
import org.json.*;
import java.util.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class OrdersScreen {
    final NativeControllerActivity a;final RequestKey keys=new RequestKey();OrdersScreen(NativeControllerActivity a){this.a=a;}
    void show(){
        View v=a.layout(R.layout.native_screen_orders);
        watch(v.findViewById(R.id.native_order_search),()->paint(v));paint(v);
    }
    private void paint(View v){
        LinearLayout list=list(v,R.id.native_order_list);list.removeAllViews();
        String q=normalized(text(v,R.id.native_order_search));JSONArray rows=a.array("orders");
        for(int i=0;i<rows.length();i++){
            JSONObject o=rows.optJSONObject(i);if(o==null)continue;String id=o.optString("id"),state=status(o);
            if(!q.isEmpty()&&!normalized("#"+id+" "+o.optString("buyer_name")).contains(q))continue;
            LinearLayout b=card(list);line(b,"Order #"+id+" · "+state,true);
            line(b,(o.optBoolean("paid")?"Payment recorded (sample)":"Not paid")+" · "+money(Math.max(0,o.optDouble("total",0)-o.optDouble("discount_amount",0))+o.optDouble("delivery_fee",0)),false);
            if("chat_ai".equals(o.optString("source_channel")))line(b,"AI-assisted order",false);
            JSONArray items=o.optJSONArray("items");if(items!=null)for(int j=0;j<items.length();j++){JSONObject item=items.optJSONObject(j);if(item!=null)line(b,item.optString("title")+" × "+item.optInt("quantity"),false);}
            JSONObject address=o.optJSONObject("delivery_address");if(address!=null)button(b,"Delivery details",()->new android.app.AlertDialog.Builder(a).setTitle("Delivery details")
                .setMessage(value(address,"name")+"\n"+value(address,"phone")+"\n"+value(address,"street")+", "+value(address,"area")+", "+value(address,"district"))
                .setPositiveButton("বন্ধ",null).show());
            boolean phase=o.optInt("fulfillment_version")==1;
            if("pending".equals(state))action(b,o,"confirm","Confirm");
            if(phase&&"confirmed".equals(state))action(b,o,"pack","Mark packed");
            if(phase&&"packed".equals(state))action(b,o,"ship","Dispatch sample courier");
            if(phase&&"shipped".equals(state))action(b,o,"deliver","Mark delivered");
            if((phase?"delivered".equals(state):"confirmed".equals(state))&&!o.optBoolean("paid"))action(b,o,"pay","Record sample COD");
            if(phase?Arrays.asList("pending","confirmed","packed").contains(state):!"cancelled".equals(state))action(b,o,"cancel","Cancel");
            if(phase&&Arrays.asList("return_requested","shipped").contains(state)){
                action(b,o,"receive_return","Receive return + restock");action(b,o,"receive_return_damaged","Receive damaged return");
            }
            if(phase&&"returned".equals(state)&&"pending_preview".equals(o.optString("refund_status"))) action(b,o,"refund_preview","Record sample refund");
        }
        if(list.getChildCount()==0)line(list,"কোনো অর্ডার পাওয়া যায়নি।",false);
    }
    private void action(LinearLayout b,JSONObject o,String action,String label){
        button(b,label,()->a.confirm("Sample order #"+o.optString("id"),label+"? আসল টাকা বা delivery হবে না।",()->{
            try{
                String name=action.equals("receive_return_damaged")?"receive_return":action;
                JSONObject p=ControllerApi.obj("order_id",o.getLong("id"));if(name.equals("receive_return"))p.put("restock",action.equals(name));
                // The Agent order guarded RPC also provides exact expected snapshot for manual order actions.
                JSONObject expected=ControllerApi.obj("status",o.getString("status"),"paid",o.optBoolean("paid"),
                    "fulfillment_version",o.optInt("fulfillment_version"),"fulfillment_status",o.isNull("fulfillment_status")?JSONObject.NULL:o.get("fulfillment_status"),
                    "refund_status",o.optString("refund_status","none"),"fulfillment_events",o.optJSONArray("fulfillment_events")==null?new JSONArray():o.getJSONArray("fulfillment_events"));
                // The same server-side snapshot guard protects manual and AI-approved writes.
                String key=keys.get(name+p.toString()+expected.toString());
                a.change(()->{a.api.approve(ControllerApi.obj("action",name,"data",p,"key",key,"old",expected));keys.clear();return true;},NativeControllerActivity.Route.ORDERS);
            }catch(Exception e){a.notice("অর্ডার রিফ্রেশ করুন।");}
        }));
    }
}
