package com.salessathi.frontend.online.ui;

import android.widget.*;
import com.salessathi.frontend.R;

final class CloudShopScreen extends CloudScreen {
  CloudShopScreen(CloudActivity h) {
    super(h);
  }

  void show() {
    host.setContentView(R.layout.screen_cloud_shop);
    EditText name = host.findViewById(R.id.cloud_shop_input);
    host.findViewById(R.id.cloud_shop_submit)
        .setOnClickListener(
            v -> {
              String n = name.getText().toString().trim();
              if (n.isEmpty() || n.length() > 160) {
                name.setError("সঠিক দোকানের নাম দিন");
                return;
              }
              host.request(() -> host.services.shops.createShop(n), ok -> host.loadShops());
            });
    host.findViewById(R.id.cloud_shop_back)
        .setOnClickListener(
            v ->
                host.request(
                    () -> {
                      try {
                        host.services.auth.logout();
                      } catch (Exception ignored) {
                      }
                      return true;
                    },
                    ok -> host.showLogin()));
  }
}
