package com.salessathi.frontend.online.data;

import org.json.*;

/** Rule-based Agent metrics and settings. */
public final class AgentRepository {
  private final RpcClient rpc;

  AgentRepository(RpcClient rpc) {
    this.rpc = rpc;
  }

  public JSONObject agentSnapshot(long shop) throws Exception {
    return (JSONObject) rpc.call("ss_agent_snapshot", Json.obj("p_shop", shop));
  }

  public JSONObject agentRules(long shop, boolean enabled, int threshold) throws Exception {
    return (JSONObject)
        rpc.call(
            "ss_agent_set_rules",
            Json.obj("p_shop", shop, "p_enabled", enabled, "p_threshold", threshold));
  }

  public JSONObject agentRun(long shop) throws Exception {
    return (JSONObject) rpc.call("ss_agent_run", Json.obj("p_shop", shop));
  }
}
