package com.salessathi.frontend.online;
import android.app.AlertDialog;import android.widget.*;import org.json.*;import java.util.*;import com.salessathi.frontend.R;
final class CloudOrdersScreen extends CloudScreen{
 CloudOrdersScreen(CloudActivity h){super(h);}
 void show(LinearLayout slot){mount(R.layout.screen_cloud_orders,slot);LinearLayout list=slot.findViewById(R.id.cloud_order_list);btn(list,"নতুন অর্ডার",this::chooseProduct);
 JSONArray a=items("orders");for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(o==null)continue;long id=o.optLong("id"),total=0;JSONArray line=o.optJSONArray("items");StringBuilder names=new StringBuilder();if(line!=null)for(int k=0;k<line.length();k++){JSONObject it=line.optJSONObject(k);if(it==null)continue;total+=it.optLong("qty")*it.optLong("unit_price_paisa");if(names.length()>0)names.append(", ");names.append(it.optString("product_name")).append(" × ").append(it.optInt("qty"));}
 String status=o.optString("status");String st=status.equals("pending")?"অপেক্ষায়":status.equals("confirmed")?"নিশ্চিত":"বাতিল";text(list,"#"+id+" · "+o.optString("customer_name")+"\n"+names+" · "+money(total)+" · "+st+(o.optBoolean("paid")?" · পেমেন্ট পাওয়া":""));
 if(status.equals("pending"))btn(list,"কনফার্ম করুন",()->host.mutate(()->host.api.changeOrder(host.shop,id,"confirm")));
 if(status.equals("confirmed")&&!o.optBoolean("paid"))btn(list,"পেমেন্ট পাওয়া গেছে",()->host.mutate(()->host.api.changeOrder(host.shop,id,"record_payment")));
 if(!status.equals("cancelled"))btn(list,"বাতিল করুন",()->new AlertDialog.Builder(host).setMessage("অর্ডার বাতিল করবেন? প্রকৃত টাকা ফেরত যাবে না।").setNegativeButton("না",null).setPositiveButton("হ্যাঁ",(d,w)->host.mutate(()->host.api.changeOrder(host.shop,id,"cancel"))).show());}}
 void chooseProduct(){ArrayList<JSONObject> data=new ArrayList<>();ArrayList<String> names=new ArrayList<>();JSONArray a=items("products");for(int i=0;i<a.length();i++){JSONObject p=a.optJSONObject(i);if(p!=null&&p.optBoolean("active")){data.add(p);names.add(p.optString("name")+" · স্টক "+p.optInt("stock"));}}
 if(data.isEmpty()){host.notice("আগে পণ্য যোগ করুন।");return;}new AlertDialog.Builder(host).setTitle("পণ্য বেছে নিন").setItems(names.toArray(new String[0]),(d,i)->{JSONObject p=data.get(i);form("অর্ডারের তথ্য",new String[]{"ক্রেতার নাম","পরিমাণ"},new String[]{"","1"},new int[]{TEXT,NUMBER},v->{int qty=Integer.parseInt(v[1]);if(qty<1||qty>1000||v[0].length()>160)throw new IllegalArgumentException();long id=p.getLong("id");String key=host.orderKey(v[0],id,qty);host.mutate(()->{host.api.createOrder(host.shop,v[0],id,qty,key);host.clearOrderKey();});});}).setNegativeButton("বাতিল",null).show();
 }
}

