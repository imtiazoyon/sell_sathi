package com.salessathi.frontend.nativeapp.data;
import org.json.*;
import java.util.*;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import javax.crypto.*;
import javax.crypto.spec.*;
/** Web-compatible authenticated operational recovery format. No restore API, no plaintext file. */
public final class RecoveryBackup {
 public static final int MAX_BYTES=8*1024*1024,MAX_FILE=12*1024*1024,ITERATIONS=600000;
 private static final String FORMAT="salessathi.market.recovery",FILE="salessathi.encrypted.recovery";
 private static final String[][] ROWS={
 {"products","id title category price stock rating discount description active deleted_at revision variant_family variant_size variant_color"},
 {"orders","id status paid total created_at payment_method fulfillment_version fulfillment_status delivery_fee refund_status coupon_code discount_amount source_channel"},
 {"items","order_id product_id title quantity price variant_family variant_size variant_color"},
 {"costs","product_id unit_cost revision updated_at"},{"order_costs","order_id product_id unit_cost captured_at"},
 {"expenses","expense_date category amount created_at voided_at"},{"coupons","code kind value min_subtotal max_discount starts_on ends_on max_uses per_buyer_limit active revision created_at"}};
 private static final int[] LIMITS={2000,10000,50000,2000,50000,5000,1000};
 private static IOException invalid(){return new IOException("Invalid or incomplete recovery snapshot");}
 private static Set<String> keys(JSONObject o){Set<String> set=new HashSet<>();Iterator<String> iter=o.keys();while(iter.hasNext())set.add(iter.next());return set;}
 private static boolean exact(JSONObject o,String fields){return o!=null&&keys(o).equals(new HashSet<>(Arrays.asList(fields.split(" "))));}
 private static long integer(JSONObject o,String key,long min,long max)throws Exception{long n=MarketNotices.integer(o,key);if(n<min||n>max)throw invalid();return n;}
 private static void amount(JSONObject o,String key,boolean optional)throws Exception{if(optional&&o.isNull(key))return;BigDecimal n=FinancePolicy.reportAmount(o,key);if(n==null||n.signum()<0||n.compareTo(new BigDecimal("100000000"))>0)throw invalid();}
 private static String str(JSONObject o,String key,int max)throws Exception{Object v=o.get(key);if(!(v instanceof String)||((String)v).length()>max)throw invalid();return (String)v;}
 private static boolean bool(JSONObject o,String key)throws Exception{Object v=o.get(key);if(!(v instanceof Boolean))throw invalid();return (Boolean)v;}
 private static String orderId(JSONObject o,String key)throws Exception{String s=str(o,key,19);if(!s.matches("[1-9][0-9]{0,18}"))throw invalid();return s;}
 private static void date(JSONObject o,String k,boolean nullable)throws Exception{if(nullable&&o.isNull(k))return;String x=str(o,k,48);try{if(x.length()==10)java.time.LocalDate.parse(x);else if(MarketNotices.date(x)==null)throw invalid();}catch(Exception e){throw invalid();}}
 private static void nullableText(JSONObject o,String k,int len)throws Exception{if(!o.isNull(k))str(o,k,len);}
 private static void variant(JSONObject r)throws Exception{nullableText(r,"variant_family",80);nullableText(r,"variant_size",40);nullableText(r,"variant_color",40);}
 private static void choice(JSONObject r,String k,boolean nullable,String... choices)throws Exception{if(nullable&&r.isNull(k))return;if(!Arrays.asList(choices).contains(str(r,k,48)))throw invalid();}
 private static void unique(Set<String> set,String key)throws Exception{if(!set.add(key))throw invalid();}
 private static void profile(JSONObject o)throws Exception{if(!exact(o,"language tone detail layout next_step")||!Arrays.asList("auto","bn","en").contains(o.optString("language"))||!Arrays.asList("natural","friendly","professional").contains(o.optString("tone"))||!Arrays.asList("balanced","brief","expanded").contains(o.optString("detail"))||!Arrays.asList("spacious","paragraphs","bullets").contains(o.optString("layout"))||!Arrays.asList("as_needed","suggest").contains(o.optString("next_step")))throw invalid();}
 public static JSONObject validate(JSONObject s,String expectedWorkspace)throws Exception{
  if(!exact(s,"format version exported_at workspace products orders items costs order_costs expenses coupons ai_instructions")||!FORMAT.equals(s.optString("format"))||MarketNotices.integer(s,"version")!=1||!InboxPolicy.uuid(s.optString("workspace"))||expectedWorkspace!=null&&!expectedWorkspace.equalsIgnoreCase(s.optString("workspace"))||MarketNotices.date(s.optString("exported_at"))==null)throw invalid();
  Set<String> products=new HashSet<>(),orders=new HashSet<>(),items=new HashSet<>(),costs=new HashSet<>(),orderCosts=new HashSet<>(),coupons=new HashSet<>();
  Map<String,Long> sums=new HashMap<>(),totals=new HashMap<>();long stock=0,active=0;
  for(int k=0;k<ROWS.length;k++){JSONArray rr=s.optJSONArray(ROWS[k][0]);if(rr==null||rr.length()>LIMITS[k])throw invalid();
   for(int i=0;i<rr.length();i++){JSONObject r=rr.optJSONObject(i);if(!exact(r,ROWS[k][1]))throw invalid();
    // Disallow arbitrary nested values; exact allowlisted scalar rows only.
    for(String key:keys(r)){Object value=r.get(key);if(value instanceof JSONObject||value instanceof JSONArray||value instanceof String&&((String)value).length()>3000)throw invalid();}
    if(k==0){String id=String.valueOf(integer(r,"id",1,Integer.MAX_VALUE));unique(products,id);str(r,"title",180);str(r,"category",120);str(r,"description",3000);integer(r,"price",1,100000000);long st=integer(r,"stock",0,100000);integer(r,"revision",1,Integer.MAX_VALUE);integer(r,"discount",0,9007199254740991L);amount(r,"rating",false);date(r,"deleted_at",true);variant(r);if(bool(r,"active")&&r.isNull("deleted_at")){stock+=st;active++;}}
    if(k==1){String id=orderId(r,"id");unique(orders,id);long total=integer(r,"total",0,9007199254740991L);totals.put(id,total);integer(r,"discount_amount",0,total);integer(r,"delivery_fee",0,100000);if(!Arrays.asList("pending","confirmed","cancelled").contains(r.optString("status"))||bool(r,"paid")&&!"confirmed".equals(r.optString("status")))throw invalid();date(r,"created_at",false);choice(r,"payment_method",true,"cod_preview","online_preview");integer(r,"fulfillment_version",0,1);choice(r,"fulfillment_status",true,"pending","confirmed","packed","shipped","delivered","cancelled","return_requested","returned");choice(r,"refund_status",false,"none","pending_preview","refunded_preview");nullableText(r,"coupon_code",20);choice(r,"source_channel",false,"website","chat_ai");}
    if(k==2){String order=orderId(r,"order_id"),product=String.valueOf(integer(r,"product_id",1,Integer.MAX_VALUE));if(!orders.contains(order)||!products.contains(product))throw invalid();unique(items,order+":"+product);str(r,"title",180);variant(r);long value=Math.multiplyExact(integer(r,"quantity",1,99),integer(r,"price",1,100000000));sums.put(order,Math.addExact(sums.getOrDefault(order,0L),value));}
    if(k==3){String product=String.valueOf(integer(r,"product_id",1,Integer.MAX_VALUE));if(!products.contains(product))throw invalid();unique(costs,product);amount(r,"unit_cost",true);integer(r,"revision",1,Integer.MAX_VALUE);date(r,"updated_at",false);}
    if(k==4){String pair=orderId(r,"order_id")+":"+integer(r,"product_id",1,Integer.MAX_VALUE);if(!items.contains(pair))throw invalid();unique(orderCosts,pair);amount(r,"unit_cost",false);date(r,"captured_at",false);}
    if(k==5){if(!Arrays.asList(FinancePolicy.CATEGORIES).contains(r.optString("category")))throw invalid();amount(r,"amount",false);if(FinancePolicy.reportAmount(r,"amount").signum()==0)throw invalid();date(r,"expense_date",false);date(r,"created_at",false);date(r,"voided_at",true);}
    if(k==6){unique(coupons,str(r,"code",20));bool(r,"active");if(!Arrays.asList("fixed","percent").contains(r.optString("kind")))throw invalid();integer(r,"value",1,100000000);integer(r,"min_subtotal",0,9007199254740991L);if(!r.isNull("max_discount"))integer(r,"max_discount",1,9007199254740991L);date(r,"starts_on",false);date(r,"ends_on",false);long max=integer(r,"max_uses",1,100);integer(r,"per_buyer_limit",1,max);integer(r,"revision",1,Integer.MAX_VALUE);date(r,"created_at",false);}
   }
  }
  if(!sums.equals(totals))throw invalid();JSONObject ai=s.optJSONObject("ai_instructions");if(!exact(ai,"owner customer revision"))throw invalid();integer(ai,"revision",0,Integer.MAX_VALUE);profile(ai.optJSONObject("owner"));profile(ai.optJSONObject("customer"));
  if(s.toString().getBytes(StandardCharsets.UTF_8).length>MAX_BYTES)throw invalid();
  return ControllerApi.obj("exportedAt",s.getString("exported_at"),"products",products.size(),"activeProducts",active,"stock",stock,"orders",orders.size(),"items",items.size(),"expenses",s.getJSONArray("expenses").length(),"coupons",coupons.size());
 }
 private static String header(String salt,String iv){return "{\"format\":\""+FILE+"\",\"version\":1,\"kdf\":\"PBKDF2-SHA256\",\"iterations\":"+ITERATIONS+",\"cipher\":\"AES-256-GCM\",\"salt\":\""+salt+"\",\"iv\":\""+iv+"\"}";}
 private static Cipher cipher(int mode,char[] pass,byte[] salt,byte[] iv,String header)throws Exception{
  if(pass==null||pass.length<12||pass.length>128)throw new IOException("Backup passphrase 12–128 characters required");
  PBEKeySpec spec=new PBEKeySpec(pass,salt,ITERATIONS,256);byte[] material=null;
  try{material=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(mode,new SecretKeySpec(material,"AES"),new GCMParameterSpec(128,iv));c.updateAAD(header.getBytes(StandardCharsets.UTF_8));return c;}finally{spec.clearPassword();if(material!=null)Arrays.fill(material,(byte)0);}
 }
 private static String b64(byte[] b){return Base64.getEncoder().encodeToString(b);}
 private static byte[] unb64(String s,int max)throws Exception{if(s.length()>4L*((max+2L)/3)||s.length()%4!=0||!s.matches("[A-Za-z0-9+/]*={0,2}"))throw invalid();byte[] b=Base64.getDecoder().decode(s);if(b.length>max)throw invalid();return b;}
 public static byte[] encrypt(JSONObject snapshot,String scope,char[] pass)throws Exception{
  validate(snapshot,scope);byte[] plain=snapshot.toString().getBytes(StandardCharsets.UTF_8),salt=new byte[16],iv=new byte[12];SecureRandom rand=new SecureRandom();rand.nextBytes(salt);rand.nextBytes(iv);String h=header(b64(salt),b64(iv));
  try{return (h.substring(0,h.length()-1)+",\"data\":\""+b64(cipher(Cipher.ENCRYPT_MODE,pass,salt,iv,h).doFinal(plain))+"\"}").getBytes(StandardCharsets.UTF_8);}finally{Arrays.fill(plain,(byte)0);}
 }
 public static JSONObject verify(byte[] file,char[] pass)throws Exception{
  if(file==null||file.length>MAX_FILE)throw invalid();JSONObject h=new JSONObject(new String(file,StandardCharsets.UTF_8));if(!exact(h,"format version kdf iterations cipher salt iv data")||!FILE.equals(h.optString("format"))||MarketNotices.integer(h,"version")!=1||MarketNotices.integer(h,"iterations")!=ITERATIONS||!"PBKDF2-SHA256".equals(h.optString("kdf"))||!"AES-256-GCM".equals(h.optString("cipher")))throw invalid();
  String salt64=h.getString("salt"),iv64=h.getString("iv");byte[] salt=unb64(salt64,16),iv=unb64(iv64,12),encrypted=unb64(h.getString("data"),MAX_BYTES+16);if(salt.length!=16||iv.length!=12||encrypted.length<16)throw invalid();
  byte[] plain=cipher(Cipher.DECRYPT_MODE,pass,salt,iv,header(salt64,iv64)).doFinal(encrypted);
  try{return validate(new JSONObject(new String(plain,StandardCharsets.UTF_8)),null);}finally{Arrays.fill(plain,(byte)0);}
 }
}
