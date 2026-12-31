package com.salessathi.frontend.nativeapp.data

import org.json.*
import java.io.IOException
import java.math.BigDecimal
import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import java.time.LocalDate
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/** Web-compatible authenticated operational recovery format. No restore API or plaintext file. */
class RecoveryBackup {
    companion object {
        const val MAX_BYTES=8*1024*1024
        const val MAX_FILE=12*1024*1024
        const val ITERATIONS=600000
        private const val FORMAT="salessathi.market.recovery"
        private const val FILE="salessathi.encrypted.recovery"
        private val ROWS=arrayOf(
            "products" to "id title category price stock rating discount description active deleted_at revision variant_family variant_size variant_color",
            "orders" to "id status paid total created_at payment_method fulfillment_version fulfillment_status delivery_fee refund_status coupon_code discount_amount source_channel",
            "items" to "order_id product_id title quantity price variant_family variant_size variant_color",
            "costs" to "product_id unit_cost revision updated_at",
            "order_costs" to "order_id product_id unit_cost captured_at",
            "expenses" to "expense_date category amount created_at voided_at",
            "coupons" to "code kind value min_subtotal max_discount starts_on ends_on max_uses per_buyer_limit active revision created_at")
        private val LIMITS=intArrayOf(2000,10000,50000,2000,50000,5000,1000)
        private const val SAFE_INT=9007199254740991L
        private fun invalid()=IOException("Invalid or incomplete recovery snapshot")
        private fun keys(o:JSONObject)=o.keys().asSequence().toSet()
        private fun exact(o:JSONObject?,fields:String)=o!=null&&keys(o)==fields.split(" ").toSet()
        private fun integer(o:JSONObject,key:String,min:Long,max:Long):Long {
            val n=MarketNotices.integer(o,key);if(n<min||n>max)throw invalid();return n
        }
        private fun amount(o:JSONObject,key:String,optional:Boolean){
            if(optional&&o.isNull(key))return
            val n=FinancePolicy.reportAmount(o,key)
            if(n==null||n.signum()<0||n>BigDecimal("100000000"))throw invalid()
        }
        private fun str(o:JSONObject,key:String,max:Int):String {
            val v=o.get(key);if(v !is String||v.length>max)throw invalid();return v
        }
        private fun bool(o:JSONObject,key:String):Boolean {
            val v=o.get(key);if(v !is Boolean)throw invalid();return v
        }
        private fun orderId(o:JSONObject,key:String):String {
            val s=str(o,key,19);if(!s.matches(Regex("[1-9][0-9]{0,18}")))throw invalid();return s
        }
        private fun date(o:JSONObject,k:String,nullable:Boolean){
            if(nullable&&o.isNull(k))return
            val x=str(o,k,48);try{if(x.length==10)LocalDate.parse(x)else if(MarketNotices.date(x)==null)throw invalid()}catch(_:Exception){throw invalid()}
        }
        private fun nullableText(o:JSONObject,k:String,len:Int){if(!o.isNull(k))str(o,k,len)}
        private fun variant(r:JSONObject){nullableText(r,"variant_family",80);nullableText(r,"variant_size",40);nullableText(r,"variant_color",40)}
        private fun choice(r:JSONObject,k:String,nullable:Boolean,vararg choices:String){
            if(nullable&&r.isNull(k))return
            if(str(r,k,48) !in choices)throw invalid()
        }
        private fun unique(set:MutableSet<String>,key:String){if(!set.add(key))throw invalid()}
        private fun profile(o:JSONObject?){
            if(!exact(o,"language tone detail layout next_step")||o==null||
                o.optString("language") !in listOf("auto","bn","en")||
                o.optString("tone") !in listOf("natural","friendly","professional")||
                o.optString("detail") !in listOf("balanced","brief","expanded")||
                o.optString("layout") !in listOf("spacious","paragraphs","bullets")||
                o.optString("next_step") !in listOf("as_needed","suggest"))throw invalid()
        }
        @JvmStatic @Throws(Exception::class)
        fun validate(s:JSONObject?,expectedWorkspace:String?):JSONObject {
            if(!exact(s,"format version exported_at workspace products orders items costs order_costs expenses coupons ai_instructions")||s==null||
                s.optString("format")!=FORMAT||MarketNotices.integer(s,"version")!=1L||
                !InboxPolicy.uuid(s.optString("workspace"))||
                (expectedWorkspace!=null&&!expectedWorkspace.equals(s.optString("workspace"),ignoreCase=true))||
                MarketNotices.date(s.optString("exported_at"))==null)throw invalid()
            val products=mutableSetOf<String>();val orders=mutableSetOf<String>();val items=mutableSetOf<String>()
            val costs=mutableSetOf<String>();val orderCosts=mutableSetOf<String>();val coupons=mutableSetOf<String>()
            val sums=mutableMapOf<String,Long>();val totals=mutableMapOf<String,Long>()
            var stock=0L;var active=0L
            for((k,schema) in ROWS.withIndex()){
                val rr=s.optJSONArray(schema.first)?:throw invalid();if(rr.length()>LIMITS[k])throw invalid()
                for(i in 0 until rr.length()){
                    val r=rr.optJSONObject(i)?:throw invalid();if(!exact(r,schema.second))throw invalid()
                    for(key in keys(r)){
                        val value=r.get(key);if(value is JSONObject||value is JSONArray||(value is String&&value.length>3000))throw invalid()
                    }
                    when(k){
                        0->{
                            val id=integer(r,"id",1,Int.MAX_VALUE.toLong()).toString();unique(products,id)
                            str(r,"title",180);str(r,"category",120);str(r,"description",3000);integer(r,"price",1,100000000)
                            val st=integer(r,"stock",0,100000);integer(r,"revision",1,Int.MAX_VALUE.toLong());integer(r,"discount",0,SAFE_INT)
                            amount(r,"rating",false);date(r,"deleted_at",true);variant(r)
                            if(bool(r,"active")&&r.isNull("deleted_at")){stock+=st;active++}
                        }
                        1->{
                            val id=orderId(r,"id");unique(orders,id);val total=integer(r,"total",0,SAFE_INT);totals[id]=total
                            integer(r,"discount_amount",0,total);integer(r,"delivery_fee",0,100000)
                            if(r.optString("status") !in listOf("pending","confirmed","cancelled")||(bool(r,"paid")&&r.optString("status")!="confirmed"))throw invalid()
                            date(r,"created_at",false);choice(r,"payment_method",true,"cod_preview","online_preview");integer(r,"fulfillment_version",0,1)
                            choice(r,"fulfillment_status",true,"pending","confirmed","packed","shipped","delivered","cancelled","return_requested","returned")
                            choice(r,"refund_status",false,"none","pending_preview","refunded_preview");nullableText(r,"coupon_code",20);choice(r,"source_channel",false,"website","chat_ai")
                        }
                        2->{
                            val order=orderId(r,"order_id");val product=integer(r,"product_id",1,Int.MAX_VALUE.toLong()).toString()
                            if(order !in orders||product !in products)throw invalid();unique(items,"$order:$product");str(r,"title",180);variant(r)
                            val value=Math.multiplyExact(integer(r,"quantity",1,99),integer(r,"price",1,100000000))
                            sums[order]=Math.addExact(sums[order]?:0L,value)
                        }
                        3->{
                            val product=integer(r,"product_id",1,Int.MAX_VALUE.toLong()).toString()
                            if(product !in products)throw invalid();unique(costs,product);amount(r,"unit_cost",true);integer(r,"revision",1,Int.MAX_VALUE.toLong());date(r,"updated_at",false)
                        }
                        4->{
                            val pair=orderId(r,"order_id")+":"+integer(r,"product_id",1,Int.MAX_VALUE.toLong())
                            if(pair !in items)throw invalid();unique(orderCosts,pair);amount(r,"unit_cost",false);date(r,"captured_at",false)
                        }
                        5->{
                            if(r.optString("category") !in FinancePolicy.CATEGORIES)throw invalid();amount(r,"amount",false)
                            if(FinancePolicy.reportAmount(r,"amount")?.signum()!=1)throw invalid()
                            date(r,"expense_date",false);date(r,"created_at",false);date(r,"voided_at",true)
                        }
                        6->{
                            unique(coupons,str(r,"code",20));bool(r,"active");if(r.optString("kind") !in listOf("fixed","percent"))throw invalid()
                            integer(r,"value",1,100000000);integer(r,"min_subtotal",0,SAFE_INT)
                            if(!r.isNull("max_discount"))integer(r,"max_discount",1,SAFE_INT)
                            date(r,"starts_on",false);date(r,"ends_on",false)
                            val max=integer(r,"max_uses",1,100);integer(r,"per_buyer_limit",1,max);integer(r,"revision",1,Int.MAX_VALUE.toLong());date(r,"created_at",false)
                        }
                    }
                }
            }
            if(sums!=totals)throw invalid()
            val ai=s.optJSONObject("ai_instructions")?:throw invalid();if(!exact(ai,"owner customer revision"))throw invalid()
            integer(ai,"revision",0,Int.MAX_VALUE.toLong());profile(ai.optJSONObject("owner"));profile(ai.optJSONObject("customer"))
            if(s.toString().toByteArray(StandardCharsets.UTF_8).size>MAX_BYTES)throw invalid()
            return ControllerApi.obj("exportedAt",s.getString("exported_at"),"products",products.size,"activeProducts",active,"stock",stock,"orders",orders.size,"items",items.size,"expenses",s.getJSONArray("expenses").length(),"coupons",coupons.size)
        }
        private fun header(salt:String,iv:String)="{\"format\":\"$FILE\",\"version\":1,\"kdf\":\"PBKDF2-SHA256\",\"iterations\":$ITERATIONS,\"cipher\":\"AES-256-GCM\",\"salt\":\"$salt\",\"iv\":\"$iv\"}"
        private fun cipher(mode:Int,pass:CharArray?,salt:ByteArray,iv:ByteArray,header:String):Cipher {
            if(pass==null||pass.size !in 12..128)throw IOException("Backup passphrase 12–128 characters required")
            val spec=PBEKeySpec(pass,salt,ITERATIONS,256);var material:ByteArray?=null
            try{
                material=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
                val c=Cipher.getInstance("AES/GCM/NoPadding")
                c.init(mode,SecretKeySpec(material,"AES"),GCMParameterSpec(128,iv));c.updateAAD(header.toByteArray(StandardCharsets.UTF_8));return c
            }finally{spec.clearPassword();material?.fill(0)}
        }
        private fun b64(b:ByteArray)=Base64.getEncoder().encodeToString(b)
        private fun unb64(s:String,max:Int):ByteArray {
            if(s.length>4L*((max+2L)/3)||s.length%4!=0||!s.matches(Regex("[A-Za-z0-9+/]*={0,2}")))throw invalid()
            val b=Base64.getDecoder().decode(s);if(b.size>max)throw invalid();return b
        }
        @JvmStatic @Throws(Exception::class)
        fun encrypt(snapshot:JSONObject?,scope:String?,pass:CharArray?):ByteArray {
            validate(snapshot,scope)
            val plain=(snapshot?:throw invalid()).toString().toByteArray(StandardCharsets.UTF_8);val salt=ByteArray(16);val iv=ByteArray(12)
            val rand=SecureRandom();rand.nextBytes(salt);rand.nextBytes(iv);val h=header(b64(salt),b64(iv))
            try{return (h.dropLast(1)+",\"data\":\""+b64(cipher(Cipher.ENCRYPT_MODE,pass,salt,iv,h).doFinal(plain))+"\"}").toByteArray(StandardCharsets.UTF_8)}
            finally{plain.fill(0)}
        }
        @JvmStatic @Throws(Exception::class)
        fun verify(file:ByteArray?,pass:CharArray?):JSONObject {
            if(file==null||file.size>MAX_FILE)throw invalid()
            val h=JSONObject(String(file,StandardCharsets.UTF_8))
            if(!exact(h,"format version kdf iterations cipher salt iv data")||h.optString("format")!=FILE||
                MarketNotices.integer(h,"version")!=1L||MarketNotices.integer(h,"iterations")!=ITERATIONS.toLong()||
                h.optString("kdf")!="PBKDF2-SHA256"||h.optString("cipher")!="AES-256-GCM")throw invalid()
            val salt64=h.getString("salt");val iv64=h.getString("iv")
            val salt=unb64(salt64,16);val iv=unb64(iv64,12);val encrypted=unb64(h.getString("data"),MAX_BYTES+16)
            if(salt.size!=16||iv.size!=12||encrypted.size<16)throw invalid()
            val plain=cipher(Cipher.DECRYPT_MODE,pass,salt,iv,header(salt64,iv64)).doFinal(encrypted)
            try{return validate(JSONObject(String(plain,StandardCharsets.UTF_8)),null)}finally{plain.fill(0)}
        }
    }
}
