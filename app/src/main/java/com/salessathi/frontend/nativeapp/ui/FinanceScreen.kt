package com.salessathi.frontend.nativeapp.ui

import android.view.View
import android.widget.*
import android.content.res.ColorStateList
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.*
import org.json.*
import java.time.LocalDate
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.button
import com.salessathi.frontend.nativeapp.ui.NativeViews.value
import com.salessathi.frontend.nativeapp.ui.NativeViews.watch
import com.salessathi.frontend.nativeapp.ui.NativeViews.normalized

/** Private owner finance from recorded server data, not an estimated profit. */
class FinanceScreen(@JvmField val a:NativeControllerActivity){
 private var report:FinancePolicy.Report?=null
 private var days=30;private var limit=20;private var query="";private var costProduct:JSONObject?=null
 private val expenseKey=RequestKey()
 private val ids=intArrayOf(R.id.native_finance_7,R.id.native_finance_30,R.id.native_finance_90)
 private val periods=intArrayOf(7,30,90)
 fun reset(){report=null;days=30;limit=20;query="";costProduct=null;expenseKey.clear()}
 fun selectPeriod(period:Int){
  if(FinancePolicy.period(period)){
   days=period
   report=null
   query=""
   limit=20
  }
 }
 fun show(){
  val v=a.layout(R.layout.native_screen_finance)
  val search=v.findViewById<EditText>(R.id.native_finance_search);search.setText(query);watch(search){query=search.text.toString();limit=20;paint(v)}
  for(i in ids.indices){val n=periods[i];click(v,ids[i]){if(a.isBusy()||days==n)return@click;days=n;report=null;paint(v);load(v)}}
  click(v,R.id.native_finance_refresh){load(v)};click(v,R.id.native_finance_back,a::back)
  click(v,R.id.native_finance_more){limit+=20;paint(v)}
  click(v,R.id.native_finance_expense){expenseKey.clear();a.go(ControllerNavigation.Route.EXPENSE_EDIT)}
  paint(v);load(v)
 }
 private fun load(v:View){
  if(a.isBusy())return;val n=days
  a.request({a.api.financeReport(n)},{next->if(a.route()!=ControllerNavigation.Route.FINANCE||days!=n)return@request;report=next;paint(v)})
 }
 private fun paint(v:View){
  for(i in ids.indices){val b=v.findViewById<Button>(ids[i]);b.isSelected=days==periods[i];b.backgroundTintList=ColorStateList.valueOf(a.getColor(if(days==periods[i])R.color.ss_pressed else R.color.ss_mint))}
  val stats=list(v,R.id.native_finance_stats);val products=list(v,R.id.native_finance_products);val expenses=list(v,R.id.native_finance_expenses)
  stats.removeAllViews();products.removeAllViews();expenses.removeAllViews();v.findViewById<View>(R.id.native_finance_more).visibility=View.GONE
  v.findViewById<View>(R.id.native_finance_expense).isEnabled=report!=null
  val rp=report?:run{line(stats,"যাচাইকৃত finance report এখনও পাওয়া যায়নি।",false);return}
  val r=rp.data;line(stats,"${rp.from} → ${rp.to} · বাংলাদেশ সময়",true)
  for((title,key) in listOf("নিট পণ্য বিক্রি" to "net_sales","ডেলিভারি চার্জ" to "delivery_fees","জানা order-time ক্রয়মূল্য" to "known_cogs","নথিভুক্ত ব্যবসার খরচ" to "expenses","নমুনা refund রেকর্ড" to "refunds_recorded","নমুনা refund বাকি" to "pending_refunds")){
   val c=card(stats);line(c,title,false);line(c,FinancePolicy.money(FinancePolicy.reportAmount(r,key)),true)
  }
  val result=card(stats);line(result,"নথিভুক্ত হিসাবের ফল (পূর্ণ লাভ নয়)",true)
  line(result,if(rp.complete)FinancePolicy.money(rp.net)else "অসম্পূর্ণ · ফল প্রকাশ করা যাচ্ছে না",true)
  line(result,"Paid orders "+r.optLong("paid_orders")+" · অজানা cost units "+r.optLong("missing_cost_units")+" · undated paid "+r.optLong("undated_paid")+" · return/refund "+r.optLong("return_orders"),false)
  line(result,"অসম্পূর্ণ খরচ/পুরোনো cost হলে প্রকৃত লাভ অনুমান করা যাবে না।",false)
  val ps=r.getJSONArray("products");val q=normalized(query);var matched=0
  for(i in 0 until ps.length()){
   val p=ps.optJSONObject(i)?:continue
   if(q.isNotEmpty()&&!normalized(p.optString("id")+" "+p.optString("title")).contains(q))continue
   matched++;if(matched>limit)continue
   val c=card(products);line(c,"#"+p.optString("id")+" · "+p.optString("title"),true)
   line(c,"Selling "+FinancePolicy.money(FinancePolicy.reportAmount(p,"selling_price"))+" · cost "+FinancePolicy.money(FinancePolicy.reportAmount(p,"unit_cost")),false)
   button(c,"ক্রয়মূল্য সম্পাদনা"){costProduct=p;a.go(ControllerNavigation.Route.COST_EDIT)}
  }
  v.findViewById<View>(R.id.native_finance_more).visibility=if(matched>limit)View.VISIBLE else View.GONE
  val es=r.getJSONArray("expense_rows");line(expenses,"সর্বশেষ সর্বোচ্চ ১০০টি expense record · মোট "+r.optLong("expense_count"),false)
  for(i in 0 until es.length()){
   val e=es.optJSONObject(i)?:continue;val c=card(expenses)
   line(c,e.optString("description"),true);line(c,e.optString("expense_date")+" · "+e.optString("category")+" · "+FinancePolicy.money(FinancePolicy.reportAmount(e,"amount"))+if(e.optBoolean("voided"))" · বাতিল"else "",false)
   if(!e.optBoolean("voided"))button(c,"Expense বাতিল"){a.confirm("নথিভুক্ত Expense বাতিল","রেকর্ড/audit থাকবে; এই খরচ হিসাব থেকে বাদ যাবে।"){
    a.request({a.api.voidExpense(e.getString("id"))},{report=null;paint(v);load(v);a.notice("Expense বাতিল হয়েছে।")})
   }}
  }
 }
 fun editCost(){
  val p=costProduct?:run{a.go(ControllerNavigation.Route.FINANCE);return}
  val v=a.layout(R.layout.native_screen_cost_edit);text(v,R.id.native_cost_title,"#"+p.optString("id")+" · "+p.optString("title"))
  text(v,R.id.native_cost_amount,value(p,"unit_cost"));v.findViewById<View>(R.id.native_cost_clear).visibility=if(p.isNull("unit_cost"))View.GONE else View.VISIBLE
  click(v,R.id.native_cost_back,a::back);click(v,R.id.native_cost_save){saveCost(v,p,false)};click(v,R.id.native_cost_clear){saveCost(v,p,true)}
 }
 private fun saveCost(v:View,p:JSONObject,clear:Boolean){
  try{
   val amount=text(v,R.id.native_cost_amount);val safe=FinancePolicy.cost(p.getLong("id"),p.getLong("revision"),amount,clear)
   a.confirm("একক ক্রয়মূল্য",if(clear)"বর্তমান cost অজানা করুন? পুরোনো order-time cost অপরিবর্তিত থাকবে।"else "নতুন cost "+FinancePolicy.money(FinancePolicy.reportAmount(safe,"p_cost"))+"। পুরোনো order-time cost বদলাবে না।"){
    a.request({a.api.saveCost(p.getLong("id"),p.getLong("revision"),amount,clear)},{report=null;costProduct=null;a.markFormClean();a.go(ControllerNavigation.Route.FINANCE);a.notice("Cost সেভ হয়েছে।")})
   }
  }catch(e:Exception){a.notice(e.message)}
 }
 fun editExpense(){
  val v=a.layout(R.layout.native_screen_expense_edit);text(v,R.id.native_expense_date,LocalDate.now(NativeAnalytics.DHAKA).toString())
  val category=v.findViewById<Spinner>(R.id.native_expense_category);category.adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,FinancePolicy.CATEGORIES)
  click(v,R.id.native_expense_back,a::back);click(v,R.id.native_expense_save){
   try{
    val day=text(v,R.id.native_expense_date);val desc=text(v,R.id.native_expense_desc);val amount=text(v,R.id.native_expense_amount);val cat=category.selectedItem as String
    val key=expenseKey.get("$day\n$cat\n$desc\n$amount");val safe=FinancePolicy.expense(key,day,cat,desc,amount,LocalDate.now(NativeAnalytics.DHAKA))
    a.confirm("Expense record","নমুনা হিসাবের খরচ "+FinancePolicy.money(FinancePolicy.reportAmount(safe,"p_amount"))+" · "+cat+"। বাস্তব টাকা লেনদেন নয়।"){
     a.request({a.api.addExpense(key,day,cat,desc,amount)},{expenseKey.clear();report=null;a.markFormClean();a.go(ControllerNavigation.Route.FINANCE);a.notice("Expense সেভ হয়েছে।")})
    }
   }catch(invalid:Exception){a.notice(invalid.message)}
  }
 }
}
