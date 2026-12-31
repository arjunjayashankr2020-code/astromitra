'use strict';
/* AstroMitra PWA shell — splash -> onboarding (first run) -> mobile login -> home.
   - Splash: luxury logo animation, ~1.8s, tap to skip.
   - Onboarding: 3 slides, shown once (localStorage astromitra.onboarded).
   - Login: +91 mobile number + 6-digit OTP. DEMO ONLY: no SMS provider is
     connected yet, so the UI says so plainly and any 6 digits are accepted.
     Never claim a real SMS was sent. Session: localStorage astromitra.session.
     "Continue as guest" is always available.
   - Home: navigates to the live AstroMitra app (not an iframe — the host may
     send frame-blocking headers). Returning users: splash -> home.
     Logout is on the brief welcome screen; ?logout=1 / ?reset=1 /
     ?onboarding=1 also work (reset = logout + show onboarding again).
   - Update popup on every open (version.json, no-cache) + install prompt +
     service worker, as before. The Android WebView loads this same PWA, so
     the APK gets this whole flow with no new APK / reinstall. */

var HOME_URL = 'https://muse.ai/p/h9UDyZAaxRaVtJG9#LKttlPJDfmDTy7eg9GR4zg';
var SEEN_KEY = 'astromitra.seenVersion';
var DISMISSED_KEY = 'astromitra.updateDismissedFor';
var ONBOARDED_KEY = 'astromitra.onboarded';
var SESSION_KEY = 'astromitra.session';
var LANG_KEY = 'astromitra.lang';
var pendingVersion = null;

function $(id) { return document.getElementById(id); }
function store(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (e) {}
}
function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

