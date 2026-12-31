# AstroMitra PWA v0.7.0 — QA Report (launch-eve test)

- **Date:** 2027-01-01 (IST) · **Build:** staging `pwa/` = live https://arjunjayashankr2020-code.github.io/astromitra/ (md5-identical for index.html, app.js, styles.css, sw.js, manifest, version.json; all HTTP 200; live version.json = 0.7.0)
- **Mode:** REPORT ONLY. No code changed. Test data only (fake number 9876543210, demo OTP).
- **Methods actually run:** full code read (index 393 / styles 277 / app.js 1150 / sw.js 84 lines); `node --check` app.js + sw.js (both OK); jsdom simulation of the real files — **67/67 checks PASS, 0 console/eval errors** across fresh/returning/guest/phone/corrupt-storage/update/offline/install-denied scenarios; curl of 9 live URLs; contrast ratios computed from CSS tokens; touch-target sizes from CSS; layout arithmetic for 360/390/430px; i18n key parity (138/138/138 EN/HI/ML).
- **Not tested** (see end): real devices/browsers, visual rendering, screen readers, real install/SW lifecycle, Android WebView.

## What works (verified in simulation)
Splash→onboarding (Next/Skip/swipe code)→login→OTP→home; guest; returning user splash→home; 18 astrologer cards, 6 live row, 3 plans, 12 sign buttons, 8 topic + 11 language chips; search (name/topic/native-language), filters, empty state + Clear filters; favourites toggle+persist; demo chat send/reply, XSS rendered as text; call/tool/checkout/privacy sheets; checkout stores plan, hides free pill; theme system/light/dark persist; HI/ML shell translation; logout, reset, `?logout=1`, `?reset=1`; corrupt session JSON → login, no crash; update sheet shows/holds splash/Later proceeds; first-open no popup; offline banner + back-online toast; Esc closes sheet/chat; offline astrologers' Chat/Call disabled (3); masked phone in profile; resend 30s countdown.
**Tap counts:** first-time to featured chat ≈ 4 taps + scroll (skip splash, Skip, guest, Chat); phone login = 4 taps + typing; returning daily user = 0 taps to Home, 1 tap + scroll to chat; subscribe = 5 taps; main action (Chat) is below the horoscope card — not visible in first 3 seconds without scrolling on a typical phone (layout inference, not visually tested).

## Issues

