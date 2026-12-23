package com.salessathi.frontend.online;
import android.app.AlertDialog;
import android.widget.*;
import org.json.*;
import com.salessathi.frontend.R;
import java.util.Locale;

final class CloudAgentScreen extends CloudScreen{
  CloudAgentScreen(CloudActivity h){super(h);}
  private LinearLayout chat;
  private TextView state;
  private EditText threshold,question;
  private Switch enabled;
  private JSONObject snapshot;
  void show(LinearLayout slot){
    mount(R.layout.screen_cloud_agent,slot);chat=slot.findViewById(R.id.agent_chat);state=slot.findViewById(R.id.agent_state);threshold=slot.findViewById(R.id.agent_threshold);question=slot.findViewById(R.id.agent_question);enabled=slot.findViewById(R.id.agent_enabled);
    btn(chat,"এই মাসের বিক্রি",()->ask("এই মাসের বিক্রি"));btn(chat,"কম স্টক",()->ask("কম স্টক"));btn(chat,"পেন্ডিং অর্ডার",()->ask("পেন্ডিং অর্ডার"));btn(chat,"রিস্টক",()->ask("রিস্টক"));
    slot.findViewById(R.id.agent_send).setOnClickListener(v->{String q=question.getText().toString().trim();if(!q.isEmpty()){question.setText("");ask(q);}});
    slot.findViewById(R.id.agent_save).setVisibility(owner()?android.view.View.VISIBLE:android.view.View.GONE);
    slot.findViewById(R.id.agent_run).setVisibility(owner()?android.view.View.VISIBLE:android.view.View.GONE);threshold.setEnabled(owner());enabled.setEnabled(owner());
    slot.findViewById(R.id.agent_save).setOnClickListener(v->{try{int t=Integer.parseInt(threshold.getText().toString());if(t<0||t>1000000)throw new Exception();boolean on=enabled.isChecked();host.request(()->host.api.agentRules(host.shop,on,t),this::update);}catch(Exception e){host.notice("সঠিক স্টকের সীমা দিন।");}});
    slot.findViewById(R.id.agent_run).setOnClickListener(v->host.request(()->host.api.agentRun(host.shop),this::update));host.request(()->host.api.agentSnapshot(host.shop),this::update);
  }
  private void update(JSONObject a){snapshot=a;enabled.setChecked(a.optBoolean("enabled"));threshold.setText(String.valueOf(a.optInt("threshold",5)));JSONObject m=a.optJSONObject("metrics"),last=a.optJSONObject("last_run");state.setText((a.optBoolean("enabled")?"প্রতি ঘণ্টায় পরীক্ষা চালু":"স্বয়ংক্রিয় পরীক্ষা বন্ধ")+" • কম স্টক "+(m==null?0:m.optJSONArray("low_stock").length())+" • পুরোনো পেন্ডিং "+(m==null?0:m.optInt("old_pending"))+" • "+(last==null?"এখনো পরীক্ষা হয়নি":last.optString("checked_at")));}
  private String digits(String x){StringBuilder b=new StringBuilder();for(char c:x.toCharArray())b.append(c>='০'&&c<='৯'?(char)('0'+c-'০'):c);return b.toString();}
  private void ask(String q){
    if(host.busy)return; if(q.length()>500){host.notice("প্রশ্ন ছোট করুন।");return;}text(chat,"আপনি: "+q);
    host.request(()->host.api.agentSnapshot(host.shop),a->{update(a);JSONObject m=a.getJSONObject("metrics");String n=q.toLowerCase(Locale.ROOT);
      if(n.matches("^(অর্ডার|order)\\s*[:：].*")){orderDraft(q);return;}
      if(n.matches(".*(রিস্টক|restock|আনা উচিত|চাহিদা|forecast).*")){JSONArray demand=m.getJSONArray("demand");StringBuilder out=new StringBuilder("রিস্টক অনুমান: ");int missing=0,shown=0;for(int i=0;i<demand.length();i++){JSONObject p=demand.getJSONObject(i);if(!p.optBoolean("history_sufficient")){missing++;continue;}if(p.optInt("suggested_restock")>0){out.append(p.optString("name")).append(" ").append(p.optInt("suggested_restock")).append("টি; ");shown++;}}if(shown==0)out.append("নির্ভরযোগ্য সুপারিশ নেই। ");out.append(missing).append("টি পণ্যের পর্যাপ্ত ইতিহাস নেই। এটি অনুমান, স্বয়ংক্রিয় কেনাকাটা নয়।");text(chat,"এজেন্ট: "+out);return;}
      if(n.matches(".*(পেন্ডিং|pending|অর্ডার|order).*")){text(chat,"এজেন্ট: অপেক্ষমাণ "+m.optInt("pending_orders")+"টি; ২৪ ঘণ্টার বেশি "+m.optInt("old_pending")+"টি।");return;}
      if(n.matches(".*(স্টক|stock|পণ্য|product).*")){JSONArray low=m.getJSONArray("low_stock");StringBuilder out=new StringBuilder("মোট স্টক "+m.optLong("stock_units")+"। কম স্টক: ");for(int i=0;i<low.length();i++){JSONObject p=low.getJSONObject(i);out.append(p.optString("name")).append(" (").append(p.optInt("stock")).append("); ");}if(low.length()==0)out.append("কোনোটি নয়");text(chat,"এজেন্ট: "+out);return;}
      if(n.matches(".*(বিক্রি|sales|সেল|মাস|revenue).*")){text(chat,"এজেন্ট: চলতি মাসের paid বিক্রি "+money(m.optLong("monthly_paid_paisa"))+" • paid অর্ডার "+m.optInt("monthly_paid_orders")+"টি।");return;}
      text(chat,"এজেন্ট: এই নিয়মভিত্তিক পাইলটে মাসের বিক্রি, স্টক, পেন্ডিং, রিস্টক বা অর্ডার: ক্রেতা | পণ্য | পরিমাণ লিখুন।");
    });
  }
  private void orderDraft(String q)throws Exception{
    String[] parts=q.substring(Math.max(q.indexOf(':'),q.indexOf('：'))+1).split("[|]");if(parts.length!=3){text(chat,"ফরম্যাট: অর্ডার: ক্রেতা | পণ্যের নাম | পরিমাণ");return;}
    String customer=parts[0].trim(),name=parts[1].trim();int qty;try{qty=Integer.parseInt(digits(parts[2].trim()));}catch(Exception e){text(chat,"সঠিক পরিমাণ দিন।");return;}JSONObject product=null;JSONArray items=items("products");
    for(int i=0;i<items.length();i++){JSONObject p=items.getJSONObject(i);if(p.optBoolean("active")&&p.optString("name").equalsIgnoreCase(name)){if(product!=null){text(chat,"অনন্য পণ্যের নাম লিখুন।");return;}product=p;}}
    if(product==null||customer.isEmpty()||customer.length()>160||qty<1||qty>1000||qty>product.optInt("stock")){text(chat,"সঠিক ক্রেতা, পণ্য ও স্টকের মধ্যে পরিমাণ দিন।");return;}
    final long id=product.getLong("id"),price=product.getLong("price_paisa");String key=host.orderKey(customer,id,qty);String msg=customer+" · "+name+" × "+qty+" · "+money(product.optLong("price_paisa")*qty)+"। অপেক্ষমাণ অর্ডার হবে, এখন স্টক কমবে না।";
    new AlertDialog.Builder(host).setTitle("অর্ডারের খসড়া").setMessage(msg).setNegativeButton("বাতিল",null).setPositiveButton("খসড়া নিশ্চিত করুন",(d,w)->host.mutate(()->{JSONArray current=host.api.dashboard(host.shop).getJSONArray("products");JSONObject found=null;for(int i=0;i<current.length();i++){JSONObject x=current.getJSONObject(i);if(x.optLong("id")==id){found=x;break;}}if(found==null||!found.optBoolean("active")||found.optLong("price_paisa")!=price||found.optInt("stock")<qty)throw new java.io.IOException("দাম বা স্টক বদলেছে। আবার খসড়া তৈরি করুন।");host.api.createOrder(host.shop,customer,id,qty,key);host.clearOrderKey();})).show();
  }
}