/* ---------- i18n (English / Hindi / Malayalam for this shell) ---------- */
var I18N = {
  en: {
    tagline: 'Your trusted friend in the stars', skip: 'Skip', next: 'Next',
    getStarted: 'Get started',
    s1t: 'Precise astrology, calculated — not guessed',
    s1b: 'A deterministic Lahiri-sidereal ephemeris engine: graha longitudes, lagna, dasha and panchang, computed exactly for your birth moment.',
    s2t: 'Privacy-first, always',
    s2b: 'No app-scanning. No hidden charges. Anonymous chat and full price transparency — you see every rupee before you pay.',
    s3t: 'One subscription, 10 Indian languages',
    s3b: 'Mitra Jyoti ₹299 · Mitra Nakshatra ₹699 · Mitra Rajayoga ₹1,299 per month — in English, Hindi, Malayalam and 7 more languages.',
    loginTitle: 'Login with mobile number',
    loginSub: 'Enter your 10-digit mobile number to continue.',
    phoneLabel: 'Mobile number', sendOtp: 'Send OTP',
    demoNote: 'Demo mode: no SMS provider is connected yet, so no real SMS is sent. Your demo OTP on the next screen is 123456.',
    guest: 'Continue as guest',
    terms: 'By continuing, you agree to our Terms of Service and Privacy Policy.',
    install: 'Install AstroMitra app', reset: 'Reset onboarding',
    otpTitle: 'Enter OTP',
    otpSub: 'Demo mode: no SMS was sent to +91 {phone}. Use the demo OTP below.',
    verify: 'Verify & continue', resend: 'Resend OTP (demo)',
    resendIn: 'Resend OTP in {s}s', changeNumber: 'Change number',
    welcome: 'Welcome', welcomeGuest: 'Welcome, guest',
    opening: 'Opening your AstroMitra home…', logout: 'Logout',
    continueHome: 'Continue to home',
    invalidPhone: 'Please enter a valid 10-digit Indian mobile number.',
    invalidOtp: 'Wrong OTP. The demo OTP is 123456.'
  },
  hi: {
    tagline: 'तारों में आपका विश्वसनीय मित्र', skip: 'छोड़ें', next: 'आगे',
    getStarted: 'शुरू करें',
    s1t: 'सटीक ज्योतिष, गणना से — अनुमान से नहीं',
    s1b: 'निर्धारित लाहिरी निरयन एफेमेरिस इंजन: ग्रह देशांतर, लग्न, दशा और पंचांग, आपके जन्म क्षण के लिए बिल्कुल सटीक।',
    s2t: 'गोपनीयता सबसे पहले, हमेशा',
    s2b: 'कोई ऐप-स्कैनिंग नहीं। कोई छिपा शुल्क नहीं। गुमनाम चैट और पूरी कीमत पारदर्शिता — भुगतान से पहले हर रुपया देखें।',
    s3t: 'एक सदस्यता, 10 भारतीय भाषाएँ',
    s3b: 'मित्र ज्योति ₹299 · मित्र नक्षत्र ₹699 · मित्र राजयोग ₹1,299 प्रति माह — अंग्रेज़ी, हिन्दी, मलयालम और 7 अन्य भाषाओं में।',
    loginTitle: 'मोबाइल नंबर से लॉगिन करें',
    loginSub: 'जारी रखने के लिए अपना 10 अंकों का मोबाइल नंबर डालें।',
    phoneLabel: 'मोबाइल नंबर', sendOtp: 'OTP भेजें',
    demoNote: 'डेमो मोड: अभी कोई SMS प्रदाता जुड़ा नहीं है, इसलिए कोई असली SMS नहीं भेजा जाता। अगली स्क्रीन पर डेमो OTP 123456 है।',
    guest: 'अतिथि के रूप में जारी रखें',
    terms: 'जारी रखकर आप हमारी सेवा शर्तों और गोपनीयता नीति से सहमत होते हैं।',
    install: 'AstroMitra ऐप इंस्टॉल करें', reset: 'ऑनबोर्डिंग रीसेट करें',
    otpTitle: 'OTP डालें',
    otpSub: 'डेमो मोड: +91 {phone} पर कोई SMS नहीं भेजा गया। नीचे दिया डेमो OTP डालें।',
    verify: 'सत्यापित करें और आगे बढ़ें', resend: 'OTP फिर भेजें (डेमो)',
    resendIn: '{s} सेकंड में OTP फिर भेजें', changeNumber: 'नंबर बदलें',
    welcome: 'स्वागत है', welcomeGuest: 'स्वागत है, अतिथि',
    opening: 'आपका AstroMitra होम खुल रहा है…', logout: 'लॉगआउट',
    continueHome: 'होम पर जारी रखें',
    invalidPhone: 'कृपया सही 10 अंकों का भारतीय मोबाइल नंबर डालें।',
    invalidOtp: 'गलत OTP। डेमो OTP 123456 है।'
  },
  ml: {
    tagline: 'നക്ഷത്രങ്ങളിലെ നിങ്ങളുടെ വിശ്വസ്ത സുഹൃത്ത്', skip: 'ഒഴിവാക്കുക', next: 'അടുത്തത്',
    getStarted: 'തുടങ്ങാം',
    s1t: 'കൃത്യമായ ജ്യോതിഷം, കണക്കാക്കിയത് — ഊഹമല്ല',
    s1b: 'ലാഹിരി നിരയന എഫെമെറിസ് എഞ്ചിൻ: ഗ്രഹസ്ഥാനങ്ങൾ, ലഗ്നം, ദശ, പഞ്ചാംഗം — നിങ്ങളുടെ ജനന നിമിഷത്തിന് കൃത്യമായി കണക്കാക്കുന്നു.',
    s2t: 'സ്വകാര്യത ആദ്യം, എപ്പോഴും',
    s2b: 'ആപ്പ് സ്കാനിംഗ് ഇല്ല. മറഞ്ഞിരിക്കുന്ന ചാർജുകൾ ഇല്ല. അജ്ഞാത ചാറ്റും പൂർണ്ണ വില സുതാര്യതയും — പണം നൽകുന്നതിന് മുമ്പ് ഓരോ രൂപയും കാണുക.',
    s3t: 'ഒരു സബ്സ്ക്രിപ്ഷൻ, 10 ഇന്ത്യൻ ഭാഷകൾ',
    s3b: 'മിത്ര ജ്യോതി ₹299 · മിത്ര നക്ഷത്രം ₹699 · മിത്ര രാജയോഗം ₹1,299 പ്രതിമാസം — ഇംഗ്ലീഷ്, ഹിന്ദി, മലയാളം ഉൾപ്പെടെ 10 ഭാഷകളിൽ.',
    loginTitle: 'മൊബൈൽ നമ്പർ ഉപയോഗിച്ച് ലോഗിൻ ചെയ്യുക',
    loginSub: 'തുടരാൻ നിങ്ങളുടെ 10 അക്ക മൊബൈൽ നമ്പർ നൽകുക.',
    phoneLabel: 'മൊബൈൽ നമ്പർ', sendOtp: 'OTP അയയ്ക്കുക',
    demoNote: 'ഡെമോ മോഡ്: ഇതുവരെ SMS ദാതാവ് ബന്ധിപ്പിച്ചിട്ടില്ല, അതിനാൽ യഥാർത്ഥ SMS അയയ്ക്കുന്നില്ല. അടുത്ത സ്ക്രീനിലെ ഡെമോ OTP 123456 ആണ്.',
    guest: 'അതിഥിയായി തുടരുക',
    terms: 'തുടരുന്നതിലൂടെ നിങ്ങൾ ഞങ്ങളുടെ നിബന്ധനകളും സ്വകാര്യതാ നയവും അംഗീകരിക്കുന്നു.',
    install: 'AstroMitra ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക', reset: 'ഓൺബോർഡിംഗ് റീസെറ്റ് ചെയ്യുക',
    otpTitle: 'OTP നൽകുക',
    otpSub: 'ഡെമോ മോഡ്: +91 {phone} എന്ന നമ്പറിലേക്ക് SMS അയച്ചിട്ടില്ല. താഴെയുള്ള ഡെമോ OTP നൽകുക.',
    verify: 'സ്ഥിരീകരിച്ച് തുടരുക', resend: 'OTP വീണ്ടും അയയ്ക്കുക (ഡെമോ)',
    resendIn: '{s} സെക്കൻഡിൽ OTP വീണ്ടും അയയ്ക്കുക', changeNumber: 'നമ്പർ മാറ്റുക',
    welcome: 'സ്വാഗതം', welcomeGuest: 'സ്വാഗതം, അതിഥി',
    opening: 'നിങ്ങളുടെ AstroMitra ഹോം തുറക്കുന്നു…', logout: 'ലോഗൗട്ട്',
    continueHome: 'ഹോമിലേക്ക് തുടരുക',
    invalidPhone: 'സാധുവായ 10 അക്ക ഇന്ത്യൻ മൊബൈൽ നമ്പർ നൽകുക.',
    invalidOtp: 'തെറ്റായ OTP. ഡെമോ OTP 123456 ആണ്.'
  }
};
var lang = read(LANG_KEY);
if (!I18N[lang]) lang = 'en';
function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key; }

