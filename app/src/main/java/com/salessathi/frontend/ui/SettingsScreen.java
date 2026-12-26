package com.salessathi.frontend.ui;

import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import org.json.*;

public final class SettingsScreen extends Screen {
  public SettingsScreen(MainActivity host) {
    super(host);
  }

  public void show() {
    mount(R.layout.screen_settings, null, null);
    LinearLayout online = card(CARD);
    add(
        online,
        button(
            "\u0985\u09a8\u09b2\u09be\u0987\u09a8 \u09b2\u0997\u0987\u09a8"
                + " \u0995\u09b0\u09c1\u09a8",
            true,
            host::openOnline),
        8);
    LinearLayout c = card(CARD);
    add(c, label("দোকানের সেটআপ", 17, INK, true), 0);
    caption(c, store.shop.isEmpty() ? "এখনো দোকানের নাম দেওয়া হয়নি" : store.shop);
    add(c, button("দোকানের নাম সেট করুন", false, this::shopForm), 8);
    LinearLayout d = card(CARD);
    add(d, label("চ্যানেল সংযোগ", 17, INK, true), 0);
    caption(d, "Facebook Page, Messenger, Instagram ও WhatsApp");
    add(d, button("সংযোগ সেটআপ খুলুন", false, () -> go(DemoRoute.CHANNELS)), 8);
    LinearLayout e = card(PALE);
    add(e, label("ডেমো সম্পন্ন করুন", 17, INK, true), 0);
    caption(
        e,
        journey.optBoolean("finished")
            ? "এই ফোনে ডেমো সম্পন্ন হিসেবে সেভ হয়েছে।"
            : "চেকলিস্ট শেষ করে এখানেই ফল রাখুন।");
    add(e, button("চেকলিস্ট খুলুন", true, host::showChecklist), 8);
    LinearLayout f = card(CARD);
    add(f, label("সংক্ষিপ্ত রিপোর্ট", 17, INK, true), 0);
    caption(
        f,
        number(products.length())
            + "টি পণ্য · "
            + number(messages.length())
            + "টি বার্তা · "
            + number(orders.length())
            + "টি অর্ডার");
  }

  public void shopForm() {
    fields(
        "দোকানের সেটআপ",
        new String[] {"দোকানের নাম"},
        new String[] {store.shop},
        new boolean[] {false},
        a -> {
          store.shop = a[0];
          save();
          draw();
          return true;
        });
  }
}
