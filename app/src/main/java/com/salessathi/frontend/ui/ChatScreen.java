package com.salessathi.frontend.ui;

import android.view.Gravity;
import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import org.json.*;

public final class ChatScreen extends Screen {
  public ChatScreen(MainActivity host) {
    super(host);
  }

  public void show() {
    String name = host.contact(), source = InboxScreen.CHANNELS[host.channel()];
    mount(R.layout.screen_chat, name, source + " · নমুনা কথোপকথন");
    text(R.id.screen_primary, "‹ " + source + " ইনবক্সে ফিরুন");
    click(R.id.screen_primary, host::closeChat);
    LinearLayout bubbles = card(PALE);
    add(bubbles, label("শুধু ডেমো। কোনো আসল মেসেজ পাঠানো হয় না।", 12, MUTED, false), 0);
    for (int i = 0; i < messages.length(); i++) {
      JSONObject m = messages.optJSONObject(i);
      if (!name.equals(m.optString("customer")) || !source.equals(InboxScreen.channelOf(m)))
        continue;
      boolean out = m.optBoolean("out");
      TextView t = label(m.optString("body"), 15, INK, false);
      t.setPadding(dp(11), dp(8), dp(11), dp(8));
      t.setMaxWidth(dp(270));
      t.setBackground(shape(out ? LIME : CARD, 13, 0));
      LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
      p.gravity = out ? Gravity.END : Gravity.START;
      p.topMargin = dp(9);
      bubbles.addView(t, p);
    }
    add(
        content,
        button(
            "ডেমো উত্তর লিখুন",
            true,
            () ->
                fields(
                    "স্থানীয় ডেমো উত্তর",
                    new String[] {"বার্তা"},
                    new String[] {""},
                    new boolean[] {false},
                    a -> {
                      messages.put(
                          json(
                              "customer",
                              name,
                              "body",
                              a[0],
                              "source",
                              source + " · নমুনা",
                              "out",
                              true));
                      save();
                      draw();
                      return true;
                    })),
        10);
    add(content, button("এই চ্যাট থেকে অর্ডার যোগ করুন", false, () -> host.newOrder(name)), 8);
  }
}