function applyLang() {
  document.documentElement.lang = lang;
  var nodes = document.querySelectorAll('[data-i18n]');
  for (var i = 0; i < nodes.length; i++) {
    var key = nodes[i].getAttribute('data-i18n');
    if (key === 'next') continue; // onboarding button handled by slide state
    nodes[i].textContent = t(key);
  }
  $('lang-select').value = lang;
  $('lang-select-login').value = lang;
  updateOnboarding();
  updateOtpSub();
  updateResendLabel();
  updateWelcome();
}
function setLang(next) {
  if (!I18N[next]) return;
  lang = next;
  store(LANG_KEY, lang);
  applyLang();
}
$('lang-select').addEventListener('change', function () { setLang(this.value); });
$('lang-select-login').addEventListener('change', function () { setLang(this.value); });

/* ---------- screens / flow state ---------- */
var SCREENS = ['splash', 'onboarding', 'login', 'otp', 'home'];
var currentScreen = 'splash';
var forceOnboarding = false;

function show(name) {
  currentScreen = name;
  SCREENS.forEach(function (s) { $('screen-' + s).hidden = s !== name; });
  if (name === 'login') { reflectOnline(); setTimeout(function () { $('phone-input').focus(); }, 350); }
  if (name === 'otp') setTimeout(function () { otpBoxes[0].focus(); }, 350);
}
function getSession() {
  try { return JSON.parse(read(SESSION_KEY) || 'null'); } catch (e) { return null; }
}
function afterSplash() {
  if (forceOnboarding || !read(ONBOARDED_KEY)) { show('onboarding'); return; }
  if (getSession()) { goHome(true); return; }
  show('login');
}
function finishOnboarding() {
  store(ONBOARDED_KEY, '1');
  forceOnboarding = false;
  if (getSession()) goHome(true); else show('login');
}

/* Query helpers: ?logout=1, ?reset=1 (logout + onboarding), ?onboarding=1 */
(function handleParams() {
  var q = new URLSearchParams(location.search);
  if (q.get('reset') === '1') { store(SESSION_KEY, null); store(ONBOARDED_KEY, null); }
  else if (q.get('logout') === '1') { store(SESSION_KEY, null); }
  if (q.get('onboarding') === '1' || q.get('reset') === '1') forceOnboarding = true;
  if (q.toString() && history.replaceState) {
    history.replaceState(null, '', location.pathname + location.hash);
  }
})();

/* ---------- splash (1.8s, tap to skip; waits for update popup) ---------- */
var splashStarted = Date.now();
var splashReady = false;
var updateSettled = false;
function tryLeaveSplash() {
  if (!splashReady || currentScreen !== 'splash') return;
  if (!$('update-overlay').hidden) return; // popup first; Later resumes flow
  if (!updateSettled && Date.now() - splashStarted < 3000) {
    setTimeout(tryLeaveSplash, 150);
    return;
  }
  afterSplash();
}
setTimeout(function () { splashReady = true; tryLeaveSplash(); }, 1800);
$('screen-splash').addEventListener('click', function () {
  splashReady = true; tryLeaveSplash();
});

