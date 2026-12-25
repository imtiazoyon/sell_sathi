package com.salessathi.frontend.online.data;

import com.salessathi.frontend.online.domain.AgentInterpreter;
import com.salessathi.frontend.online.domain.BanglaMoney;
import com.salessathi.frontend.online.domain.OnlineInputs;
import com.salessathi.frontend.online.domain.OrderRequestKey;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import org.json.*;

/** JVM fixtures for the exact Android data/domain classes. Never connects to hosted services. */
public final class CloudStructureTest {
  static void check(boolean value, String label) {
    if (!value) throw new AssertionError(label);
  }

  interface Throwing {
    void run() throws Exception;
  }

  static void rejected(Throwing work, String label) throws Exception {
    try {
      work.run();
    } catch (Exception expected) {
      return;
    }
    throw new AssertionError(label);
  }

  static final class FakeConnection extends HttpURLConnection {
    final ByteArrayOutputStream body = new ByteArrayOutputStream();
    final Map<String, String> headers = new HashMap<>();
    boolean disconnected;
    int status = 200;
    byte[] download = {-1, -40, -1, -39};

    FakeConnection() throws Exception {
      super(new URL("https://fixture.invalid"));
    }

    @Override
    public void connect() {}

    @Override
    public void disconnect() {
      disconnected = true;
    }

    @Override
    public boolean usingProxy() {
      return false;
    }

    @Override
    public int getResponseCode() {
      return status;
    }

    @Override
    public OutputStream getOutputStream() {
      return body;
    }

    @Override
    public InputStream getInputStream() {
      return new ByteArrayInputStream(download);
    }

    @Override
    public InputStream getErrorStream() {
      return new ByteArrayInputStream(download);
    }

    @Override
    public void setRequestProperty(String name, String value) {
      headers.put(name, value);
    }
  }

  static final class FakeTransport implements CloudTransport {
    String path, token;
    JSONObject args;
    int calls, opens;
    boolean failRefresh;
    FakeConnection connection;

    @Override
    public Object post(String path, JSONObject data, String token) throws Exception {
      this.path = path;
      this.token = token;
      args = data;
      calls++;
      if (path.contains("grant_type=password"))
        return Json.obj(
            "access_token", "fake-access", "refresh_token", "fake-refresh", "expires_in", 60);
      if (path.contains("grant_type=refresh_token")) {
        if (failRefresh) throw new IOException("synthetic unavailable");
        check("fake-refresh".equals(data.getString("refresh_token")), "refresh token");
        return Json.obj(
            "access_token", "new-access", "refresh_token", "fake-refresh", "expires_in", 3600);
      }
      if (path.endsWith("ss_shops"))
        return new JSONArray().put(Json.obj("id", 7, "name", "Fixture"));
      if (path.endsWith("ss_create_shop")) return 7;
      if (path.endsWith("ss_dashboard"))
        return Json.obj(
            "shop_id", 7, "role", "owner", "products", new JSONArray(), "orders", new JSONArray());
      if (path.endsWith("ss_messenger_status"))
        return new JSONArray().put(Json.obj("page_id", "1001", "enabled", true));
      if (path.endsWith("ss_messenger_threads"))
        return new JSONArray().put(Json.obj("page_id", "1001", "sender_id", "2001", "message_text", "বাংলা টেস্ট"));
      if (path.endsWith("ss_messenger_history"))
        return new JSONArray().put(Json.obj("id", 1, "message_text", "বাংলা টেস্ট"));
      if (path.contains("ss_agent")) return Json.obj("enabled", true, "threshold", 2);
      return JSONObject.NULL;
    }

    @Override
    public HttpURLConnection open(String path, String token) throws Exception {
      this.path = path;
      this.token = token;
      opens++;
      connection = new FakeConnection();
      return connection;
    }

    void rpc(String name, String expectedToken) {
      check(path.equals("/rest/v1/rpc/" + name), "RPC " + name);
      check(expectedToken.equals(token), "auth token used by " + name);
    }
  }

