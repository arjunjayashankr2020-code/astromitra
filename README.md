# AstroMitra

Complete Kerala-based Malayalam astrology subscription app (v0.13.2) — Malayalam by default, Kerala Jyotisham, South Indian (Kerala) chart, Kollavarsham panchangam with njattuvela, Dasa Porutham + papa samyam + chovva dosham, thalakkuri. **Guruji** (Palakkad, Kerala) is the only astrologer/agent who speaks to customers — only in Malayalam (Manglish when the customer writes Manglish), in chat and voice (ml-IN TTS + voice input), authentic Malayalam slang (മോനേ, ചുമ്മാ, തള്ളല്ലേ, സീൻ, പണി കിട്ടും, അടിപൊളി, ടെൻഷൻ അടിക്കേണ്ട — documented lexicon in `app-src/src/local/slang.ts`), witty/sarcastic but precise and kind in distress, with exact burst-by-burst voice delivery (teasing slower/lower, questions rising, real pauses). Privacy-first: **no app-scanning, no hidden charges**, anonymous chat, price transparency, precise Lahiri-sidereal ephemeris calculations (no random guesses). Language switcher remains (English/Hindi/etc for UI); Guruji still replies only in Malayalam.

## Subscription plans
- **Mitra Jyoti** ₹299/mo — 30 included minutes
- **Mitra Nakshatra** ₹699/mo — 120 included minutes
- **Mitra Rajayoga** ₹1,299/mo — 300 included minutes

Target: ₹1,300 crore annual revenue (~19.5 lakh paying subscribers). See [docs/1300cr-growth-roadmap.md](docs/1300cr-growth-roadmap.md).

## Android + PWA together in GitHub

One app, two doors — both live in this repo:

- **`pwa/`** — the installable PWA: **the exact AstroMitra app**
  (same UI, same flow, same features — home, Guruji chat & voice call,
  Mitra Plans, horoscope, kundli, matching, panchang, tarot,
  numerology, remedies store, wallet, privacy, profile, astrologer +
  admin panels, 10 languages), built from `app-src/` to a static
  bundle. Opens straight to Home; login is the optional +91 OTP sheet
  (sandbox demo code labelled in-app). Friend-review guest view:
  `?review=1`. See [pwa/README.md](pwa/README.md).
- **`app-src/`** — the app source (React client + server actions
  running on-device against localStorage). `cd app-src && bun install
  && bun run build` rebuilds `pwa/`.
- **`android/`** — a tiny native WebView shell (INTERNET permission only)
  that loads **the same PWA**, so the Android app is identical to the PWA.
  See [android/README.md](android/README.md).
- **`docs/`** — growth roadmap and planning documents.
- **`.github/workflows/build-apk.yml`** — on every push to `main`:
  deploys `pwa/` to GitHub Pages **and** builds the APK as a downloadable
  artifact (Actions tab → latest run → Artifacts → `AstroMitra-demo-apk`).

### Update popup — updates without installing a new APK

On every open, the app fetches `pwa/version.json` (never cached) and
compares it with its bundled version. If a newer version was published,
the luxury popup appears: **"New version available — Update now /
Later"**. *Update now* reloads to the latest build — the user is
updated instantly; *Later* asks again next session. Because the
Android app loads the same PWA, APK users get the identical popup and
never reinstall for a web update. A new APK is only needed if the
Android shell itself changes (start URL, icon, permissions).

**To release an update:** edit `app-src/`, bump `APP_RELEASE.version`
(+ `whatsNew`) in `app-src/server/catalog.ts`, `version` in
`app-src/package.json` and `VOICE_BANK_FILE` in `app-src/src/voice.ts`
to the same value, rebuild (`cd app-src && bun run build`) — the build
fails on a version mismatch and stamps the versioned bundle,
`pwa/version.json` and the service-worker cache itself — then push to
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
