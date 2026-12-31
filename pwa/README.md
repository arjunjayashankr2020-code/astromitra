# AstroMitra PWA

The installable web app shell — the **same app** the Android APK loads.
Luxury midnight/gold **splash screen → 3-slide onboarding (first run) →
login with mobile number → home**, install prompt (small link on the login
screen), offline shell, and the **update popup**: when a new version is published, users see
"New version available → Update now / Later" the next time they open the
app, and the update applies instantly. **No new APK, no reinstall.**

## How it works (honest architecture)

- `index.html` + `styles.css` + `app.js` — branded shell, no frameworks.
- **Flow:** splash (~1.8s, tap to skip) → onboarding on first run only
  (`localStorage astromitra.onboarded`; precise Lahiri astrology,
  privacy-first, subscription + 10 languages; English/Hindi/Malayalam
  selector) → login with a +91 mobile number and a 6-digit OTP, or
  "Continue as guest" → home. Returning users go splash → home (or login
  if logged out). Logout is on the brief welcome screen; `?logout=1`,
  `?reset=1` (logout + onboarding again) and `?onboarding=1` also work.
- **OTP is demo/sandbox:** no SMS provider is connected yet, so the UI
  says plainly that no SMS is sent and any 6 digits are accepted. Session
  is stored in `localStorage astromitra.session`. Wire a real provider
  (MSG91/Twilio/Firebase + DLT) before production launch.
- The live AstroMitra app itself is hosted at the published demo URL
  (the home step navigates there). It is **not** embedded in
  an iframe: the hosting page may send `X-Frame-Options` /
  `Content-Security-Policy: frame-ancestors` headers that block embedding,
  which would show a blank screen. Navigation always works. When the full
  web app is hosted from this repo (GitHub Pages), the shell and the app
  become one and this navigation step goes away.
- `manifest.webmanifest` — installable (standalone, theme `#0B1026`).
- `sw.js` — service worker: caches the shell for offline launch,
  network-first navigations, `version.json` is never cached.
- `version.json` — `{version, notes}`, the update signal.
- `tools/make-icons.py` — generates `icons/icon-192.png`, `icon-512.png`,
  `icon-512-maskable.png`. PNGs are binaries and are not stored in this
  repo snapshot; CI generates them before deploying (drawn gold-A logo),
  or run locally with the real logo:
  `python3 pwa/tools/make-icons.py path/to/logo.webp`

## Update popup, end to end

1. On **every open**, `app.js` fetches `version.json` with `no-store`
   (never from cache) and compares it with the version stored in
   `localStorage` (`astromitra.seenVersion`).
2. First ever open: the version is recorded silently — **no popup**.
3. Same version: nothing happens.
4. Newer version: luxury popup shows the version + release notes.
   - **Update now** — records the new version, clears service-worker
     caches, tells the waiting service worker to `SKIP_WAITING`, reloads.
     The user is on the new version immediately.
   - **Later** — dismissed for this session only; asked again next open.

## Releasing an update (no APK needed)

1. Edit the shell/app files.
2. Bump `version` + `notes` in `pwa/version.json`.
3. Bump `CACHE_NAME` in `pwa/sw.js` to match (e.g. `astromitra-shell-v0.4.0`).
4. Push to `main`. GitHub Actions redeploys the PWA to GitHub Pages.
5. Every installed PWA **and** every Android APK user gets the popup on
   next open. Nobody reinstalls anything.

A new APK is only needed if the Android *shell* itself changes (start URL,
icon, permissions) — see `../android/README.md`.

## Run locally

```bash
python3 pwa/tools/make-icons.py            # or pass the logo path
python3 -m http.server 8000 --directory pwa
# open http://localhost:8000  (service workers need localhost or HTTPS)
```