  static void expectMessage(Throwing work, String message) throws Exception {
    try {
      work.run();
    } catch (IOException expected) {
      check(expected.getMessage().contains(message), "localized error: " + message);
      return;
    }
    throw new AssertionError("request did not fail");
  }

  static void transportContract() throws Exception {
    FakeConnection c = new FakeConnection();
    c.download = "{\"answer\":7}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
    SupabaseTransport transport =
        new SupabaseTransport(
            url -> {
              check(
                  url.toString().equals(CloudConfig.BASE + "/rest/v1/rpc/fixture"),
                  "fixed HTTPS base");
              return c;
            });
    JSONObject result =
        (JSONObject) transport.post("/rest/v1/rpc/fixture", Json.obj("p_name", "শার্ট"), "fake");
    check(result.getInt("answer") == 7, "JSON response decoded");
    check(
        c.getRequestMethod().equals("POST")
            && !c.getInstanceFollowRedirects()
            && c.getConnectTimeout() == 12000
            && c.getReadTimeout() == 15000,
        "transport bounds");
    check(
        c.headers.get("Authorization").equals("Bearer fake")
            && c.headers.get("apikey").equals(CloudConfig.KEY)
            && c.headers.get("Content-Type").equals("application/json"),
        "JSON headers");
    check(
        new JSONObject(new String(c.body.toByteArray(), java.nio.charset.StandardCharsets.UTF_8))
            .getString("p_name")
            .equals("শার্ট"),
        "UTF8 JSON body");
    check(c.disconnected, "connection closed on success");
    int[] codes = {429, 400, 403, 400, 500};
    String[] bodies = {
      "{\"code\":\"too_many_requests\"}",
      "{\"code\":\"email_not_confirmed\"}",
      "{}",
      "{\"code\":\"23514\"}",
      "{}"
    };
    String[] messages = {
      "অনেকবার চেষ্টা", "ইমেইল যাচাই", "অ্যাক্সেস নেই", "স্টক বা অর্ডারের", "সার্ভার"
    };
    for (int i = 0; i < codes.length; i++) {
      FakeConnection failed = new FakeConnection();
      failed.status = codes[i];
      failed.download = bodies[i].getBytes(java.nio.charset.StandardCharsets.UTF_8);
      SupabaseTransport http = new SupabaseTransport(url -> failed);
      String message = messages[i];
      expectMessage(() -> http.post("/rest/v1/rpc/fixture", Json.obj(), null), message);
      check(
          failed.disconnected && !failed.headers.containsKey("Authorization"),
          "connection closed and unauthenticated headers on error");
    }
    FakeConnection large = new FakeConnection();
    large.download = new byte[4000001];
    SupabaseTransport bounded = new SupabaseTransport(url -> large);
    expectMessage(() -> bounded.post("/rest/v1/rpc/fixture", Json.obj(), "fake"), "ডেটা অনেক বড়");
    check(large.disconnected, "large response closed");
  }

