package com.salessathi.frontend.online.data;

import java.io.*;
import java.net.HttpURLConnection;

/** Private product image transport, separate from record operations. */
public final class ProductPhotoRepository {
  private final CloudTransport transport;
  private final AuthSession auth;

  ProductPhotoRepository(CloudTransport transport, AuthSession auth) {
    this.transport = transport;
    this.auth = auth;
  }

  private String photoPath(long shop, long product) {
    return shop + "/" + product + ".jpg";
  }

  private HttpURLConnection photoConnection(String path, boolean read) throws Exception {
    if (!path.matches("[0-9]+/[0-9]+[.]jpg")) throw new IOException("ছবির ঠিকানা সঠিক নয়।");
    HttpURLConnection c =
        transport.open(
            "/storage/v1/object/"
                + (read ? "authenticated/" : "")
                + CloudConfig.PHOTO_BUCKET
                + "/"
                + path,
            auth.token());
    c.setUseCaches(false);
    return c;
  }

  public void uploadPhoto(long shop, long product, byte[] data) throws Exception {
    if (data.length == 0 || data.length > 1048576)
      throw new IOException("ছবিটি ১ MB-এর মধ্যে হতে হবে।");
    HttpURLConnection c = photoConnection(photoPath(shop, product), false);
    try {
      c.setRequestMethod("POST");
      c.setDoOutput(true);
      c.setRequestProperty("Content-Type", "image/jpeg");
      c.setRequestProperty("x-upsert", "true");
      c.setRequestProperty("cache-control", "0");
      c.setFixedLengthStreamingMode(data.length);
      try (OutputStream out = c.getOutputStream()) {
        out.write(data);
      }
      int status = c.getResponseCode();
      if (status < 200 || status >= 300)
        throw new IOException("ছবি আপলোড হয়নি। আবার চেষ্টা করুন।");
    } finally {
      c.disconnect();
    }
  }

  public byte[] downloadPhoto(String path) throws Exception {
    HttpURLConnection c = photoConnection(path, true);
    try {
      c.setRequestMethod("GET");
      int status = c.getResponseCode();
      if (status != 200) throw new IOException("ছবি পাওয়া যায়নি।");
      ByteArrayOutputStream out = new ByteArrayOutputStream();
      try (InputStream in = c.getInputStream()) {
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) != -1) {
          if (out.size() + n > 1048576) throw new IOException("ছবি অনেক বড়।");
          out.write(buf, 0, n);
        }
      }
      return out.toByteArray();
    } finally {
      c.disconnect();
    }
  }
}
