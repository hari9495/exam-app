package com.yukthix.devicekey;

/** Answer 3347 (1): a page from another origin cannot call the DeviceKey plugin. Run: java -ea (no JUnit needed). */
public final class OriginGuardTest {
    private static final String APP = "https://app.example.test";
    private static final String LOCAL = "https://localhost";

    private static void is(boolean want, String page) {
        if (OriginGuard.allowed(page, APP, LOCAL) != want) throw new AssertionError((want ? "should allow " : "should refuse ") + page);
    }

    public static void main(String[] args) {
        is(true, "https://app.example.test/yx/home");
        is(true, "https://APP.example.test:443/yx");
        is(true, "https://localhost/offline.html");
        is(false, "https://evil.example.test/yx");
        is(false, "https://app.example.test.evil.test/yx");
        is(false, "http://app.example.test/yx");
        is(false, "https://app.example.test:8443/yx");
        is(false, "https://user@app.example.test/yx");
        is(false, "about:blank");
        is(false, "data:text/html,<script>");
        is(false, "file:///android_asset/index.html");
        is(false, null);
        is(false, "not a url");
        if (OriginGuard.allowed("http://app.example.test/", "http://app.example.test", LOCAL)) throw new AssertionError("a cleartext app origin is never trusted");
        System.out.println("OriginGuardTest: 14 checks passed");
    }
}
