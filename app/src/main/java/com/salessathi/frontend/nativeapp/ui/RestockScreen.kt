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
class RestockScreen(@JvmField val a:NativeControllerActivity){
 private var days=30;private var limit=20;private var filter=0;private var q="";private var data:RestockAnalysis?=null
 private val ids=intArrayOf(R.id.native_restock_7,R.id.native_restock_30,R.id.native_restock_90)
 private val periods=intArrayOf(7,30,90)
 fun reset(){days=30;limit=20;filter=0;q="";data=null}
 fun show(){
  val v=a.layout(R.layout.native_screen_restock)
  for(i in ids.indices){val d=periods[i];click(v,ids[i]){if(days!=d){days=d;limit=20;compute(v)}}}
  val search=v.findViewById<EditText>(R.id.native_restock_search);search.setText(q);watch(search){q=search.text.toString();limit=20;paint(v)}
  val f=v.findViewById<Spinner>(R.id.native_restock_filter);f.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,arrayOf("সব SKU","Review","কম stock","অজানা/অপর্যাপ্ত","Monitor"));f.setSelection(filter)
  f.onItemSelectedListener=object:AdapterView.OnItemSelectedListener{
   override fun onNothingSelected(p:AdapterView<*>?){}
   override fun onItemSelected(p:AdapterView<*>?,x:View?,position:Int,id:Long){filter=position;limit=20;paint(v)}
  }
  click(v,R.id.native_restock_back,a::back);click(v,R.id.native_restock_more){limit+=20;paint(v)}
  click(v,R.id.native_restock_refresh){a.request(a.api::refresh,{next->a.acceptSnapshot(next);compute(v)})}
  click(v,R.id.native_restock_daily){data?.let{showDaily("সর্বমোট দৈনিক units",it.series,it.from)}};compute(v)
 }
 private fun compute(v:View){val snap=a.data()?:return;data=RestockAnalysis.build(snap,days,Instant.now());paint(v)}
 private fun label(f:RestockAnalysis.Flag?):String=when(f){RestockAnalysis.Flag.REVIEW->"স্টক পর্যালোচনা";RestockAnalysis.Flag.LOW->"কম stock · চাহিদা যাচাই";RestockAnalysis.Flag.UNKNOWN->"অপর্যাপ্ত/অজানা";else->"বর্তমান stock পর্যবেক্ষণ"}
 private fun paint(v:View){
  val rows=list(v,R.id.native_restock_rows);rows.removeAllViews();val current=data?:return
  text(v,R.id.native_restock_summary,current.from.toString()+" → "+current.to+" · সম্পূর্ণ দিন\nনথিভুক্ত units "+current.units+" · আগের "+current.previous+" · আজ আংশিক "+current.partialToday+"\nUndated "+current.undatedOrders+" · invalid items "+current.invalidItems+" · unresolved return "+current.unresolved)
  for(i in ids.indices){val b=v.findViewById<Button>(ids[i]);b.isSelected=periods[i]==days;b.backgroundTintList=ColorStateList.valueOf(a.getColor(if(periods[i]==days)R.color.ss_pressed else R.color.ss_mint))}
  val search=normalized(q);var count=0
  for(r in current.rows){
   if(filter!=0&&r.flag?.ordinal!=filter-1)continue
   if(search.isNotEmpty()&&!normalized(r.id.toString()+" "+r.title+" "+r.category).contains(search))continue
   count++;if(count>limit)continue
   val b=card(rows);line(b,"#"+r.id+" · "+r.title,true);line(b,label(r.flag)+" · stock "+(r.stock?:"অজানা"),false)
   line(b,"Closed-day units "+r.units+" · previous "+r.prior+" · today "+r.today+" · undated "+r.undated,false)
   line(b,if(r.pace==null)"পর্যাপ্ত তারিখসহ ইতিহাস নেই" else "Observed pace "+String.format(Locale.US,"%.1f",r.pace)+" unit/day; forecast নয়",false)
   button(b,"দৈনিক chart"){showDaily(r.title,r.series,data?.from?:current.from)}
  }
  if(count==0)line(rows,"এই ফিল্টারে SKU নেই।",false)
  v.findViewById<View>(R.id.native_restock_more).visibility=if(count>limit)View.VISIBLE else View.GONE
 }
 private fun showDaily(title:String,units:LongArray,from:LocalDate){
  val scroll=ScrollView(a);val box=LinearLayout(a);box.orientation=LinearLayout.VERTICAL;box.setPadding(dp(a,16),dp(a,8),dp(a,16),dp(a,8));scroll.addView(box)
  val max=maxOf(1L,units.maxOrNull()?:0L)
  for(i in units.indices){val label=from.plusDays(i.toLong()).toString()+" · "+units[i]+" unit";line(box,label,false);val bar=ProgressBar(a,null,android.R.attr.progressBarStyleHorizontal);bar.max=1000;bar.progress=Math.round(1000.0*units[i]/max).toInt();bar.contentDescription=label;box.addView(bar,LinearLayout.LayoutParams(-1,dp(a,8)))}
  AlertDialog.Builder(a).setTitle(title).setView(scroll).setPositiveButton("বন্ধ",null).show()
 }
}
