package com.salessathi.frontend.nativeapp.data;
import org.json.*;
import java.util.*;
import java.io.IOException;
import java.time.Instant;
import java.text.Normalizer;
/** Strict website thread scope; no cross-customer fallback. */
public final class InboxPolicy {
 private InboxPolicy(){}
 public enum Filter{ALL,UNREAD,HUMAN,AI_WAIT,BUYER_LAST}
 public static boolean uuid(String s){try{return UUID.fromString(s).toString().equalsIgnoreCase(s);}catch(Exception e){return false;}}
 static String norm(String s){return Normalizer.normalize(s,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).trim();}
 public static boolean matches(JSONObject t,String q,Filter f,Instant now){if(t==null||!uuid(t.optString("id"))||MarketNotices.integer(t,"unread_count")<0)return false;
  if(!norm(t.optString("buyer_name")+" "+t.optString("preview")+" "+t.optString("id")).contains(norm(q)))return false;
  Instant human=MarketNotices.date(t.optString("human_until")),wait=MarketNotices.date(t.optString("ai_wait_until"));
  switch(f){case UNREAD:return t.optLong("unread_count")>0;case HUMAN:return human!=null&&human.isAfter(now);case AI_WAIT:return wait!=null;case BUYER_LAST:return "buyer".equals(t.optString("last_role"));default:return true;}}
 public static final class Page{public final JSONArray rows;public final boolean more;Page(JSONArray r,boolean m){rows=r;more=m;}}
 public static Page history(String thread,Long before,JSONObject r)throws Exception{
  if(!uuid(thread)||r==null||!thread.equalsIgnoreCase(r.optString("thread_id"))||!(r.opt("has_more") instanceof Boolean))throw new IOException("Conversation response mismatch");
  JSONArray a=r.optJSONArray("messages");if(a==null||a.length()>50)throw new IOException("Invalid history page");long last=0;
  for(int i=0;i<a.length();i++){JSONObject m=a.optJSONObject(i);long id=m==null?-1:MarketNotices.integer(m,"id");String role=m==null?"":m.optString("sender_role");
   if(id<=last||before!=null&&id>=before||!Arrays.asList("buyer","admin","ai").contains(role)||!(m.opt("body") instanceof String)||MarketNotices.date(m.optString("sent_at"))==null)throw new IOException("Invalid history message");last=id;}
  if(a.length()==0&&r.optBoolean("has_more"))throw new IOException("Invalid history cursor");return new Page(a,r.optBoolean("has_more"));
 }
 public static JSONObject receipt(String thread,String body,Object result)throws IOException{
  if(!(result instanceof JSONObject))throw new IOException("Message receipt unknown; retry same request");JSONObject r=(JSONObject)result;
  if(!thread.equalsIgnoreCase(r.optString("thread_id"))||!"admin".equals(r.optString("sender_role"))||!body.trim().equals(r.optString("body"))||MarketNotices.integer(r,"id")<=0||MarketNotices.date(r.optString("sent_at"))==null)throw new IOException("Admin message receipt mismatch");return r;
 }
}