| ID | Screen | Problem | Steps | Expected vs actual | Severity | Fix |
|---|---|---|---|---|---|---|
| QA-01 | Login/OTP/Profile | Demo OTP `123456` printed on screen; any number "logs in"; session never expires and is barely validated | Login as any valid-format number; separately seed session `{ts:1}` (1970), `{type:'admin'}`, `{type:'phone'}` (no phone) | Expected: real OTP, expiry, validated session. Actual: all accepted → home; missing-phone session shows blank profile name | **Critical** (production) | Real OTP provider + server session with expiry; validate session shape; remove printed OTP |
| QA-02 | Tools/Chat/Call/Plans | Core value not functional: Kundli/Matching/Panchang/Tarot/Numerology show no result, chat is 5 canned replies, call places nothing, checkout takes no payment | Open each service → Continue; chat 6+ messages; subscribe | Expected (launch): working product. Actual: honest demo sheets (labelling is good — no fake results) | **Critical** (production) | Connect Lahiri engine, real astrologers, Razorpay; or launch explicitly as demo/friend review |
| QA-03 | Login/Profile/Privacy | "Terms of Service and Privacy Policy" is dead plain text (no links/pages); privacy sheet ticks "Delete my data ✓" but no delete function exists | Tap terms text; open privacy sheet, look for delete | Expected: readable terms/privacy, working deletion. Actual: nothing tappable; claim without feature | **High** | Add Terms/Privacy pages + links; add real delete-my-data (clear all keys) or remove tick |
| QA-04 | Profile/Logout/Reset | Logout/reset clear only session (+onboarded); plan, favourites, rashi, language, theme persist and are inherited by next user/guest on same device | Subscribe, logout, Continue as guest | Expected: clean slate / per-account data. Actual: guest profile shows previous user's "Mitra Jyoti · 30 min" (verified) | **High** | Clear user-scoped keys on logout/reset, or partition per account; confirm before reset |
| QA-05 | All | No history integration: tabs/sheets/chat/OTP push no state (`history.length` stays 1) | Open chat/sheet/OTP, press browser/Android Back | Expected: Back closes sheet/chat, returns OTP→login. Actual (code-inferred): Back exits app/page | **High** | pushState/popstate handling for screens, sheets, chat; test in Android WebView |
| QA-06 | All (HI/ML) | "10 languages" claim vs 3 UI languages; sheets, chat replies, tool/checkout text, horoscope teasers, featured bio, expertise, aria-labels stay English in HI/ML | Switch to हिन्दी/മലയാളം, open Kundli sheet, read horoscope, chat | Expected: full localisation. Actual: shell translated (138 keys ×3, parity OK), content English (verified horoscope) | **High** | Localise sheet/chat/teaser strings; soften claim to "3 now, 10 coming" until true |
| QA-07 | Sheets/Chat/Filters | Dialogs claim `aria-modal` but no focus trap; focus not returned on close (stays on hidden close/chat input); chip & sign-button re-render drops focus to BODY | Keyboard/SR: open sheet, Tab, close; activate a filter chip | Expected: trapped focus, return to invoker. Actual: verified focus loss in jsdom | **High** | Focus trap + restore focus; re-focus equivalent chip/sign after re-render |
| QA-08 | Tool sheets | All labels `for="tool-dob"` (Time/Place/Partner-2 mislabelled, inputs unlabelled); zero validation — empty, future DOB (2999), 1000-char place all accepted with same message; Tarot has no input at all | Open Free Kundli, inspect labels, submit empty/future | Expected: correct labels, validation errors. Actual: silent acceptance | Medium | Fix `for`/`id` pairs; validate date (past, sane range), required fields, maxlength |
| QA-09 | Login | Phone input silently truncates: 14-digit number accepted as its first 10 digits (different number); `<script>9876543210` accepted after stripping; Devanagari digits silently cleared then generic error | Enter each, tap Send OTP | Expected: reject over-long/invalid with specific message. Actual: verified silent rewrite/accept | Medium | Reject >10 significant digits (allow only +91/0 prefixes); transliterate Indic digits; specific errors |
| QA-10 | OTP | No attempt limit/lockout; unlimited resends; completing 6th digit auto-focuses Verify (accidental Enter submits); paste into any box fills from box 1 | Wrong OTP repeatedly; type 6 digits, press Enter | Expected: throttling, deliberate submit. Actual: unlimited tries (demo OTP is public anyway) | Medium | Attempt cap + cooldown with real OTP; don't move focus to Verify |
| QA-11 | Offline | Contradiction: login hint says "needs internet to open" yet guest/login/home work offline; fixed offline banner overlays top bar (no layout offset) hiding language/privacy controls; Retry gives no feedback if still offline | Go offline on login, then guest | Expected: consistent offline story, banner pushes content. Actual: verified banner+hints, guest still enters | Medium | Reword hint; offset content under banner; Retry shows "still offline" |
| QA-12 | Install | Denied install prompt hides Install buttons for the session with no retry/guidance (verified); iOS hint only on login, not Profile | Dismiss install prompt; check Profile on iOS | Expected: later retry path. Actual: gone until next `beforeinstallprompt` | Medium | Keep a Profile install row with manual instructions when prompt unavailable/denied |
| QA-13 | Update sheet | Any version difference (incl. downgrade 9.9.9→0.7.0, verified) prompts "New version available"; no Esc/backdrop dismiss; blocks splash; notes English-only; Later re-asks every session | Seed seenVersion higher; press Esc | Expected: semver-greater only, dismissible. Actual: popup, Esc ignored | Medium | Compare semver; allow Esc/backdrop = Later |
| QA-14 | Splash/Home | Artificial delays: 1.2s splash (up to ~3s if version.json fetch hangs — verified) + 450ms skeleton hiding real content on every fresh home entry | Returning user open; throttle version.json | Expected: instant for returning users. Actual: ~1.65s+ before usable Home | Medium | Skip/shorten splash for returning users; drop fake skeleton (data is local) |
| QA-15 | UI/Contrast | Light: accent-text on accent-soft **4.40:1** (Featured/Most-popular tags, 13px bold) <4.5; avatar initials white on #EA580C **3.56:1**; gold dot/border on white 2.42:1 (non-text <3). Rest pass (muted 6.3–7.1 light, 8.3–9.9 dark; on-accent 7.57) | Computed from tokens | Expected: ≥4.5 text / ≥3 non-text. Actual: 3 failures | Medium | Darken tag text/bg; darken orange avatar; darker active-dot gold |
| QA-16 | Filters/Profile/Offline | Touch targets <48px: chips 40px high, Appearance segmented 40px, offline Retry 36px (tabs 60, buttons/icon-btns/list-items/signs 48–56 OK) | CSS measurement | Expected: ≥48. Actual: main filter chips 40 | Medium | Raise chip/segmented/retry min-height to 48 |
| QA-17 | Chat | History wiped on every open; canned reply cycle repeats last line forever; no typing/timestamp/status/free-minutes timer despite "5 min free"; 300-char cap silent; Call stacks sheet over chat | Chat, close, reopen; send 7 messages | Expected: persistent thread, honest limits. Actual: reset + repetition | Medium | Persist thread per astrologer; show demo limits; counter near cap |
| QA-18 | Astrologers | Demo ratings/orders/waits look real; per-minute price shown while Plans promise "no meter"; favourites have no view/filter (dead-end); search doesn't match HI/ML topic words; no sort; featured duplicated Home+list | Favourite someone, look for favourites; search Hindi topic | Expected: findable favourites, consistent pricing story. Actual: none | Medium | Favourites filter; reconcile price display; localise search haystack |
| QA-19 | Home horoscope | 7 English teasers rotated by (day+sign) — same text for different signs/days; duplicate controls (sign row + select); corrupt rashi (`99`/`-5`/`abc`) → blank select while Mesha text shows (verified mismatch) | Seed `astromitra.rashi=99`, open Home | Expected: select matches text. Actual: selectedIndex −1 | Medium | Clamp/validate rashi 0–11 on load; localise + expand teasers |
| QA-20 | Profile | Current plan/Language/Appearance/Version rows look tappable but are plain DIVs; no edit name; Logout/Reset have no confirmation; "Reset onboarding" also logs out (label understates) | Tap rows; tap Reset | Expected: affordance = behaviour, confirm destructive. Actual: dead rows, instant reset | Low | Style rows as static or make actionable; confirm dialogs; rename reset |
| QA-21 | Onboarding | No Back button (swipe-only, undiscoverable); dots non-interactive; Skip vanishes on slide 3; language picker offers 3 while slide claims 10 | Try to go back a slide with tap/keyboard | Expected: visible back. Actual: none | Low | Add Back; make dots buttons or remove affordance look |
| QA-22 | Home search | Fake search field + dead hidden `#home-search` input; 250ms delayed focus (iOS keyboard may not open — not tested); greeting generic ("Welcome back", no name) | Tap search | Expected: real input. Actual: tab switch + delayed focus | Low | Remove dead input; focus synchronously; personalise greeting |
| QA-23 | UI consistency | Rainbow avatar colours break single-accent system; rashi `<select>` has `appearance:none` with no chevron (no dropdown affordance); top title "Home"→"AstroMitra" vs tab "Home"; Plans tab vs title "Mitra Plans"; zodiac emoji glyphs vary by platform; logo `alt=""` everywhere | Visual/code inspection | Expected: one system. Actual: mostly consistent tokens (spacing/type/radius good), listed exceptions | Low | Muted avatar palette; add chevron; align titles |
| QA-24 | Performance | Launch weight: HTML 28.6KB + CSS 19.9KB (4.4 gz) + JS 73.7KB (20.8 gz, mostly i18n/data) — acceptable; but Google Fonts stylesheet is render-blocking and not SW-cached (offline = fallback font, FOUT); all 4 views rendered upfront and fully re-rendered on language change/checkout; search re-renders list per keystroke; logo uses icon-512 (live 8.6KB OK; staging file 260KB, gitignored/CI-generated) | curl + gzip + code | Expected: fast, cached. Actual: fast enough; font is weak point | Low | Self-host/subset Manrope or system font; render views lazily; debounce search |
| QA-25 | SW/Update | Maskable icon + fonts not in shell cache; version.json fetched on every pageshow + online (no throttle); stale-while-revalidate can serve previous app.js for one load; Update-now double-reload race (promise + 2.5s timer both call reload) | Read sw.js/app.js | Expected: deterministic update. Actual: mostly sound design, listed edges | Low | Cache maskable; throttle checks; guard reload-once |
| QA-26 | Accessibility misc | Phone `+91` prefix `aria-hidden` (SR may miss country code); astro-search/chat aria-labels English-only; toast 2.6s easy to miss; live-row rating 1 decimal vs card 2; views lack `aria-labelledby` | Code inspection | Expected: consistent SR experience. Actual: good base (labels, aria-pressed/current, roles, focus-visible, reduced-motion) with gaps | Low | Localise aria-labels; expose +91; longer toast |
| QA-27 | Layout 360/390/430 | Arithmetic OK: content 328/350/390px, OTP boxes ~51/52/58px, tab buttons 90/98/108px; risks (not visually tested): Profile Appearance row (label+segmented ≈305px EN, more in ML) and Current-plan row have no wrap; long names (Jyotishacharya Sunita Patil + 48px fav) wrap; ML tab labels may wrap to 2 lines at 360px/large text; no horizontal scroll expected (chips/sign-row scroll internally by design) | CSS arithmetic | Expected: no squeeze/overflow. Actual: probable tight rows | Low | Allow list-item wrap; test 360px + 200% text on device |
| QA-28 | Code hygiene | 4 unused icons (download/eyeoff/gem/trash), hidden `#profile-lang`, unused i18n strings (talkNow, topAstrologers…), dead `#home-search` | Static analysis | Expected: lean shell. Actual: small dead weight | Low | Delete dead code/icons/strings |

