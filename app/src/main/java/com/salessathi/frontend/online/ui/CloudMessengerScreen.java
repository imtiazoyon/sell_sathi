package com.salessathi.frontend.online.ui;

import android.widget.LinearLayout;
import org.json.*;

/** Receive-only Messenger conversations. No outbound actions or credential access. */
final class CloudMessengerScreen extends CloudScreen {
  CloudMessengerScreen(CloudActivity host) {
    super(host);
  }

  void load(LinearLayout slot) {
    if (host.busy) return;
    final long shop = host.shop;
    host.request(
        () -> {
          JSONArray connections = host.services.messenger.status(shop);
          boolean enabled = false;
          for (int i=0; i<connections.length(); i++) {
            JSONObject c=connections.optJSONObject(i);
            if(c!=null && c.optBoolean("enabled")) enabled=true;
          }
          return new JSONObject().put("enabled",enabled).put("threads",
              enabled?host.services.messenger.threads(shop):new JSONArray());
        },
        value -> {
          if (host.shop!=shop || !slot.isAttachedToWindow()) return;
          slot.removeAllViews();
          text(slot,"Messenger Inbox (শুধু আসা মেসেজ)");
          btn(slot,"রিফ্রেশ",()->load(slot));
          btn(slot,"চ্যানেল",()->{ if(!host.busy) {slot.removeAllViews();new CloudChannelsScreen(host).show(slot);} });
          if(!value.optBoolean("enabled")) {
            text(slot,"Page এখনো Inbox-এর জন্য সক্রিয় নয়।");
            return;
          }
          JSONArray threads=value.getJSONArray("threads");
          if(threads.length()==0) text(slot,"নতুন মেসেজ নেই।");
          for(int i=0;i<threads.length();i++) {
            JSONObject thread=threads.getJSONObject(i);
            String sender=thread.getString("sender_id");
            String preview=thread.optString("message_text");
            if(preview.length()>120) preview=preview.substring(0,120);
            btn(slot,"ক্রেতা · "+sender.substring(Math.max(0,sender.length()-6))+"\n"+preview,
                ()->history(slot,shop,thread.optString("page_id"),sender));
          }
        });
  }

  void history(LinearLayout slot,long shop,String page,String sender) {
    if(host.busy || host.shop!=shop) return;
    host.request(()->host.services.messenger.history(shop,page,sender),messages->{
      if(host.shop!=shop || !slot.isAttachedToWindow()) return;
      slot.removeAllViews();
      text(slot,"Messenger কথোপকথন · শুধু আসা মেসেজ");
      btn(slot,"কথোপকথনের তালিকা",()->load(slot));
      for(int i=messages.length()-1;i>=0;i--){
        JSONObject message=messages.getJSONObject(i);
        text(slot,message.optString("sent_at"));
        text(slot,message.optString("message_text"));
      }
      if(messages.length()==0) text(slot,"মেসেজ নেই।");
    });
  }
}
