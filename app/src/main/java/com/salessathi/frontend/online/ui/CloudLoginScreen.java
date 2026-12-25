package com.salessathi.frontend.online.ui;

import android.text.InputType;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;

final class CloudLoginScreen extends CloudScreen {
  boolean register;

  CloudLoginScreen(CloudActivity h) {
    super(h);
  }

  void show() {
    host.setContentView(R.layout.screen_cloud_login);
    EditText email = host.findViewById(R.id.cloud_email),
        pass = host.findViewById(R.id.cloud_password),
        confirm = host.findViewById(R.id.cloud_confirm);
    TextView toggle = host.findViewById(R.id.cloud_auth_toggle),
        submit = host.findViewById(R.id.cloud_auth_submit),
        forgot = host.findViewById(R.id.cloud_forgot),
        hint = host.findViewById(R.id.cloud_password_hint);
    toggle.setOnClickListener(
        v -> {
          if (host.busy) return;
          register = !register;
          confirm.setVisibility(register ? View.VISIBLE : View.GONE);
          forgot.setVisibility(register ? View.GONE : View.VISIBLE);
          toggle.setText(register ? "আগেই অ্যাকাউন্ট আছে? লগইন" : "নতুন অ্যাকাউন্ট খুলুন");
          submit.setText(register ? "ভেরিফিকেশন ইমেইল পাঠান" : "লগইন করুন");
          pass.setHint(register ? "নিজের নতুন পাসওয়ার্ড" : "সেলসাথীর পাসওয়ার্ড");
          hint.setText(register ? "কমপক্ষে ৮ অক্ষর। Gmail-এর পাসওয়ার্ড নয়।" : "");
          pass.setText("");
          confirm.setText("");
          host.notice("");
        });
    submit.setOnClickListener(
        v -> {
          if (host.busy) return;
          String e = email.getText().toString().trim(), p = pass.getText().toString();
          if (!android.util.Patterns.EMAIL_ADDRESS.matcher(e).matches()) {
            email.setError("সঠিক ইমেইল দিন");
            return;
          }
          if (p.length() < 8) {
            pass.setError("কমপক্ষে ৮ অক্ষর দিন");
            return;
          }
          if (register && !p.equals(confirm.getText().toString())) {
            confirm.setError("পাসওয়ার্ড দুটি মিলতে হবে");
            return;
          }
          pass.setText("");
          confirm.setText("");
          if (register) {
            host.request(
                () -> {
                  host.services.auth.register(e, p);
                  return true;
                },
                ok ->
                    host.notice(
                        "ইমেইল থাকলে ভেরিফিকেশন লিংক যাবে। ব্রাউজারে যাচাই করে অ্যাপে ফিরে লগইন"
                            + " করুন।"));
          } else
            host.request(
                () -> {
                  host.services.auth.login(e, p);
                  return true;
                },
                ok -> host.loadShops());
        });
    forgot.setOnClickListener(
        v ->
            form(
                "পাসওয়ার্ড ভুলে গেছেন?",
                new String[] {"ইমেইল"},
                new String[] {email.getText().toString()},
                new int[] {InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS},
                a ->
                    host.request(
                        () -> {
                          host.services.auth.recover(a[0]);
                          return true;
                        },
                        ok ->
                            host.notice(
                                "অ্যাকাউন্ট থাকলে রিসেট লিংক পাঠানো হবে। ইমেইল খুলে পাসওয়ার্ড"
                                    + " বদলান।"))));
  }
}
