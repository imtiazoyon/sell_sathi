package com.salessathi.frontend.online.ui;

import android.app.Activity;
import android.content.Intent;
import android.graphics.*;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.online.data.CloudServices;
import com.salessathi.frontend.online.domain.OrderRequestKey;
import com.salessathi.frontend.online.media.CloudPhoto;
import java.io.*;
import java.util.concurrent.*;
import org.json.*;

/** Native online pilot. The original offline demo and local records are unchanged. */
public final class CloudActivity extends Activity {
  final CloudServices services = new CloudServices();
  private final ExecutorService io = Executors.newSingleThreadExecutor();
  private JSONArray shops = new JSONArray();
  long shop;
  JSONObject data;
  private CloudRoute page = CloudRoute.HOME;
  boolean busy = false;
  private long photoProduct, photoShop;
  private volatile int photoGeneration;
  private final OrderRequestKey orderRequests = new OrderRequestKey();

  String orderKey(String customer, long product, int qty) {
    return orderRequests.forOrder(shop, customer, product, qty);
  }

  void clearOrderKey() {
    orderRequests.clear();
  }

  interface Result<T> {
    void accept(T value) throws Exception;
  }

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    showLogin();
  }

  void showLogin() {
    photoGeneration++;
    shop = 0;
    data = null;
    new CloudLoginScreen(this).show();
  }

  void showShop() {
    new CloudShopScreen(this).show();
  }

  void notice(String s) {
    TextView v = findViewById(R.id.cloud_notice);
    if (v != null) v.setText(s);
    else Toast.makeText(this, s, Toast.LENGTH_LONG).show();
  }

  <T> void request(Callable<T> work, Result<T> done) {
    if (busy) return;
    busy = true;
    notice("অপেক্ষা করুন…");
    io.execute(
        () -> {
          try {
            T result = work.call();
            runOnUiThread(
                () -> {
                  if (isFinishing() || isDestroyed()) return;
                  busy = false;
                  notice("");
                  try {
                    done.accept(result);
                  } catch (Exception e) {
                    notice("ডেটা দেখাতে সমস্যা হয়েছে।");
                  }
                });
          } catch (Exception e) {
            runOnUiThread(
                () -> {
                  if (isFinishing() || isDestroyed()) return;
                  busy = false;
                  notice(
                      e instanceof java.io.IOException && e.getMessage() != null
                          ? e.getMessage()
                          : "সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
                });
          }
        });
  }

  void loadShops() {
    request(
        services.shops::shops,
        list -> {
          shops = list;
          if (list.length() == 0) {
            showShop();
            return;
          }
          shop = list.getJSONObject(0).getLong("id");
          refresh();
        });
  }

  void refresh() {
    request(
        () -> services.shops.dashboard(shop),
        value -> {
          data = value;
          render();
        });
  }

  interface Mutation {
    void run() throws Exception;
  }

  void mutate(Mutation m) {
    request(
        () -> {
          m.run();
          return services.shops.dashboard(shop);
        },
        value -> {
          data = value;
          render();
          notice("আপডেট হয়েছে।");
        });
  }

  void render() {
    if (data == null) return;
    photoGeneration++;
    setContentView(R.layout.activity_cloud_workspace);
    TextView title = findViewById(R.id.cloud_shop_name);
    String name = "";
    for (int i = 0; i < shops.length(); i++) {
      JSONObject s = shops.optJSONObject(i);
      if (s != null && s.optLong("id") == shop) name = s.optString("name");
    }
    title.setText(name);
    for (CloudRoute route : CloudRoute.values()) {
      View v = findViewById(route.navigationId);
      v.setSelected(page == route);
      v.setOnClickListener(
          x -> {
            if (!busy) {
              page = route;
              render();
            }
          });
    }
    findViewById(R.id.cloud_refresh).setOnClickListener(v -> refresh());
    findViewById(R.id.cloud_logout)
        .setOnClickListener(
            v ->
                request(
                    () -> {
                      try {
                        services.auth.logout();
                      } catch (Exception ignored) {
                      }
                      clearOrderKey();
                      return true;
                    },
                    ok -> showLogin()));
    LinearLayout slot = findViewById(R.id.cloud_slot);
    switch (page) {
      case AGENT:
        new CloudAgentScreen(this).show(slot);
        break;
      case PRODUCTS:
        new CloudProductsScreen(this).show(slot);
        break;
      case ORDERS:
        new CloudOrdersScreen(this).show(slot);
        break;
      case CHANNELS:
        new CloudChannelsScreen(this).show(slot);
        break;
      default:
        new CloudHomeScreen(this).show(slot);
    }
  }

  void choosePhoto(long product) {
    if (busy || shop <= 0) return;
    photoShop = shop;
    photoProduct = product;
    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
    i.setType("image/*");
    i.addCategory(Intent.CATEGORY_OPENABLE);
    try {
      startActivityForResult(i, 918);
    } catch (Exception e) {
      notice("ছবির গ্যালারি খোলা যায়নি।");
    }
  }

  @Override
  protected void onActivityResult(int request, int result, Intent intent) {
    super.onActivityResult(request, result, intent);
    if (request != 918
        || result != RESULT_OK
        || intent == null
        || intent.getData() == null
        || shop != photoShop
        || photoProduct <= 0
        || data == null) return;
    long product = photoProduct, currentShop = photoShop;
    Uri uri = intent.getData();
    mutate(
        () ->
            services.photos.uploadPhoto(
                currentShop, product, CloudPhoto.compress(getContentResolver(), uri)));
  }

  void loadPhoto(String path, ImageView image) {
    if (path == null || path.isEmpty() || "null".equals(path)) return;
    int generation = photoGeneration;
    io.execute(
        () -> {
          if (generation != photoGeneration) return;
          try {
            byte[] bytes = services.photos.downloadPhoto(path);
            Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            if (bmp != null)
              runOnUiThread(
                  () -> {
                    if (generation == photoGeneration
                        && !isDestroyed()
                        && image.isAttachedToWindow()) image.setImageBitmap(bmp);
                  });
          } catch (Exception ignored) {
          }
        });
  }

  @Override
  public void onBackPressed() {
    if (data != null && page != CloudRoute.HOME) {
      page = CloudRoute.HOME;
      render();
    } else super.onBackPressed();
  }

  @Override
  protected void onDestroy() {
    photoGeneration++;
    super.onDestroy();
    services.auth.forget();
    io.shutdownNow();
  }
}
