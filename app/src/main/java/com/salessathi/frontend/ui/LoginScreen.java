package com.salessathi.frontend.ui;

import android.widget.*;
import com.salessathi.frontend.MainActivity;
import com.salessathi.frontend.R;
import org.json.*;

public final class LoginScreen extends Screen {
  public LoginScreen(MainActivity host) {
    super(host);
  }

  public void show() {
    host.setContentView(R.layout.screen_login);
    host.findViewById(R.id.login_online).setOnClickListener(v -> host.openOnline());
    host.findViewById(R.id.login_demo).setOnClickListener(v -> host.enterDemo(DemoRoute.HOME));
    host.findViewById(R.id.login_channels).setOnClickListener(v -> host.enterDemo(DemoRoute.CHANNELS));
  }
}
