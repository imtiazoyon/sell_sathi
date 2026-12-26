package com.salessathi.frontend.controller;

import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import com.salessathi.frontend.ui.DemoRoute;

/** Native launcher for the current shared Controller and explicitly separate legacy modes. */
public final class ControllerEntryScreen {
  private final MainActivity host;

  public ControllerEntryScreen(MainActivity host) {
    this.host = host;
  }

  public void show() {
    host.setContentView(R.layout.screen_controller_entry);
    host.findViewById(R.id.controller_entry_live).setOnClickListener(v -> host.openOnline());
    host.findViewById(R.id.controller_entry_legacy)
        .setOnClickListener(v -> host.openLegacyOnline());
    host.findViewById(R.id.controller_entry_demo)
        .setOnClickListener(v -> host.enterDemo(DemoRoute.HOME));
  }
}
