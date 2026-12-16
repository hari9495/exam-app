package com.yukthix.devicekey;

import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Answer 3347 (MASVS-PLATFORM): payslip, salary, bank and ID screens turn on FLAG_SECURE (no screenshots, no screen
 * recording, blank in the app switcher); other screens turn it off. Only our own pages may call it (OriginGuard).
 */
@CapacitorPlugin(name = "ScreenPrivacy")
public class ScreenPrivacyPlugin extends Plugin {
    @PluginMethod
    public void setSecure(PluginCall call) {
        // Same origin setting as DeviceKey (capacitor.config: plugins.DeviceKey.appOrigin).
        String app = getBridge().getConfig().getPluginConfiguration("DeviceKey").getString("appOrigin");
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getBridge().executeOnMainThread(() -> {
            if (!OriginGuard.allowed(getBridge().getWebView().getUrl(), app, "https://localhost")) {
                call.reject("This page may not change screen privacy.", "ORIGIN_REFUSED");
                return;
            }
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            call.resolve();
        });
    }
}
