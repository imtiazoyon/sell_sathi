package com.salessathi.frontend.nativeapp.ui

import android.content.Intent
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.widget.*
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.*
import org.json.*
import java.io.IOException
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.dp
import com.salessathi.frontend.nativeapp.ui.NativeViews.watch
import com.salessathi.frontend.nativeapp.ui.NativeViews.normalized

/** User-selected SAF files; preview and request key bound to a verified snapshot. */
class BulkScreen(@JvmField val a:NativeControllerActivity){
 private var query="";private var summary="";private var limit=25;private var previewLimit=25
 private val selected=linkedSetOf<Long>();private var draft:CatalogDraft?=null
 private var draftShop=0L;private var draftWorkspace:String?=null;private var pendingExport:ByteArray?=null;private var attempted=false
 fun hasDraft()=draft!=null
 fun hasSubmittedDraft()=draft!=null&&attempted
 fun reset(){query="";summary="";limit=25;previewLimit=25;selected.clear();draft=null;draftShop=0;draftWorkspace=null;pendingExport=null;attempted=false}
 fun cancelExport(){pendingExport=null}
 fun show(){
  val v=a.layout(R.layout.native_screen_bulk);val search=v.findViewById<EditText>(R.id.native_bulk_search)
  search.setText(query);watch(search){query=search.text.toString();limit=25;paintSelection(v)}
  v.findViewById<Spinner>(R.id.native_bulk_active).adapter=ArrayAdapter(a,android.R.layout.simple_spinner_dropdown_item,arrayOf("Visibility অপরিবর্তিত","দৃশ্যমান","লুকানো"))
  click(v,R.id.native_bulk_back,a::back)
  click(v,R.id.native_bulk_import){replacePreview{
   try{val x=Intent(Intent.ACTION_OPEN_DOCUMENT).apply{type="*/*";addCategory(Intent.CATEGORY_OPENABLE);putExtra(Intent.EXTRA_MIME_TYPES,arrayOf("text/csv","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","text/plain"))};a.startActivityForResult(x,719)}
   catch(_:Exception){a.notice("ফাইল নির্বাচন করা যায়নি।")}
  }}
  click(v,R.id.native_bulk_template){export(true)};click(v,R.id.native_bulk_export){export(false)}
  click(v,R.id.native_bulk_more){limit+=25;paintSelection(v)};click(v,R.id.native_bulk_clear){selected.clear();paintSelection(v)}
  click(v,R.id.native_bulk_all){val rows=filtered();if(rows.size>CatalogDraft.LIMIT){a.notice("ফিল্টার ছোট করুন; একসাথে সর্বোচ্চ ৫৫০টি SKU।");return@click};for(p in rows)if(selected.size<CatalogDraft.LIMIT)selected.add(p.optLong("id"));paintSelection(v)}
  click(v,R.id.native_bulk_stage){replacePreview{stageSelection(v)}}
  click(v,R.id.native_bulk_cancel){replacePreview{summary="Preview বাতিল হয়েছে।";paintPreview(v)}}
  click(v,R.id.native_bulk_preview_more){previewLimit+=25;paintPreview(v)};click(v,R.id.native_bulk_apply){apply(v)}
  paintSelection(v);paintPreview(v)
 }
 private fun replacePreview(next:Runnable){
  if(draft==null){next.run();return}
  a.confirm("পুরনো Preview বাদ দিন",if(attempted)"আগের request-এর ফল নিশ্চিত না হলে পুনরায় একই preview ব্যবহার করুন। নতুন batch-এর আগে server catalog মিলিয়ে নিন। Preview বাদ দেবেন?"else "বর্তমান preview বাদ দিয়ে নতুনটি তৈরি করবেন?"){
   draft=null;attempted=false;current()?.let{paintPreview(it)};next.run()
  }
 }
 private fun filtered():List<JSONObject>{
  val ps=a.array("products");val q=normalized(query)
  return (0 until ps.length()).mapNotNull{ps.optJSONObject(it)}.filter{q.isEmpty()||normalized(it.optString("title")+" "+it.optString("category")+" "+it.optString("id")).contains(q)}
 }
 private fun paintSelection(v:View){
  val box=list(v,R.id.native_bulk_rows);box.removeAllViews();val rows=filtered()
  text(v,R.id.native_bulk_count,"${rows.size}টি ফলাফল · ${selected.size}টি নির্বাচিত · এক ব্যাচ ≤ ৫৫০")
  for(p in rows.take(limit)){
   val id=p.optLong("id");if(id<=0)continue
   val item=CheckBox(a).apply{text="#"+id+" · "+p.optString("title")+" · ৳"+p.optString("price")+" · stock "+p.optInt("stock");minHeight=dp(a,48);isChecked=id in selected}
   item.setOnCheckedChangeListener{_,checked->
    if(checked&&selected.size>=CatalogDraft.LIMIT){item.isChecked=false;a.notice("৫৫০ serial limit")}else if(checked)selected.add(id)else selected.remove(id)
    text(v,R.id.native_bulk_count,"${rows.size}টি ফলাফল · ${selected.size}টি নির্বাচিত")
   };box.addView(item,LinearLayout.LayoutParams(-1,-2))
  }
  v.findViewById<View>(R.id.native_bulk_more).visibility=if(rows.size>limit)View.VISIBLE else View.GONE
 }
 private fun stageSelection(v:View){
  if(a.isBusy()||selected.isEmpty()){a.notice("পণ্য নির্বাচন করুন।");return}
  val price=text(v,R.id.native_bulk_price);val stock=text(v,R.id.native_bulk_stock);val visible=v.findViewById<Spinner>(R.id.native_bulk_active).selectedItemPosition
  if(price.isEmpty()&&stock.isEmpty()&&visible==0){a.notice("কমপক্ষে একটি নতুন মান দিন।");return}
  val ps=a.array("products");val rows=mutableListOf<Array<String?>>()
  for(i in 0 until ps.length()){val p=ps.optJSONObject(i)?:continue;if(p.optLong("id") !in selected)continue;val row=CatalogDraft.exportRow(p).map{it as String?}.toTypedArray();if(price.isNotEmpty())row[5]=price;if(stock.isNotEmpty())row[6]=stock;if(visible!=0)row[7]=(visible==1).toString();rows.add(row)}
  stage(rows,ps);paintPreview(v)
 }
 private fun stage(rows:List<Array<String?>>,products:JSONArray){draft=CatalogDraft.stage(rows,products);draftShop=a.api.shop();draftWorkspace=a.api.marketWorkspace();previewLimit=25;summary="";attempted=false}
 private fun paintPreview(v:View){
  text(v,R.id.native_bulk_summary,summary);val box=list(v,R.id.native_bulk_preview);box.removeAllViews()
  val p=draft;val apply=v.findViewById<View>(R.id.native_bulk_apply);apply.isEnabled=p?.canApply()==true
  v.findViewById<View>(R.id.native_bulk_cancel).visibility=if(p==null)View.GONE else View.VISIBLE
  val more=v.findViewById<View>(R.id.native_bulk_preview_more);more.visibility=View.GONE
  if(p==null)return
  line(box,"Preview · ${p.changes.size-p.added} সম্পাদনা · ${p.added} নতুন · ${p.unchanged} অপরিবর্তিত",true)
  if(p.errors.isNotEmpty()){line(box,"সমস্যা · কোনো পরিবর্তন সেভ হবে না",true);for(error in p.errors)line(box,error,false)}
  for(c in p.changes.take(previewLimit)){
   val b=card(box);line(b,(if(c.row.isNull("id"))"নতুন SKU"else "#"+c.row.optString("id"))+" · "+c.row.optString("title"),true)
   for(key in c.fields)line(b,key+": "+(c.old?.let{it.optString(key)+" → "}?:"")+c.row.optString(key),false)
  }
  if(p.changes.size>previewLimit){more.visibility=View.VISIBLE;apply.isEnabled=false;line(box,"সেভ করার আগে সব পরিবর্তন দেখুন।",false)}
 }
 private fun current():View?=(a.findViewById<View>(R.id.native_slot) as? ViewGroup)?.let{if(it.childCount>0)it.getChildAt(0)else null}
 fun acceptImport(uri:Uri){
  val v=current()?:return;if(a.isBusy())return
  a.request({
   val buffer=a.contentResolver.openInputStream(uri).use{CatalogSheet.bounded(it,CatalogSheet.MAX_BYTES)}
   val rows=CatalogSheet.read(buffer).map{r->r.map{it as String?}.toTypedArray()};Pair(rows,a.api.refresh())
  },{(rows,fresh)->if(a.route()!=ControllerNavigation.Route.BULK)return@request;a.acceptSnapshot(fresh);stage(rows,fresh.getJSONArray("products"));paintSelection(v);paintPreview(v)})
 }
 private fun export(template:Boolean){
  if(a.isBusy())return;val ids=selected.toSet();val filter=normalized(query)
  a.request({
   val fresh=a.api.refresh();val out=mutableListOf<Array<String?>>()
   if(!template){val ps=fresh.getJSONArray("products");for(i in 0 until ps.length()){
    val p=ps.optJSONObject(i)?:continue;val id=p.optLong("id")
    if(if(ids.isNotEmpty())id !in ids else filter.isNotEmpty()&&!normalized(p.optString("title")+" "+p.optString("category")+" "+id).contains(filter))continue
    out.add(CatalogDraft.exportRow(p).map{it as String?}.toTypedArray());if(out.size>CatalogDraft.LIMIT)throw IOException("রপ্তানি করতে সর্বোচ্চ ৫৫০টি SKU নির্বাচন বা ফিল্টার করুন।")
   }};Pair(CatalogSheet.writeXlsx(out),fresh)
  },{(bytes,fresh)->
   if(a.route()!=ControllerNavigation.Route.BULK)return@request;a.acceptSnapshot(fresh);pendingExport=bytes
   try{val intent=Intent(Intent.ACTION_CREATE_DOCUMENT).apply{type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";addCategory(Intent.CATEGORY_OPENABLE);putExtra(Intent.EXTRA_TITLE,if(template)"market-catalog-template.xlsx"else "market-catalog.xlsx")};a.startActivityForResult(intent,720)}
   catch(_:Exception){pendingExport=null;a.notice("ফাইল সেভ করার জায়গা খোলা যায়নি।")}
  })
 }
 fun acceptExport(uri:Uri){
  val bytes=pendingExport?:run{a.notice("আবার export নির্বাচন করুন।");return};pendingExport=null
  a.request({val out=a.contentResolver.openOutputStream(uri,"wt")?:throw IOException("File destination unavailable");out.use{it.write(bytes)};true},{a.notice("Excel export সেভ হয়েছে।")})
 }
 private fun apply(v:View){
  val p=draft?:return;if(!p.canApply()||p.changes.size>previewLimit||a.isBusy())return
  val shop=draftShop;val workspace=draftWorkspace
  a.confirm("Atomic bulk update","${p.changes.size}টি SKU পরিবর্তন। server revision/stock মিললে একসঙ্গে সেভ হবে।"){
   attempted=true;summary="একই preview ও request key বজায় রাখুন; response না এলে পুনরায় একই batch যাচাই করুন।";paintPreview(v)
   a.request({a.api.bulkCatalog(p.payload(),p.key,shop,workspace)},{result->
    if(p!==draft)return@request
    summary="ব্যাচ সম্পন্ন: "+result.optInt("updated")+" update · "+result.optInt("created")+" created · "+result.optInt("skipped")+" skipped"
    draft=null;attempted=false;selected.clear();paintPreview(v);a.request(a.api::refresh,{newData->a.acceptSnapshot(newData);paintSelection(v)},true)
   })
  }
 }
}
