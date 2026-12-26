package com.salessathi.frontend.online.domain;

import java.util.UUID;

/** Reuse a request key for the same pending order intent. */
public final class OrderRequestKey {
  private String fingerprint, key;

  public String forOrder(long shop, String customer, long product, int qty) {
    String candidate = shop + ":" + customer + ":" + product + ":" + qty;
    if (!candidate.equals(fingerprint)) {
      fingerprint = candidate;
      key = UUID.randomUUID().toString();
    }
    return key;
  }

  public void clear() {
    fingerprint = null;
    key = null;
  }
}