## Verdict
**NOT READY for public/production launch tomorrow** — auth is a printed demo OTP with non-expiring sessions (QA-01), the core services/chat/call/payment do not function (QA-02), and Terms/Privacy/delete-data are claims without pages or features (QA-03). **Ready for a clearly-labelled friend/demo review**: within demo scope it is unusually solid — 67/67 simulated checks pass, zero console errors, honest demo labelling everywhere, live = staging, offline/update/install flows present. Fix QA-04/05/07 before wider demo circulation.

## Scores /10
- **Function 6** — everything demo-scoped works end-to-end in simulation; nothing real (OTP, engine, astrologer, payment) exists yet.
- **UX 6.5** — clean flow, few taps, good empty/offline/update states; hurt by artificial splash+skeleton, Back-button gap, dead-end favourites, English content in HI/ML.
- **UI 7.5** — disciplined tokens, light/dark parity, consistent radius/type/icons; rainbow avatars, chevron-less select, 3 contrast misses.
- **Accessibility 5.5** — labels/pressed/current/reduced-motion/focus-visible present; no focus trap/return, focus dropped on re-render, 40px chips, mislabelled tool inputs.
- **Performance 8** — ~32KB gzipped shell, cheap transform/opacity animation, no console errors; render-blocking Google Fonts + full re-renders + fake delays.

