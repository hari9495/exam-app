package com.yukthix.devicekey;

import java.net.URI;
import java.util.Locale;

/**
 * Answer 3347 (1): the DeviceKey plugin answers only a page of our own origin (or the app's own bundled offline page).
 * Plain Java (no Android classes) so its test runs on any JVM.
 */
public final class OriginGuard {
    private OriginGuard() {}

    /** scheme://host[:port] in lower case, the default port left out; null when the URL has no origin. */
    static String originOf(String url) {
        if (url == null) return null;
        try {
            URI u = new URI(url);
            String scheme = u.getScheme();
            String host = u.getHost();
            if (scheme == null || host == null || u.getRawUserInfo() != null) return null;
            scheme = scheme.toLowerCase(Locale.ROOT);
            int port = u.getPort();
            boolean defaultPort = port == -1 || (scheme.equals("https") && port == 443) || (scheme.equals("http") && port == 80);
            return scheme + "://" + host.toLowerCase(Locale.ROOT) + (defaultPort ? "" : ":" + port);
        } catch (Exception e) {
            return null;
        }
    }

    public static boolean allowed(String pageUrl, String appOrigin, String localOrigin) {
        String page = originOf(pageUrl);
        if (page == null) return false;
        String app = originOf(appOrigin);
        String local = originOf(localOrigin);
        return (app != null && app.startsWith("https://") && page.equals(app)) || (local != null && page.equals(local));
    }
}
