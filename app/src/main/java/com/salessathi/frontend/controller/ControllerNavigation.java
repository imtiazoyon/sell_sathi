package com.salessathi.frontend.controller;

import java.net.URI;
import java.util.Locale;

/** URL policy for the live Controller; no redirects or arbitrary intent schemes. */
public final class ControllerNavigation {
    public static final String HOST = "sell-sathi.imtiazahmedoyon.workers.dev";
    public static final String START = "https://" + HOST + "/?v=android-controller-phase2";
    public static final String SHEET_MIME =
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private ControllerNavigation() {}

    private static URI https(String raw) {
        if (raw == null || raw.length() > 4096) return null;
        try {
            URI u = new URI(raw);
            if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null ||
                    u.getUserInfo() != null || (u.getPort() != -1 && u.getPort() != 443)) return null;
            if (u.getRawAuthority().indexOf('\\') != -1) return null;
            return u;
        } catch (Exception e) { return null; }
    }

    public static boolean trusted(String raw) {
        URI u = https(raw);
        return u != null && HOST.equalsIgnoreCase(u.getHost());
    }

    /** External URLs are never loaded into the authenticated WebView. */
    public static boolean browserLink(String raw) {
        URI u = https(raw);
        return u != null && !trusted(raw);
    }

    public static boolean allowedBlob(String raw) {
        if (raw == null || !raw.startsWith("blob:https://")) return false;
        URI u = https(raw.substring(5));
        return u != null && HOST.equalsIgnoreCase(u.getHost()) &&
                u.getRawQuery() == null && u.getRawFragment() == null &&
                u.getPath() != null && u.getPath().matches("/[0-9a-fA-F-]{36}");
    }

    public static boolean spreadsheet(String contentDisposition, String mime) {
        return SHEET_MIME.equalsIgnoreCase(mime == null ? "" : mime) ||
                (contentDisposition != null && contentDisposition.toLowerCase(Locale.ROOT).contains(".xlsx"));
    }
}
