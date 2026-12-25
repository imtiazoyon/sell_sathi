package com.salessathi.frontend.online.data;

import org.json.*;

/** Shop selection, creation and dashboard. */
public final class ShopRepository {
  private final RpcClient rpc;

  ShopRepository(RpcClient rpc) {
    this.rpc = rpc;
  }

  public JSONArray shops() throws Exception {
    return (JSONArray) rpc.call("ss_shops", Json.obj());
  }

  public long createShop(String name) throws Exception {
    return ((Number) rpc.call("ss_create_shop", Json.obj("p_name", name))).longValue();
  }

  public JSONObject dashboard(long shop) throws Exception {
    return (JSONObject) rpc.call("ss_dashboard", Json.obj("p_shop", shop));
  }
}
