package com.salessathi.frontend.online;
import android.widget.*;import org.json.*;import com.salessathi.frontend.R;
final class CloudHomeScreen extends CloudScreen{
 CloudHomeScreen(CloudActivity h){super(h);}
 void show(LinearLayout slot){mount(R.layout.screen_cloud_home,slot);((TextView)slot.findViewById(R.id.cloud_sales)).setText(money(host.data.optLong("sales_paisa")));LinearLayout list=slot.findViewById(R.id.cloud_home_list);JSONArray a=items("products");for(int i=0;i<a.length();i++){JSONObject p=a.optJSONObject(i);if(p!=null)text(list,"📦 "+p.optString("name")+" • "+money(p.optLong("price_paisa"))+" • স্টক "+p.optInt("stock"));}if(a.length()==0)text(list,"এখনো পণ্য নেই। পণ্য ট্যাব খুলুন।");}
}