/* ---------- onboarding ---------- */
var slideIndex = 0;
var SLIDE_COUNT = 3;
function updateOnboarding() {
  $('onb-track').style.transform = 'translateX(-' + slideIndex * 100 + '%)';
  var dots = $('onb-dots').children;
  for (var i = 0; i < dots.length; i++) dots[i].className = 'dot' + (i === slideIndex ? ' active' : '');
  $('onb-next').textContent = slideIndex === SLIDE_COUNT - 1 ? t('getStarted') : t('next');
  $('onb-skip').style.visibility = slideIndex === SLIDE_COUNT - 1 ? 'hidden' : 'visible';
}
function goSlide(next) {
  slideIndex = Math.max(0, Math.min(SLIDE_COUNT - 1, next));
  updateOnboarding();
}
$('onb-next').addEventListener('click', function () {
  if (slideIndex === SLIDE_COUNT - 1) finishOnboarding();
  else goSlide(slideIndex + 1);
});
$('onb-skip').addEventListener('click', finishOnboarding);
(function swipe() {
  var startX = null;
  var el = $('onb-viewport');
  el.addEventListener('touchstart', function (e) { startX = e.changedTouches[0].clientX; }, { passive: true });
  el.addEventListener('touchend', function (e) {
    if (startX === null) return;
    var dx = e.changedTouches[0].clientX - startX;
    startX = null;
    if (dx < -40) goSlide(slideIndex + 1);
    else if (dx > 40) goSlide(slideIndex - 1);
  }, { passive: true });
})();

/* ---------- login with mobile number ---------- */
var pendingPhone = '';
function normalizePhone(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.indexOf('91') === 0) digits = digits.slice(2);
  if (digits.length === 11 && digits.charAt(0) === '0') digits = digits.slice(1);
  return digits.slice(0, 10);
}
function isValidPhone(digits) { return /^[6-9]\d{9}$/.test(digits); }

$('phone-input').addEventListener('input', function () {
  this.value = normalizePhone(this.value);
  $('phone-error').hidden = true;
});
$('login-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var phone = normalizePhone($('phone-input').value);
  if (!isValidPhone(phone)) {
    $('phone-error').textContent = t('invalidPhone');
    $('phone-error').hidden = false;
    $('phone-input').focus();
    return;
  }
  pendingPhone = phone;
  clearOtp();
  updateOtpSub();
  startResendTimer();
  show('otp');
});
$('guest-btn').addEventListener('click', function () {
  store(SESSION_KEY, JSON.stringify({ type: 'guest', ts: Date.now() }));
  goHome(true);
});
$('reset-btn').addEventListener('click', function () {
  store(SESSION_KEY, null);
  store(ONBOARDED_KEY, null);
  slideIndex = 0;
  updateOnboarding();
  show('onboarding');
});

