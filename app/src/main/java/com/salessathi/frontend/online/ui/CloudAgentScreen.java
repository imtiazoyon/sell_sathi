package com.salessathi.frontend.online.ui;

import android.app.AlertDialog;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.online.domain.AgentInterpreter;
import org.json.*;

final class CloudAgentScreen extends CloudScreen {
  CloudAgentScreen(CloudActivity h) {
    super(h);
  }

  private LinearLayout chat;
  private TextView state;
  private EditText threshold, question;
  private Switch enabled;
  private JSONObject snapshot;

  void show(LinearLayout slot) {
    mount(R.layout.screen_cloud_agent, slot);
    chat = slot.findViewById(R.id.agent_chat);
    state = slot.findViewById(R.id.agent_state);
    threshold = slot.findViewById(R.id.agent_threshold);
    question = slot.findViewById(R.id.agent_question);
    enabled = slot.findViewById(R.id.agent_enabled);
    btn(chat, "এই মাসের বিক্রি", () -> ask("এই মাসের বিক্রি"));
    btn(chat, "কম স্টক", () -> ask("কম স্টক"));
    btn(chat, "পেন্ডিং অর্ডার", () -> ask("পেন্ডিং অর্ডার"));
    btn(chat, "রিস্টক", () -> ask("রিস্টক"));
    slot.findViewById(R.id.agent_send)
        .setOnClickListener(
            v -> {
              String q = question.getText().toString().trim();
              if (!q.isEmpty()) {
                question.setText("");
                ask(q);
              }
            });
    slot.findViewById(R.id.agent_save)
        .setVisibility(owner() ? android.view.View.VISIBLE : android.view.View.GONE);
    slot.findViewById(R.id.agent_run)
        .setVisibility(owner() ? android.view.View.VISIBLE : android.view.View.GONE);
    threshold.setEnabled(owner());
    enabled.setEnabled(owner());
    slot.findViewById(R.id.agent_save)
        .setOnClickListener(
            v -> {
              try {
                int t = Integer.parseInt(threshold.getText().toString());
                if (t < 0 || t > 1000000) throw new Exception();
                boolean on = enabled.isChecked();
                host.request(() -> host.services.agent.agentRules(host.shop, on, t), this::update);
              } catch (Exception e) {
                host.notice("সঠিক স্টকের সীমা দিন।");
              }
            });
    slot.findViewById(R.id.agent_run)
        .setOnClickListener(
            v -> host.request(() -> host.services.agent.agentRun(host.shop), this::update));
    host.request(() -> host.services.agent.agentSnapshot(host.shop), this::update);
  }

  private void update(JSONObject a) {
    snapshot = a;
    enabled.setChecked(a.optBoolean("enabled"));
    threshold.setText(String.valueOf(a.optInt("threshold", 5)));
    JSONObject m = a.optJSONObject("metrics"), last = a.optJSONObject("last_run");
    state.setText(
        (a.optBoolean("enabled") ? "প্রতি ঘণ্টায় পরীক্ষা চালু" : "স্বয়ংক্রিয় পরীক্ষা বন্ধ")
            + " • কম স্টক "
            + (m == null ? 0 : m.optJSONArray("low_stock").length())
            + " • পুরোনো পেন্ডিং "
            + (m == null ? 0 : m.optInt("old_pending"))
            + " • "
            + (last == null ? "এখনো পরীক্ষা হয়নি" : last.optString("checked_at")));
  }

  private void ask(String q) {
    if (host.busy) return;
    if (q.length() > 500) {
      host.notice("প্রশ্ন ছোট করুন।");
      return;
    }
    text(chat, "আপনি: " + q);
    host.request(
        () -> host.services.agent.agentSnapshot(host.shop),
        a -> {
          update(a);
          AgentInterpreter.Result result =
              AgentInterpreter.interpret(q, a.getJSONObject("metrics"), items("products"));
          if (result.draft == null) {
            text(chat, result.text);
            return;
          }
          confirmDraft(result.draft);
        });
  }

  private void confirmDraft(AgentInterpreter.OrderDraft draft) {
    String key = host.orderKey(draft.customer, draft.productId, draft.quantity);
    new AlertDialog.Builder(host)
        .setTitle("অর্ডারের খসড়া")
        .setMessage(draft.summary())
        .setNegativeButton("বাতিল", null)
        .setPositiveButton(
            "খসড়া নিশ্চিত করুন",
            (d, w) ->
                host.mutate(
                    () -> {
                      JSONArray current =
                          host.services.shops.dashboard(host.shop).getJSONArray("products");
                      draft.checkCurrent(current);
                      host.services.orders.createOrder(
                          host.shop, draft.customer, draft.productId, draft.quantity, key);
                      host.clearOrderKey();
                    }))
        .show();
  }
}
