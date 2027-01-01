package com.salessathi.frontend.nativeapp.ui

import android.view.View
import com.salessathi.frontend.nativeapp.data.FinancePolicy
import java.math.BigDecimal
import java.math.RoundingMode
import android.widget.*
import android.content.Intent
import android.net.Uri
import android.util.Base64
import android.graphics.BitmapFactory
import com.salessathi.frontend.R
import com.salessathi.frontend.nativeapp.data.ControllerApi
import com.salessathi.frontend.nativeapp.media.MarketPhoto
import org.json.JSONObject
import com.salessathi.frontend.nativeapp.ui.NativeViews.text
import com.salessathi.frontend.nativeapp.ui.NativeViews.click
import com.salessathi.frontend.nativeapp.ui.NativeViews.list
import com.salessathi.frontend.nativeapp.ui.NativeViews.line
import com.salessathi.frontend.nativeapp.ui.NativeViews.card
import com.salessathi.frontend.nativeapp.ui.NativeViews.button
import com.salessathi.frontend.nativeapp.ui.NativeViews.money
import com.salessathi.frontend.nativeapp.ui.NativeViews.watch
import com.salessathi.frontend.nativeapp.ui.NativeViews.normalized
import com.salessathi.frontend.nativeapp.ui.NativeViews.value

