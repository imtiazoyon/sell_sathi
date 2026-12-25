package com.salessathi.frontend.ui;

import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import org.json.*;

public final class ProductsScreen extends Screen {
  public ProductsScreen(MainActivity host) {
    super(host);
  }

  public void show() {
    mount(R.layout.screen_products, null, null);
    click(R.id.screen_primary, () -> productForm(null));
    for (int i = 0; i < products.length(); i++) {
      JSONObject p = products.optJSONObject(i);
      LinearLayout c = card(CARD);
      add(c, label(p.optString("name"), 18, INK, true), 0);
      caption(c, money(p.optInt("price")) + " • " + number(p.optInt("stock")) + "টি স্টকে");
      add(c, button("দাম বা স্টক বদলান", false, () -> productForm(p)), 9);
    }
  }

  void productForm(JSONObject p) {
    String[] old =
        p == null
            ? new String[] {"", "", ""}
            : new String[] {p.optString("name"), "" + p.optInt("price"), "" + p.optInt("stock")};
    fields(
        "পণ্য",
        new String[] {"পণ্যের নাম", "দাম (টাকা)", "স্টক"},
        old,
        new boolean[] {false, true, true},
        a -> {
          int price = amount(a[1], 100000000), stock = amount(a[2], 100000);
          if (price < 0 || stock < 0) {
            toast("দাম বা স্টক সঠিক নয়");
            return false;
          }
          for (int i = 0; i < products.length(); i++) {
            JSONObject q = products.optJSONObject(i);
            if (q != p && a[0].equalsIgnoreCase(q.optString("name"))) {
              toast("এই নামে পণ্য আছে");
              return false;
            }
          }
          if (p == null)
            products.put(json("id", uid(), "name", a[0], "price", price, "stock", stock));
          else {
            put(p, "name", a[0]);
            put(p, "price", price);
            put(p, "stock", stock);
          }
          flag("catalog");
          draw();
          return true;
        });
  }
}
