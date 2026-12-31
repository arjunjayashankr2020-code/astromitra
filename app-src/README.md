# AstroMitra app source

The exact AstroMitra app — same UI, same flow, same features — as
static-hostable source. Builds into `../pwa/` (the GitHub Pages PWA
the Android APK also loads).

- `src/` — the app's React client (App, auth, plans, panels, review,
  pwa, i18n in 10 languages, theme), plus `src/api.ts` (local action
  client) and `src/local/` (on-device data layer + SDK stand-ins).
- `server/` — the app's server actions, catalog (18 astrologers,
  plans ₹299/₹699/₹1,299, products, places), Lahiri-sidereal
  astrology engine, phone-OTP auth and astrologer/admin panel logic,
  running on-device against localStorage instead of a server DB.
- `index.html` — page template (same head as the app).
- `build.mjs` — Bun + Tailwind build to `../pwa/app.js` + `app.css`.

Build:

```bash
bun install
bun run build
```

Release: bump `APP_RELEASE.version` in `server/catalog.ts`, rebuild,
then bump `../pwa/version.json` and the `CACHE` name in
`../pwa/sw.js` to match and push `main`. Users get the in-app update
popup on next open — no reinstall, no new APK.
