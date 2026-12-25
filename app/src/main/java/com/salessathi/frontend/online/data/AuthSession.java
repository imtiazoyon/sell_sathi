package com.salessathi.frontend.online.data;

import java.io.IOException;
import java.util.function.LongSupplier;
import org.json.JSONObject;

/** In-memory authenticated session; no credential persistence. */
public final class AuthSession {
  private final CloudTransport transport;
  private final LongSupplier clock;
  private String access, refresh;
  private long expires;

  AuthSession(CloudTransport transport, LongSupplier clock) {
    this.transport = transport;
    this.clock = clock;
  }

  private void accept(JSONObject o) throws Exception {
    access = o.getString("access_token");
    refresh = o.optString("refresh_token");
    expires = clock.getAsLong() + o.optLong("expires_in", 3600) * 1000L;
  }

  String token() throws Exception {
    if (access == null) throw new IOException("লগইন প্রয়োজন।");
    if (clock.getAsLong() + 45000 >= expires) {
      try {
        accept(
            (JSONObject)
                transport.post(
                    "/auth/v1/token?grant_type=refresh_token",
                    Json.obj("refresh_token", refresh),
                    null));
      } catch (Exception e) {
        forget();
        throw new IOException("সেশন শেষ হয়েছে। আবার লগইন করুন।");
      }
    }
    return access;
  }

  public void login(String email, String password) throws Exception {
    forget();
    accept(
        (JSONObject)
            transport.post(
                "/auth/v1/token?grant_type=password",
                Json.obj("email", email, "password", password),
                null));
  }

  public void register(String email, String password) throws Exception {
    transport.post(
        "/auth/v1/signup?redirect_to=" + CloudConfig.RETURN_URL,
        Json.obj("email", email, "password", password),
        null);
  }

  public void recover(String email) throws Exception {
    transport.post(
        "/auth/v1/recover?redirect_to=" + CloudConfig.RETURN_URL, Json.obj("email", email), null);
  }

  public void logout() throws Exception {
    String old = access;
    forget();
    if (old != null) transport.post("/auth/v1/logout?scope=local", Json.obj(), old);
  }

  public void forget() {
    access = null;
    refresh = null;
    expires = 0;
  }
}
