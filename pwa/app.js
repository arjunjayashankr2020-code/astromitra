'use strict';
/* AstroMitra PWA shell.
   - Registers the service worker (offline shell, instant updates).
   - On every open, fetches version.json with no-cache and compares it with
     the version this device last saw (localStorage). If newer, shows the
     update popup. First ever open: records the version, no popup.
   - "Update now" clears service-worker caches, updates the SW and reloads —
     the user gets the new version with NO new APK / reinstall.
   - Handles the install prompt (Android/Chrome) + iOS instructions.
   The same shell is what the Android WebView loads (once app_url points at
   the hosted PWA), so the popup is identical in the APK and the browser. */

var SEEN_KEY = 'astromitra.seenVersion';
var DISMISSED_KEY = 'astromitra.updateDismissedFor';
var pendingVersion = null;

function $(id) { return document.getElementById(id); }

/* ---------- service worker ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () { /* shell still works */ });
  });
}

/* ---------- update check (runs on every open) ---------- */
function checkForUpdate() {
  fetch('version.json', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (info) {
      if (!info || !info.version) return;
      $('shell-version').textContent = info.version;
      var seen = null;
      try { seen = localStorage.getItem(SEEN_KEY); } catch (e) {}
      if (!seen) {                       // first open ever: no popup
        try { localStorage.setItem(SEEN_KEY, info.version); } catch (e) {}
        return;
      }
      if (info.version === seen) return; // already up to date
      var dismissed = null;
      try { dismissed = sessionStorage.getItem(DISMISSED_KEY); } catch (e) {}
      if (dismissed === info.version) return; // "Later" tapped this session
      pendingVersion = info.version;
      $('update-version').textContent = 'Version ' + info.version;
      $('update-notes').textContent = info.notes || 'Improvements and fixes.';
      $('update-overlay').hidden = false;
    })
    .catch(function () { /* offline or version.json unreachable: stay quiet */ });
}

$('update-now').addEventListener('click', function () {
  var done = function () { location.reload(); };
  try { if (pendingVersion) localStorage.setItem(SEEN_KEY, pendingVersion); } catch (e) {}
  var jobs = [];
  if ('caches' in window) {
    jobs.push(caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return caches.delete(k); }));
    }).catch(function () {}));
  }
  if ('serviceWorker' in navigator) {
    jobs.push(navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return;
      if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      return reg.update().then(function () {
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }).catch(function () {});
    }).catch(function () {}));
  }
  Promise.all(jobs).then(done, done);
  setTimeout(done, 2500); // never trap the user on the popup
});

$('update-later').addEventListener('click', function () {
  try { if (pendingVersion) sessionStorage.setItem(DISMISSED_KEY, pendingVersion); } catch (e) {}
  $('update-overlay').hidden = true; // asked again next open (new session)
});

checkForUpdate();
window.addEventListener('pageshow', checkForUpdate); // back/forward-cache reopen

/* ---------- install prompt ---------- */
var deferredInstall = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredInstall = e;
  $('install-btn').hidden = false;
});
$('install-btn').addEventListener('click', function () {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  deferredInstall.userChoice.then(function () {
    deferredInstall = null;
    $('install-btn').hidden = true;
  });
});
window.addEventListener('appinstalled', function () { $('install-btn').hidden = true; });

var isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
                   window.navigator.standalone === true;
var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
if (isIOS && !isStandalone) $('ios-hint').hidden = false;

/* ---------- offline hint ---------- */
function reflectOnline() { $('offline-hint').hidden = navigator.onLine; }
window.addEventListener('online', reflectOnline);
window.addEventListener('offline', reflectOnline);
reflectOnline();
