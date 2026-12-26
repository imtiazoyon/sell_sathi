package com.salessathi.frontend.ui;

import android.app.AlertDialog;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import com.salessathi.frontend.data.DemoStore;
import java.text.NumberFormat;
import java.util.Locale;
import org.json.*;

/**
 * Shared layout inflation, form and widget helpers. Screen state stays in DemoStore or the
 * Activity.
 */
abstract class Screen {
  static final int INK = 0xff172f26,
      GREEN = 0xff266748,
      PAPER = 0xfff5f7ee,
      CARD = 0xfffcfdf8,
      MUTED = 0xff52675c,
      LIME = 0xffe7f7a5,
      PALE = 0xffe9efe2,
      BORDER = 0xffd9e4d6,
      WHITE = 0xffffffff;
  final MainActivity host;
  final DemoStore store;
  final JSONArray products, messages, orders;
  final JSONObject journey;
  LinearLayout content;
  View root;
  private final NumberFormat nf = NumberFormat.getIntegerInstance(Locale.forLanguageTag("bn-BD"));

  Screen(MainActivity host) {
    this.host = host;
    store = host.store();
    products = store.products;
    messages = store.messages;
    orders = store.orders;
    journey = store.journey;
  }

  void mount(int layout, String title, String subtitle) {
    root = host.getLayoutInflater().inflate(layout, host.slot(), false);
    host.slot().addView(root);
    content = root.findViewById(R.id.screen_content);
    if (title != null) ((TextView) root.findViewById(R.id.screen_title)).setText(title);
    if (subtitle != null) ((TextView) root.findViewById(R.id.screen_subtitle)).setText(subtitle);
  }

  void text(int id, String value) {
    ((TextView) root.findViewById(id)).setText(value);
  }

  void click(int id, Runnable fn) {
    root.findViewById(id).setOnClickListener(v -> fn.run());
  }

  void go(DemoRoute route) {
    host.go(route);
  }

  void draw() {
    host.render();
  }

  void save() {
    store.save();
  }

  void flag(String k) {
    store.flag(k);
  }

  JSONObject json(Object... pairs) {
    return DemoStore.json(pairs);
  }

  void put(JSONObject obj, String key, Object value) {
    DemoStore.put(obj, key, value);
  }

  String uid() {
    return DemoStore.uid();
  }

  int score() {
    return store.score();
  }

  interface Input {
    boolean submit(String[] v);
  }

  int dp(int n) {
    return (int) (n * host.getResources().getDisplayMetrics().density + .5f);
  }

  String number(long i) {
    return nf.format(i);
  }

  String money(long i) {
    return "৳" + number(i);
  }

  LinearLayout stack() {
    LinearLayout l = new LinearLayout(host);
    l.setOrientation(LinearLayout.VERTICAL);
    return l;
  }

  LinearLayout row() {
    LinearLayout l = new LinearLayout(host);
    l.setGravity(Gravity.CENTER_VERTICAL);
    return l;
  }

  GradientDrawable shape(int c, int r, int border) {
    GradientDrawable d = new GradientDrawable();
    d.setColor(c);
    d.setCornerRadius(dp(r));
    if (border != 0) d.setStroke(dp(1), border);
    return d;
  }

  TextView label(String s, int n, int c, boolean strong) {
    TextView t = new TextView(host);
    t.setText(s);
    t.setTextColor(c);
    t.setTextSize(n);
    if (strong) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
    t.setLineSpacing(dp(2), 1f);
    return t;
  }

  void add(LinearLayout l, View v, int top) {
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
    p.topMargin = dp(top);
    l.addView(v, p);
  }

  void caption(LinearLayout l, String s) {
    add(l, label(s, 14, MUTED, false), 5);
  }

  LinearLayout card(int tone) {
    LinearLayout c = stack();
    c.setPadding(dp(15), dp(14), dp(15), dp(15));
    c.setBackground(shape(tone, 20, tone == CARD ? BORDER : 0));
    add(content, c, 12);
    return c;
  }

  TextView button(String s, boolean primary, Runnable a) {
    TextView t = label(s, 14, primary ? WHITE : INK, true);
    t.setGravity(Gravity.CENTER);
    t.setMinHeight(dp(48));
    t.setPadding(dp(8), dp(8), dp(8), dp(8));
    t.setBackground(shape(primary ? GREEN : PALE, 12, 0));
    t.setOnClickListener(v -> a.run());
    return t;
  }

  void pair(LinearLayout a, TextView... buttons) {
    LinearLayout r = row();
    for (int i = 0; i < buttons.length; i++) {
      LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -2, 1);
      p.rightMargin = i + 1 == buttons.length ? 0 : dp(8);
      r.addView(buttons[i], p);
    }
    add(a, r, 10);
  }

  void fields(String title, String[] labels, String[] values, boolean[] numeric, Input commit) {
    LinearLayout f = stack();
    f.setPadding(dp(22), dp(7), dp(22), dp(13));
    EditText[] e = new EditText[labels.length];
    for (int i = 0; i < e.length; i++) {
      add(f, label(labels[i], 13, MUTED, true), 8);
      e[i] = new EditText(host);
      e[i].setText(values[i]);
      e[i].setTextSize(16);
      e[i].setInputType(
          numeric[i]
              ? InputType.TYPE_CLASS_NUMBER
              : InputType.TYPE_CLASS_TEXT
                  | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
                  | (labels[i].equals("বার্তা") ? InputType.TYPE_TEXT_FLAG_MULTI_LINE : 0));
      e[i].setMaxLines(labels[i].equals("বার্তা") ? 4 : 1);
      e[i].setMinHeight(dp(46));
      add(f, e[i], 0);
    }
    ScrollView sv = new ScrollView(host);
    sv.addView(f);
    AlertDialog d =
        new AlertDialog.Builder(host)
            .setTitle(title)
            .setView(sv)
            .setNegativeButton("ফিরুন", null)
            .setPositiveButton("সেভ", null)
            .create();
    d.show();
    d.getButton(-1)
        .setOnClickListener(
            v -> {
              String[] a = new String[e.length];
              for (int i = 0; i < a.length; i++) {
                a[i] = e[i].getText().toString().trim();
                if (a[i].isEmpty() || a[i].length() > (labels[i].equals("বার্তা") ? 4000 : 120)) {
                  e[i].setError("সঠিক তথ্য দিন");
                  return;
                }
              }
              if (commit.submit(a)) d.dismiss();
            });
  }

  int amount(String s, int max) {
    try {
      long n = Long.parseLong(s);
      return n >= 0 && n <= max ? (int) n : -1;
    } catch (NumberFormatException e) {
      return -1;
    }
  }

  void toast(String s) {
    Toast.makeText(host, s, Toast.LENGTH_SHORT).show();
  }
}
