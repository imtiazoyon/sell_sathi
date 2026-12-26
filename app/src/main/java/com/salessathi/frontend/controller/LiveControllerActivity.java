package com.salessathi.frontend.controller;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.webkit.*;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import com.salessathi.frontend.R;
import java.io.OutputStream;
import java.util.UUID;
import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * Java/XML Android shell for the SAME live Controller website, not a new data
 * store. No native code can read login tokens or transfer native sessions into
 * the website. Only the fixed HTTPS Controller is allowed in this WebView.
 */
public final class LiveControllerActivity extends Activity {
    private static final int PICK = 7012, SAVE = 7013;
    private static final int MAX_BYTES = 8 * 1024 * 1024;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private View error;
    private TextView errorText;
    private ProgressBar progress;
    private ValueCallback<Uri[]> selection;
    private long generation;
    private long pendingFileGeneration;
    private byte[] sheetBytes;
    private boolean downloading, leaving;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.activity_live_controller);
        web = findViewById(R.id.controller_web);
        error = findViewById(R.id.controller_error);
        errorText = findViewById(R.id.controller_error_text);
        progress = findViewById(R.id.controller_loading);
        configure();
        findViewById(R.id.controller_browser).setOnClickListener(v -> openBrowser(ControllerNavigation.START));
        findViewById(R.id.controller_close).setOnClickListener(v -> askClose());
        findViewById(R.id.controller_retry).setOnClickListener(v -> {
            // Retry only the known entry point; never replay a write or form.
            error.setVisibility(View.GONE);
            web.clearHistory();
            web.loadUrl(ControllerNavigation.START);
        });
        // No WebView restoreState: do not persist form/auth state across death.
        web.loadUrl(ControllerNavigation.START);
    }

    private void configure() {
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); // needed by the deployed Controller UI
        s.setDomStorageEnabled(true); // existing website uses its own session storage
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        // target=_blank user links route through the same URL policy.
        s.setSupportMultipleWindows(false);
        s.setSaveFormData(false);
        s.setGeolocationEnabled(false);
        if (Build.VERSION.SDK_INT >= 26) s.setSafeBrowsingEnabled(true);
        if (Build.VERSION.SDK_INT >= 26) web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        // Intentionally no addJavascriptInterface, native auth token bridge, or
        // custom TLS bypass. Credentials go directly to the website's own flow.
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String url = r.getUrl().toString();
                if (!r.isForMainFrame()) return !ControllerNavigation.trusted(url);
                return navigation(url, r.hasGesture());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                // This deprecated callback has no reliable user-gesture signal.
                return navigation(url, false);
            }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                generation++;
                cancelPicker();
                clearSheet();
                if (!ControllerNavigation.trusted(url)) {
                    v.stopLoading();
                    showError("অননুমোদিত Website আটকানো হয়েছে।");
                    return;
                }
                error.setVisibility(View.GONE);
            }
            @Override public void onReceivedSslError(WebView v, SslErrorHandler h, SslError e) {
                h.cancel();
                showError("নিরাপদ HTTPS সংযোগ যাচাই হয়নি।");
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) showError("ইন্টারনেট বা সার্ভারে সমস্যা। পুরোনো ডেটা দেখানো হচ্ছে না।");
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) {
                if (r.isForMainFrame()) showError("Controller বর্তমানে খোলা যাচ্ছে না।");
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                // WebView is no longer usable; exit cleanly rather than present stale content.
                // Do not call stopLoading/clearCache on a dead renderer.
                if (web != null) {
                    if (web.getParent() instanceof android.view.ViewGroup) ((android.view.ViewGroup)web.getParent()).removeView(web);
                    web.destroy();
                    web = null;
                }
                closeLocal();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView v, int p) {
                progress.setProgress(p);
                progress.setVisibility(p == 100 ? View.GONE : View.VISIBLE);
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                // Camera/mic permissions are not implemented for this phase.
                request.deny();
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                cancelPicker();
                if (leaving || !ControllerNavigation.trusted(v.getUrl())) {
                    cb.onReceiveValue(null);
                    return true;
                }
                selection = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                // User explicitly chooses one document or image. No file:// paths or
                // Android filesystem permissions are acquired.
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                        "image/*", ControllerNavigation.SHEET_MIME, "text/csv",
                        "text/plain", "application/csv", "application/octet-stream"
                });
                try { startActivityForResult(i, PICK); }
                catch (Exception e) { cancelPicker(); say("ফাইল বাছাই করা যায়নি।"); }
                return true;
            }
        });
        web.setDownloadListener((url, userAgent, disposition, mime, length) -> {
            if (ControllerNavigation.allowedBlob(url) && ControllerNavigation.spreadsheet(disposition, mime)
                    && (length < 0 || length <= MAX_BYTES)) {
                downloadSheet(url);
            } else {
                say("Backup বা অন্য ফাইলের জন্য উপরের Browser খুলুন এবং সেখানে আলাদা লগইন করে Export করুন।");
            }
        });
    }

    private boolean navigation(String url, boolean userGesture) {
        if (ControllerNavigation.trusted(url)) return false;
        if (userGesture && ControllerNavigation.browserLink(url)) {
            new AlertDialog.Builder(this).setTitle("বাইরের Website")
                .setMessage("এই লিংকটি আলাদা browser-এ খুলবে। Controller-এর login সেখানে পাঠানো হবে না।")
                .setNegativeButton("বাতিল", null)
                .setPositiveButton("খুলুন", (d, w) -> openBrowser(url)).show();
        }
        return true; // all external, file/content, javascript and intent schemes blocked
    }

    private void openBrowser(String url) {
        if (!ControllerNavigation.trusted(url) && !ControllerNavigation.browserLink(url)) return;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(i); // no referrer, headers, cookies or credentials forwarded
        } catch (Exception e) { say("Browser পাওয়া যায়নি।"); }
    }

    private void showError(String s) {
        if (leaving || isFinishing()) return;
        errorText.setText(s);
        error.setVisibility(View.VISIBLE);
        progress.setVisibility(View.GONE);
    }

    private void say(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }

    private void cancelPicker() {
        if (selection != null) {
            ValueCallback<Uri[]> c = selection;
            selection = null;
            c.onReceiveValue(null);
        }
    }

    private boolean safeContent(Uri u) {
        if (u == null || !"content".equalsIgnoreCase(u.getScheme())) return false;
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            // Reject oversized input before passing the selected Uri back to WebView.
            if (c != null && c.moveToFirst() && !c.isNull(0) && c.getLong(0) > MAX_BYTES) return false;
        } catch (Exception e) { return false; }
        return true;
    }

    /**
     * Current catalog export creates an on-origin .xlsx blob URL. Capture just
     * that chosen blob, with bounded bytes, via evaluateJavascript callback.
     * There is no JS interface, and no cookie, DOM or session data is read.
     */
    private void downloadSheet(String url) {
        if (downloading || leaving || !ControllerNavigation.trusted(web.getUrl())) return;
        clearSheet();
        downloading = true;
        long epoch = generation;
        String key = "__ssAndroidExport_" + UUID.randomUUID().toString().replace("-", "");
        String quoted = JSONObject.quote(url), prop = JSONObject.quote(key);
        web.evaluateJavascript("(function(){if(location.origin!=="
            + JSONObject.quote("https://" + ControllerNavigation.HOST) + ")return;window[" + prop + "]='';"
            + "fetch(" + quoted + ").then(r=>r.blob()).then(b=>{if(b.size>" + MAX_BYTES
            + "||b.type!==" + JSONObject.quote(ControllerNavigation.SHEET_MIME) + ")throw Error('bad blob');"
            + "let f=new FileReader();f.onload=()=>window[" + prop + "]=String(f.result).split(',')[1];"
            + "f.onerror=()=>window[" + prop + "]='error';f.readAsDataURL(b);})"
            + ".catch(()=>window[" + prop + "]='error');})()", null);
        pollSheet(key, epoch, 0);
    }

    private void pollSheet(String key, long epoch, int tries) {
        if (leaving || !downloading || epoch != generation || !ControllerNavigation.trusted(web.getUrl())) return;
        if (tries >= 40) { clearSheet(); say("Excel ফাইল তৈরি হয়নি। Browser ব্যবহার করুন।"); return; }
        String prop = JSONObject.quote(key);
        web.evaluateJavascript("(function(){let x=window[" + prop + "];if(x)delete window[" + prop + "];return x||'';})()",
            raw -> {
                if (leaving || !downloading || generation != epoch) return;
                try {
                    Object x = new JSONTokener(raw).nextValue();
                    String data = x instanceof String ? (String) x : "";
                    if (data.isEmpty()) {
                        handler.postDelayed(() -> pollSheet(key, epoch, tries + 1), 125);
                        return;
                    }
                    downloading = false;
                    if ("error".equals(data) || data.length() > ((MAX_BYTES + 2L) / 3L) * 4L) throw new Exception();
                    byte[] bytes = Base64.decode(data, Base64.DEFAULT);
                    // Current exporter is OOXML (ZIP); reject unexpected content.
                    if (bytes.length < 4 || bytes.length > MAX_BYTES || bytes[0] != 'P' || bytes[1] != 'K'
                            || bytes[2] != 3 || bytes[3] != 4) throw new Exception();
                    sheetBytes = bytes;
                    pendingFileGeneration = generation;
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType(ControllerNavigation.SHEET_MIME);
                    i.putExtra(Intent.EXTRA_TITLE, "SalesSathi-catalog.xlsx");
                    startActivityForResult(i, SAVE);
                } catch (Exception e) { clearSheet(); say("Excel ফাইল সংরক্ষণ করা যায়নি। Browser ব্যবহার করুন।"); }
            });
    }

    private void clearSheet() {
        downloading = false;
        if (sheetBytes != null) {
            java.util.Arrays.fill(sheetBytes, (byte)0);
            sheetBytes = null;
        }
    }

    @Override protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req == PICK && selection != null) {
            Uri u = result == RESULT_OK && data != null ? data.getData() : null;
            ValueCallback<Uri[]> cb = selection;
            selection = null;
            cb.onReceiveValue(safeContent(u) && ControllerNavigation.trusted(web.getUrl()) ? new Uri[]{u} : null);
        } else if (req == SAVE) {
            Uri u = result == RESULT_OK && data != null ? data.getData() : null;
            try {
                if (u != null && "content".equalsIgnoreCase(u.getScheme()) && sheetBytes != null
                        && generation == pendingFileGeneration && ControllerNavigation.trusted(web.getUrl())) {
                    try (OutputStream out = getContentResolver().openOutputStream(u, "w")) {
                        if (out == null) throw new Exception();
                        out.write(sheetBytes);
                    }
                    say("Excel ফাইল সংরক্ষণ হয়েছে।");
                }
            } catch (Exception e) { say("Excel ফাইল সংরক্ষণ করা যায়নি।"); }
            finally { clearSheet(); }
        }
    }

    private void askClose() {
        new AlertDialog.Builder(this).setTitle("লাইভ Controller বন্ধ করবেন?")
            .setMessage("ওয়েবসাইটের Settings থেকে Logout করলে সার্ভারের session বন্ধ হয়। এখন Close দিলে শুধু app-এর স্থানীয় login ও browsing data মুছবে।")
            .setNegativeButton("থাকুন", null)
            .setPositiveButton("স্থানীয় session বন্ধ করুন", (d, w) -> closeLocal()).show();
    }

    private void closeLocal() {
        if (leaving) return;
        leaving = true;
        generation++;
        cancelPicker();
        clearSheet();
        handler.removeCallbacksAndMessages(null);
        if (web != null) {
            web.stopLoading();
            web.clearHistory();
            web.clearCache(true);
        }
        WebStorage.getInstance().deleteAllData();
        CookieManager.getInstance().removeAllCookies(null);
        CookieManager.getInstance().flush();
        finish();
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else askClose();
    }

    @Override protected void onDestroy() {
        leaving = true;
        generation++;
        cancelPicker();
        clearSheet();
        handler.removeCallbacksAndMessages(null);
        if (web != null) {
            web.stopLoading();
            web.clearHistory();
            web.clearCache(true);
            if (web.getParent() instanceof android.view.ViewGroup) ((android.view.ViewGroup)web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        WebStorage.getInstance().deleteAllData();
        CookieManager.getInstance().removeAllCookies(null);
        super.onDestroy();
    }
}
