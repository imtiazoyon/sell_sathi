package com.salessathi.frontend.online.data;

import org.json.*;

/** Order creation and status transitions. */
public final class OrderRepository {
  private final RpcClient rpc;

  OrderRepository(RpcClient rpc) {
    this.rpc = rpc;
  }

  public void createOrder(long shop, String customer, long product, int qty, String requestKey)
      throws Exception {
    rpc.call(
        "ss_create_order",
        Json.obj(
            "p_shop",
            shop,
            "p_customer",
            customer,
            "p_items",
            new JSONArray().put(Json.obj("product_id", product, "quantity", qty)),
            "p_request_key",
            requestKey));
  }

  public void changeOrder(long shop, long order, String action) throws Exception {
    rpc.call("ss_change_order", Json.obj("p_shop", shop, "p_order", order, "p_action", action));
  }
}
