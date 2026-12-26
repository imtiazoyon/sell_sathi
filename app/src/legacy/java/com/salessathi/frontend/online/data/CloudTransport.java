package com.salessathi.frontend.online.data;

import java.net.HttpURLConnection;
import org.json.JSONObject;

/** Internal network boundary; repositories and tests can use a synthetic transport. */
interface CloudTransport {
  Object post(String path, JSONObject data, String token) throws Exception;

  HttpURLConnection open(String path, String token) throws Exception;
}
