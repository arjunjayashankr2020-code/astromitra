# AstroMitra QA Audit — v0.13.1 (bug-fix sweep)

Date: 2027-01-02 · Auditor: Muse (headless Chromium + code review) · Test data only
Live before sweep: https://arjunjayashankr2020-code.github.io/astromitra/ — `version.json` = 0.13.1
GitHub head before sweep: `53c8b2baef2dc39820d6edc8ef82b6d0f361e3a7` (main)
Local staging sampled files hash-identical to remote main before edits (App.tsx, catalog.ts,
package.json, version.json, index.html ×2, build.mjs, theme.css).

Scope guard: Guruji persona/brain/voice NOT changed (owner pause). No redesign, no paid/key features.

## Method
- Existing suite first: `cd app-src && bun test tests/` → **229 pass, 0 fail, 2827 expect()** (8 files).
- Headless Chromium (chrome-headless-shell, CDP) serving local `pwa/`, mobile emulation
  360/390/430px, scripted clicks/fills, console/exception capture, horizontal-overflow,
  tap-target (<44px) and unlabeled-control measurement per screen, screenshots in
  `qa-screenshots-0.13.1/`.
- Code review of App.tsx / plans.tsx / auth.tsx / theme.css / build.mjs / sw.js / actions.ts.
- Update popup simulated by serving a newer `version.json` (99.0.0) to the 0.13.1 bundle.

## Flows run (before fixes)
Home 360/390/430 · language switch Malayalam→English→Hindi · plans (monthly/yearly toggle,
subscribe while logged out) · horoscope (sign + weekly) · kundli (empty submit, test-data submit
1995-06-15) · matching/porutham open+submit-empty · panchangam · tarot open · numerology open ·
calculation-method · shop add-to-cart + cart drawer · chat list → price confirm → begin → send
Malayalam message → reply rendered · call confirm → begin → end · login OTP sandbox (phone +
consent + send → OTP entry screen, resend timer) · profile/me · wallet + top-up packs ·
privacy · astrologer panel · admin panel · friend review `?review=1` (no role tabs/panels) ·
`?voicetest=1` · update popup (simulated newer version) + Later dismiss.
Console: **0 JS exceptions** across all flows. Only network error: Google Fonts stylesheet
(no network route in sandbox; falls back to system fonts — see L2). No black/blank screens.

## Issues

### Critical
- None found.

### High
- **H1 Header horizontal overflow at 360px and 430px.** Home `scrollWidth` 388/360 and 693/430.
  At ≥430px header labels (language/plans/login) appear (`min-[430px]:inline`) and push
  privacy/login/profile off-screen; at 360px logo wordmark + 5 icon buttons overflow.
  Role-switcher tabs also wider than 360px. Screenshot: `qa-screenshots-0.13.1/home-430.png`.
- **H2 Release build does not emit the versioned assets the page loads.** `build.mjs` writes
  `pwa/app.js`/`app.css` + copies template `index.html` referencing `app.0.13.1.js`, and copies
  a hard-coded `voice-bank.0.13.1.js`. Versioned copies, `version.json`, SW `CACHE` are manual
  steps — one missed copy ships a stale/missing bundle or an update loop.

### Medium
- **M1 Tap targets below 44px.** Global min-height is 36px (`2.25rem`); home alone has 32
  controls <44px (header icons 36×36, language/topic chips, role tabs 32px tall).
- **M2 `<html lang>` always `ml`.** Six effects force `document.documentElement.lang = "ml"`
  regardless of chosen UI language — screen readers pronounce English/Hindi UI as Malayalam.
- **M3 Pinch zoom disabled.** `user-scalable=no` in viewport meta (WCAG failure).
- **M4 Horoscope sign names English in Malayalam UI** (Mesha/Aries…) while home uses മേടം etc.
- **M5 Home search is a dead end.** Tapping it navigates to the astrologers view on focus
  (keyboard/focus lost); that view has no search box and ignores the typed term.
- **M6 Future birth dates accepted.** Kundli/matching/profile DOB inputs have no `max`;
  server zod checks only string length — a 2999 DOB produces a "kundli".
- **M7 English aria-labels in Malayalam UI:** dialog "Close" ×3, cart quantity/remove,
  tarot "card N", "Panchang date".

### Low
- **L1** Bottom-nav "മിത്ര പ്ലാനുകൾ" label truncates with ellipsis at 390px.
- **L2** Fonts load from Google Fonts CDN — console error + fallback fonts offline/first paint;
  no bundled Malayalam font. (Self-hosting is a bigger change; left open.)
- **L3** Calculation-method page body is English-only in Malayalam UI.
- **L4** Subscribe while logged out opens a login prompt without restating plan/price in the
  sheet body (header does show it). Left as-is after check — see retest notes.

### Not tested
- Real-device behaviour: iPhone/Android WebView paint, TTS voice playback, mic input,
  install prompt, push — headless only. Voice *audio* not heard; `?voicetest=1` page load only.
- OTP code verification completion (reached OTP entry; sandbox code entry retested after fix —
  see below), real payments/Razorpay, real OTP provider (sandbox by design).
- Full kundli/matching numeric accuracy (covered by existing unit suite, not re-derived here).
- All 10 UI languages end-to-end (Malayalam default + English + Hindi spot-checked).
- Screen-reader pass (labels measured programmatically only), dark-mode visual pass,
  landscape/tablet widths, slow-network/offline SW behaviour beyond code review.

## Fix + retest results
_(updated after fixes — see git history / final section below)_

### Results (v0.13.2)
- **Fixed:** H1, H2, M1–M7, L1, L3 (Malayalam intro on method page; detail rows remain English).
- **Still open:** L2 (Google Fonts CDN; no bundled Malayalam font), L4 (checked: sheet header
  shows plan + price, body prompts login — acceptable, no change), method-page detail rows
  English-only, real-device/voice items under Not tested.
- **Tests:** before 229 pass / 0 fail (2827 expect, 8 files) → after **242 pass / 0 fail
  (2852 expect, 9 files)**, incl. 13 new regression tests in `app-src/tests/qa-0.13.2.test.ts`.
- **Headless retest (fixed build):** home 360/390/430 no horizontal overflow
  (scrollWidth == innerWidth; was 388/360 and 693/430), home controls <44px: 32 → 0 after
  header-chip widening (3 remaining at first retest, then fixed + rebuilt + deep retest clean),
  0 JS exceptions across flow + deep scripts, horoscope shows ചിങ്ങം/Simha, `html lang="en"`
  after switching to English, home search keeps focus and Enter opens astrologers with a
  no-match note, sandbox OTP verify completes (masked phone in header), update popup +
  Later still works, review/voicetest load, chat/call/kundli/matching/panchang/tarot/
  numerology/shop/cart/wallet/profile/privacy/panels all render.
- **Build proof:** `bun run build` stamps `app.0.13.2.js/.css`, `voice-bank.0.13.2.js`,
  `version.json` 0.13.2 and SW `CACHE astromitra-v0.13.2` from `APP_RELEASE`; it fails if
  package.json/voice.ts disagree.
- Screenshots: `qa-screenshots-0.13.1/` locally (PNGs are binary and excluded from the
  text snapshot push).
