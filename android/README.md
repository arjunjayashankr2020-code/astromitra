# AstroMitra — Android demo APK

A tiny native Android shell (single Activity, Java, no AndroidX, no third-party
libraries) that behaves **exactly like the PWA**: it loads the same live hosted
AstroMitra web app full-screen in a WebView, so the Android app and the
browser/PWA version are the same app. It shows a midnight-navy splash with the
gold zodiac-A logo, then the web app (JavaScript + DOM storage + cookies —
including third-party — on, service workers allowed, file-upload picker
supported, Android back button walks WebView history first, `upi:`/`tel:`/
`mailto:`/`whatsapp:` etc. links open in the right app, status/navigation bars
in the theme midnight `#0B1026`). If there is no network on open, a branded
offline screen with a **Retry** button is shown instead of a blank page.

- Package: `com.astromitra.app`
- Version: `0.3.0-demo` (versionCode 3), minSdk 24 (Android 7+), target/compileSdk 34
- Permissions: **INTERNET only** (privacy-first). Cleartext HTTP is disabled.
- Signing: Android **debug** key — installable directly for friend testing,
  not suitable for the Play Store.

## The URL (the one line to change)

The start URL is a single constant in
`app/src/main/res/values/strings.xml`:

```xml
<string name="app_url">https://muse.ai/p/h9UDyZAaxRaVtJG9#LKttlPJDfmDTy7eg9GR4zg</string>
```

That is the owner's published live demo link, fragment included, exactly as
given. **Once GitHub Pages is enabled** (see the root `README.md`), change
that one line to the Pages URL —
`https://arjunjayashankr2020-code.github.io/astromitra/` — so the APK loads
the PWA shell from `pwa/` in this repo, rebuild, and send that APK once.
From then on the Android app and the installed PWA are literally the same
shell, and every update arrives via the PWA update popup with no reinstall.

## Updates: automatic via the live link, no reinstall, no native popup

The APK is a PWA-equivalent shell around the live link, so **web-app updates
happen automatically without installing a new APK**:

- Every cold open clears the WebView HTTP/resource cache (cookies and DOM
  storage/localStorage are **not** touched, so guest demo state persists) and
  loads the main document with revalidation (`Cache-Control: no-cache`)
  headers, with cache mode `LOAD_DEFAULT` — never cache-only. Users are
  never trapped on a stale build.
- The **update popup comes from the web app/PWA layer itself**, identical in
  the APK and in a browser. There is deliberately **no separate native
  update dialog** and no native version check in the shell.
- Service workers are allowed in the WebView (the shell installs a
  pass-through `ServiceWorkerClient` that never blocks or rewrites requests),
  so the web app's service worker registers and updates as it would in Chrome.
  Honest limitation: service-worker behaviour inside Android WebView is close
  to Chrome's but not identical in every edge case (e.g. background sync /
  push are not available to a plain WebView the way they are to an installed
  Chrome PWA, and WebView storage is per-app, separate from Chrome's).
- A new APK is only needed if the **shell itself** changes: the URL, icon,
  permissions, or native behaviour. Publishing a new web version never
  requires one — send friends this APK once.

## Rebuild

On this VM (toolchain lives in `~/workspace/android-toolchain/`: Temurin JDK 17,
Android SDK platform 34 + build-tools 34.0.0 + platform-tools, Gradle 8.7):

```bash
cd ~/workspace/astromitra-android
python3 build-demo.py
cp app/build/outputs/apk/debug/app-debug.apk ~/workspace/your_files/AstroMitra-demo.apk
```

`build-demo.py` is just `./gradlew assembleDebug --no-daemon` plus this VM's
egress-proxy/IPv4 workarounds (it reads the proxy from the environment and does
not leave credentials on disk). On a normal machine with JDK 17 + Android SDK
installed, plain `./gradlew assembleDebug` works.

Note on the SDK install: `sdkmanager` could not be used directly here (the VM's
proxy/MITM CA and IPv6 source-address quirks break plain Java networking), so the
SDK packages were downloaded with curl from `dl.google.com` and unpacked into
`~/workspace/android-toolchain/android-sdk/`, with license hashes written to
`android-sdk/licenses/`. The result is the same layout sdkmanager would produce.

## How friends install it

1. Send them `AstroMitra-demo.apk` (WhatsApp, Drive, email, …).
2. They tap the file. Android will ask to allow installs from that app
   (WhatsApp/browser/Files): **Settings → Allow from this source** — this is
   normal for any APK installed outside the Play Store.
3. Google **Play Protect** may warn "unknown app / not scanned" or ask
   "Install anyway?" — also normal for a debug-signed demo that isn't on the
   Play Store. It does not mean the app is malicious; it means Google hasn't
   reviewed it. Tap **Install anyway / More details → Install anyway**.
4. The app needs internet; it loads the hosted AstroMitra page. Web-app
   updates arrive automatically in place (see "Updates" above) — no
   reinstall, and the update popup they see is the web app's own, same as
   the PWA. Only if the link itself ever changes do friends need a newly
   built APK.

## What a Play Store release would additionally need

- A **release keystore** (keep it backed up forever — losing it means you can
  never update the app under the same listing), signing config in
  `app/build.gradle`, and Play App Signing enrolment.
- An **AAB** instead of an APK: `./gradlew bundleRelease`.
- A **Play Console** developer account (one-time $25), identity verification,
  store listing (icon, screenshots, description), privacy policy URL, data-safety
  form, content rating, and target-API compliance.
- Realistically also: remove `debuggable`, bump versionCode/versionName per
  release, and consider a proper TWA (Trusted Web Activity) or native features
  (push notifications etc.) — a plain WebView wrapper can face Play policy
  scrutiny if it adds no native value ("minimum functionality" policy).
