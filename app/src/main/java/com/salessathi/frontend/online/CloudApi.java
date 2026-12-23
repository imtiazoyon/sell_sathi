package com.salessathi.frontend.online;

import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;

/** Uses only a public Supabase key and an authenticated user's in-memory session. */
public final class CloudApi {
  private static final String BASE="https://gkugkjjgjamxqbfmbfzn.supabase.co";
  private static final String KEY="sb_publishable_V0D7xZGiLSxvuYZ4d5revw_X6Ey4aOu";
  private String access,refresh; private long expires;
  public static JSONObject obj(Object... kv) throws JSONException {
    JSONObject o=new JSONObject(); for(int i=0;i<kv.length;i+=2)o.put((String)kv[i],kv[i+1]==null?JSONObject.NULL:kv[i+1]);return o;
  }
  private Object post(String path,JSONObject data,String token) throws Exception {
    HttpURLConnection c=(HttpURLConnection)new URL(BASE+path).openConnection();
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(15000);
    c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("apikey",KEY);
    c.setRequestProperty("Content-Type","application/json");if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
    try {
      try(OutputStream out=c.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}
      int code=c.getResponseCode();
      InputStream src=code>=200&&code<300?c.getInputStream():c.getErrorStream();
      ByteArrayOutputStream buf=new ByteArrayOutputStream();
      if(src!=null){try(InputStream in=src){byte[] chunk=new byte[4096];int n;while((n=in.read(chunk))!=-1){if(buf.size()+n>4000000)throw new IOException("ডেটা অনেক বড়");buf.write(chunk,0,n);}}}
      String body=new String(buf.toByteArray(),StandardCharsets.UTF_8);
      if(code<200||code>=300){String tag="";try{tag=new JSONObject(body).optString("code");}catch(Exception ignored){}
        if(code==429)throw new IOException("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।");
        if(tag.equals("email_not_confirmed"))throw new IOException("ইমেইল যাচাই করুন।");
        if(tag.equals("email_address_not_authorized"))throw new IOException("শুধু অনুমোদিত পরীক্ষার ইমেইল ব্যবহার করুন।");
        if(path.contains("grant_type=password"))throw new IOException("ইমেইল বা পাসওয়ার্ড সঠিক নয়।");
        if(code==401||code==403)throw new IOException("অ্যাক্সেস নেই। আবার লগইন করুন।");
        if(tag.equals("23514"))throw new IOException("স্টক বা অর্ডারের অবস্থা যাচাই করুন।");
        throw new IOException("সার্ভার অনুরোধটি সম্পন্ন করেনি।");
      }
      return body.isEmpty()?JSONObject.NULL:new JSONTokener(body).nextValue();
    } finally {c.disconnect();}
  }
  private void accept(JSONObject o)throws Exception {access=o.getString("access_token");refresh=o.optString("refresh_token");expires=System.currentTimeMillis()+o.optLong("expires_in",3600)*1000L;}
  private String token() throws Exception {if(access==null)throw new IOException("লগইন প্রয়োজন।");if(System.currentTimeMillis()+45000>=expires){try{accept((JSONObject)post("/auth/v1/token?grant_type=refresh_token",obj("refresh_token",refresh),null));}catch(Exception e){forget();throw new IOException("সেশন শেষ হয়েছে। আবার লগইন করুন।");}}return access;}
  private Object rpc(String name,JSONObject args)throws Exception{return post("/rest/v1/rpc/"+name,args,token());}
  public void login(String email,String password)throws Exception{forget();accept((JSONObject)post("/auth/v1/token?grant_type=password",obj("email",email,"password",password),null));}
  private static final String RETURN_URL="https%3A%2F%2Fsell-sathi.imtiazahmedoyon.workers.dev%2Flive.html";
  public void register(String email,String password)throws Exception{post("/auth/v1/signup?redirect_to="+RETURN_URL,obj("email",email,"password",password),null);}
  public void recover(String email)throws Exception{post("/auth/v1/recover?redirect_to="+RETURN_URL,obj("email",email),null);}
  public void logout()throws Exception{String old=access;forget();if(old!=null)post("/auth/v1/logout?scope=local",obj(),old);}
  public void forget(){access=null;refresh=null;expires=0;}
  public JSONArray shops()throws Exception{return (JSONArray)rpc("ss_shops",obj());}
  public long createShop(String name)throws Exception{return ((Number)rpc("ss_create_shop",obj("p_name",name))).longValue();}
  public JSONObject dashboard(long shop)throws Exception{return (JSONObject)rpc("ss_dashboard",obj("p_shop",shop));}
  public void saveProduct(long shop,Long product,String name,int price,int stock)throws Exception{rpc("ss_save_product",obj("p_shop",shop,"p_product",product,"p_name",name,"p_price_paisa",price,"p_stock",stock));}
  private static final String PHOTO_BUCKET="salessathi-product-photos";
  private String photoPath(long shop,long product){return shop+"/"+product+".jpg";}
  private HttpURLConnection photoConnection(String path,boolean read)throws Exception{
    if(!path.matches("[0-9]+/[0-9]+[.]jpg"))throw new IOException("ছবির ঠিকানা সঠিক নয়।");
    HttpURLConnection c=(HttpURLConnection)new URL(BASE+"/storage/v1/object/"+(read?"authenticated/":"")+PHOTO_BUCKET+"/"+path).openConnection();
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(15000);c.setRequestProperty("apikey",KEY);c.setRequestProperty("Authorization","Bearer "+token());c.setUseCaches(false);return c;
  }
  public void uploadPhoto(long shop,long product,byte[] data)throws Exception{
    if(data.length==0||data.length>1048576)throw new IOException("ছবিটি ১ MB-এর মধ্যে হতে হবে।");
    HttpURLConnection c=photoConnection(photoPath(shop,product),false);
    try{c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","image/jpeg");c.setRequestProperty("x-upsert","true");c.setRequestProperty("cache-control","0");c.setFixedLengthStreamingMode(data.length);
      try(OutputStream out=c.getOutputStream()){out.write(data);}int status=c.getResponseCode();if(status<200||status>=300)throw new IOException("ছবি আপলোড হয়নি। আবার চেষ্টা করুন।");
    }finally{c.disconnect();}
  }
  public byte[] downloadPhoto(String path)throws Exception{
    HttpURLConnection c=photoConnection(path,true);try{c.setRequestMethod("GET");int status=c.getResponseCode();if(status!=200)throw new IOException("ছবি পাওয়া যায়নি।");ByteArrayOutputStream out=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(out.size()+n>1048576)throw new IOException("ছবি অনেক বড়।");out.write(buf,0,n);}}return out.toByteArray();}finally{c.disconnect();}
  }
  public JSONObject agentSnapshot(long shop)throws Exception{return (JSONObject)rpc("ss_agent_snapshot",obj("p_shop",shop));}
  public JSONObject agentRules(long shop,boolean enabled,int threshold)throws Exception{return (JSONObject)rpc("ss_agent_set_rules",obj("p_shop",shop,"p_enabled",enabled,"p_threshold",threshold));}
  public JSONObject agentRun(long shop)throws Exception{return (JSONObject)rpc("ss_agent_run",obj("p_shop",shop));}
  public void createOrder(long shop,String customer,long product,int qty,String requestKey)throws Exception{rpc("ss_create_order",obj("p_shop",shop,"p_customer",customer,"p_items",new JSONArray().put(obj("product_id",product,"quantity",qty)),"p_request_key",requestKey));}
  public void changeOrder(long shop,long order,String action)throws Exception{rpc("ss_change_order",obj("p_shop",shop,"p_order",order,"p_action",action));}
}

