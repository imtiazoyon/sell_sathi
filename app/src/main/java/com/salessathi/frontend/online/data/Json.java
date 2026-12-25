package com.salessathi.frontend.online.data;

import org.json.*;

/** Shared JSON request builder. */
final class Json {
  private Json() {}

  public static JSONObject obj(Object... kv) throws JSONException {
    JSONObject o = new JSONObject();
    for (int i = 0; i < kv.length; i += 2)
      o.put((String) kv[i], kv[i + 1] == null ? JSONObject.NULL : kv[i + 1]);
    return o;
  }
}
