# AstroMitra

Pan-India, multilingual, privacy-first astrology subscription app — competing with AstroTalk on trust: **no app-scanning, no hidden charges**, anonymous chat, price transparency, and precise Lahiri-sidereal ephemeris calculations (no random guesses).

## Subscription plans
- **Mitra Jyoti** ₹299/mo — 30 included minutes
- **Mitra Nakshatra** ₹699/mo — 120 included minutes
- **Mitra Rajayoga** ₹1,299/mo — 300 included minutes

Target: ₹1,300 crore annual revenue (~19.5 lakh paying subscribers). See [docs/1300cr-growth-roadmap.md](docs/1300cr-growth-roadmap.md).

## Android + PWA together in GitHub

One app, two doors — both live in this repo:

- **`pwa/`** — the installable PWA shell (midnight/gold, standalone,
  offline-capable): splash screen → onboarding (first run) → login with
  mobile number (demo OTP, no SMS sent yet) or guest → the full
  AstroMitra home **inside the PWA** (daily horoscope teaser,
  astrologers with demo chat, Mitra Plans with demo checkout,
  Kundli/Panchang/Matching entry cards, profile) — no external
  redirect after login.
  See [pwa/README.md](pwa/README.md).
- **`android/`** — a tiny native WebView shell (INTERNET permission only)
  that loads **the same PWA**, so the Android app is identical to the PWA.
  See [android/README.md](android/README.md).
- **`docs/`** — growth roadmap and planning documents.
- **`.github/workflows/build-apk.yml`** — on every push to `main`:
  deploys `pwa/` to GitHub Pages **and** builds the APK as a downloadable
  artifact (Actions tab → latest run → Artifacts → `AstroMitra-demo-apk`).

### Update popup — updates without installing a new APK

On every open, the shell fetches `pwa/version.json` (never cached) and
compares it with the version the device last saw. If a newer version was
published, a luxury popup appears: **"New version available — Update now /
Later"**. *Update now* clears the service-worker caches, activates the new
service worker and reloads — the user is updated instantly. First open
never shows the popup; *Later* asks again next open. Because the Android
app loads the same PWA layer, APK users get the identical popup and never
reinstall for a web update. A new APK is only needed if the Android shell
itself changes (start URL, icon, permissions).

**To release an update:** edit the app, bump `version`/`notes` in
`pwa/version.json`, bump `CACHE_NAME` in `pwa/sw.js` to match, push to
`main`. That's it.

### One-time setup: enable GitHub Pages

1. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push to `main` (or run the workflow manually from the Actions tab).
3. The PWA goes live at `https://arjunjayashankr2020-code.github.io/astromitra/`.
4. The Android app already points at it: the one `app_url` line in
   `android/app/src/main/res/values/strings.xml` is that Pages URL.
   After login the home page opens inside the PWA itself — there is
   no external demo link anywhere in the app.

> **Private-repo note:** GitHub Pages for a **private** repository requires
> a paid plan (GitHub Pro/Team/Enterprise). This repo is public by the
> owner's choice, so Pages works on the free plan.

### Sharing the APK

Download `AstroMitra-demo-apk` from the Actions run (or build locally per
`android/README.md`), unzip, and send `app-debug.apk` to friends. They tap
it, allow "install from this source" once, and they're in. Web updates
then arrive automatically via the update popup — send the APK only once.

## Notes
- Launcher/PWA icon PNGs and `gradle-wrapper.jar` are binary files not
  stored in this snapshot; CI regenerates icons (`pwa/tools/make-icons.py`
  plus the workflow's Android icon step) and the Gradle wrapper, or open
  `android/` in Android Studio which restores the wrapper.
- Login OTP and payments are sandbox/demo until provider credentials
  (OTP provider, Razorpay) are connected.
