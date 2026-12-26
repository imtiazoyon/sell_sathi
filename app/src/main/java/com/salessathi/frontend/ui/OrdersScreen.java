package com.salessathi.frontend.ui;

import android.app.AlertDialog;
import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import org.json.*;

public final class OrdersScreen extends Screen {
  public OrdersScreen(MainActivity host) {
    super(host);
  }

  public void show() {
    mount(R.layout.screen_orders, null, null);
    click(R.id.screen_primary, () -> newOrder(""));
    if (orders.length() == 0) {
      LinearLayout c = card(CARD);
      caption(c, "এখনো কোনো অর্ডার নেই");
    }
    for (int i = orders.length() - 1; i >= 0; i--) {
      JSONObject o = orders.optJSONObject(i);
      String s = o.optString("state");
      LinearLayout c = card(CARD);
      add(
          c,
          label(
              s.equals("draft")
                  ? "খসড়া"
                  : s.equals("confirmed")
                      ? "নিশ্চিত"
                      : s.equals("delivered") ? "ডেলিভারি হয়েছে" : "বাতিল",
              12,
              GREEN,
              true),
          0);
      add(c, label(o.optString("customer"), 17, INK, true), 5);
      caption(
          c,
          o.optString("name")
              + " × "
              + number(o.optInt("qty"))
              + " • "
              + money((long) o.optInt("price") * o.optInt("qty")));
      if ((s.equals("confirmed") || s.equals("delivered")) && !o.optBoolean("paid"))
        add(
            c,
            button(
                "পেমেন্ট পেয়েছি",
                false,
                () ->
                    new AlertDialog.Builder(host)
                        .setTitle("পেমেন্ট পাওয়া রেকর্ড করবেন?")
                        .setMessage("এতে মোট বিক্রি বাড়বে। অ্যাপ কোনো টাকা নেবে না।")
                        .setNegativeButton("ফিরুন", null)
                        .setPositiveButton(
                            "রেকর্ড করুন",
                            (d, w) -> {
                              put(o, "paid", true);
                              save();
                              draw();
                            })
                        .show()),
            8);
      if (!s.equals("cancelled") && o.optBoolean("paid"))
        caption(c, "পেমেন্ট পাওয়া রেকর্ড হয়েছে");
      if (s.equals("draft"))
        pair(c, button("নিশ্চিত", true, () -> confirm(o)), button("বাতিল", false, () -> cancel(o)));
      if (s.equals("confirmed"))
        pair(
            c,
            button(
                "ডেলিভারি হয়েছে",
                true,
                () -> {
                  put(o, "state", "delivered");
                  save();
                  draw();
                }),
            button("বাতিল", false, () -> cancel(o)));
    }
  }

  String[] names() {
    String[] list = new String[products.length()];
    for (int i = 0; i < list.length; i++) list[i] = products.optJSONObject(i).optString("name");
    return list;
  }

  void choose(String title, java.util.function.Consumer<JSONObject> next) {
    if (products.length() == 0) {
      toast("আগে একটি পণ্য যোগ করুন");
      return;
    }
    new AlertDialog.Builder(host)
        .setTitle(title)
        .setItems(names(), (d, i) -> next.accept(products.optJSONObject(i)))
        .setNegativeButton("ফিরুন", null)
        .show();
  }

  public void newOrder(String customer) {
    choose(
        "অর্ডারের জন্য পণ্য বাছুন",
        p ->
            fields(
                "অর্ডার খসড়া",
                new String[] {"কাস্টমারের নাম", "পরিমাণ"},
                new String[] {customer, "1"},
                new boolean[] {false, true},
                a -> {
                  int q = amount(a[1], 100000);
                  if (q < 1) {
                    toast("সঠিক পরিমাণ দিন");
                    return false;
                  }
                  orders.put(
                      json(
                          "customer",
                          a[0],
                          "pid",
                          p.optString("id"),
                          "name",
                          p.optString("name"),
                          "qty",
                          q,
                          "price",
                          p.optInt("price"),
                          "state",
                          "draft"));
                  save();
                  go(DemoRoute.ORDERS);
                  return true;
                }));
  }

  void confirm(JSONObject o) {
    new AlertDialog.Builder(host)
        .setTitle("কাস্টমারের সম্মতি পেয়েছেন?")
        .setMessage("এই ডেমো অর্ডারটি নিশ্চিত হলে স্টক কমবে। মেসেজ বা পেমেন্ট হবে না।")
        .setNegativeButton("ফিরুন", null)
        .setPositiveButton(
            "সম্মতি পেয়েছি",
            (d, w) -> {
              JSONObject p = store.product(o.optString("pid"));
              int q = o.optInt("qty");
              if (p == null || p.optInt("stock") < q) {
                toast("পর্যাপ্ত স্টক নেই; খসড়া রাখা হয়েছে");
                return;
              }
              put(p, "stock", p.optInt("stock") - q);
              put(o, "state", "confirmed");
              flag("order");
              draw();
            })
        .show();
  }

  void cancel(JSONObject o) {
    new AlertDialog.Builder(host)
        .setTitle("অর্ডার বাতিল করবেন?")
        .setMessage(
            o.optBoolean("paid")
                ? "অর্ডারের মূল্য মোট বিক্রি থেকে বাদ যাবে। এই অ্যাপ টাকা ফেরত পাঠায় না।"
                : "নিশ্চিত করা অর্ডার হলে স্টক ফেরত যাবে।")
        .setNegativeButton("ফিরুন", null)
        .setPositiveButton(
            "বাতিল করুন",
            (d, w) -> {
              if (o.optString("state").equals("confirmed")) {
                JSONObject p = store.product(o.optString("pid"));
                if (p != null) put(p, "stock", p.optInt("stock") + o.optInt("qty"));
              }
              put(o, "state", "cancelled");
              save();
              draw();
            })
        .show();
  }
}
