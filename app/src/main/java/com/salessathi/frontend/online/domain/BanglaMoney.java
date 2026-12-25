package com.salessathi.frontend.online.domain;

import java.text.NumberFormat;
import java.util.Locale;

/** All monetary inputs are integer paisa; UI formatting is centralized. */
public final class BanglaMoney {
  private BanglaMoney() {}

  public static String format(long paisa) {
    return "৳"
        + NumberFormat.getNumberInstance(Locale.forLanguageTag("bn-BD")).format(paisa / 100.0);
  }
}
