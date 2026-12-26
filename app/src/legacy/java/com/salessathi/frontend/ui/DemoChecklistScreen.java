package com.salessathi.frontend.ui;

import android.app.AlertDialog;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import org.json.*;

public final class DemoChecklistScreen extends Screen {
  public DemoChecklistScreen(MainActivity host) {
    super(host);
  }

  public void show() {
    boolean[] done = {
      !store.shop.isEmpty(),
      journey.optBoolean("catalog"),
      journey.optBoolean("chat"),
      journey.optBoolean("order")
    };
    String[] steps = {
      "দোকানের নাম দিন",
      "পণ্য যোগ বা স্টক বদলান",
      "একটি নমুনা চ্যাট খুলুন",
      "ডেমো অর্ডার নিশ্চিত করুন"
    };
    int next = -1;
    StringBuilder desc = new StringBuilder();
    for (int i = 0; i < 4; i++) {
      desc.append(done[i] ? "✓  " : "○  ").append(steps[i]).append("\n");
      if (!done[i] && next < 0) next = i;
    }
    final int target = next;
    View checklist = host.getLayoutInflater().inflate(R.layout.dialog_demo_checklist, null, false);
    ((TextView) checklist.findViewById(R.id.checklist_steps)).setText(desc.toString());
    AlertDialog.Builder b =
        new AlertDialog.Builder(host)
            .setTitle("ডেমো চেকলিস্ট · " + number(score()) + "/৪")
            .setView(checklist)
            .setNegativeButton("বন্ধ", null);
    if (next < 0)
      b.setPositiveButton(
          "ডেমো সম্পন্ন করুন",
          (d, w) -> {
            flag("finished");
            toast("ডেমো সম্পন্ন হিসেবে সেভ হয়েছে");
            draw();
          });
    else
      b.setPositiveButton(
          "পরের ধাপে যান",
          (d, w) -> {
            if (target == 0) host.editShop();
            else if (target == 1) go(DemoRoute.CATALOG);
            else if (target == 2) go(DemoRoute.INBOX);
            else go(DemoRoute.ORDERS);
          });
    b.show();
  }
}
