package com.clozest.customer;

import android.os.RemoteException;
import com.android.installreferrer.api.InstallReferrerClient;
import com.android.installreferrer.api.InstallReferrerStateListener;
import com.android.installreferrer.api.ReferrerDetails;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Google Play's install referrer (src/lib/fromSalon.ts readInstallReferrer, once per install): a walk-in who tapped
 * their salon's link (clozest.in/?from=1042) and installed from the website's Download brings that salon's code, so
 * the app can open the salon after sign-up. {@code read} answers {@code {code, clickedAt, final}}: the salon's code only
 * (ReferrerCode; never the referrer), when the link was clicked (ms; the install's start when Play gives no click
 * time; 0 when neither), and {@code final} false when Play's service couldn't be reached this time (the page asks
 * again at the next start). Needs no permission the person sees (the library's own install-referrer binding).
 */
@CapacitorPlugin(name = "InstallReferrer")
public class InstallReferrerPlugin extends Plugin {

    @PluginMethod
    public void read(PluginCall call) {
        InstallReferrerClient client = InstallReferrerClient.newBuilder(getContext()).build();
        try {
            client.startConnection(new InstallReferrerStateListener() {
                private boolean answered;

                @Override
                public void onInstallReferrerSetupFinished(int code) {
                    if (answered) {
                        return;
                    }
                    answered = true;
                    JSObject out = new JSObject();
                    if (code == InstallReferrerClient.InstallReferrerResponse.OK) {
                        try {
                            ReferrerDetails d = client.getInstallReferrer();
                            long clicked = d.getReferrerClickTimestampSeconds();
                            long begun = d.getInstallBeginTimestampSeconds();
                            String salon = ReferrerCode.codeFrom(d.getInstallReferrer());
                            if (salon != null) {
                                out.put("code", salon);
                            }
                            String day = ReferrerCode.dayFrom(d.getInstallReferrer());
                            if (day != null) {
                                out.put("day", day);
                            }
                            out.put("clickedAt", (clicked > 0 ? clicked : begun) * 1000L);
                            out.put("final", true);
                        } catch (RemoteException | RuntimeException e) {
                            out.put("final", false);
                        }
                    } else {
                        // FEATURE_NOT_SUPPORTED (no Play Store) or DEVELOPER_ERROR: there never will be one. Anything
                        // else (SERVICE_UNAVAILABLE, the Play Store updating): try again next start
                        boolean never = code == InstallReferrerClient.InstallReferrerResponse.FEATURE_NOT_SUPPORTED
                                || code == InstallReferrerClient.InstallReferrerResponse.DEVELOPER_ERROR;
                        out.put("final", never);
                    }
                    client.endConnection();
                    call.resolve(out);
                }

                @Override
                public void onInstallReferrerServiceDisconnected() {
                    if (answered) {
                        return;
                    }
                    answered = true;
                    JSObject out = new JSObject();
                    out.put("final", false);
                    call.resolve(out);
                }
            });
        } catch (RuntimeException e) {
            JSObject out = new JSObject();
            out.put("final", false);
            call.resolve(out);
        }
    }
}
