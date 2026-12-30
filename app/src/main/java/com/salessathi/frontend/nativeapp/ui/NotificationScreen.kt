package com.salessathi.frontend.nativeapp.ui
import android.app.AlertDialog
import android.view.View
import android.widget.*
import android.content.res.ColorStateList
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.*
import org.json.*
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.button
import com.salessathi.frontend.nativeapp.ui.NativeViews.watch
import com.salessathi.frontend.nativeapp.ui.NativeViews.normalized
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.dp
class NotificationScreen(@JvmField val a:NativeControllerActivity){
 private var feed:MarketNotices?=null;private var kind:MarketNotices.Kind?=null;private var unread=false;private var limit=25
 fun reset(){feed=null;kind=null;unread=false;limit=25}
 fun show(){
  val v=a.layout(R.layout.native_screen_notifications)
  val filter=v.findViewById<Spinner>(R.id.native_notice_filter);filter.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,arrayOf("সব","অর্ডার","কথোপকথন","কম স্টক"));filter.setSelection(kind?.ordinal?.plus(1)?:0)
  filter.onItemSelectedListener=object:AdapterView.OnItemSelectedListener{
   override fun onNothingSelected(p:AdapterView<*>?){}
   override fun onItemSelected(p:AdapterView<*>?,x:View?,i:Int,id:Long){kind=if(i==0)null else MarketNotices.Kind.values()[i-1];limit=25;paint(v)}
  }
  val check=v.findViewById<CheckBox>(R.id.native_notice_unread);check.isChecked=unread;check.setOnCheckedChangeListener{_,yes->unread=yes;limit=25;paint(v)}
  click(v,R.id.native_notice_back,a::back);click(v,R.id.native_notice_refresh){load(v)};click(v,R.id.native_notice_more){limit+=25;paint(v)}
  paint(v);load(v)
 }
 private fun load(v:View){if(a.isBusy())return;a.request({a.api.notifications()},{next->if(a.route()==ControllerNavigation.Route.NOTIFICATIONS){feed=next;paint(v)}})}
 private fun at(t:Instant?):String=if(t==null)"" else DateTimeFormatter.ofPattern("dd MMM · HH:mm",Locale.ROOT).withZone(NativeAnalytics.DHAKA).format(t)
 private fun paint(v:View){
  val rowsHost=list(v,R.id.native_notice_rows);rowsHost.removeAllViews();val more=v.findViewById<View>(R.id.native_notice_more);more.visibility=View.GONE
  val f=feed
  if(f==null){text(v,R.id.native_notice_asof,"যাচাইকৃত Market feed এখনও পাওয়া যায়নি।");return}
  text(v,R.id.native_notice_asof,"Market · "+f.unreadThreads+"টি অপঠিত কথোপকথন ("+f.unreadMessages+"টি বার্তা) · "+at(f.asOf)+" বাংলাদেশ সময়")
  val rows=f.filtered(kind,unread)
  for(x in rows.take(limit)){
   val b=card(rowsHost)
   when(x.kind){
    MarketNotices.Kind.MESSAGE->{line(b,"কাস্টমারের কথোপকথন",true);line(b,if(x.count>0)x.count.toString()+"টি অপঠিত বার্তা · "+at(x.date) else "পঠিত · "+at(x.date),false);button(b,"চ্যাট খুলুন"){a.inbox.openFromNotice(x.thread)}}
    MarketNotices.Kind.ORDER->{line(b,"নমুনা অর্ডার #"+x.id,true);line(b,x.status+" · "+at(x.date),false);button(b,"অর্ডার খুলুন"){a.orders.openFromNotice(x.id,x.status)}}
    MarketNotices.Kind.STOCK->{line(b,"SKU #"+x.id+" · "+if(x.count==0L)"স্টক শেষ" else "কম স্টক",true);line(b,"স্টক "+x.count,false);button(b,"পণ্য খুলুন"){a.products.openFromNotice(x.id)}}
   }
  }
  if(rows.isEmpty())line(rowsHost,"এই ফিল্টারে কোনো নোটিফিকেশন নেই।",false)
  more.visibility=if(rows.size>limit)View.VISIBLE else View.GONE
 }
}
