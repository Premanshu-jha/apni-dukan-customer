package com.clozest.customer;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugins (before the bridge starts): opening its notification settings, and filling the SMS
        // code from the SMS once the person allows it
        registerPlugin(AppSettingsPlugin.class);
        registerPlugin(SmsCodePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
