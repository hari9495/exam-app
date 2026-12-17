package com.yukthix.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.yukthix.devicekey.DeviceKeyPlugin;
import com.yukthix.devicekey.ScreenPrivacyPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Answer 3347: our own plugins (phone key, screen privacy); both answer only our own origin.
        registerPlugin(DeviceKeyPlugin.class);
        registerPlugin(ScreenPrivacyPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