## Top 5 fixes
1. Decide launch type: if public, real OTP + expiring sessions + remove printed OTP (QA-01); if demo, say so in store/listing copy.
2. Terms/Privacy pages + working delete-my-data; clear user data on logout/reset so guests don't inherit plans (QA-03/04).
3. Android/browser Back handling for chat/sheets/OTP/tabs (QA-05).
4. Focus trap + focus return + chip/sign focus preservation; fix tool-sheet labels (QA-07/08).
5. Localise sheet/chat/horoscope content or correct the 10-language claim (QA-06); then contrast/target fixes (QA-15/16).

## Not tested
Real Android/iOS devices and browsers (incl. Android WebView/APK shell, hardware Back, keyboard behaviour, iOS install/Safari quirks); visual rendering/screenshots at 360/390/430, light/dark appearance, large-text/200% zoom; screen readers (TalkBack/VoiceOver); real service-worker install/update/offline lifecycle and install prompt on device; slow-network (3G) timing and font loading; touch gestures (onboarding swipe, sheet swipe-down, chat edge-swipe — code-reviewed only); performance on low-end hardware; payment/OTP/astrology accuracy (features absent); security/penetration testing.

---

## v0.8.0 resolution — ultra-luxury premium UI + QA fixes (2027-01-01 IST)

