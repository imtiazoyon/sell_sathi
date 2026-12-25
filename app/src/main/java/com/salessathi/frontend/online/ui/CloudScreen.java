package com.salessathi.frontend.online.ui;

import android.app.AlertDialog;
import android.graphics.Color;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import com.salessathi.frontend.online.domain.BanglaMoney;
import org.json.*;

abstract class CloudScreen {
  final CloudActivity host;

  CloudScreen(CloudActivity h) {
    host = h;
  }

  int dp(int n) {
    return (int) (host.getResources().getDisplayMetrics().density * n + .5f);
  }

  View mount(int layout, LinearLayout slot) {
    return host.getLayoutInflater().inflate(layout, slot, true);
  }

  TextView label(String s) {
    TextView v = new TextView(host);
    v.setText(s);
    v.setTextSize(16);
    v.setTextColor(Color.rgb(28, 58, 45));
    v.setPadding(0, dp(7), 0, dp(7));
    return v;
  }

  void text(LinearLayout l, String s) {
    l.addView(label(s));
  }

  void productRow(LinearLayout list, JSONObject p) {
    LinearLayout row = new LinearLayout(host);
    row.setGravity(Gravity.CENTER_VERTICAL);
    ImageView image = new ImageView(host);
    image.setScaleType(ImageView.ScaleType.CENTER_CROP);
    image.setImageResource(android.R.drawable.ic_menu_gallery);
    image.setContentDescription("পণ্যের ছবি");
    LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(dp(56), dp(56));
    size.setMarginEnd(dp(10));
    row.addView(image, size);
    TextView name =
        label(
            p.optString("name")
                + " • "
                + money(p.optLong("price_paisa"))
                + " • স্টক "
                + p.optInt("stock"));
    row.addView(name, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
    list.addView(row);
    host.loadPhoto(p.optString("photo_path", ""), image);
  }

  void btn(LinearLayout l, String title, Runnable run) {
    Button b = new Button(host);
    b.setText(title);
    b.setAllCaps(false);
    b.setOnClickListener(v -> run.run());
    l.addView(b);
  }

  JSONArray items(String key) {
    JSONArray a = host.data.optJSONArray(key);
    return a == null ? new JSONArray() : a;
  }

  String money(long p) {
    return BanglaMoney.format(p);
  }

  boolean owner() {
    return "owner".equals(host.data.optString("role"));
  }

  interface Form {
    void accept(String[] v) throws Exception;
  }

  void form(String title, String[] labels, String[] vals, int[] types, Form done) {
    LinearLayout body = new LinearLayout(host);
    body.setOrientation(1);
    body.setPadding(dp(18), dp(12), dp(18), dp(12));
    EditText[] inputs = new EditText[labels.length];
    for (int i = 0; i < labels.length; i++) {
      text(body, labels[i]);
      EditText field = new EditText(host);
      field.setSingleLine();
      field.setInputType(types[i]);
      field.setText(vals[i]);
      body.addView(field);
      inputs[i] = field;
    }
    AlertDialog d =
        new AlertDialog.Builder(host)
            .setTitle(title)
            .setView(body)
            .setPositiveButton("সেভ", null)
            .setNegativeButton("বাতিল", null)
            .create();
    d.show();
    d.getButton(AlertDialog.BUTTON_POSITIVE)
        .setOnClickListener(
            v -> {
              if (host.busy) return;
              String[] values = new String[inputs.length];
              for (int i = 0; i < inputs.length; i++) {
                values[i] = inputs[i].getText().toString().trim();
                if (values[i].isEmpty()) {
                  inputs[i].setError("এই তথ্যটি দিন");
                  return;
                }
              }
              try {
                done.accept(values);
                d.dismiss();
              } catch (Exception e) {
                host.notice("সঠিক তথ্য দিন।");
              }
            });
  }

  static final int TEXT = InputType.TYPE_CLASS_TEXT,
      NUMBER = InputType.TYPE_CLASS_NUMBER,
      DECIMAL = InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL;
}
