package com.salessathi.frontend.online.ui;

import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.online.domain.OnlineInputs;
import java.math.BigDecimal;
import org.json.*;

final class CloudProductsScreen extends CloudScreen {
  CloudProductsScreen(CloudActivity h) {
    super(h);
  }

  void show(LinearLayout slot) {
    mount(R.layout.screen_cloud_products, slot);
    LinearLayout list = slot.findViewById(R.id.cloud_product_list);
    if (owner()) btn(list, "নতুন পণ্য যোগ করুন", () -> edit(null));
    JSONArray a = items("products");
    for (int i = 0; i < a.length(); i++) {
      JSONObject p = a.optJSONObject(i);
      if (p == null) continue;
      productRow(list, p);
      if (owner()) {
        btn(list, "সম্পাদনা করুন", () -> edit(p));
        btn(
            list,
            p.isNull("photo_path") || p.optString("photo_path").isEmpty()
                ? "ছবি যোগ করুন"
                : "ছবি পরিবর্তন করুন",
            () -> host.choosePhoto(p.optLong("id")));
      }
    }
  }

  void edit(JSONObject p) {
    form(
        p == null ? "নতুন পণ্য" : "পণ্য সম্পাদনা",
        new String[] {"নাম", "দাম (৳)", "স্টক"},
        new String[] {
          p == null ? "" : p.optString("name"),
          p == null ? "" : BigDecimal.valueOf(p.optLong("price_paisa"), 2).toPlainString(),
          p == null ? "" : String.valueOf(p.optInt("stock"))
        },
        new int[] {TEXT, DECIMAL, NUMBER},
        values -> {
          OnlineInputs.ProductValues input = OnlineInputs.product(values[0], values[1], values[2]);
          Long id = p == null ? null : p.getLong("id");
          host.mutate(
              () ->
                  host.services.products.saveProduct(
                      host.shop, id, values[0], input.pricePaisa, input.stock));
        });
  }
}
