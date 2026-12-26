package com.salessathi.frontend.ui;

/** Destinations in the separate offline demo; saved values are stable across versions. */
public enum DemoRoute {
  HOME(0),
  INBOX(1),
  CATALOG(2),
  ORDERS(3),
  SETTINGS(4),
  CHANNELS(5);

  private final int savedValue;

  DemoRoute(int savedValue) {
    this.savedValue = savedValue;
  }

  public int savedValue() {
    return savedValue;
  }

  /** Keep the original integer Bundle format; unknown routes fall back to the home screen. */
  public static DemoRoute fromSavedValue(int savedValue) {
    for (DemoRoute route : values()) {
      if (route.savedValue == savedValue) return route;
    }
    return HOME;
  }

  /** The channel setup is a child of Settings, not a separate tab. */
  public DemoRoute selectedTab() {
    return this == CHANNELS ? SETTINGS : this;
  }
}
