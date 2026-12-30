package com.salessathi.frontend.nativeapp.ui
import android.view.View
import android.widget.*
import android.app.AlertDialog
import android.content.res.ColorStateList
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.*
import org.json.*
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.text.NumberFormat
import java.math.BigDecimal
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.button
import com.salessathi.frontend.nativeapp.ui.NativeViews.watch
import com.salessathi.frontend.nativeapp.ui.NativeViews.normalized
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.dp
class OrdersScreen(@JvmField val a:NativeControllerActivity){
 @JvmField val keys=RequestKey()
 private var tab="pending";private var query="";private var limit=25
 private val groups=arrayOf("pending","confirmed","cancelled")
 private val names=arrayOf("Pending","Confirmed","Cancelled")
 private val tabs=intArrayOf(R.id.native_orders_pending,R.id.native_orders_confirmed,R.id.native_orders_cancelled)
 fun reset(){tab="pending";query="";limit=25;keys.clear()}
 fun openFromNotice(id:Long,state:String){if(id<=0)return;tab=if(state in groups)state else "pending";find(a.array("orders"),id)?.let{tab=NativeAnalytics.orderGroup(it)};query="#"+id;limit=25;a.go(ControllerNavigation.Route.ORDERS);a.refresh()}
 fun show(){
  val v=a.layout(R.layout.native_screen_orders)
  for(i in tabs.indices){val group=groups[i];click(v,tabs[i]){tab=group;limit=25;paint(v)}}
  val search=v.findViewById<EditText>(R.id.native_order_search);search.setText(query);watch(search){query=search.text.toString();limit=25;paint(v)}
  click(v,R.id.native_orders_more){limit+=25;paint(v)};click(v,R.id.native_orders_refresh,a::refresh);paint(v)
 }
 private fun find(rows:JSONArray,id:Long):JSONObject?{for(i in 0 until rows.length()){val o=rows.optJSONObject(i);if(o!=null&&o.optLong("id")==id)return o};return null}
 private fun due(o:JSONObject):String=try{
  val total=BigDecimal(o.get("total").toString());val discount=BigDecimal(o.optString("discount_amount","0"));val ship=BigDecimal(o.optString("delivery_fee","0"))
  if(total.signum()<0||discount.signum()<0||ship.signum()<0)"Unknown" else "৳"+total.subtract(discount).max(BigDecimal.ZERO).add(ship).stripTrailingZeros().toPlainString()
 }catch(_:Exception){"Unknown amount"}
 private fun paint(v:View){
  val l=list(v,R.id.native_order_list);l.removeAllViews();val q=normalized(query);val rows=a.array("orders");var matched=0
  for(i in tabs.indices){
   var count=0;for(j in 0 until rows.length()){val o=rows.optJSONObject(j);if(o!=null&&groups[i]==NativeAnalytics.orderGroup(o))count++}
   val b=v.findViewById<Button>(tabs[i]);b.text=names[i]+" ("+count+")";b.isSelected=groups[i]==tab;b.backgroundTintList=ColorStateList.valueOf(a.getColor(if(groups[i]==tab)R.color.ss_pressed else R.color.ss_mint))
  }
  for(i in 0 until rows.length()){
   val o=rows.optJSONObject(i)?:continue;if(tab!=NativeAnalytics.orderGroup(o))continue;val id=o.optString("id")
   if(q.matches(Regex("#[0-9]+"))){if(q.substring(1)!=id)continue}else if(q.isNotEmpty()&&!normalized("#"+id+" "+o.optString("buyer_name")).contains(q))continue
   matched++;if(matched>limit)continue;val b=card(l)
   line(b,"Order #"+id+" · "+OrderPolicy.displayStatus(o),true);line(b,(if(o.optBoolean("paid"))"Payment recorded (sample)" else "Payment not recorded")+" · "+due(o),false)
   if(o.optString("source_channel")=="chat_ai")line(b,"AI-assisted order",false)
   val items=o.optJSONArray("items")
   if(items!=null)for(j in 0 until minOf(items.length(),20)){val item=items.optJSONObject(j)?:continue;val variant=(item.optString("variant_size","")+" "+item.optString("variant_color","")).trim { it <= ' ' };line(b,item.optString("title")+" × "+item.optInt("quantity")+(if(variant.isEmpty())"" else " · "+variant),false)}
   if(items!=null&&items.length()>20)line(b,"আরও item বিস্তারিত তথ্যের মধ্যে আছে।",false)
   if(!o.isNull("coupon_code"))line(b,"Coupon: "+o.optString("coupon_code")+" · Discount ৳"+o.optString("discount_amount"),false)
   if(!o.isNull("tracking_number"))line(b,"Sample tracking: "+o.optString("tracking_number"),false)
   button(b,"অর্ডারের বিস্তারিত"){details(o.optLong("id"),false)}
   val expected=try{OrderPolicy.expected(o)}catch(_:Exception){line(b,"অজানা/অসম্পূর্ণ status; পরিবর্তন বন্ধ।",false);continue}
   for(action in OrderPolicy.allowed(expected)){
    if(action=="receive_return"){action(b,o,expected,action,"Receive saleable return + restock",true);action(b,o,expected,action,"Receive damaged return (no restock)",false)}
    else action(b,o,expected,action,label(action),null)
   }
  }
  if(matched==0)line(l,"কোনো অর্ডার পাওয়া যায়নি।",false)
  v.findViewById<View>(R.id.native_orders_more).visibility=if(matched>limit)View.VISIBLE else View.GONE
 }
 private fun label(action:String)=when(action){"confirm"->"Confirm order";"pack"->"Mark packed";"ship"->"Dispatch sample courier";"deliver"->"Mark delivered";"pay"->"Record sample COD/payment";"cancel"->"Cancel order";"refund_preview"->"Record sample refund";else->action}
 private fun details(id:Long,reveal:Boolean){
  if(id<=0||a.isBusy())return
  a.request(a.api::refresh,{next->
   a.acceptSnapshot(next);val o=find(next.getJSONArray("orders"),id)
   if(o==null){a.notice("অর্ডার এখন পাওয়া যায়নি।");return@request}
   val s=StringBuilder("Sample order #").append(id).append("\n").append(OrderPolicy.displayStatus(o)).append("\nমোট: ").append(due(o))
   val rows=o.optJSONArray("items");if(rows!=null)for(i in 0 until rows.length()){val p=rows.optJSONObject(i)?:continue;s.append("\n").append(p.optString("title")).append(" × ").append(p.optInt("quantity"))}
   if(!o.isNull("tracking_number"))s.append("\nTracking (demo): ").append(o.optString("tracking_number"))
   s.append("\nRefund: ").append(o.optString("refund_status","unknown"))
   val events=o.optJSONArray("fulfillment_events");if(events!=null){s.append("\n\nHistory:");for(i in 0 until events.length()){val event=events.optJSONObject(i)?:continue;s.append("\n").append(event.optString("event")).append(" · ").append(event.optString("at"))}}
   val address=o.optJSONObject("delivery_address")
   if(address!=null){s.append("\n\nDelivery: ").append(address.optString("district")).append(" / ").append(address.optString("area")).append("\nPhone: ").append(if(reveal)address.optString("phone") else OrderPolicy.maskedPhone(address.optString("phone")));if(reveal)s.append("\n").append(address.optString("name")).append("\n").append(address.optString("street"))}
   val dialog=AlertDialog.Builder(a).setTitle("Order details").setMessage(s.toString()).setPositiveButton("বন্ধ",null)
   if(address!=null&&!reveal)dialog.setNeutralButton("পূর্ণ delivery তথ্য"){_,_->details(id,true)}
   dialog.show()
  })
 }
 private fun action(b:LinearLayout,o:JSONObject,expected:JSONObject,action:String,label:String,restock:Boolean?){
  button(b,label){
   a.confirm("Sample order #"+o.optString("id"),label+"? আসল টাকা বা delivery হবে না।"){
    try{
     val data=ControllerApi.obj("order_id",o.getLong("id"));if(restock!=null)data.put("restock",restock)
     OrderPolicy.validate(action,data,expected);val key=keys.get(action+data.toString()+expected.toString())
     a.change({a.api.orderAction(action,data,expected,key);keys.clear();true},ControllerNavigation.Route.ORDERS)
    }catch(_:Exception){a.notice("অর্ডার রিফ্রেশ করুন।")}
   }
  }
 }
}