Owner direction superseded the v0.7.0 minimal/no-gradient look: **ultra-luxury
premium UI** (deep midnight navy `#060312/#0B1026`, warm ivory text, gold-foil
gradients `#d9b45c/#f0d48a`, glassy cards with gold hairlines, inner gold frames
on featured astrologer + popular plan, Playfair Display headings + Manrope body,
rotating zodiac wheel + nakshatra ring + twinkling stars + orbiting planets on
splash/home hero, gold-shimmer primary buttons, service medallions, staggered
entrances, animated horoscope reveal; dark luxury primary, matching ivory
light-luxury mode via the existing theme toggle) **on the unchanged v0.7.0
native structure** (compact top bar, 4-tab bottom bar, bottom sheets, one
purpose per screen, safe areas, >=48px targets, states, a11y). Logo unchanged;
all features/data/logic kept; no invented numbers.

**Retest actually run for 0.8.0:** `node --check` app.js + sw.js OK; jsdom
simulation of the real files — **119/119 checks PASS, 0 console/eval errors**
(fresh onboarding/login/OTP/home, double-tap guards, phone validation incl.
Devanagari digits, OTP attempts/lockout, returning guest, tabs + history Back,
filters incl. Business + Hindi topic search, favourites filter, chat
persist/typing/call-sheet-over-chat/XSS-as-text, tool validation, checkout
cancel/confirm/active badge, profile install guidance, logout-confirm clearing,
guest-no-inherit, corrupt/expired/admin/phoneless sessions, corrupt rashi,
HI/ML/EN switching incl. to-English, localised sheet/teaser, update semver
downgrade/newer/Esc/not-over-splash, delete-my-data, OTP reload restore,
focus trap + focus return, offline banner + retry toast, theme persist);
i18n key parity **158/158/158** EN/HI/ML; contrast computed from tokens
(dark body 17.5:1, muted 11.4:1, gold text 12.8:1, on-gold 9.3:1; light body
17.0:1, muted 8.5:1, accent text 5.9:1, tag text on soft 7.5:1; avatar white
on unified jewel palette >=6.4:1); shell gzip ~52KB total (HTML 7.6 + CSS 7.9
+ JS 36.9) — larger than 0.7.0 due to luxury CSS + localised strings.
**Not tested for 0.8.0:** real devices/browsers, visual rendering at
360/390/430, screen readers, real install/SW lifecycle, Android WebView
(incl. hardware Back), iOS Safari, swipe gestures, slow-network timing.

### Per-issue status

