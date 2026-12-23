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
import org.json.*;
import java.util.Locale;
import java.text.NumberFormat;

public final class LoginScreen extends Screen {
  public LoginScreen(MainActivity host){super(host);}
  public void show(){
    host.setContentView(R.layout.screen_login);
    host.findViewById(R.id.login_online).setOnClickListener(v->host.openOnline());host.findViewById(R.id.login_demo).setOnClickListener(v->host.enterDemo(0));
    host.findViewById(R.id.login_channels).setOnClickListener(v->host.enterDemo(5));
  }
}

