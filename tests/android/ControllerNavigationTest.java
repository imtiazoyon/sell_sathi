package com.salessathi.frontend.controller;

public final class ControllerNavigationTest {
  private static void yes(boolean v, String label) {
    if (!v) throw new AssertionError(label);
  }
  private static void no(boolean v, String label) {
    yes(!v, label);
  }
  public static void main(String[] args) {
    String h = "https://" + ControllerNavigation.HOST;
    yes(ControllerNavigation.trusted(ControllerNavigation.START), "start");
    yes(ControllerNavigation.trusted(h + "/#settings"), "route");
    yes(ControllerNavigation.trusted(h + ":443/live.html"), "default TLS port");
    yes(ControllerNavigation.trusted(h + "/market-control/?shop=1&view=products"), "same-origin controller");
    for (String bad : new String[]{
      "http://" + ControllerNavigation.HOST, h + ":444/",
      h + ".example.org/", "https://example.org/?" + ControllerNavigation.HOST,
      "https://" + ControllerNavigation.HOST + "@example.org",
      "https://name@" + ControllerNavigation.HOST, "https://sell-sathi.imtiazahmedoyon.workers.dev%2e.evil/",
      "https://sell-sathi.imtiazahmedoyon.workers.dev\\@evil/",
      "https://sell-sathi.imtiazahmedoyon.workers.dev./",
      "file:///etc/passwd","content://docs/a","javascript:alert(1)",
      "intent://example.org/#Intent;scheme=https;end","https://[::1]/"
    }) no(ControllerNavigation.trusted(bad), "blocked: " + bad);
    yes(ControllerNavigation.browserLink("https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/?product=42"), "external storefront");
    no(ControllerNavigation.browserLink(h), "no double-open");
    for (String bad : new String[]{"http://example.org/", "https://name@example.org", "intent://x", "file:///x", "content://x"})
      no(ControllerNavigation.browserLink(bad), "external blocked: " + bad);
    yes(ControllerNavigation.allowedBlob("blob:" + h + "/12345678-1234-1234-1234-123456789abc"), "same-origin Excel blob");
    no(ControllerNavigation.allowedBlob("blob:https://evil.org/12345678-1234-1234-1234-123456789abc"), "external blob denied");
    no(ControllerNavigation.allowedBlob("blob:" + h + "/../../secret"), "blob path rejected");
    no(ControllerNavigation.allowedBlob(h + "/catalog.xlsx"), "network download not treated as blob");
    yes(ControllerNavigation.spreadsheet("", ControllerNavigation.SHEET_MIME), "xlsx mime");
    no(ControllerNavigation.spreadsheet("", "application/octet-stream"), "backup fallback");
    System.out.println("PASS Android Controller URL policy, external browser gate, blob/MIME constraints");
  }
}
