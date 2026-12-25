package com.salessathi.frontend.online.ui;

import com.salessathi.frontend.R;

/** Each online navigation destination has one explicit resource ID. */
enum CloudRoute {
  HOME(R.id.cloud_home),
  AGENT(R.id.cloud_agent),
  PRODUCTS(R.id.cloud_products),
  ORDERS(R.id.cloud_orders),
  CHANNELS(R.id.cloud_channels);

  final int navigationId;

  CloudRoute(int navigationId) {
    this.navigationId = navigationId;
  }
}
