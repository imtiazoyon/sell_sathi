package com.salessathi.frontend.ui;

/** Locks the offline navigation's saved Bundle values and tab selection contract. */
public final class DemoRouteTest {
  private static void check(boolean result, String message) {
    if (!result) throw new AssertionError(message);
  }

  public static void main(String[] args) {
    DemoRoute[] routes = {
      DemoRoute.HOME, DemoRoute.INBOX, DemoRoute.CATALOG,
      DemoRoute.ORDERS, DemoRoute.SETTINGS, DemoRoute.CHANNELS
    };
    for (int i = 0; i < routes.length; i++) {
      DemoRoute route = routes[i];
      check(route.savedValue() == i, "Saved route value changed: " + route);
      check(DemoRoute.fromSavedValue(i) == route, "Restore failed: " + route);
      check(route.selectedTab() == (i == 5 ? DemoRoute.SETTINGS : route),
          "Selected tab changed: " + route);
    }
    check(DemoRoute.fromSavedValue(-1) == DemoRoute.HOME, "Invalid route");
    check(DemoRoute.fromSavedValue(6) == DemoRoute.HOME, "Unknown route");
    System.out.println("PASS: Offline demo route values, restoration and selected tab.");
  }
}
