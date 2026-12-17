package com.clozest.customer;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugins (before the bridge starts): opening its notification settings, filling the SMS code
        // from the SMS once the person allows it, and the salon a walk-in's link came from (Play's install referrer)
        registerPlugin(AppSettingsPlugin.class);
        registerPlugin(SmsCodePlugin.class);
        registerPlugin(InstallReferrerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
