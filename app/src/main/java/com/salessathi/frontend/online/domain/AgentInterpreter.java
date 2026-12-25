package com.salessathi.frontend.online.domain;

import java.io.IOException;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Pure rule-based Agent decisions. No UI, HTTP, or order side effects. */
public final class AgentInterpreter {
  private AgentInterpreter() {}

  public static final class Result {
    public final String text;
    public final OrderDraft draft;

    private Result(String text, OrderDraft draft) {
      this.text = text;
      this.draft = draft;
    }
  }

  public static final class OrderDraft {
    public final String customer, name;
    public final int quantity;
    public final long productId, pricePaisa;

    private OrderDraft(
        String customer, String name, int quantity, long productId, long pricePaisa) {
      this.customer = customer;
      this.name = name;
      this.quantity = quantity;
      this.productId = productId;
      this.pricePaisa = pricePaisa;
    }

    public String summary() {
      return customer
          + " · "
          + name
          + " × "
          + quantity
          + " · "
          + BanglaMoney.format(pricePaisa * quantity)
          + "। অপেক্ষমাণ অর্ডার হবে, এখন স্টক কমবে না।";
    }

    /** The reviewed quote must still match the current inventory before submitting it. */
    public void checkCurrent(JSONArray products) throws Exception {
      JSONObject found = null;
      for (int i = 0; i < products.length(); i++) {
        JSONObject item = products.getJSONObject(i);
        if (item.optLong("id") == productId) {
          found = item;
          break;
        }
      }
      if (found == null
          || !found.optBoolean("active")
          || found.optLong("price_paisa") != pricePaisa
          || found.optInt("stock") < quantity)
        throw new IOException("দাম বা স্টক বদলেছে। আবার খসড়া তৈরি করুন।");
    }
  }

  private static Result text(String text) {
    return new Result(text, null);
  }

  private static String digits(String x) {
    StringBuilder b = new StringBuilder();
    for (char c : x.toCharArray()) b.append(c >= '০' && c <= '৯' ? (char) ('0' + c - '০') : c);
    return b.toString();
  }

  public static Result interpret(String question, JSONObject metrics, JSONArray products)
      throws Exception {
    String n = question.toLowerCase(Locale.ROOT);
    if (n.matches("^(অর্ডার|order)\\s*[:：].*")) return orderDraft(question, products);
    if (n.matches(".*(রিস্টক|restock|আনা উচিত|চাহিদা|forecast).*")) {
      JSONArray demand = metrics.getJSONArray("demand");
      StringBuilder out = new StringBuilder("রিস্টক অনুমান: ");
      int missing = 0, shown = 0;
      for (int i = 0; i < demand.length(); i++) {
        JSONObject p = demand.getJSONObject(i);
        if (!p.optBoolean("history_sufficient")) {
          missing++;
          continue;
        }
        if (p.optInt("suggested_restock") > 0) {
          out.append(p.optString("name"))
              .append(" ")
              .append(p.optInt("suggested_restock"))
              .append("টি; ");
          shown++;
        }
      }
      if (shown == 0) out.append("নির্ভরযোগ্য সুপারিশ নেই। ");
      out.append(missing)
          .append("টি পণ্যের পর্যাপ্ত ইতিহাস নেই। এটি অনুমান, স্বয়ংক্রিয় কেনাকাটা নয়।");
      return text("এজেন্ট: " + out);
    }
    if (n.matches(".*(পেন্ডিং|pending|অর্ডার|order).*"))
      return text(
          "এজেন্ট: অপেক্ষমাণ "
              + metrics.optInt("pending_orders")
              + "টি; ২৪ ঘণ্টার বেশি "
              + metrics.optInt("old_pending")
              + "টি।");
    if (n.matches(".*(স্টক|stock|পণ্য|product).*")) {
      JSONArray low = metrics.getJSONArray("low_stock");
      StringBuilder out =
          new StringBuilder("মোট স্টক " + metrics.optLong("stock_units") + "। কম স্টক: ");
      for (int i = 0; i < low.length(); i++) {
        JSONObject p = low.getJSONObject(i);
        out.append(p.optString("name")).append(" (").append(p.optInt("stock")).append("); ");
      }
      if (low.length() == 0) out.append("কোনোটি নয়");
      return text("এজেন্ট: " + out);
    }
    if (n.matches(".*(বিক্রি|sales|সেল|মাস|revenue).*"))
      return text(
          "এজেন্ট: চলতি মাসের paid বিক্রি "
              + BanglaMoney.format(metrics.optLong("monthly_paid_paisa"))
              + " • paid অর্ডার "
              + metrics.optInt("monthly_paid_orders")
              + "টি।");
    return text(
        "এজেন্ট: এই নিয়মভিত্তিক পাইলটে মাসের বিক্রি, স্টক, পেন্ডিং, রিস্টক বা অর্ডার: ক্রেতা |"
            + " পণ্য | পরিমাণ লিখুন।");
  }

  private static Result orderDraft(String q, JSONArray products) throws Exception {
    String[] parts = q.substring(Math.max(q.indexOf(':'), q.indexOf('：')) + 1).split("[|]");
    if (parts.length != 3) return text("ফরম্যাট: অর্ডার: ক্রেতা | পণ্যের নাম | পরিমাণ");
    String customer = parts[0].trim(), name = parts[1].trim();
    int qty;
    try {
      qty = Integer.parseInt(digits(parts[2].trim()));
    } catch (Exception e) {
      return text("সঠিক পরিমাণ দিন।");
    }
    JSONObject product = null;
    for (int i = 0; i < products.length(); i++) {
      JSONObject p = products.getJSONObject(i);
      if (p.optBoolean("active") && p.optString("name").equalsIgnoreCase(name)) {
        if (product != null) return text("অনন্য পণ্যের নাম লিখুন।");
        product = p;
      }
    }
    if (product == null
        || customer.isEmpty()
        || customer.length() > 160
        || qty < 1
        || qty > 1000
        || qty > product.optInt("stock"))
      return text("সঠিক ক্রেতা, পণ্য ও স্টকের মধ্যে পরিমাণ দিন।");
    return new Result(
        null,
        new OrderDraft(customer, name, qty, product.getLong("id"), product.getLong("price_paisa")));
  }
}
