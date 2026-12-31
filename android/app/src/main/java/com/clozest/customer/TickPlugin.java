package com.clozest.customer;

import android.view.HapticFeedbackConstants;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * One light tick under the finger (src/lib/tick.ts): Android's own touch feedback, so the phone's touch vibration
 * setting decides (off: nothing happens) and no permission is needed. A plugin of its own, so that the screens can see
 * whether this app has it. Always answered as done: a tick is never worth an error.
 */
@CapacitorPlugin(name = "Tick")
public class TickPlugin extends Plugin {

    @PluginMethod
    public void tick(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            WebView screen = getBridge().getWebView();
            if (screen != null) {
                screen.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK);
            }
            call.resolve();
        });
    }
}
