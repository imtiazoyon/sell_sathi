package com.salessathi.frontend.online.data;

import java.net.*;
import org.json.*;

/** Runs real Android data-layer code on a JVM against an isolated loopback API fixture. */
public final class CrossClientFixture {
  static void check(boolean ok, String what) {
    if (!ok) throw new AssertionError(what);
  }

  public static void main(String[] args) throws Exception {
    if (args.length != 2 || !args[0].matches("http://127[.]0[.]0[.]1:[0-9]+"))
      throw new IllegalArgumentException("loopback fixture only");
    CloudServices s =
        new CloudServices(
            new SupabaseTransport(
                url -> {
                  check(url.toString().startsWith(CloudConfig.BASE + "/"), "unexpected API origin");
                  return (HttpURLConnection) new URL(args[0] + url.getFile()).openConnection();
                }),
            System::currentTimeMillis);
    s.auth.login("fixture@example.invalid", "synthetic-password");
    long shop;
    if (args[1].equals("create")) {
      shop = s.shops.createShop("Cross-client fixture");
      s.products.saveProduct(shop, null, "Synthetic shirt", 45050, 3);
      JSONObject p = s.shops.dashboard(shop).getJSONArray("products").getJSONObject(0);
      s.orders.createOrder(
          shop, "Fictional buyer", p.getLong("id"), 2, "10000000-0000-4000-8000-000000000099");
      JSONObject pending = s.shops.dashboard(shop).getJSONArray("orders").getJSONObject(0);
      long id = pending.getLong("id");
      s.orders.changeOrder(shop, id, "confirm");
      s.orders.changeOrder(shop, id, "record_payment");
      JSONObject d = s.shops.dashboard(shop);
      check(
          d.getJSONArray("products").getJSONObject(0).getInt("stock") == 1,
          "Android sees reservation");
      check(d.getLong("sales_paisa") == 90100, "Android sees paid sales");
      System.out.println("PASS Java Android services created and paid one order");
    } else if (args[1].equals("verify")) {
      shop = s.shops.shops().getJSONObject(0).getLong("id");
      JSONObject d = s.shops.dashboard(shop);
      check(
          d.getJSONArray("products").getJSONObject(0).getInt("stock") == 3,
          "Android sees stock restored by web");
      check(d.getLong("sales_paisa") == 0, "Android sees sales reversal by web");
      check(
          d.getJSONArray("orders").getJSONObject(0).getString("status").equals("cancelled"),
          "Android sees web cancellation");
      System.out.println("PASS Java Android services see web cancellation and restored stock");
    } else if (args[1].equals("inbox")) {
      shop = s.shops.shops().getJSONObject(0).getLong("id");
      check(s.messenger.status(shop).getJSONObject(0).getBoolean("enabled"), "inbox enabled");
      JSONArray threads=s.messenger.threads(shop);
      check(threads.length()==1, "one thread");
      JSONObject thread=threads.getJSONObject(0);
      JSONArray messages=s.messenger.history(shop,thread.getString("page_id"),thread.getString("sender_id"));
      check(messages.length()==1 && messages.getJSONObject(0).getString("message_text").equals("বাংলা মেসেজ"), "one exact shared message");
      System.out.println("PASS actual Android repository reads one deduplicated Bengali message");
    } else throw new IllegalArgumentException("unknown fixture mode");
    s.auth.logout();
  }
}
