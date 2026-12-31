# AstroMitra PWA — the exact AstroMitra app

This is **the exact AstroMitra app** (same UI, same flow, same features
as the AstroMitra Space app), built to a static bundle GitHub Pages can
serve — and the **same app the Android APK loads**, so PWA and Android
are identical. v0.9.0.

## Flow (exactly as the app)

Opens straight to **Home** (no splash/onboarding gate): header with
language picker (10 languages), Mitra Plans, privacy and Log in;
User / Astrologer / Admin role switcher with Demo-mode badge; hero,
free-first-chat banner, services (Free Kundli, Kundli Matching, Daily
Horoscope, Panchang, Tarot, Numerology, Remedies), Mitra Plans
₹299/₹699/₹1,299, featured Vaishnav Panicker (Palakkad, Kerala) and
the 18-astrologer marketplace. Bottom nav: Home / Chat / Plans /
Horoscope / Kundli / Shop. Wallet, Privacy and Profile (Me) from the
header/profile. Chat & call go through the price-confirmation sheet
(GST-inclusive, plan minutes / free minutes / wallet), then the chat
or call screen, then rating. Plans checkout is the sandbox UPI-first
flow with GST invoice. Login is the optional +91 phone-OTP sheet
(sandbox demo code shown in-app, labelled — no SMS provider yet).
Astrologer and Admin panels work from the role switcher.

Friend-review guest view (demo banner, review checklist, feedback
form, no panels/login — like a shared-link guest): open with
`?review=1`. Feedback submitted there is readable in Admin → Friend
feedback on the same device.

## How it works (honest architecture)

- Source lives in [`../app-src/`](../app-src/): the app's real React
  client (`app-src/src/`) and its real server actions
  (`app-src/server/` — catalog, Lahiri-sidereal astrology engine,
  auth, panels) running **on-device** against a localStorage-backed
  data layer (`app-src/src/local/`). GitHub Pages has no server, so
  profile, kundlis, chats, plan, wallet and panel data persist on
  this device instead of a server. Everything else — screens, flow,
  calculations, prices, demo data — is the same code.
- `index.html` + `app.js` (~1.0 MB) + `app.css` — the built bundle.
  Do not hand-edit; rebuild from `app-src/`.
- AI-written prose (chat replies, greetings, tarot, reading text) has
  no AI server behind Pages: horoscope/kundli/matching use the app's
  built-in deterministic fallbacks from the precisely computed chart
  facts; chat/greeting/tarot use deterministic on-device replies.
- `manifest.webmanifest` — installable (standalone, theme `#081226`).
  The app also injects its manifest/metas at runtime, as in the Space.
- `sw.js` — the app's service worker: offline shell, network-first
  navigations, `version.json` never cached.
- `version.json` — `{version, notes}`, the update signal.
- `tools/make-icons.py` — generates the exact-logo PWA icons (logo
  embedded in the script; PNGs are not stored in this snapshot, CI
  generates them before deploying).

## Update popup, end to end

On every open (and on foreground return) the app fetches
`version.json` (no-store) and compares it with its bundled version.
If newer, the luxury **"New version available — Update now / Later"**
popup appears; Update now reloads to the latest build, Later asks
again next session. After an update lands, a one-time "What's new"
popup confirms it. Installed PWA and Android APK users update the
same way — **no reinstall, no new APK**.

## Releasing an update (no APK needed)

1. Edit `app-src/`, bump `APP_RELEASE.version` in
   `app-src/server/catalog.ts`, rebuild: `cd app-src && bun install &&
   bun run build`.
2. Bump `version` + `notes` in `pwa/version.json` to match, and the
   `CACHE` name in `pwa/sw.js`.
3. Push to `main`. GitHub Actions redeploys `pwa/` to GitHub Pages
   and rebuilds the APK artifact.

A new APK is only needed if the Android *shell* itself changes
(start URL, icon, permissions) — see `../android/README.md`.

## Run locally

```bash
python3 pwa/tools/make-icons.py
python3 -m http.server 8000 --directory pwa
# open http://localhost:8000  (service workers need localhost or HTTPS)
```
