package com.clozest.customer;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.phone.SmsRetriever;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Status;

/**
 * Filling the SMS code from the SMS itself (src/lib/smsCode.ts), with two Google APIs started together by
 * {@code start}, each watching for 5 minutes, neither needing an SMS permission:
 * <ul>
 *   <li><b>SMS Retriever</b> (no prompt): Google Play services hands over an SMS that contains this app's
 *       11-character hash (the backend adds it once the DLT template with the hash is approved).</li>
 *   <li><b>SMS User Consent</b> (the fallback, and the only path while SMS have no hash): Google shows its own prompt
 *       with the message; only if the person taps Allow does the app get that one message.</li>
 * </ul>
 * Only our own SMS counts (SmsCodeText): its code, digits only, goes to the page as an "sms" event; the message itself
 * never leaves this class. Any other message (a bank's code, a fake SMS) is dropped and listening goes on, so our SMS
 * still comes through.
 * An SMS with the hash reaches both. So Google's prompt waits {@code PROMPT_AFTER_MS} first: if the Retriever
 * delivers in that time the prompt is dropped, and once a message was delivered nothing more is shown until the next
 * {@code start}. At most one message (and at most one prompt) per start. Any sender (DLT headers differ by operator,
 * like JX-CLOZST-S). Denied, timed out, no Play services: nothing is sent, and typing works as always. {@code stop}
 * stops listening (the code screen closed).
 */
@CapacitorPlugin(name = "SmsCode")
public class SmsCodePlugin extends Plugin {

    private static final int GRANTS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION;

    /** How long Google's prompt waits for the SMS Retriever to deliver the same SMS without one. */
    private static final long PROMPT_AFTER_MS = 2000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private ActivityResultLauncher<Intent> consent;
    /** A message was delivered (or a prompt shown) since the last start: nothing more until the next one. */
    private boolean done;
    /** Google's prompt, waiting out PROMPT_AFTER_MS. */
    private Runnable promptLater;
    private BroadcastReceiver receiver;
    /** Google's prompt, waiting for the app to come back to the front (it is never opened over another app). */
    private Intent waitingPrompt;
    private boolean resumed;

    @Override
    public void load() {
        // Registered while the activity is being created, as Android requires
        consent = getActivity().registerForActivityResult(new ActivityResultContracts.StartActivityForResult(),
                this::onConsent);
    }

    @PluginMethod
    public void start(PluginCall call) {
        listen();
        try {
            watch();
            call.resolve();
        } catch (RuntimeException e) {
            // No Google Play services on this phone
            unlisten();
            call.reject("Google Play services can't watch for the SMS", "UNAVAILABLE");
        }
    }

    /** Starts both APIs (one message each). Throws when Play services are missing. */
    private void watch() {
        // No prompt, only for an SMS with this app's hash (none until the backend sends it): failing is fine
        SmsRetriever.getClient(getContext()).startSmsRetriever();
        // null: any sender (the header the SMS comes from differs by operator)
        SmsRetriever.getClient(getContext()).startSmsUserConsent(null)
                .addOnFailureListener(e -> unlisten());
    }

    /** Another message than ours was delivered: listen again for ours (each API gives one message per start). */
    private void listenAgain() {
        listen();
        try {
            watch();
        } catch (RuntimeException e) {
            unlisten();
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        unlisten();
        cancelPromptLater();
        waitingPrompt = null;
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        resumed = true;
        if (waitingPrompt != null) {
            Intent prompt = waitingPrompt;
            waitingPrompt = null;
            showPrompt(prompt);
        }
    }

    @Override
    protected void handleOnPause() {
        resumed = false;
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        unlisten();
        cancelPromptLater();
        waitingPrompt = null;
        super.handleOnDestroy();
    }

    private void listen() {
        unlisten();
        cancelPromptLater();
        waitingPrompt = null;
        done = false;
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                onBroadcast(intent);
            }
        };
        // Only Google Play services may send it (SEND_PERMISSION); exported, since it comes from another app
        ContextCompat.registerReceiver(getContext(), receiver, new IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION),
                SmsRetriever.SEND_PERMISSION, null, ContextCompat.RECEIVER_EXPORTED);
    }

    private void unlisten() {
        if (receiver == null) {
            return;
        }
        try {
            getContext().unregisterReceiver(receiver);
        } catch (IllegalArgumentException e) {
            // Not registered any more
        }
        receiver = null;
    }

    @SuppressWarnings("deprecation")
    private void onBroadcast(Intent intent) {
        if (!SmsRetriever.SMS_RETRIEVED_ACTION.equals(intent.getAction())) {
            return;
        }
        Bundle extras = intent.getExtras();
        Status status = extras == null ? null : (Status) extras.getParcelable(SmsRetriever.EXTRA_STATUS);
        if (status == null || done) {
            return;
        }
        if (status.getStatusCode() != CommonStatusCodes.SUCCESS) {
            // 5 minutes gone (both started together, so both are over): listening ends, a prompt already waiting
            // out PROMPT_AFTER_MS still shows
            if (promptLater == null) {
                unlisten();
            }
            return;
        }
        String message = extras.getString(SmsRetriever.EXTRA_SMS_MESSAGE);
        if (message != null) {
            // The SMS Retriever: the SMS had this app's hash. No prompt, and none for the same SMS from User Consent
            String code = SmsCodeText.codeFrom(message);
            if (code == null) {
                // Not our wording (a fake SMS with our hash): dropped, and listening goes on
                listenAgain();
                return;
            }
            finish();
            send(code);
            return;
        }
        Intent prompt = extras.getParcelable(SmsRetriever.EXTRA_CONSENT_INTENT);
        if (prompt == null || !fromGooglePlayServices(prompt) || promptLater != null) {
            return;
        }
        // User Consent: first give the Retriever a moment to deliver the same SMS without a prompt
        promptLater = () -> {
            promptLater = null;
            if (done) {
                return;
            }
            finish();
            if (resumed) {
                showPrompt(prompt);
            } else {
                // In the background (the person went to read the SMS): shown when they come back
                waitingPrompt = prompt;
            }
        };
        main.postDelayed(promptLater, PROMPT_AFTER_MS);
    }

    /** One message per start: listening ends. */
    private void finish() {
        done = true;
        cancelPromptLater();
        unlisten();
    }

    private void cancelPromptLater() {
        if (promptLater != null) {
            main.removeCallbacks(promptLater);
            promptLater = null;
        }
    }

    /** Only the digits cross to the page, never the message. */
    private void send(String code) {
        JSObject out = new JSObject();
        out.put("code", code);
        notifyListeners("sms", out);
    }

    /** Only Google Play services' own prompt, never with rights to the app's files (whatever flags it carries). */
    private boolean fromGooglePlayServices(Intent prompt) {
        ComponentName target = prompt.resolveActivity(getContext().getPackageManager());
        if (target == null || !"com.google.android.gms".equals(target.getPackageName())) {
            return false;
        }
        prompt.setFlags(prompt.getFlags() & ~GRANTS);
        return true;
    }

    private void showPrompt(Intent prompt) {
        try {
            consent.launch(prompt);
        } catch (RuntimeException e) {
            // Couldn't be opened: typing the code works as always
        }
    }

    private void onConsent(ActivityResult result) {
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null) {
            return;   // Denied: nothing is sent
        }
        String code = SmsCodeText.codeFrom(data.getStringExtra(SmsRetriever.EXTRA_SMS_MESSAGE));
        if (code == null) {
            // Allowed, but not our SMS (a bank's code): dropped, and listening goes on for ours
            listenAgain();
            return;
        }
        send(code);
    }
}