| ID | Status in 0.8.0 | Notes |
|---|---|---|
| QA-01 | **Partially fixed; Still open (production)** | 30-day session expiry + strict session-shape validation (admin/phoneless/expired/1970/corrupt rejected, verified). Demo OTP still printed and labelled demo until a real SMS provider + server session exist — needs provider/accounts, not faked. |
| QA-02 | **Still open (production)** | Real Lahiri engine in PWA, real astrologers, voice calling and Razorpay still need providers/accounts/credentials. Demo labelling kept honest; service sheets now have service-appropriate fields + validation. |
| QA-03 | **Fixed** | Terms + Privacy sheets (EN/HI/ML) linked from login/OTP/profile/privacy; real Delete-my-data clears all `astromitra.*` local data (verified). |
| QA-04 | **Fixed** | Logout/reset (with confirmation) clear session/plan/favourites/rashi/chat; guest does not inherit plan (verified). Language + theme kept as device preferences by design. Phone input + pending OTP cleared. |
| QA-05 | **Fixed** (simulated) | pushState/popstate for tabs, sheets, chat, OTP, update sheet; Back closes top layer first (verified in jsdom). Android WebView hardware Back not tested. |
| QA-06 | **Fixed** (major strings) | UI claim corrected to "English, Hindi and Malayalam now, more Indian languages coming soon" everywhere. Sheets, checkout, call, privacy, Terms/Privacy, tool labels/errors, chat replies, horoscope teasers, featured bio and aria-labels localised EN/HI/ML (158-key parity). Astrologer names/cities/expertise (proper nouns) and server update-notes remain English. |
| QA-07 | **Fixed** | Focus trap in sheet/chat/update, focus return to invoker, chip/sign focus preserved after re-render (verified). |
| QA-08 | **Fixed** | Correct label `for`/`id` pairs; validation (past/sane DOB, required place/name, maxlength) with inline errors; Tarot question, Numerology name, Horoscope rashi, Panchang place fields added. |
| QA-09 | **Fixed** | No silent truncation; >10 digits and non-digit input rejected with specific errors; +91/0 prefixes allowed; Indic digits transliterated (verified Devanagari). |
| QA-10 | **Fixed** (demo scope) | 5-attempt cap + 30s lockout, resend cap 3 + toast, no auto-focus to Verify, paste fills from tapped box. |
| QA-11 | **Fixed** | Offline banner is sticky in-flow (pushes content, never overlays), honest hint copy, Retry shows still-offline/back-online toast (verified). |
| QA-12 | **Fixed** | Install buttons always present (unless installed); denied/unavailable prompt opens manual iOS/Android/desktop guidance sheet; Profile install row added. Real prompt not tested on device. |
| QA-13 | **Fixed** | Semver-greater only (downgrade 9.9.9→0.8.0 verified silent), Esc/backdrop/Back dismiss = Later, sheet deferred until after splash. |
| QA-14 | **Fixed** | Splash 450ms returning / 900ms first run, update-check splash wait capped 1.2s, fake skeleton removed. |
| QA-15 | **Fixed** | Token contrasts recomputed >=4.5:1 text (see above); tag text darkened; unified deep jewel/gold avatar palette. |
| QA-16 | **Fixed** | Chips, segmented control, offline Retry, dots, terms links all >=48px. |
| QA-17 | **Fixed** | Chat history persisted per astrologer (cap 100, cleared on logout/delete), typing indicator, timestamps, 0/300 counter, reply cycle rotates; call sheet now stacks above chat. Free-minutes timer still not implemented (demo note shown instead). |
| QA-18 | **Fixed** | Favourites filter chip + empty state; per-minute price removed in favour of "Included in plans · no per-minute meter"; search matches HI/ML topic words + Business alias. Sort not added. |
| QA-19 | **Fixed** | Duplicate rashi select removed (sign row only, with fade affordance); corrupt rashi clamped to Mesha + storage repaired; teasers localised EN/HI/ML. |
| QA-20 | **Fixed** | Plan row → Plans tab, version row → update check, Terms/Privacy/Delete rows are real buttons; logout/reset/delete confirm sheets; reset renamed "Reset app & onboarding". |
| QA-21 | **Fixed** | Visible Back button, dots are buttons with aria-current, double-tap Next guard. |
| QA-22 | **Fixed** | Dead hidden search input removed; home search focuses synchronously; greeting sub shows masked phone / plan. |
| QA-23 | **Fixed** | Unified luxury avatar palette, select chevrons, logo alt text, consistent titles. |
| QA-24 | **Partially fixed** | Fonts `display=swap` + SW runtime cache, search debounced; shell gzip grew to ~52KB with luxury CSS/i18n. Self-hosting/subsetting fonts still open. |
| QA-25 | **Partially fixed** | Maskable icon + Google Fonts in SW cache, update checks throttled 60s, reload-once guard. Stale-while-revalidate can still serve a previous static asset for one load by design (update flow clears caches). |
| QA-26 | **Fixed** | +91 exposed to AT, localised aria-labels, toast 4s at top (no sheet overlap), rating 2dp everywhere, views `aria-labelledby`. |
| QA-27 | **Fixed** (guards; visual Not tested) | List-item/segmented/tab-label wrap + ellipsis guards, no-h-scroll layout, 360px adjustments. Not visually tested on device. |
| QA-28 | **Fixed** | Unused icons, hidden profile-lang, dead home-search, skeleton and unused i18n strings removed. |

**Counts:** Fixed **24** (QA-03–QA-23, QA-26–QA-28) · Partially fixed **3**
(QA-01, QA-24, QA-25) · Still open (production, needs providers/accounts) **1**
(QA-02, plus the real-OTP part of QA-01). Not tested: real devices/visual/
screen readers/SW lifecycle/Android WebView/iOS (see above).

