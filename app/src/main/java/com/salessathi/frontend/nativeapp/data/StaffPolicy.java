package com.salessathi.frontend.nativeapp.data;
import org.json.*;import java.util.*;import java.io.IOException;
public final class StaffPolicy {
 public static JSONObject grant(String email,boolean inventory,boolean orders,String user,Long revision)throws Exception{
  String e=email.trim().toLowerCase(Locale.ROOT);if(e.length()>254||!e.matches("[^\\s@]+@[^\\s@]+")||!inventory&&!orders||(user==null)!=(revision==null)||user!=null&&(!InboxPolicy.uuid(user)||revision<1||revision>Integer.MAX_VALUE))throw new IOException("Existing verified account and read-only permissions required");
  return ControllerApi.obj("p_email",e,"p_inventory",inventory,"p_orders",orders,"p_user",user==null?JSONObject.NULL:user,"p_revision",revision==null?JSONObject.NULL:revision);
 }
}
