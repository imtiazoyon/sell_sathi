package com.salessathi.frontend.ui;

import android.app.AlertDialog;
import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import org.json.*;

public final class ChannelsScreen extends Screen {
  public ChannelsScreen(MainActivity host) {
    super(host);
  }

  public void show() {
    mount(R.layout.screen_channels, null, null);
    click(R.id.screen_primary, () -> go(DemoRoute.SETTINGS));
    String[] n = {"Facebook Page", "Messenger", "Instagram", "WhatsApp"};
    String[] steps = {
      "স্টোরের Facebook Page বাছুন। Page পরিচালনার অধিকার লাগবে।",
      "Meta-এর অনুমোদন পেলে Page-এর Messenger মেসেজ ইনবক্সে আসবে।",
      "Instagram-এর উপযুক্ত ব্যবসায়িক বা প্রফেশনাল অ্যাকাউন্ট যোগ করতে হবে।",
      "WhatsApp Business অ্যাকাউন্ট ও অনুমোদিত নম্বর সেটআপ করতে হবে।"
    };
    for (int x = 0; x < n.length; x++) {
      final int index = x;
      LinearLayout c = card(CARD);
      add(c, label(n[x], 18, INK, true), 0);
      caption(c, "কানেক্টেড নয় • " + steps[x]);
      add(
          c,
          button(
              "সেটআপের ধাপ দেখুন",
              false,
              () ->
                  new AlertDialog.Builder(host)
                      .setTitle(n[index])
                      .setMessage(
                          steps[index]
                              + "\n\n"
                              + "লাইভ সেটআপের জন্য সার্ভার ও অনুমোদিত Meta কানেকশন লাগবে। এই"
                              + " প্রিভিউ কোনো পাসওয়ার্ড বা টোকেন চায় না।")
                      .setPositiveButton("ঠিক আছে", null)
                      .show()),
          7);
    }
  }
}
