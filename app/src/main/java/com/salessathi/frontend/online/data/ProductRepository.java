package com.salessathi.frontend.online.data;

import org.json.*;

/** Product records and inventory. */
public final class ProductRepository {
  private final RpcClient rpc;

  ProductRepository(RpcClient rpc) {
    this.rpc = rpc;
  }

  public void saveProduct(long shop, Long product, String name, int price, int stock)
      throws Exception {
    rpc.call(
        "ss_save_product",
        Json.obj(
            "p_shop",
            shop,
            "p_product",
            product,
            "p_name",
            name,
            "p_price_paisa",
            price,
            "p_stock",
            stock));
  }
}
