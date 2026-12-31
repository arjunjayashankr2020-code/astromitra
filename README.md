# AstroMitra

Pan-India, multilingual, privacy-first astrology subscription app — competing with AstroTalk on trust: **no app-scanning, no hidden charges**, anonymous chat, price transparency, and precise Lahiri-sidereal ephemeris calculations (no random guesses).

## Subscription plans
- **Mitra Jyoti** ₹299/mo — 30 included minutes
- **Mitra Nakshatra** ₹699/mo — 120 included minutes
- **Mitra Rajayoga** ₹1,299/mo — 300 included minutes

Target: ₹1,300 crore annual revenue (~19.5 lakh paying subscribers). See [docs/1300cr-growth-roadmap.md](docs/1300cr-growth-roadmap.md).

## Repository layout
- `android/` — Android demo app (native WebView shell, internet permission only). See `android/README.md` for build and install steps.
- `docs/` — growth roadmap and planning documents.

## Notes
- The web app itself is hosted separately; the Android shell loads the published demo URL configured in `android/app/src/main/res/values/strings.xml` (`app_url`).
- Launcher icon PNGs and `gradle-wrapper.jar` are binary files not included in this snapshot; regenerate icons from the AstroMitra logo (gold zodiac-A on midnight) and run `gradle wrapper` once, or open the project in Android Studio which restores the wrapper.
- Login OTP and payments are sandbox/demo until provider credentials (OTP provider, Razorpay) are connected.
