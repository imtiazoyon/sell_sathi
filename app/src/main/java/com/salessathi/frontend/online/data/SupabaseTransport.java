package com.salessathi.frontend.online.data;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

/** Stateless HTTPS transport: request size limits and error mapping live here. */
final class SupabaseTransport implements CloudTransport {
  interface ConnectionOpener {
    HttpURLConnection open(URL url) throws IOException;
  }

  private final ConnectionOpener connectionOpener;

  SupabaseTransport() {
    this(url -> (HttpURLConnection) url.openConnection());
  }

  SupabaseTransport(ConnectionOpener connectionOpener) {
    this.connectionOpener = connectionOpener;
  }

  @Override
  public HttpURLConnection open(String path, String token) throws Exception {
    HttpURLConnection c = connectionOpener.open(new URL(CloudConfig.BASE + path));
    c.setInstanceFollowRedirects(false);
    c.setConnectTimeout(12000);
    c.setReadTimeout(15000);
    c.setRequestProperty("apikey", CloudConfig.KEY);
    if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
    return c;
  }

  @Override
  public Object post(String path, JSONObject data, String token) throws Exception {
    HttpURLConnection c = open(path, token);
    c.setRequestMethod("POST");
    c.setDoOutput(true);
    c.setRequestProperty("Content-Type", "application/json");
    try {
      try (OutputStream out = c.getOutputStream()) {
        out.write(data.toString().getBytes(StandardCharsets.UTF_8));
      }
      int code = c.getResponseCode();
      InputStream src = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
      ByteArrayOutputStream buf = new ByteArrayOutputStream();
      if (src != null) {
        try (InputStream in = src) {
          byte[] chunk = new byte[4096];
          int n;
          while ((n = in.read(chunk)) != -1) {
            if (buf.size() + n > 4000000) throw new IOException("ডেটা অনেক বড়");
            buf.write(chunk, 0, n);
          }
        }
      }
      String body = new String(buf.toByteArray(), StandardCharsets.UTF_8);
      if (code < 200 || code >= 300) {
        String tag = "";
        try {
          tag = new JSONObject(body).optString("code");
        } catch (Exception ignored) {
        }
        if (code == 429)
          throw new IOException("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।");
        if (tag.equals("email_not_confirmed")) throw new IOException("ইমেইল যাচাই করুন।");
        if (tag.equals("email_address_not_authorized"))
          throw new IOException("শুধু অনুমোদিত পরীক্ষার ইমেইল ব্যবহার করুন।");
        if (path.contains("grant_type=password"))
          throw new IOException("ইমেইল বা পাসওয়ার্ড সঠিক নয়।");
        if (code == 401 || code == 403) throw new IOException("অ্যাক্সেস নেই। আবার লগইন করুন।");
        if (tag.equals("23514")) throw new IOException("স্টক বা অর্ডারের অবস্থা যাচাই করুন।");
        throw new IOException("সার্ভার অনুরোধটি সম্পন্ন করেনি।");
      }
      return body.isEmpty() ? JSONObject.NULL : new JSONTokener(body).nextValue();
    } finally {
      c.disconnect();
    }
  }
}