### Additional live visual-QA issues (390x844, v0.7.0) — status in 0.8.0

| Issue | Status |
|---|---|
| CRITICAL chat → Call sheet invisible behind chat, UI blocked | **Fixed** — sheet overlay z-index 85 above chat 70; verified sheet opens over chat and closes back to chat; Back/Esc also work. |
| HIGH language switch TO English never applies | **Fixed/hardened; not reproduced in simulation** — EN/HI/ML switching incl. to-English verified in jsdom (onboarding + profile, persisted); selects now listen to both `change` and `input`. Needs live re-check on device. |
| HIGH Hindi onboarding text clipped at right | **Fixed** (guards) — slide min-width/overflow-wrap, HI/ML line-height; visual Not tested. |
| HIGH double-tap Send OTP → spurious Wrong OTP | **Fixed** — 700ms OTP-submit guard + button disable (verified). |
| HIGH service sheets generic, empty Continue no validation | **Fixed** — service-appropriate fields + inline validation errors (QA-08). |
| HIGH guest inherits plan/rashi/language; phone pre-filled; no logout confirm | **Fixed** — logout confirm + clears plan/favourites/rashi/chat/phone/pending OTP (verified). Language/theme kept as device preferences by design. |
| MEDIUM update sheet over splash | **Fixed** — deferred until after splash (verified). |
| MEDIUM onboarding dead space + 10-languages claim | **Fixed** — zodiac-wheel visual fills onboarding; claim corrected. |
| MEDIUM Back no-op | **Fixed** — history handling (QA-05). |
| MEDIUM iOS install text on non-iOS, untranslated; Terms/Privacy not links | **Fixed** — iOS hint only on iOS + localised; Terms/Privacy are real links/sheets. |
| MEDIUM OTP reload loses step + phone | **Fixed** — pending phone in sessionStorage, OTP step restored on reload (verified), cleared on verify/change-number/logout. |
| MEDIUM home search pill wraps; rashi tile cut, duplicate dropdown | **Fixed** — nowrap/ellipsis, fade affordance, dropdown removed. |
| MEDIUM astrologers placeholder truncated, chips cut, heart <44, pricing ambiguous | **Fixed** — shorter placeholder, chip fade, 48px heart, included-in-plans price copy. |
| MEDIUM filter taxonomy Career vs Business; Meera (Malayalam) not found | **Fixed** — Business topic chip (Finance/Career) + search aliases; Malayalam filter includes Meera (verified). |
| MEDIUM plans "One plan" vs 3; checkout no Cancel; no Active badge; toast overlaps sheet; first tap swallowed | **Fixed** — "Mitra Plans for every seeker", checkout Cancel, Active tag + Plans-tab badge + disabled active button, toast moved to top, `touch-action:manipulation`. First-tap-after-scroll needs live re-check. |
| MEDIUM profile no Install, privacy card square corners, logout gold primary, Profile untranslated | **Fixed** — install row + guidance, standalone list-items get card radius/bg, logout secondary/reset ghost, Profile localised (158-key parity). |
| LOW double-tap Next skips slide | **Fixed** — 400ms guard (verified). |
| LOW resend no toast; OTP boxes uneven | **Fixed** — resend toast; equal-flex OTP boxes. |
| LOW featured astrologer silently changes; Hindi descenders clipped | **Fixed/guarded** — featured card static Vaishnav Panicker with lux frame; HI/ML heading line-height. Visual Not tested. |
| LOW chat header wraps, duplicate Namaste, no timestamps/typing | **Fixed** — nowrap header, single greeting, timestamps + typing indicator. |
| LOW services list cut by tab bar; native selects website-feel | **Fixed** — extra bottom padding; pill-styled selects with gold chevron. |
| Not tested live: install prompt, offline, swipe, screen reader, other viewports, iOS Safari | **Still Not tested** on real devices (offline + install guidance verified in simulation only). |

**0.8.0 verdict:** ready for clearly-labelled friend/demo review with the
ultra-luxury UI; **not** production launch until QA-01/QA-02 providers
(real OTP/SMS, Lahiri engine in PWA, real astrologers, Razorpay + GSTIN,
store accounts) are connected.
