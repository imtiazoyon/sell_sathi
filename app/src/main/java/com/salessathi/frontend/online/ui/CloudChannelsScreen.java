package com.salessathi.frontend.online.ui;

import android.widget.LinearLayout;
import com.salessathi.frontend.R;

/** Official channels; Messenger pilot is read-only, remaining channels disconnected. */
final class CloudChannelsScreen extends CloudScreen {
  CloudChannelsScreen(CloudActivity host) {
    super(host);
  }

  void show(LinearLayout slot) {
    mount(R.layout.screen_cloud_channels, slot);
    btn(slot, "Messenger Inbox খুলুন", () -> new CloudMessengerScreen(host).load(slot));
  }
}
