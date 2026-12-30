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
class AgentScreen(@JvmField val a:NativeControllerActivity){
 private val messages=ArrayList<JSONObject>()
 private var proposal:JSONObject?=null
 fun reset(){messages.clear();proposal=null}
 fun show(){
  val v=a.layout(R.layout.native_screen_agent);paint(v)
  click(v,R.id.native_agent_new){if(!a.isBusy()){reset();paint(v)}}
  click(v,R.id.native_agent_send){
   if(a.isBusy())return@click
   val q=text(v,R.id.native_agent_text)
   if(q.isEmpty()||q.length>1200){a.notice("প্রশ্ন লিখুন।");return@click}
   val history=JSONArray()
   for(i in maxOf(0,messages.size-6) until messages.size)history.put(messages[i])
   proposal=null;paint(v)
   // Keep the input on failure; record only a verified response.
   a.request({a.api.ask(q,history)},{result->
    if(a.route()==ControllerNavigation.Route.AGENT){
     add("user",q);add("assistant",result.optString("reply"));proposal=result.optJSONObject("proposal")
     text(v,R.id.native_agent_text,"");a.markFormClean();paint(v)
    }
   })
  }
 }
 private fun add(role:String,value:String){try{messages.add(ControllerApi.obj("role",role,"text",value));while(messages.size>20)messages.removeAt(0)}catch(_:Exception){}}
 private fun paint(v:View){
  val rows=list(v,R.id.native_agent_messages);rows.removeAllViews()
  if(messages.isEmpty())line(rows,"পণ্যের স্টক, দাম বা sample order সম্পর্কে বাংলায় প্রশ্ন করুন।",false)
  for(m in messages){val b=card(rows);line(b,if(m.optString("role")=="user")"আপনি" else "SalesSathi AI",true);line(b,m.optString("text"),false)}
  val approvals=list(v,R.id.native_agent_proposal);approvals.removeAllViews();val p=proposal?:return
  val box=card(approvals);line(box,"পরিবর্তনের প্রস্তাব • এখনও সেভ হয়নি",true);line(box,p.optString("description"),false)
  button(box,"অনুমোদন"){
   a.confirm("Agent-এর প্রস্তাব",p.optString("description")){
    if(p===proposal)a.request({a.api.approve(p);true},{_ ->
     proposal=null;add("assistant","অনুমোদিত পরিবর্তন সেভ হয়েছে।");paint(v)
     a.request(a.api::refresh,{next->a.acceptSnapshot(next)},true)
    })
   }
  }
  button(box,"বাতিল"){if(!a.isBusy()){proposal=null;add("assistant","প্রস্তাব বাতিল হয়েছে।");paint(v)}}
 }
}
