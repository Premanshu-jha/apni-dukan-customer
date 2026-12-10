import type { CapacitorConfig } from '@capacitor/cli'

/**
 * The Play Store app: this same website inside an Android app (Capacitor). `npm run android` builds the website for
 * the app (APP_BUILD=true, see vite.config.ts) and copies it into android/. Behaviour that differs between the app
 * and the website asks isApp() (src/lib/platform.ts).
 */
const config: CapacitorConfig = {
  appId: 'com.clozest.customer',
  appName: 'Clozest',
  webDir: 'dist',
  // Marks the app's web view (src/lib/platform.ts appShellWithoutBridge): on a phone whose Android System WebView is
  // too old for Capacitor's start-up, the page knows it is the app and asks for that update, instead of running as
  // the website
  appendUserAgent: 'ClozestAndroidApp',
  server: {
    // The app's pages load from its own files under an address of the app's own, never loaded from the internet
    // (no DNS record exists for it, so nobody can serve a page there). The backend's CORS list and the Turnstile
    // widget see app.clozest.in; the website clozest.in is a separate static page that never calls the API. Links to
    // clozest.in (a salon's page shared on WhatsApp) still open in the app: the AndroidManifest claims them, and
    // main.tsx turns them into a screen (linkTarget). Changing this address is a native change, and the app's saved
    // data (sign-in, saved places, language) belongs to it: everyone signs in again once after the update.
    hostname: 'app.clozest.in',
    androidScheme: 'https',
  },
  android: {
    // The app's dark background behind the system bars and while it starts
    backgroundColor: '#0a1f44',
  },
  plugins: {
    SystemBars: {
      // Light icons on the dark bars; the app is kept below the status bar (index.html has no viewport-fit=cover in
      // the app's build)
      style: 'DARK',
      insetsHandling: 'css',
    },
    PushNotifications: {
      // Android shows a message itself only while the app is in the background; open, the app refreshes instead
      presentationOptions: [],
    },
    // Screen updates (src/lib/appUpdates.ts, "App updates" in the README): the app asks our backend itself, never
    // Capgo's cloud, and sends nothing anywhere else (no stats). A bundle is installed only if it was signed with our
    // private key (CI's secret); the public key comes from the GitHub variable CAPGO_PUBLIC_KEY when the app is built.
    // Without it the app downloads no screen updates at all.
    CapacitorUpdater: {
      autoUpdate: false,
      updateUrl: '',
      statsUrl: '',
      channelUrl: '',
      publicKey: process.env.CAPGO_PUBLIC_KEY?.trim() || undefined,
      // New screens that don't start (notifyAppReady not called within 10 s) go back to the previous ones by themselves
      appReadyTimeout: 10000,
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      // A new app from the Play Store starts with its own screens (it may be newer than any downloaded)
      resetWhenUpdate: true,
      shakeMenu: false,
      allowShakeChannelSelector: false,
      allowPreview: false,
    },
  },
}

export default config
