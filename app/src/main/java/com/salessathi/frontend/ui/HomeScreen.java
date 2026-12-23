package com.salessathi.frontend.ui;
import android.app.AlertDialog;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import com.salessathi.frontend.data.DemoStore;
import org.json.*;
import java.util.Locale;
import java.text.NumberFormat;

public final class HomeScreen extends Screen {
  public HomeScreen(MainActivity host){super(host);}
  public void show(){
    mount(R.layout.screen_home,store.shop.isEmpty()?"আপনার ব্যবসার চিত্র":store.shop,null);
    long total=0;
    for(int i=0;i<orders.length();i++){JSONObject o=orders.optJSONObject(i);String s=o.optString("state");if(!s.equals("cancelled")&&o.optBoolean("paid"))total+=(long)o.optInt("price")*o.optInt("qty");}
    text(R.id.sales_amount,money(total));
    LinearLayout c=card(CARD);add(c,label("যে পণ্যগুলো বিক্রি করছি",17,INK,true),0);
    if(products.length()==0)caption(c,"এখনো পণ্য যোগ করা হয়নি।");
    for(int i=0;i<Math.min(products.length(),3);i++){
      JSONObject p=products.optJSONObject(i);String name=p.optString("name");
      add(c,label(productIcon(name)+"  "+name+"  ·  "+money(p.optInt("price")),15,INK,true),9);
    }
    add(c,button("সব পণ্য দেখুন",false,()->go(2)),9);
    LinearLayout d=card(PALE);add(d,label("ডেমো চেকলিস্ট",17,INK,true),0);caption(d,number(score())+" / ৪ ধাপ শেষ • লাইভ চ্যানেল বন্ধ");add(d,button("ডেমো শেষ করুন",true,host::showChecklist),8);
  }
  String productIcon(String name){if(name.contains("শাড়ি")||name.contains("কুর্তি"))return "👗";if(name.contains("ব্যাগ"))return "👜";if(name.contains("খাবার"))return "🍱";return "📦";}
}

