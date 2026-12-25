package com.salessathi.frontend.online.data;

import org.json.JSONObject;

/** Authenticated database RPC boundary: all repositories use the same session. */
final class RpcClient {
  private final CloudTransport transport;
  private final AuthSession auth;

  RpcClient(CloudTransport transport, AuthSession auth) {
    this.transport = transport;
    this.auth = auth;
  }

  Object call(String name, JSONObject args) throws Exception {
    return transport.post("/rest/v1/rpc/" + name, args, auth.token());
  }
}
