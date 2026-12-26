package com.salessathi.frontend.nativeapp.media;

import android.content.ContentResolver;
import android.graphics.*;
import android.net.Uri;
import android.os.Build;
import java.io.*;

public final class MarketPhoto {
  private MarketPhoto() {}

  public static byte[] compress(ContentResolver resolver, Uri uri) throws Exception {
    Bitmap bitmap;
    if (Build.VERSION.SDK_INT >= 28) {
      bitmap =
          ImageDecoder.decodeBitmap(
              ImageDecoder.createSource(resolver, uri),
              (decoder, info, src) -> {
                int w = info.getSize().getWidth(), h = info.getSize().getHeight();
                float scale = Math.min(1f, 600f / Math.max(w, h));
                decoder.setTargetSize(
                    Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
              });
    } else {
      BitmapFactory.Options opt = new BitmapFactory.Options();
      opt.inJustDecodeBounds = true;
      try (InputStream in = resolver.openInputStream(uri)) {
        BitmapFactory.decodeStream(in, null, opt);
      }
      if (opt.outWidth < 1 || opt.outHeight < 1) throw new IOException("ছবিটি খোলা যায়নি।");
      opt.inJustDecodeBounds = false;
      opt.inSampleSize = 1;
      while (Math.max(opt.outWidth, opt.outHeight) / opt.inSampleSize > 2400) opt.inSampleSize *= 2;
      try (InputStream in = resolver.openInputStream(uri)) {
        bitmap = BitmapFactory.decodeStream(in, null, opt);
      }
    }
    if (bitmap == null) throw new IOException("ছবিটি খোলা যায়নি।");
    float ratio = Math.min(1f, 600f / Math.max(bitmap.getWidth(), bitmap.getHeight()));
    int w = Math.max(1, Math.round(bitmap.getWidth() * ratio)),
        h = Math.max(1, Math.round(bitmap.getHeight() * ratio));
    Bitmap jpeg = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
    Canvas canvas = new Canvas(jpeg);
    canvas.drawColor(Color.WHITE);
    canvas.drawBitmap(bitmap, null, new Rect(0, 0, w, h), new Paint(Paint.FILTER_BITMAP_FLAG));
    bitmap.recycle();
    try {
      for (int quality : new int[] {82, 68, 50, 32}) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        if (jpeg.compress(Bitmap.CompressFormat.JPEG, quality, out) && out.size() <= 80000)
          return out.toByteArray();
      }
      throw new IOException("ছবিটি ৮০ KB-এর মধ্যে করা যায়নি।");
    } finally {
      jpeg.recycle();
    }
  }
}