  public static void main(String[] ignored) throws Exception {
    transportContract();
    FakeTransport t = new FakeTransport();
    AtomicLong time = new AtomicLong(1000);
    CloudServices s = new CloudServices(t, time::get);
    rejected(() -> s.shops.shops(), "unauthenticated RPC allowed");
    rejected(() -> s.messenger.status(7), "unauthenticated inbox allowed");
    check(t.calls == 0, "no unauthorized network");
    s.auth.register("fixture@example.invalid", "synthetic-pass");
    check(t.path.startsWith("/auth/v1/signup?redirect_to=") && t.token == null, "signup endpoint");
    s.auth.recover("fixture@example.invalid");
    check(t.path.startsWith("/auth/v1/recover?redirect_to="), "recover endpoint");
    s.auth.login("fixture@example.invalid", "synthetic-pass");
    check(t.path.endsWith("grant_type=password") && t.token == null, "login path");
    check(s.shops.shops().getJSONObject(0).getLong("id") == 7, "shops");
    t.rpc("ss_shops", "fake-access");
    check(s.shops.createShop("Fixture") == 7, "create shop");
    t.rpc("ss_create_shop", "fake-access");
    check(t.args.getString("p_name").equals("Fixture"), "shop name");
    s.shops.dashboard(7);
    t.rpc("ss_dashboard", "fake-access");
    check(t.args.getLong("p_shop") == 7, "shop scope");
    s.products.saveProduct(7, null, "Shirt", 45050, 3);
    t.rpc("ss_save_product", "fake-access");
    check(
        t.args.isNull("p_product")
            && t.args.getInt("p_price_paisa") == 45050
            && t.args.getInt("p_stock") == 3,
        "product payload");
    s.products.saveProduct(7, 12L, "Shirt", 45050, 3);
    check(t.args.getLong("p_product") == 12, "edit product");
    s.orders.createOrder(7, "Synthetic", 12, 2, "request-key");
    t.rpc("ss_create_order", "fake-access");
    check(
        t.args.getString("p_request_key").equals("request-key")
            && t.args.getJSONArray("p_items").getJSONObject(0).getInt("quantity") == 2,
        "order payload");
    for (String action : new String[] {"confirm", "record_payment", "cancel"}) {
      s.orders.changeOrder(7, 5, action);
      t.rpc("ss_change_order", "fake-access");
      check(t.args.getString("p_action").equals(action), "order status action");
    }
    s.agent.agentSnapshot(7);
    t.rpc("ss_agent_snapshot", "fake-access");
    s.agent.agentRules(7, true, 2);
    t.rpc("ss_agent_set_rules", "fake-access");
    check(t.args.getBoolean("p_enabled") && t.args.getInt("p_threshold") == 2, "agent rules");
    s.agent.agentRun(7);
    t.rpc("ss_agent_run", "fake-access");
    check(s.messenger.status(7).getJSONObject(0).getBoolean("enabled"), "inbox status");
    t.rpc("ss_messenger_status", "fake-access");
    check(t.args.getLong("p_shop") == 7, "inbox status shop");
    check(s.messenger.threads(7).getJSONObject(0).getString("sender_id").equals("2001"), "threads");
    t.rpc("ss_messenger_threads", "fake-access");
    check(t.args.getLong("p_shop") == 7, "thread scope");
    check(s.messenger.history(7, "1001", "2001").getJSONObject(0).getString("message_text").equals("বাংলা টেস্ট"), "history UTF8");
    t.rpc("ss_messenger_history", "fake-access");
    check(t.args.getLong("p_shop") == 7 && t.args.getString("p_page").equals("1001")
        && t.args.getString("p_sender").equals("2001"), "history scope");
    byte[] jpeg = {-1, -40, -1, -39};
    s.photos.uploadPhoto(7, 12, jpeg);
    check(
        t.path.endsWith("/salessathi-product-photos/7/12.jpg") && "fake-access".equals(t.token),
        "private upload path/token");
    check(
        "true".equals(t.connection.headers.get("x-upsert"))
            && "image/jpeg".equals(t.connection.headers.get("Content-Type"))
            && Arrays.equals(t.connection.body.toByteArray(), jpeg)
            && t.connection.disconnected,
        "photo headers/body");
    check(
        Arrays.equals(s.photos.downloadPhoto("7/12.jpg"), jpeg)
            && t.path.contains("/authenticated/"),
        "authenticated read");
    int opens = t.opens;
    rejected(() -> s.photos.downloadPhoto("../12.jpg"), "invalid image path");
    rejected(() -> s.photos.uploadPhoto(7, 12, new byte[1048577]), "oversize upload");
    check(t.opens == opens, "reject before network");
    time.addAndGet(20000);
    s.shops.dashboard(7);
    t.rpc("ss_dashboard", "new-access");
    s.auth.logout();
    check(t.path.endsWith("scope=local") && "new-access".equals(t.token), "logout");
    rejected(() -> s.shops.dashboard(7), "logout must clear session");
    s.auth.login("fixture@example.invalid", "synthetic-pass");
    time.addAndGet(20000);
    t.failRefresh = true;
    rejected(() -> s.shops.dashboard(7), "expired auth");
    int before = t.calls;
    rejected(() -> s.shops.dashboard(7), "session cleared");
    check(t.calls == before, "no request without token");

    OnlineInputs.ProductValues input = OnlineInputs.product("Shirt", "450.50", "3");
    check(input.pricePaisa == 45050 && input.stock == 3, "price/stock parsing");
    rejected(() -> OnlineInputs.product("Shirt", "1.001", "3"), "fractional paisa");
    rejected(() -> OnlineInputs.product("Shirt", "50", "-1"), "negative stock");
    check(OnlineInputs.orderQuantity("Fixture", "2") == 2, "quantity");
    rejected(() -> OnlineInputs.orderQuantity("Fixture", "1001"), "oversize qty");
    OrderRequestKey keys = new OrderRequestKey();
    String a = keys.forOrder(7, "Fixture", 12, 2);
    check(a.equals(keys.forOrder(7, "Fixture", 12, 2)), "same request");
    check(!a.equals(keys.forOrder(8, "Fixture", 12, 2)), "shop scopes");
    keys.clear();
    check(!a.equals(keys.forOrder(7, "Fixture", 12, 2)), "new intent");
    JSONObject product =
        Json.obj("id", 12, "name", "শার্ট", "active", true, "stock", 3, "price_paisa", 45050);
    JSONArray products = new JSONArray().put(product);
    JSONObject m =
        Json.obj(
            "monthly_paid_paisa",
            90100,
            "monthly_paid_orders",
            1,
            "pending_orders",
            2,
            "old_pending",
            1,
            "stock_units",
            3,
            "low_stock",
            products,
            "demand",
            new JSONArray().put(Json.obj("name", "শার্ট", "history_sufficient", false)));
    check(
        AgentInterpreter.interpret("এই মাসের বিক্রি", m, products)
            .text
            .contains(BanglaMoney.format(90100)),
        "sales");
    check(AgentInterpreter.interpret("কম স্টক", m, products).text.contains("শার্ট"), "stock");
    check(
        AgentInterpreter.interpret("পেন্ডিং অর্ডার", m, products).text.contains("2টি"), "pending");
    check(
        AgentInterpreter.interpret("রিস্টক", m, products).text.contains("পর্যাপ্ত ইতিহাস নেই"),
        "restock");
    AgentInterpreter.Result draft =
        AgentInterpreter.interpret("অর্ডার: উদাহরণ | শার্ট | ২", m, products);
    check(
        draft.draft != null && draft.draft.quantity == 2 && draft.draft.productId == 12,
        "Bangla draft");
    draft.draft.checkCurrent(products);
    check(draft.draft.summary().contains(BanglaMoney.format(90100)), "draft quote");
    check(
        AgentInterpreter.interpret("অর্ডার: উদাহরণ | শার্ট | ৫", m, products).draft == null,
        "overstock");
    check(
        AgentInterpreter.interpret("অর্ডার: উদাহরণ | নেই | ১", m, products).draft == null,
        "unknown");
    check(
        AgentInterpreter.interpret(
                    "অর্ডার: উদাহরণ | শার্ট | ১", m, new JSONArray().put(product).put(product))
                .draft
            == null,
        "duplicate");
    check(
        AgentInterpreter.interpret("ফেসবুকে পোস্ট পাঠাও", m, products).draft == null,
        "no external action");
    JSONObject changed = new JSONObject(product.toString()).put("price_paisa", 55050);
    rejected(() -> draft.draft.checkCurrent(new JSONArray().put(changed)), "price changed");
    rejected(() -> draft.draft.checkCurrent(new JSONArray()), "missing product");
    System.out.println(
        "PASS: Android auth/session/role scope payloads, product/order/agent/messenger repositories, photo"
            + " transport, exact money/quantity, order keys, Bangla Agent/draft gates");
  }
}
