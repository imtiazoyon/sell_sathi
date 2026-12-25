package com.salessathi.frontend.online.data;

import org.json.JSONArray;

/** Read-only inbox API, scoped to the signed-in shop. No Meta token on the phone. */
public final class MessengerRepository {
  private final RpcClient rpc;

  MessengerRepository(RpcClient rpc) {
    this.rpc = rpc;
  }

  public JSONArray status(long shop) throws Exception {
    return (JSONArray) rpc.call("ss_messenger_status", Json.obj("p_shop", shop));
  }

  public JSONArray threads(long shop) throws Exception {
    return (JSONArray) rpc.call("ss_messenger_threads", Json.obj("p_shop", shop));
  }

  public JSONArray history(long shop, String page, String sender) throws Exception {
    return (JSONArray)
        rpc.call("ss_messenger_history",
            Json.obj("p_shop", shop, "p_page", page, "p_sender", sender));
  }
}