/* ---------- OTP (demo OTP 123456 shown on screen; no SMS is sent) ---------- */
var DEMO_OTP = '123456';
var otpBoxes = Array.prototype.slice.call(document.querySelectorAll('.otp-box'));
function clearOtp() {
  otpBoxes.forEach(function (b) { b.value = ''; });
  $('otp-error').hidden = true;
}
function otpValue() { return otpBoxes.map(function (b) { return b.value; }).join(''); }
function updateOtpSub() {
  $('otp-sub').textContent = t('otpSub').replace('{phone}', pendingPhone || '••••••••••');
}
otpBoxes.forEach(function (box, i) {
  box.addEventListener('input', function () {
    var digits = box.value.replace(/\D/g, '');
    if (digits.length > 1) { // paste / autofill of the full code
      digits.slice(0, 6).split('').forEach(function (d, j) { if (otpBoxes[j]) otpBoxes[j].value = d; });
      otpBoxes[Math.min(5, digits.length - 1)].focus();
    } else {
      box.value = digits;
      if (digits && i < 5) otpBoxes[i + 1].focus();
    }
    $('otp-error').hidden = true;
    if (otpValue().length === 6) $('verify-otp').focus();
  });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'Backspace' && !box.value && i > 0) otpBoxes[i - 1].focus();
  });
  box.addEventListener('paste', function (e) {
    e.preventDefault();
    var text = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
    text.split('').forEach(function (d, j) { otpBoxes[j].value = d; });
    if (text.length) otpBoxes[Math.min(5, text.length - 1)].focus();
  });
});
$('otp-form').addEventListener('submit', function (e) {
  e.preventDefault();
  if (otpValue() !== DEMO_OTP) {
    $('otp-error').textContent = t('invalidOtp');
    $('otp-error').hidden = false;
    return;
  }
  // Demo verification: only the on-screen demo OTP passes until a real provider is wired.
  store(SESSION_KEY, JSON.stringify({ type: 'phone', phone: '+91' + pendingPhone, ts: Date.now() }));
  goHome(true);
});
$('demo-otp-banner').addEventListener('click', function () {
  DEMO_OTP.split('').forEach(function (d, j) { otpBoxes[j].value = d; });
  $('otp-error').hidden = true;
  $('verify-otp').focus();
});
$('change-number').addEventListener('click', function () {
  stopResendTimer();
  show('login');
});
var resendLeft = 0;
var resendTimer = null;
function updateResendLabel() {
  var btn = $('resend-btn');
  if (resendLeft > 0) {
    btn.disabled = true;
    btn.textContent = t('resendIn').replace('{s}', resendLeft);
  } else {
    btn.disabled = false;
    btn.textContent = t('resend');
  }
}
function startResendTimer() {
  stopResendTimer();
  resendLeft = 30;
  updateResendLabel();
  resendTimer = setInterval(function () {
    resendLeft -= 1;
    if (resendLeft <= 0) { resendLeft = 0; stopResendTimer(); }
    updateResendLabel();
  }, 1000);
}
function stopResendTimer() {
  if (resendTimer) { clearInterval(resendTimer); resendTimer = null; }
}
$('resend-btn').addEventListener('click', function () {
  if (resendLeft > 0) return;
  clearOtp();
  updateOtpSub(); // still demo: nothing is actually sent
  startResendTimer();
  otpBoxes[0].focus();
});

/* ---------- home (welcome, then navigate to the live app) ---------- */
var homeTimer = null;
function updateWelcome() {
  var session = getSession();
  $('welcome-title').textContent =
    session && session.type === 'guest' ? t('welcomeGuest') : t('welcome');
}
function goHome(auto) {
  show('home');
  updateWelcome();
  $('home-sub').textContent = t('opening');
  $('home-offline').hidden = navigator.onLine;
  $('home-retry').hidden = true;
  if (homeTimer) clearTimeout(homeTimer);
  if (!auto) { // came back from the live app: let the user choose
    $('home-retry').textContent = t('continueHome');
    $('home-retry').hidden = false;
    return;
  }
  homeTimer = setTimeout(navigateHome, 1100);
}
function navigateHome() {
  if (currentScreen !== 'home') return;
  if (!$('update-overlay').hidden) { homeTimer = setTimeout(navigateHome, 400); return; }
  if (!navigator.onLine) {
    $('home-offline').hidden = false;
    $('home-retry').textContent = 'Retry';
    $('home-retry').hidden = false;
    return;
  }
  location.href = HOME_URL;
}
$('home-retry').addEventListener('click', navigateHome);
$('logout-btn').addEventListener('click', function () {
  if (homeTimer) clearTimeout(homeTimer);
  store(SESSION_KEY, null);
  show('login');
});
window.addEventListener('pageshow', function (e) {
  checkForUpdate();
  if (e.persisted && currentScreen === 'home') goHome(false); // back button: no trap
});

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
      if ($('shell-version')) $('shell-version').textContent = info.version;
      var seen = read(SEEN_KEY);
      if (!seen) { store(SEEN_KEY, info.version); return; } // first open: no popup
      if (info.version === seen) return;
      var dismissed = null;
      try { dismissed = sessionStorage.getItem(DISMISSED_KEY); } catch (e) {}
      if (dismissed === info.version) return;
      pendingVersion = info.version;
      $('update-version').textContent = 'Version ' + info.version;
      $('update-notes').textContent = info.notes || 'Improvements and fixes.';
      $('update-overlay').hidden = false;
    })
    .catch(function () { /* offline: stay quiet */ })
    .then(function () { updateSettled = true; tryLeaveSplash(); });
}
$('update-now').addEventListener('click', function () {
  var done = function () { location.reload(); };
  if (pendingVersion) store(SEEN_KEY, pendingVersion);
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
  setTimeout(done, 2500);
});
$('update-later').addEventListener('click', function () {
  try { if (pendingVersion) sessionStorage.setItem(DISMISSED_KEY, pendingVersion); } catch (e) {}
  $('update-overlay').hidden = true;
  tryLeaveSplash(); // resume splash -> onboarding/login/home
});

/* ---------- install prompt (small link on login, not a launch screen) ---------- */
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

applyLang();
checkForUpdate();
