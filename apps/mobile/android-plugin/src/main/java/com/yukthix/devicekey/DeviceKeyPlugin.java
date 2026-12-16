package com.yukthix.devicekey;

import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.SystemClock;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.security.keystore.StrongBoxUnavailableException;
import android.util.Base64;
import android.webkit.CookieManager;
import com.getcapacitor.JSObject;
import com.yukthix.app.BuildConfig;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.FileReader;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.cert.Certificate;
import java.security.spec.ECGenParameterSpec;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Answer 3347 (b): the phone's own key, made in Android Keystore (StrongBox when the phone has it) and never
 * exportable. Every call first checks that the page asking is ours (OriginGuard): a page of any other origin that
 * somehow loads in the WebView gets nothing.
 */
@CapacitorPlugin(name = "DeviceKey")
public class DeviceKeyPlugin extends Plugin {
    private static final String ALIAS = "yx-device-key";
    private static final String LOCAL_ORIGIN = "https://localhost";

    private boolean fromOurPage(PluginCall call) {
        String app = getConfig().getString("appOrigin");
        AtomicReference<String> url = new AtomicReference<>();
        CountDownLatch done = new CountDownLatch(1);
        getBridge().executeOnMainThread(() -> {
            url.set(getBridge().getWebView().getUrl());
            done.countDown();
        });
        try {
            if (!done.await(2, TimeUnit.SECONDS)) url.set(null);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            url.set(null);
        }
        if (OriginGuard.allowed(url.get(), app, LOCAL_ORIGIN)) return true;
        call.reject("This page may not use the phone key.", "ORIGIN_REFUSED");
        return false;
    }

    private PrivateKey key(String challenge) throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(ALIAS)) {
            boolean strongBox = Build.VERSION.SDK_INT >= 28 && getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_STRONGBOX_KEYSTORE);
            try {
                generate(challenge, strongBox);
            } catch (StrongBoxUnavailableException e) {
                generate(challenge, false);
            }
        }
        return (PrivateKey) ks.getKey(ALIAS, null);
    }

    private void generate(String challenge, boolean strongBox) throws Exception {
        KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
            .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
            .setDigests(KeyProperties.DIGEST_SHA256)
            .setAttestationChallenge(challenge.getBytes(StandardCharsets.UTF_8));
        if (strongBox && Build.VERSION.SDK_INT >= 28) spec.setIsStrongBoxBacked(true);
        KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
        g.initialize(spec.build());
        g.generateKeyPair();
    }

    private String signB64(String message) throws Exception {
        Signature s = Signature.getInstance("SHA256withECDSA");
        s.initSign(key("none"));
        s.update(message.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(s.sign(), Base64.NO_WRAP);
    }

    @PluginMethod
    public void publicKey(PluginCall call) {
        if (!fromOurPage(call)) return;
        try {
            String challenge = call.getString("challenge", "");
            key(challenge);
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            Certificate[] chain = ks.getCertificateChain(ALIAS);
            StringBuilder att = new StringBuilder();
            for (Certificate c : chain) att.append(att.length() == 0 ? "" : ".").append(Base64.encodeToString(c.getEncoded(), Base64.NO_WRAP));
            JSObject out = new JSObject();
            out.put("publicKey", Base64.encodeToString(chain[0].getPublicKey().getEncoded(), Base64.NO_WRAP));
            // shortcut: the key attestation chain only; a Play Integrity token joins it once the founder's Google Cloud
            // project exists. Debug builds say "dev" (accepted only by a server started with PHONE_DEV_ATTESTATION=on).
            out.put("attestationKind", BuildConfig.DEBUG ? "dev" : "play");
            out.put("attestation", att.toString());
            call.resolve(out);
        } catch (Exception e) {
            call.reject("The phone key could not be made.", "KEY_FAILED", e);
        }
    }

    @PluginMethod
    public void sign(PluginCall call) {
        if (!fromOurPage(call)) return;
        try {
            JSObject out = new JSObject();
            out.put("signature", signB64(call.getString("message", "")));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("The phone could not sign.", "SIGN_FAILED", e);
        }
    }

    /** Signs the refresh cookie's hash and the time; the HttpOnly cookie never reaches the page. */
    @PluginMethod
    public void refreshProof(PluginCall call) {
        if (!fromOurPage(call)) return;
        try {
            String cookies = CookieManager.getInstance().getCookie(getConfig().getString("apiOrigin"));
            String token = null;
            if (cookies != null) for (String part : cookies.split(";")) {
                String p = part.trim();
                if (p.startsWith("refresh_token=")) token = URLDecoder.decode(p.substring("refresh_token=".length()), "UTF-8");
            }
            JSObject out = new JSObject();
            if (token == null) {
                out.put("signature", JSObject.NULL);
                call.resolve(out);
                return;
            }
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : hash) hex.append(String.format("%02x", b));
            long ts = System.currentTimeMillis() / 1000;
            out.put("signature", signB64("yx-refresh-v1." + hex + "." + ts));
            out.put("ts", ts);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("The phone could not sign.", "SIGN_FAILED", e);
        }
    }

    @PluginMethod
    public void clock(PluginCall call) {
        if (!fromOurPage(call)) return;
        String boot = "unknown";
        try (BufferedReader r = new BufferedReader(new FileReader("/proc/sys/kernel/random/boot_id"))) {
            boot = r.readLine().trim();
        } catch (Exception ignored) {
            // older phones: the server then flags offline punches as time_unchecked
        }
        JSObject out = new JSObject();
        out.put("elapsedMs", SystemClock.elapsedRealtime());
        out.put("bootId", boot);
        call.resolve(out);
    }

    @PluginMethod
    public void installId(PluginCall call) {
        if (!fromOurPage(call)) return;
        SharedPreferences p = getContext().getSharedPreferences("yx-device", 0);
        String id = p.getString("installId", null);
        if (id == null) {
            id = UUID.randomUUID().toString();
            p.edit().putString("installId", id).apply();
        }
        JSObject out = new JSObject();
        out.put("installId", id);
        call.resolve(out);
    }
}
