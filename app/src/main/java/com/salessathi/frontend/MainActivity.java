package com.salessathi.frontend;

import android.app.Activity;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.salessathi.frontend.data.DemoStore;
import com.salessathi.frontend.ui.*;

/** Single-activity shell: routes screens and preserves navigation state. */
public final class MainActivity extends Activity {
  private DemoStore store;
  private int page, channel;
  private String contact;
  private LinearLayout slot;
  private boolean entered;
  private static final int[] TABS = {
    R.id.nav_home, R.id.nav_inbox, R.id.nav_catalog, R.id.nav_orders, R.id.nav_settings
  };

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    store = new DemoStore(this);
    entered = store.entered();
    if (state != null) {
      page = state.getInt("page");
      channel = state.getInt("channel");
      contact = state.getString("contact");
    }
    render();
  }

  @Override
  protected void onSaveInstanceState(Bundle s) {
    s.putInt("page", page);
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
    startActivity(
        new android.content.Intent(this, com.salessathi.frontend.online.ui.CloudActivity.class));
  }

  public void enterDemo(int next) {
    entered = true;
    store.enter();
    go(next);
  }

  public void go(int route) {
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
    if (contact != null) {
      closeChat();
    } else if (page == 5) {
      go(4);
    } else if (page != 0 && entered) {
      go(0);
    } else super.onBackPressed();
  }

  public void render() {
    if (!entered) {
      new LoginScreen(this).show();
      return;
    }
    setContentView(R.layout.activity_main);
    slot = findViewById(R.id.screen_slot);
    for (int k = 0; k < TABS.length; k++) {
      final int route = k;
      TextView v = findViewById(TABS[k]);
      v.setSelected(k == page || (page == 5 && k == 4));
      v.setOnClickListener(view -> go(route));
    }
    switch (page) {
      case 1:
        if (contact == null) new InboxScreen(this).show();
        else new ChatScreen(this).show();
        break;
      case 2:
        new ProductsScreen(this).show();
        break;
      case 3:
        new OrdersScreen(this).show();
        break;
      case 4:
        new SettingsScreen(this).show();
        break;
      case 5:
        new ChannelsScreen(this).show();
        break;
      default:
        new HomeScreen(this).show();
    }
  }
}
