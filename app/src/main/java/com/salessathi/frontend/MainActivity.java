package com.salessathi.frontend;

import android.app.Activity;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.salessathi.frontend.controller.ControllerEntryScreen;
import com.salessathi.frontend.controller.LiveControllerActivity;
import com.salessathi.frontend.data.DemoStore;
import com.salessathi.frontend.online.ui.CloudActivity;
import com.salessathi.frontend.ui.ChannelsScreen;
import com.salessathi.frontend.ui.ChatScreen;
import com.salessathi.frontend.ui.DemoChecklistScreen;
import com.salessathi.frontend.ui.DemoRoute;
import com.salessathi.frontend.ui.HomeScreen;
import com.salessathi.frontend.ui.InboxScreen;
import com.salessathi.frontend.ui.OrdersScreen;
import com.salessathi.frontend.ui.ProductsScreen;
import com.salessathi.frontend.ui.SettingsScreen;

/** Native launcher and offline demo navigation shell; online modes use separate Activities. */
public final class MainActivity extends Activity {
  private DemoStore store;
  private DemoRoute page = DemoRoute.HOME;
  private int channel;
  private String contact;
  private LinearLayout slot;
  private boolean entered;
  private boolean demoVisible;
  // Keep each destination paired with its Android navigation view.
  private static final class Tab {
    final DemoRoute route;
    final int viewId;

    Tab(DemoRoute route, int viewId) {
      this.route = route;
      this.viewId = viewId;
    }
  }

  private static final Tab[] TABS = {
    new Tab(DemoRoute.HOME, R.id.nav_home),
    new Tab(DemoRoute.INBOX, R.id.nav_inbox),
    new Tab(DemoRoute.CATALOG, R.id.nav_catalog),
    new Tab(DemoRoute.ORDERS, R.id.nav_orders),
    new Tab(DemoRoute.SETTINGS, R.id.nav_settings)
  };

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    store = new DemoStore(this);
    entered = store.entered();
    // Never launch old demo automatically; users choose the authoritative online mode.
    demoVisible = false;
    if (state != null) {
      demoVisible = state.getBoolean("demoVisible", false);
      page = DemoRoute.fromSavedValue(state.getInt("page"));
      channel = state.getInt("channel");
      contact = state.getString("contact");
    }
    render();
  }

  @Override
  protected void onSaveInstanceState(Bundle s) {
    s.putBoolean("demoVisible", demoVisible);
    s.putInt("page", page.savedValue());
    s.putInt("channel", channel);
    s.putString("contact", contact);
    super.onSaveInstanceState(s);
  }

  public DemoStore store() {
    return store;
  }

  public LinearLayout slot() {
    return slot;
  }

  public int channel() {
    return channel;
  }

  public String contact() {
    return contact;
  }

  public void openOnline() {
    startActivity(new android.content.Intent(this, LiveControllerActivity.class));
  }

  public void openLegacyOnline() {
    startActivity(new android.content.Intent(this, CloudActivity.class));
  }

  public void enterDemo(DemoRoute next) {
    entered = true;
    demoVisible = true;
    store.enter();
    go(next);
  }

  public void go(DemoRoute route) {
    page = route;
    contact = null;
    render();
  }

  public void chooseChannel(int n) {
    channel = n;
    contact = null;
    render();
  }

  public void openChat(String person) {
    contact = person;
    render();
  }

  public void closeChat() {
    contact = null;
    render();
  }

  public void newOrder(String customer) {
    new OrdersScreen(this).newOrder(customer);
  }

  public void showChecklist() {
    new DemoChecklistScreen(this).show();
  }

  public void editShop() {
    new SettingsScreen(this).shopForm();
  }

  @Override
  public void onBackPressed() {
    if (!demoVisible) {
      super.onBackPressed();
      return;
    }
    if (contact != null) {
      closeChat();
    } else if (page == DemoRoute.CHANNELS) {
      go(DemoRoute.SETTINGS);
    } else if (page != DemoRoute.HOME && entered) {
      go(DemoRoute.HOME);
    } else {
      demoVisible = false;
      render();
    }
  }

  public void render() {
    if (!demoVisible) {
      new ControllerEntryScreen(this).show();
      return;
    }
    setContentView(R.layout.activity_main);
    slot = findViewById(R.id.screen_slot);
    for (Tab tab : TABS) {
      TextView v = findViewById(tab.viewId);
      v.setSelected(tab.route == page.selectedTab());
      v.setOnClickListener(view -> go(tab.route));
    }
    switch (page) {
      case INBOX:
        if (contact == null) new InboxScreen(this).show();
        else new ChatScreen(this).show();
        break;
      case CATALOG:
        new ProductsScreen(this).show();
        break;
      case ORDERS:
        new OrdersScreen(this).show();
        break;
      case SETTINGS:
        new SettingsScreen(this).show();
        break;
      case CHANNELS:
        new ChannelsScreen(this).show();
        break;
      default:
        new HomeScreen(this).show();
    }
  }
}
