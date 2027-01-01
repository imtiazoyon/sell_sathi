package com.salessathi.frontend.nativeapp.ui

import android.app.AlertDialog
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.*
import android.widget.*
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.ControllerApi
import com.salessathi.frontend.nativeapp.data.InboxPolicy
import org.json.*
import java.time.Instant
import java.time.OffsetDateTime
import java.util.*
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.button
import com.salessathi.frontend.nativeapp.ui.NativeViews.watch
import com.salessathi.frontend.nativeapp.ui.NativeViews.normalized
import com.salessathi.frontend.nativeapp.ui.NativeViews.dp

/** Owner-scoped Inbox; bounded per-thread cache and separate metadata-only call timeline. */
class InboxScreen(@JvmField val a:NativeControllerActivity){
 @JvmField var thread:String?=null
 private var name="";private var threads=JSONArray();private val messages=TreeMap<Long,JSONObject>()
 private var more=false;private var lastRead=0L;private var chatView:View?=null
 private var callRecords=JSONArray();private var lastCallRefresh=0L
 private var filter=0;private var limit=20;private var threadView:View?=null
 private class Cache(rows:TreeMap<Long,JSONObject>,val calls:JSONArray,val read:Long,val fetched:Long,val more:Boolean){val rows=TreeMap(rows)}
 private val caches=LinkedHashMap<String,Cache>(8,.75f,true)
 private var draft="";private val keys=RequestKey()
 private fun keep(){val id=thread?:return;caches[id]=Cache(messages,callRecords,lastRead,lastCallRefresh,more);while(caches.size>5)caches.remove(caches.keys.first())}
 private fun select(id:String,display:String){
  if(id!=thread){keep();messages.clear();callRecords=JSONArray();lastCallRefresh=0;lastRead=0;more=false;draft="";keys.clear()
   caches[id]?.let{messages.putAll(it.rows);callRecords=it.calls;lastRead=it.read;lastCallRefresh=it.fetched;more=it.more}
  };thread=id;name=display
 }
 fun discardDraft(){draft="";keys.clear()}
 fun composing()=draft.isNotEmpty()
 fun openFromNotice(id:String?){
  if(id==null)return
  try{UUID.fromString(id)}catch(_:Exception){return}
  fun open(){
   select(id,threadRow(id)?.optString("buyer_name")?:"কাস্টমারের কথোপকথন")
   a.go(ControllerNavigation.Route.CHAT)
  }
  if(threadRow(id)!=null){open();return}
  val origin=a.route()
  a.request({a.api.read("market_chat_list",JSONObject()) as JSONArray},{rows->
   if(a.route()==origin){threads=rows;open()}
  })
 }
 fun reset(){caches.clear();filter=0;limit=20;threadView=null;more=false;thread=null;name="";threads=JSONArray();messages.clear();callRecords=JSONArray();lastCallRefresh=0;lastRead=0;draft="";keys.clear();chatView=null}
 fun show(){
  val v=a.layout(R.layout.native_screen_inbox);threadView=v;watch(v.findViewById<EditText>(R.id.native_inbox_search)){limit=20;paintThreads(v)}
  val spinner=v.findViewById<Spinner>(R.id.native_inbox_filter);spinner.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,arrayOf("সব","Unread","Human priority","AI waiting","Customer last"));spinner.setSelection(filter)
  spinner.onItemSelectedListener=object:AdapterView.OnItemSelectedListener{override fun onNothingSelected(p:AdapterView<*>?){};override fun onItemSelected(p:AdapterView<*>?,x:View?,n:Int,id:Long){filter=n;limit=20;paintThreads(v)}}
  click(v,R.id.native_inbox_more){limit+=20;paintThreads(v)};click(v,R.id.native_inbox_refresh){loadThreads(v)};paintThreads(v);loadThreads(v)
 }
 private fun loadThreads(v:View){a.request({a.api.read("market_chat_list",JSONObject()) as JSONArray},{next->threads=next;if(a.route()==ControllerNavigation.Route.INBOX&&threadView===v)paintThreads(v)})}
 private fun threadRow(id:String?):JSONObject? {
  for(i in 0 until threads.length()){
   val row=threads.optJSONObject(i)?:continue
   if(row.optString("id")==id)return row
  }
  return null
 }

 private fun bindName(label:TextView,display:String,row:JSONObject?) {
  // Legacy market_chat_list only contains website conversations.
  val key=if(row==null) "unknown" else listOf("source","channel","source_channel","platform").firstNotNullOfOrNull { field ->
   row.optString(field).trim().lowercase(Locale.ROOT).takeUnless { it.isBlank() || it=="null" }
  }
  val (icon,channel)=when(key) {
   "facebook","fb","messenger","facebook_messenger" -> R.drawable.ss_source_facebook to "Facebook"
   "instagram","ig","instagram_dm" -> R.drawable.ss_source_instagram to "Instagram"
   "whatsapp","wa","whatsapp_business" -> R.drawable.ss_source_whatsapp to "WhatsApp"
   "tiktok","tik_tok" -> R.drawable.ss_source_tiktok to "TikTok"
   null,"website","web","website_inbox","market" -> R.drawable.ss_source_website to "Website"
   else -> android.R.drawable.ic_dialog_email to "অন্য মাধ্যম"
  }
  label.text=display
  label.compoundDrawablePadding=dp(a,5)
  label.setCompoundDrawablesRelativeWithIntrinsicBounds(0,0,icon,0)
  label.contentDescription="$display, $channel"
  label.tooltipText=channel
 }

 private fun messageTime(row:JSONObject):String = try {
  val time=OffsetDateTime.parse(row.optString("last_message_at")).atZoneSameInstant(java.time.ZoneId.systemDefault())
  val pattern=if(time.toLocalDate()==java.time.LocalDate.now()) "h:mm a" else "d MMM"
  time.format(java.time.format.DateTimeFormatter.ofPattern(pattern))
 } catch(_:java.time.DateTimeException) { "" }

 private fun paintThreads(v:View){
  val list=list(v,R.id.native_inbox_list);list.removeAllViews();val q=normalized(text(v,R.id.native_inbox_search));var matched=0
  for(i in 0 until threads.length()){
   val t=threads.optJSONObject(i)?:continue;val buyer=t.optString("buyer_name");val preview=t.optString("preview");val id=t.optString("id")
   if(!InboxPolicy.matches(t,q,InboxPolicy.Filter.values()[filter],Instant.now()))continue
   if(++matched>limit)continue
   val row=LinearLayout(a).apply {
    orientation=LinearLayout.VERTICAL
    setPadding(0,dp(a,10),0,dp(a,10))
    val ripple=android.util.TypedValue()
    a.theme.resolveAttribute(android.R.attr.selectableItemBackground,ripple,true)
    setBackgroundResource(ripple.resourceId)
   }
   list.addView(row,LinearLayout.LayoutParams(-1,-2))
   val unread=t.optInt("unread_count")
   val heading=LinearLayout(a).apply { gravity=Gravity.CENTER_VERTICAL }
   row.addView(heading)
   val avatar=NativeViews.label(a,buyer.take(1).uppercase(Locale.ROOT),17,true).apply {
    gravity=Gravity.CENTER
    setPadding(0,0,0,0)
    background=GradientDrawable().apply { shape=GradientDrawable.OVAL;setColor(a.getColor(R.color.ss_mint)) }
   }
   heading.addView(avatar,LinearLayout.LayoutParams(dp(a,44),dp(a,44)).apply { marginEnd=dp(a,12) })
   val body=LinearLayout(a).apply { orientation=LinearLayout.VERTICAL }
   heading.addView(body,LinearLayout.LayoutParams(0,-2,1f))
   val top=LinearLayout(a).apply { gravity=Gravity.CENTER_VERTICAL }
   body.addView(top)
   val nameSlot=FrameLayout(a)
   top.addView(nameSlot,LinearLayout.LayoutParams(0,-2,1f))
   nameSlot.addView(NativeViews.label(a,buyer,17,true).apply {
    maxLines=1
    ellipsize=android.text.TextUtils.TruncateAt.END
    bindName(this,buyer,t)
   },FrameLayout.LayoutParams(-2,-2))
   top.addView(NativeViews.label(a,messageTime(t),12,false).apply {
    setTextColor(a.getColor(if(unread>0) R.color.ss_green else R.color.ss_muted))
    setPadding(dp(a,6),0,0,0)
   })
   body.addView(NativeViews.label(a,preview,14,unread>0).apply {
    maxLines=1;ellipsize=android.text.TextUtils.TruncateAt.END
    if(unread==0)setTextColor(a.getColor(R.color.ss_muted))
   })
   if(unread>0) heading.addView(NativeViews.label(a," $unread ",14,true).apply {
    setTextColor(a.getColor(R.color.ss_white))
    background=GradientDrawable().apply { cornerRadius=dp(a,16).toFloat();setColor(a.getColor(R.color.ss_green)) }
    gravity=Gravity.CENTER;minWidth=dp(a,28);minHeight=dp(a,28)
    contentDescription="$unread অপঠিত মেসেজ"
   })
   row.isFocusable=true
   row.setOnClickListener { if(!a.isBusy()){select(id,buyer);a.go(ControllerNavigation.Route.CHAT)} }
  }
  if(list.childCount==0)line(list,"কোনো কথোপকথন নেই।",false)
  v.findViewById<View>(R.id.native_inbox_more).visibility=if(matched>limit)View.VISIBLE else View.GONE
 }
 fun displayName(id:String?):String {for(i in 0 until threads.length()){val t=threads.optJSONObject(i)?:continue;if(id==t.optString("id"))return t.optString("buyer_name","Customer")};return "Customer"}
 fun callEnded(){lastCallRefresh=0;Handler(Looper.getMainLooper()).postDelayed({if(a.route()==ControllerNavigation.Route.CHAT&&!a.isBusy()&&thread!=null&&chatView!=null){lastCallRefresh=0;refreshChat(false)}},1500)}
 private fun customerInfo(v:View,profile:Boolean) {
  val id=thread?:return
  if(a.isBusy()){a.notice("একটু পরে আবার চেষ্টা করুন।");return}
  a.request({
   val args=ControllerApi.obj("p_thread",id)
   if(!profile) a.api.read("market_chat_customer_history",args) as JSONObject
   else try { a.api.read("market_chat_customer_profile",args) as JSONObject }
   catch(e:ControllerApi.HttpError) {
    if(e.status!=404 || e.code!="PGRST202") throw e
    val rows=a.api.read("market_chat_list",JSONObject()) as JSONArray
    (0 until rows.length()).mapNotNull { rows.optJSONObject(it) }.firstOrNull { it.optString("id")==id } ?: JSONObject()
   }
  },{ result ->
   if(id!=thread || v!==chatView || a.route()!=ControllerNavigation.Route.CHAT) return@request
   val info=buildString {
    if(profile) {
     append("নাম  ·  ").append(result.optString("buyer_name",name))
     if(!result.isNull("masked_email")) append("\n\nইমেইল  ·  ").append(result.optString("masked_email"))
     if(!result.isNull("created_at")) append("\n\nপ্রথম চ্যাট  ·  ").append(result.optString("created_at").take(10))
     if(!result.isNull("last_message_at")) append("\n\nশেষ মেসেজ  ·  ").append(result.optString("last_message_at").take(10))
    } else {
     append(name).append("\nমোট অর্ডার ").append(result.optLong("total_orders"))
     append("  ·  পেন্ডিং ").append(result.optLong("pending_orders"))
     val rows=result.optJSONArray("orders") ?: JSONArray()
     if(rows.length()==0) append("\n\nকোনো অর্ডার পাওয়া যায়নি।")
     else append("\n\nসাম্প্রতিক অর্ডার (sample)")
     for(i in 0 until rows.length()) {
      val order=rows.optJSONObject(i)?:continue
      append("\n\n#").append(order.optString("id")).append("  ·  ").append(order.optString("created_at").take(10))
      append("\n").append(order.optString("status")).append("  ·  ৳").append(order.optString("amount_due_bdt"))
     }
    }
   }
   AlertDialog.Builder(a).setTitle(if(profile)"গ্রাহকের তথ্য" else "অর্ডার হিস্ট্রি")
    .setMessage(info).setPositiveButton("বন্ধ",null).show()
  })
 }
 fun showChat(){
  if(thread==null){a.go(ControllerNavigation.Route.INBOX);return}
  val v=a.layout(R.layout.native_screen_chat);chatView=v
  val metadata=threadRow(thread)
  name=metadata?.optString("buyer_name",name)?:name
  bindName(v.findViewById(R.id.native_chat_title),name,metadata)
  text(v,R.id.native_chat_text,draft)
  watch(v.findViewById<EditText>(R.id.native_chat_text)){draft=text(v,R.id.native_chat_text)}
  click(v,R.id.native_chat_back,a::back);click(v,R.id.native_chat_call){thread?.let{a.calls.dial(it,name)}}
  click(v,R.id.native_chat_older){refreshChat(true)}
  click(v,R.id.native_chat_customer_history){customerInfo(v,false)}
  val moreButton=v.findViewById<View>(R.id.native_chat_more)
  moreButton.setOnClickListener {
   PopupMenu(a,moreButton).apply {
    menu.add("গ্রাহকের ব্যক্তিগত তথ্য").setOnMenuItemClickListener { customerInfo(v,true);true }
    menu.add("নতুন মেসেজ দেখুন").setOnMenuItemClickListener { lastCallRefresh=0;refreshChat(false);true }
    show()
   }
  }
  click(v,R.id.native_chat_send){
   val body=text(v,R.id.native_chat_text);val id=thread?:return@click
   if(body.isEmpty()||body.length>2000){a.notice("মেসেজ লিখুন।");return@click};val key=keys.get(id+"\n"+body)
   a.request({a.api.send(id,body,key)},{ok->
    if(id!=thread||v!==chatView||a.route()!=ControllerNavigation.Route.CHAT)return@request
    messages[ok.optLong("id")]=ok;keys.clear();draft="";text(v,R.id.native_chat_text,"");a.markFormClean();paintChat(v);refreshChat(false)
   })
  };paintChat(v);refreshChat(false)
 }
 fun refreshChat(older:Boolean){
  val id=thread?:return;val v=chatView?:return;if(a.isBusy())return
  val cursor=if(older&&messages.isNotEmpty())messages.firstKey()else null;val before=cursor?:JSONObject.NULL
  a.request({InboxPolicy.history(id,cursor,a.api.read("market_chat_history",ControllerApi.obj("p_thread",id,"p_before",before)) as JSONObject)},{result->
   if(a.route()!=ControllerNavigation.Route.CHAT||id!=thread||v!==chatView)return@request
   val rows=result.rows;for(i in 0 until rows.length()){val m=rows.optJSONObject(i)?:continue;messages[m.optLong("id")]=m}
   if(older||messages.size<=rows.length())more=result.more;while(messages.size>500)messages.pollFirstEntry();paintChat(v)
   var through=0L;for(m in messages.values)if(m.optString("sender_role")=="buyer")through=maxOf(through,m.optLong("id"))
   if(through>lastRead){
    val last=through;a.request({a.api.markRead(id,last)},{ok->
     if(id==thread)lastRead=ok.optLong("last_read_message_id",last)
     for(i in 0 until threads.length()){val t=threads.optJSONObject(i)?:continue;if(id==t.optString("id"))t.put("unread_count",ok.optLong("unread_count"))}
     if(!older)loadCallRecords(id,v)
    },true)
   }else if(!older)loadCallRecords(id,v)
  },!older)
 }
 private fun loadCallRecords(id:String,v:View){
  if(a.route()!=ControllerNavigation.Route.CHAT||id!=thread||v!==chatView||a.isBusy()||composing())return
  val now=SystemClock.elapsedRealtime();if(lastCallRefresh>0&&now-lastCallRefresh<30000)return;lastCallRefresh=now
  a.request({a.api.readCallHistory(id)},{next->if(a.route()!=ControllerNavigation.Route.CHAT||id!=thread||v!==chatView)return@request;callRecords=next;paintChat(v)},true)
 }
 private fun timestamp(record:JSONObject)=try{OffsetDateTime.parse(record.optString("sent_at")).toInstant().toEpochMilli()}catch(_:Exception){Long.MAX_VALUE}
 private class Entry(val row:JSONObject,val call:Boolean)
 private fun paintChat(v:View){
  val scroll=v.findViewById<ScrollView>(R.id.chat_scroll)
  val list=list(v,R.id.native_chat_messages)
  val bottom=!scroll.canScrollVertically(1)
  val oldHeight=list.height
  val oldY=scroll.scrollY
  val first=messages.firstEntry()?.key
  val prepend=(first ?: Long.MAX_VALUE) < (list.tag as? Long ?: Long.MIN_VALUE)
  list.tag=first
  list.removeAllViews()
  list.post {
   if(v===chatView && v.isAttachedToWindow) {
    if(prepend) scroll.scrollTo(0,oldY+list.height-oldHeight)
    else if(bottom) scroll.scrollTo(0,scroll.getChildAt(0).height)
   }
  }
  v.findViewById<View>(R.id.native_chat_older).visibility=if(more)View.VISIBLE else View.GONE
  val timeline=mutableListOf<Entry>();for(m in messages.values)timeline.add(Entry(m,false))
  for(i in 0 until callRecords.length()){val c=callRecords.optJSONObject(i)?:continue;timeline.add(Entry(c,true))}
  timeline.sortBy{timestamp(it.row)}
  for(entry in timeline){
   val m=entry.row;val role=m.optString("sender_role");val seller=if(entry.call)m.optString("direction")=="admin" else role=="ai"||role=="admin"
   val bubble=card(list);val lp=bubble.layoutParams as LinearLayout.LayoutParams;lp.width=LinearLayout.LayoutParams.WRAP_CONTENT; if(seller)lp.marginStart=dp(a,38) else lp.marginEnd=dp(a,38);lp.gravity=if(seller)Gravity.END else Gravity.START;bubble.layoutParams=lp
   if(seller)bubble.background=GradientDrawable().apply{setColor(a.getColor(R.color.ss_mint));cornerRadius=dp(a,14).toFloat()}
   if(entry.call){val kind=if(m.optString("kind")=="human")"Human voice call"else "SalesSathi AI Call";val sec=m.optInt("duration_seconds",-1)
    val duration=if(sec in 0..300)String.format(Locale.ROOT,"%d:%02d",sec/60,sec%60)else "Duration unknown"
    line(bubble,"☎ $kind",true);line(bubble,duration+" · "+m.optString("outcome","Call ended").replace('_',' '),false);line(bubble,m.optString("sent_at").replace('T',' '),false);continue
   }
   line(bubble,m.optString("body"),false);m.optJSONObject("order_draft")?.let{line(bubble,"Sample order draft · "+it.optString("status")+" · Customer must confirm.",false)}
   line(bubble,(when(role){"ai"->"SalesSathi AI";"admin"->"Human";else->"Customer"})+" · "+m.optString("sent_at").replace('T',' '),false)
  }
 }
}
