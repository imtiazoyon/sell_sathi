package com.salessathi.frontend.online.ui;

import android.widget.LinearLayout;
import com.salessathi.frontend.R;

/** Disconnected channel setup preview. No external messages or account connections. */
final class CloudChannelsScreen extends CloudScreen {
  CloudChannelsScreen(CloudActivity host) {
    super(host);
  }

  void show(LinearLayout slot) {
    mount(R.layout.screen_cloud_channels, slot);
  }
}