/** Verified Market catalog, photo and exact revision-bound product changes. */
class ProductsScreen(@JvmField val a:NativeControllerActivity){
 private var edit:JSONObject?=null;private var photo:ByteArray?=null;private var editor:View?=null
 private var query="";private var limit=25;private val keys=RequestKey()
 fun hasPendingPhoto()=photo!=null
 fun discardPhoto(){photo=null;editor=null;keys.clear()}
 fun openFromNotice(id:Long){if(id>0){query="SKU #$id";limit=25;a.go(ControllerNavigation.Route.PRODUCTS)}}
 fun reset(){edit=null;photo=null;editor=null;query="";limit=25;keys.clear()}
 fun show(){
  val v=a.layout(R.layout.native_screen_products);val search=v.findViewById<EditText>(R.id.native_product_search);search.setText(query)
  watch(search){query=search.text.toString();limit=25;paint(v)}
  click(v,R.id.native_product_refresh,a::refresh);click(v,R.id.native_bulk_open){a.go(ControllerNavigation.Route.BULK)}
  click(v,R.id.native_product_more){limit+=25;paint(v)};click(v,R.id.native_product_add){edit=null;photo=null;a.go(ControllerNavigation.Route.PRODUCT_EDIT)};paint(v)
 }
 private fun paint(v:View){
  val box=list(v,R.id.native_product_list);box.removeAllViews();val rows=a.array("products");var count=0;val q=normalized(query)
  for(i in 0 until rows.length()){
   val p=rows.optJSONObject(i)?:continue;val id=p.optString("id");val title=p.optString("title");val category=p.optString("category")
   if(q.isNotEmpty()&&!normalized("$title $category").contains(q)&&q.replaceFirst(Regex("^(sku\\s*)?#?"),"")!=id)continue
   count++;if(count>limit)continue
   val b=card(box);line(b,title,true);line(b,"SKU #$id · $category",false)
   line(b,money(p.optDouble("price"))+" · স্টক "+p.optInt("stock")+" · "+if(p.optBoolean("active"))"দৃশ্যমান"else "লুকানো",false)
   button(b,"সম্পাদনা"){edit=p;photo=null;a.go(ControllerNavigation.Route.PRODUCT_EDIT)}
   button(b,"Variant"){edit=p;a.go(ControllerNavigation.Route.VARIANT)}
   button(b,if(p.optBoolean("active"))"লুকান"else "দেখান"){
    try{val payload=ControllerApi.obj("id",p.getLong("id"),"revision",p.getLong("revision"),"active",!p.optBoolean("active"));mutation("product_hide",payload,"$title এর visibility পরিবর্তন করবেন?")}
    catch(_:Exception){a.notice("পণ্য রিফ্রেশ করুন।")}
   }
  }
  text(v,R.id.native_product_count,"${count}টি পণ্য");v.findViewById<View>(R.id.native_product_more).visibility=if(count>limit)View.VISIBLE else View.GONE
 }
 fun showEditor(){
  val v=a.layout(R.layout.native_screen_product_edit);editor=v;val p=edit
  text(v,R.id.native_product_edit_title,if(p==null)"নতুন পণ্য"else "পণ্য #"+p.optString("id"))
  text(v,R.id.native_product_title,value(p,"title"));text(v,R.id.native_product_category,value(p,"category"));text(v,R.id.native_product_price,value(p,"price"));text(v,R.id.native_product_stock,value(p,"stock"));text(v,R.id.native_product_description,value(p,"description"))
  val cost=v.findViewById<EditText>(R.id.product_unit_cost)
  val priceField=v.findViewById<EditText>(R.id.native_product_price)
  val preview=v.findViewById<TextView>(R.id.product_margin_preview)
  v.findViewById<View>(R.id.product_cost_panel).visibility=if(p==null) View.VISIBLE else View.GONE
  fun updateMargin(){
   val selling=priceField.text.toString().toLongOrNull()?.let { BigDecimal.valueOf(it) }
   val amount=runCatching { FinancePolicy.inputAmount(cost.text.toString(),true) }.getOrNull()
   preview.setTextColor(a.getColor(R.color.ss_muted))
   preview.text=when {
    cost.text.isBlank() -> "খালি রাখলে বিক্রির লাভ নির্ণয় করা যাবে না।"
    amount==null -> "ক্রয়মূল্যে সর্বোচ্চ দুই ঘর দশমিক দিন।"
    selling==null || selling.signum()<=0 -> "বিক্রয়মূল্য লিখুন।"
    else -> {
     val profit=selling.subtract(amount)
     val margin=profit.movePointRight(2).divide(selling,1,RoundingMode.HALF_UP)
     preview.setTextColor(a.getColor(if(profit.signum()<0) R.color.ss_danger else R.color.ss_green))
     val label=if(profit.signum()<0) "ক্ষতি" else "লাভ"
     "প্রতি ইউনিটে $label ${FinancePolicy.money(profit.abs())} · মার্জিন $margin%\nছাড় ও অন্যান্য খরচের আগে"
    }
   }
  }
  watch(cost){updateMargin()}
  watch(priceField){updateMargin()}
  click(v,R.id.native_photo_pick){
   if(a.isBusy())return@click
   try{val intent=Intent(Intent.ACTION_OPEN_DOCUMENT).apply{type="image/*";addCategory(Intent.CATEGORY_OPENABLE)};a.startActivityForResult(intent,718)}catch(_:Exception){a.notice("ছবি খোলা যায়নি।")}
  }
  click(v,R.id.native_product_cancel,a::back)
  click(v,R.id.native_product_save){
   try{
    val title=text(v,R.id.native_product_title);val category=text(v,R.id.native_product_category);val description=text(v,R.id.native_product_description)
    val price=text(v,R.id.native_product_price).toLong();val stock=text(v,R.id.native_product_stock).toLong()
    if(title.isEmpty()||title.length>120||category.isEmpty()||category.length>60||description.length>500||price !in 1L..100000000L||stock !in 0L..100000L)throw IllegalArgumentException()
    val data=ControllerApi.obj("title",title,"category",category,"description",description,"price",price,"stock",stock)
    photo?.let{data.put("image","data:image/jpeg;base64,"+Base64.encodeToString(it,Base64.NO_WRAP))}
    if(p!=null){data.put("id",p.getLong("id"));data.put("revision",p.getLong("revision"))}
    val summary="$title · "+money(price.toDouble())+" · stock $stock"
    if(p==null && cost.text.isNotBlank()){
     val amount=try { FinancePolicy.inputAmount(cost.text.toString(),true) }
      catch(e:java.io.IOException){cost.error=e.message;cost.requestFocus();return@click}
     addWithCost(data,summary,amount)
    }else mutation(if(p==null) "product_add" else "product_edit",data,summary)
   }catch(_:Exception){a.notice("নাম, ক্যাটাগরি, দাম, স্টক ও বর্ণনা যাচাই করুন।")}
  }
 }
 fun acceptPhoto(uri:Uri){
  val v=editor?:return
  a.request({MarketPhoto.compress(a.contentResolver,uri)},{bytes->
   if(a.route()!=ControllerNavigation.Route.PRODUCT_EDIT||editor!==v)return@request
   photo=bytes;val image=v.findViewById<ImageView>(R.id.native_photo_preview);image.setImageBitmap(BitmapFactory.decodeByteArray(bytes,0,bytes.size));image.visibility=View.VISIBLE
  })
 }
 fun showVariant(){
  val p=edit?:run{a.go(ControllerNavigation.Route.PRODUCTS);return};val v=a.layout(R.layout.native_screen_variant)
  text(v,R.id.native_variant_family,value(p,"variant_family"));text(v,R.id.native_variant_size,value(p,"variant_size"));text(v,R.id.native_variant_color,value(p,"variant_color"))
  click(v,R.id.native_variant_back,a::back)
  click(v,R.id.native_variant_save){
   try{
    val family=text(v,R.id.native_variant_family);val size=text(v,R.id.native_variant_size);val color=text(v,R.id.native_variant_color)
    if(family.isEmpty()!=(size.isEmpty()&&color.isEmpty()))throw IllegalArgumentException()
    val data=ControllerApi.obj("id",p.getLong("id"),"revision",p.getLong("revision"),"family",family,"size",size,"color",color)
    a.confirm("Variant পরিবর্তন","SKU #"+p.optString("id")+" · $family $size $color"){val key=keys.get("variant"+data.toString());a.change({a.api.approve(ControllerApi.obj("action","product_variant","key",key,"data",data));keys.clear();true},ControllerNavigation.Route.PRODUCTS)}
   }catch(_:Exception){a.notice("Family-এর সঙ্গে size অথবা color দিন, অথবা তিনটি ঘরই খালি করুন।")}
  }
 }
 private fun addWithCost(data:JSONObject,summary:String,cost:BigDecimal){
  a.confirm("নতুন পণ্য",summary+"\nক্রয়মূল্য "+FinancePolicy.money(cost)){
   val key=keys.get("product_add"+data.toString())
   a.request({
    val receipt=a.api.action("product_add",data,key)
    val id=receipt?.optLong("product_id",-1) ?: -1L
    // Never infer the product by title or retry creation after a cost failure.
    val saved=try {
     id>0 && FinancePolicy.reportAmount(a.api.saveCost(id,0,cost.toPlainString(),false),"unit_cost")
      ?.compareTo(cost)==0
    }catch(_:Exception){false}
    saved
   },{saved->
    keys.clear()
    a.markFormClean()
    discardPhoto()
    a.go(ControllerNavigation.Route.PRODUCTS)
    a.refresh()
    if(!saved) android.app.AlertDialog.Builder(a)
     .setTitle("ক্রয়মূল্য যাচাই করা যায়নি")
     .setMessage("পণ্য যোগের অনুরোধ শেষ হয়েছে। আবার যোগ করবেন না। Finance থেকে পণ্য ও ক্রয়মূল্য যাচাই করুন।")
     .setPositiveButton("ঠিক আছে",null).show()
   })
  }
 }
 private fun mutation(action:String,payload:JSONObject,message:String){
  a.confirm("Market পণ্য পরিবর্তন",message){val key=keys.get(action+payload.toString());a.change({a.api.action(action,payload,key);keys.clear();true},ControllerNavigation.Route.PRODUCTS)}
 }
}
