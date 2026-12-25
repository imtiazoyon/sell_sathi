package com.salessathi.frontend.ui;

import android.view.Gravity;
import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import org.json.*;

public final class InboxScreen extends Screen {
  public InboxScreen(MainActivity host) {
    super(host);
  }

  static final String[] CHANNELS = {"WhatsApp", "Messenger", "Instagram"};

  static String channelOf(JSONObject m) {
    String source = m.optString("source");
    for (String c : CHANNELS) if (source.startsWith(c)) return c;
    return "WhatsApp";
  }

  public void show() {
    mount(R.layout.screen_inbox, null, null);
    int channel = host.channel();
    LinearLayout strip = root.findViewById(R.id.channel_strip);
    for (int i = 0; i < CHANNELS.length; i++) {
      final int choice = i;
      TextView t = label(CHANNELS[i], 12, channel == i ? WHITE : INK, true);
      t.setGravity(Gravity.CENTER);
      t.setMinHeight(dp(44));
      t.setBackground(shape(channel == i ? GREEN : PALE, 11, 0));
      t.setOnClickListener(v -> host.chooseChannel(choice));
      strip.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
    }
    java.util.LinkedHashSet<String> people = new java.util.LinkedHashSet<>();
    for (int n = messages.length() - 1; n >= 0; n--) {
      JSONObject m = messages.optJSONObject(n);
      if (CHANNELS[channel].equals(channelOf(m))) people.add(m.optString("customer"));
    }
    for (String person : people) {
      LinearLayout c = card(CARD);
      LinearLayout line = row();
      TextView avatar =
          label(person.substring(0, person.offsetByCodePoints(0, 1)), 17, GREEN, true);
      avatar.setGravity(Gravity.CENTER);
      avatar.setBackground(shape(LIME, 22, 0));
      line.addView(avatar, new LinearLayout.LayoutParams(dp(43), dp(43)));
      TextView name = label(person, 17, INK, true);
      LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, 1);
      p.leftMargin = dp(13);
      line.addView(name, p);
      line.addView(label("›", 23, MUTED, true));
      add(c, line, 0);
      c.setOnClickListener(
          v -> {
            flag("chat");
            host.openChat(person);
          });
      c.setContentDescription(person + "-এর চ্যাট খুলুন");
    }
    if (people.isEmpty()) {
      LinearLayout c = card(CARD);
      caption(c, "এই চ্যানেলে এখনো কোনো নমুনা চ্যাট নেই।");
    }
    add(
        content,
        button(
            "+ নমুনা চ্যাট যোগ করুন",
            false,
            () ->
                fields(
                    "নতুন নমুনা চ্যাট",
                    new String[] {"কাস্টমারের নাম", "বার্তা"},
                    new String[] {"", ""},
                    new boolean[] {false, false},
                    a -> {
                      messages.put(
                          json(
                              "customer",
                              a[0],
                              "body",
                              a[1],
                              "source",
                              CHANNELS[channel] + " · নমুনা"));
                      save();
                      draw();
                      return true;
                    })),
        12);
  }
}
