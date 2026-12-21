package com.clozest.customer;

import android.content.Context;
import android.os.CancellationSignal;
import androidx.annotation.NonNull;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException;

/**
 * "Continue with Google" on the email step: Google's own account window (Android's Credential Manager, "Sign in with
 * Google"), which gives back a Google idToken made for this app's web client id and for the one-time number the backend
 * gave (the nonce). The token goes straight to the backend, which checks it; nothing else is read or kept (no name, no
 * photo, no Google id leave this class). Rejected "CANCELLED" when the person closes the window, "UNAVAILABLE" for
 * anything else (no Google services on the phone, no network, a client id Google doesn't know).
 */
@CapacitorPlugin(name = "GoogleSignIn")
public class GoogleSignInPlugin extends Plugin {

    /** One window at a time: a second tap while Google's window is open does nothing more. */
    private boolean open = false;

    @PluginMethod
    public void getIdToken(PluginCall call) {
        String clientId = call.getString("clientId", "");
        String nonce = call.getString("nonce", "");
        if (clientId == null || clientId.isEmpty() || nonce == null || nonce.isEmpty() || getActivity() == null) {
            call.reject("Missing client id or nonce", "UNAVAILABLE");
            return;
        }
        synchronized (this) {
            if (open) {
                call.reject("Already open", "BUSY");
                return;
            }
            open = true;
        }
        Context context = getActivity();
        GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build())
                .build();
        CredentialManager.create(context).getCredentialAsync(
                context,
                request,
                new CancellationSignal(),
                getContext().getMainExecutor(),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse result) {
                        finish();
                        Credential credential = result.getCredential();
                        if (credential instanceof CustomCredential
                                && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                            try {
                                String token = GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken();
                                JSObject answer = new JSObject();
                                answer.put("idToken", token);
                                call.resolve(answer);
                                return;
                            } catch (GoogleIdTokenParsingException e) {
                                // falls through: not a token we can use
                            }
                        }
                        call.reject("Not a Google token", "UNAVAILABLE");
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        finish();
                        if (e instanceof GetCredentialCancellationException) {
                            call.reject("Closed", "CANCELLED");
                        } else {
                            call.reject("Google didn't answer", "UNAVAILABLE");
                        }
                    }
                });
    }

    private synchronized void finish() {
        open = false;
    }
}
