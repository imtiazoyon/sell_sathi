package com.salessathi.frontend.data;

import android.content.Context;
import android.content.SharedPreferences;
import android.widget.Toast;
import java.util.UUID;
import org.json.*;

/** On-device demo storage. A backend repository can later replace this implementation. */
public final class DemoStore {
  private final SharedPreferences preferences;
  public JSONArray products = new JSONArray(), messages = new JSONArray(), orders = new JSONArray();
  public JSONObject journey = new JSONObject();
  public String shop = "";

  public DemoStore(Context host) {
    preferences = host.getSharedPreferences("salessathi_preview", Context.MODE_PRIVATE);
    try {
      JSONObject s = new JSONObject(preferences.getString("model", "{}"));
      shop = s.optString("shop");
      journey = s.optJSONObject("journey");
      if (journey == null) journey = new JSONObject();
      products = array(s, "products");
      messages = array(s, "messages");
      orders = array(s, "orders");
      if (!s.optBoolean("seeded")) {
        products.put(json("id", uid(), "name", "জামদানি শাড়ি", "price", 2500, "stock", 8));
        products.put(json("id", uid(), "name", "পাটের ব্যাগ", "price", 450, "stock", 5));
        messages.put(
            json(
                "customer",
                "নুসরাত • নমুনা",
                "body",
                "জামদানি শাড়ির দাম ও স্টক জানতে চাই।",
                "source",
                "Messenger · নমুনা"));
        messages.put(
            json("customer", "নাফি", "body", "পাটের ব্যাগ আছে?", "source", "WhatsApp · নমুনা"));
        messages.put(
            json(
                "customer",
                "সারা",
                "body",
                "জামদানি শাড়িটা দেখতে চাই।",
                "source",
                "Instagram · নমুনা"));
        save();
      }
    } catch (JSONException e) {
      Toast.makeText(host, "পুরনো প্রিভিউ ডেটা পড়া যায়নি", Toast.LENGTH_LONG).show();
    }
  }

  public boolean entered() {
    return preferences.getBoolean("demo_entered", false);
  }

  public void enter() {
    preferences.edit().putBoolean("demo_entered", true).apply();
  }

  public static JSONArray array(JSONObject s, String k) {
    JSONArray a = s.optJSONArray(k);
    return a == null ? new JSONArray() : a;
  }

  public static JSONObject json(Object... a) {
    JSONObject j = new JSONObject();
    for (int i = 0; i < a.length; i += 2) put(j, (String) a[i], a[i + 1]);
    return j;
  }

  public static void put(JSONObject j, String k, Object v) {
    try {
      j.put(k, v);
    } catch (JSONException e) {
      throw new IllegalArgumentException(e);
    }
  }

  public static String uid() {
    return UUID.randomUUID().toString();
  }

  public void save() {
    preferences
        .edit()
        .putString(
            "model",
            json(
                    "seeded",
                    true,
                    "shop",
                    shop,
                    "journey",
                    journey,
                    "products",
                    products,
                    "messages",
                    messages,
                    "orders",
                    orders)
                .toString())
        .apply();
  }

  public void flag(String f) {
    put(journey, f, true);
    save();
  }

  public int score() {
    return (shop.isEmpty() ? 0 : 1)
        + (journey.optBoolean("catalog") ? 1 : 0)
        + (journey.optBoolean("chat") ? 1 : 0)
        + (journey.optBoolean("order") ? 1 : 0);
  }

  public JSONObject product(String id) {
    for (int i = 0; i < products.length(); i++) {
      JSONObject p = products.optJSONObject(i);
      if (id.equals(p.optString("id"))) return p;
    }
    return null;
  }
}
