# AstroMitra — Android demo APK

A tiny native Android wrapper (single Activity, Java, no AndroidX, no third-party
libraries) around the hosted AstroMitra web app. It shows a midnight-navy splash
with the gold zodiac-A logo, then loads the web app full-screen in a WebView
(JavaScript + DOM storage + cookies on, file-upload picker supported, Android
back button walks WebView history first, `tel:`/`mailto:`/`upi:` etc. links open
in the right app).

- Package: `com.astromitra.app`
- Version: `0.1.0-demo` (versionCode 1), minSdk 24 (Android 7+), target/compileSdk 34
- Permissions: **INTERNET only** (privacy-first). Cleartext HTTP is disabled.
- Signing: Android **debug** key — installable directly for friend testing,
  not suitable for the Play Store.

## The URL (the one line to change)

The start URL is a single constant in
`app/src/main/res/values/strings.xml`:

```xml
<string name="app_url">https://muse.ai/p/h9UDyZAaxRaVtJG9#LKttlPJDfmDTy7eg9GR4zg</string>
```

That is the owner's published share link, fragment included, exactly as given.
To point the app somewhere else, edit that one line (keep it `https://`) and rebuild.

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
4. The app needs internet; it loads the hosted AstroMitra page. If the link
   ever changes, friends need a newly built APK (see above).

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
