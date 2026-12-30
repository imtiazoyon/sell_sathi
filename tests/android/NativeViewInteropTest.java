package com.salessathi.frontend.nativeapp.ui;
import org.json.JSONObject;
public final class NativeViewInteropTest {
 public static void main(String[] args) throws Exception {
  if (!"৳1,234.5".equals(NativeViews.money(1234.5))) throw new AssertionError("money");
  if (!"abc".equals(NativeViews.normalized("  ＡＢＣ  "))) throw new AssertionError("normalized");
  JSONObject legacy = new JSONObject().put("status","pending");
  JSONObject modern = new JSONObject().put("fulfillment_version",1).put("status","pending").put("fulfillment_status","delivered");
  if (!"pending".equals(NativeViews.status(legacy)) || !"delivered".equals(NativeViews.status(modern))) throw new AssertionError("fulfillment");
  if (!"".equals(NativeViews.value(null,"unknown")) || !"".equals(NativeViews.value(new JSONObject().put("unknown",JSONObject.NULL),"unknown")) || !"pending".equals(NativeViews.value(legacy,"status"))) throw new AssertionError("nullable display");
  System.out.println("PASS Kotlin native view Java interop: NFKC, money, fulfillment status and nullable values.");
 }
}
