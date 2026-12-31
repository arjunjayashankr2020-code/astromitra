'use strict';
/* AstroMitra PWA v0.8.0 — ultra-luxury premium UI (midnight navy,
   gold foil, glass cards, Playfair headings) on the v0.7.0 native structure (bottom tab
   bar, bottom sheets, light/dark). Same features, data and logic as v0.6.0.
   Flow: splash -> onboarding (first run) -> +91 login + demo OTP 123456
   -> home. DEMO ONLY where labelled: no SMS provider, no real
   astrologer, no real payment, no faked precise calculations.
   Update popup + install prompt + service worker as before; the
   Android WebView loads this same PWA, so updates need no new APK. */

var SEEN_KEY = 'astromitra.seenVersion';
var DISMISSED_KEY = 'astromitra.updateDismissedFor';
var ONBOARDED_KEY = 'astromitra.onboarded';
var SESSION_KEY = 'astromitra.session';
var LANG_KEY = 'astromitra.lang';
var PLAN_KEY = 'astromitra.demoPlan';
var RASHI_KEY = 'astromitra.rashi';
var FAV_KEY = 'astromitra.favourites';
var CHAT_PREFIX = 'astromitra.chat.';
var SESSION_MAX_AGE = 30 * 24 * 60 * 60 * 1000; /* QA-01 partial: 30-day demo session expiry */
var pendingVersion = null;

function $(id) { return document.getElementById(id); }
function store(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (e) {}
}
function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function esc(str) {
  return String(str).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function icon(name, cls) {
  return '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
}
var THEME_KEY = 'astromitra.theme';
function applyTheme(choice) {
  if (choice === 'light' || choice === 'dark') {
    document.documentElement.dataset.theme = choice;
    store(THEME_KEY, choice);
  } else {
    delete document.documentElement.dataset.theme;
    store(THEME_KEY, null);
    choice = 'system';
  }
  document.querySelectorAll('[data-theme-choice]').forEach(function (b) {
    var on = b.getAttribute('data-theme-choice') === choice;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  });
  var dark = choice === 'dark' ||
    (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#060312' : '#faf6ec');
}
document.querySelectorAll('[data-theme-choice]').forEach(function (b) {
  b.addEventListener('click', function () { applyTheme(b.getAttribute('data-theme-choice')); });
});
applyTheme(read(THEME_KEY) || 'system');
var toastTimer = null;
function toast(msg) {
  var el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.hidden = true; }, 4000); /* QA-26 */
}

/* ---------- celestial decoration (Space Starfield + ZodiacRing) ---------- */
var SIGNS = [
  { vedic: 'Mesha', en: 'Aries', symbol: '♈' }, { vedic: 'Vrishabha', en: 'Taurus', symbol: '♉' },
  { vedic: 'Mithuna', en: 'Gemini', symbol: '♊' }, { vedic: 'Karka', en: 'Cancer', symbol: '♋' },
  { vedic: 'Simha', en: 'Leo', symbol: '♌' }, { vedic: 'Kanya', en: 'Virgo', symbol: '♍' },
  { vedic: 'Tula', en: 'Libra', symbol: '♎' }, { vedic: 'Vrishchika', en: 'Scorpio', symbol: '♏' },
  { vedic: 'Dhanu', en: 'Sagittarius', symbol: '♐' }, { vedic: 'Makara', en: 'Capricorn', symbol: '♑' },
  { vedic: 'Kumbha', en: 'Aquarius', symbol: '♒' }, { vedic: 'Meena', en: 'Pisces', symbol: '♓' }
];
/* ---------- history (Back) + focus management (QA-05, QA-07) ---------- */
var navStack = [];
var suppressPop = 0;
function navPush(entry) {
  navStack.push(entry);
  try { history.pushState({ am: entry.kind }, ''); } catch (e) {}
}
function navConsume(kind) {
  var top = navStack[navStack.length - 1];
  if (top && top.kind === kind) {
    navStack.pop();
    suppressPop += 1;
    try { history.back(); } catch (e) { suppressPop -= 1; }
    return true;
  }
  return false;
}
window.addEventListener('popstate', function () {
  if (suppressPop > 0) { suppressPop -= 1; return; }
  var entry = navStack.pop();
  if (!entry) return;
  if (entry.kind === 'sheet') closeSheetUI();
  else if (entry.kind === 'chat') closeChatUI();
  else if (entry.kind === 'update') dismissUpdateUI();
  else if (entry.kind === 'screen') {
    if (currentScreen === 'otp') stopResendTimer();
    show(entry.name);
  } else if (entry.kind === 'view') switchView(entry.view);
});
function restoreFocus(el) {
  if (el && document.contains(el) && typeof el.focus === 'function') {
    try { el.focus(); } catch (e) {}
  }
}
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Tab') return;
  var container = null;
  if (!$('sheet-overlay').hidden) container = $('sheet-overlay');
  else if (!$('update-overlay').hidden) container = $('update-overlay');
  else if (!$('chat-overlay').hidden) container = $('chat-overlay');
  if (!container) return;
  var focusables = Array.prototype.slice.call(container.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
  )).filter(function (el) { return !el.hidden && el.offsetParent !== null || el === document.activeElement; });
  if (!focusables.length) return;
  var first = focusables[0], last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  else if (focusables.indexOf(document.activeElement) === -1) { e.preventDefault(); first.focus(); }
});

/* ---------- user-data clearing (QA-03, QA-04) ---------- */
function clearUserData() {
  /* plan/favourites/rashi/chat/session go; language + theme stay */
  [SESSION_KEY, PLAN_KEY, FAV_KEY, RASHI_KEY].forEach(function (k) { store(k, null); });
  try {
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(CHAT_PREFIX) === 0) keys.push(k);
    }
    keys.forEach(function (k) { localStorage.removeItem(k); });
  } catch (e) {}
}
function deleteAllData() {
  try {
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf('astromitra.') === 0) keys.push(k);
    }
    keys.forEach(function (k) { localStorage.removeItem(k); });
  } catch (e) {}
}

/* ---------- i18n (EN/HI/ML; shell + sheets/chat/legal localised) ---------- */
var I18N = {
  en: {
    tagline: "Talk to India's trusted astrologers", skip: 'Skip', next: 'Next',
    getStarted: 'Get started', demoMode: 'Demo mode',
    s1t: 'Precise astrology, calculated — not guessed',
    s1b: 'A deterministic Lahiri-sidereal ephemeris engine: graha longitudes, lagna, dasha and panchang, computed exactly for your birth moment.',
    s2t: 'Privacy-first, always',
    s2b: 'No app-scanning. No hidden charges. Anonymous chat and full price transparency — you see every rupee before you pay.',
    s3t: 'One subscription, in your language',
    s3b: 'Mitra Jyoti ₹299 · Mitra Nakshatra ₹699 · Mitra Rajayoga ₹1,299 per month — in English, Hindi and Malayalam now, with more Indian languages coming soon.',
    loginTitle: 'Login with mobile number',
    loginSub: 'Enter your 10-digit mobile number to continue.',
    phoneLabel: 'Mobile number', sendOtp: 'Send OTP',
    demoNote: 'Demo mode: no SMS provider is connected yet, so no real SMS is sent. Your demo OTP on the next screen is 123456.',
    guest: 'Continue as guest',
    install: 'Install AstroMitra app', reset: 'Reset app & onboarding',
    otpTitle: 'Enter OTP',
    otpSub: 'Demo mode: no SMS was sent to +91 {phone}. Use the demo OTP below.',
    demoOtpLabel: 'Your demo OTP is', tapAutofill: 'Tap to autofill',
    verify: 'Verify & continue', resend: 'Resend OTP (demo)',
    resendIn: 'Resend OTP in {s}s', changeNumber: 'Change number',
    logout: 'Logout',
    invalidPhone: 'Please enter a valid 10-digit Indian mobile number.',
    invalidOtp: 'Wrong OTP. The demo OTP is 123456.',
    plansTitle: 'Mitra Plans for every seeker',
    plansSub: 'Chat & call minutes included every month — no per-minute meter running.',
    freeFirst: 'First chat/call FREE', freeFirstSub: '5 minutes free with any astrologer · No card needed',
    plans: 'Mitra Plans', plansShort: 'Plans', astrologers: 'Astrologers',
    online: 'Online', offline: 'Offline', language: 'Language',
    moreLangs: 'More Indian languages coming soon',
    featured: 'Featured astrologer',
    yearsExp: 'yrs exp', orders: 'orders', chat: 'Chat', call: 'Call',
    inPlansFrom: 'In plans from', perMonth: '/month', perMin: '/min',
    priorityVaishnav: 'Priority access to Vaishnav Panicker',
    demoAstroNote: 'Demo profile — chat here is a demo, no real astrologer is connected yet.',
    trustPromise: 'No app-scanning. No hidden charges.',
    trustPromiseSub: 'We never check which apps are on your phone, and every price is shown before you pay.',
    anonymousMode: 'Anonymous mode', inclGst: 'Prices include GST', deleteData: 'Delete my data',
    privacyTitle: 'Privacy promise',
    privacyBody: 'No app-scanning · No hidden charges · Anonymous chat · Price shown before you pay',
    searchAstro: 'Search name, topic, language…',
    services: 'Free services', freeKundli: 'Free Kundli', kundli: 'Kundli',
    kundliMatching: 'Kundli Matching', matching: 'Matching',
    dailyHoroscope: 'Daily Horoscope', panchang: 'Panchang',
    tarot: 'Tarot', numerology: 'Numerology', liveNow: 'Live now',
    rashiLabel: 'Your rashi (moon sign)',
    horoscopeNote: 'General daily guidance for everyone with this rashi — not a personal kundli reading.',
    panchangNote: 'Tithi, nakshatra and muhurta are calculated by the precise engine — not guessed in this demo.', seeAll: 'See all',
    astroSub: 'Demo profiles with transparent pricing. No real astrologer is connected yet.',
    includedMinutes: 'included minutes', subscribe: 'Subscribe (demo)',
    popular: 'Most popular', cancelAnytime: 'Cancel anytime · Prices include GST · No hidden charges',
    profile: 'Profile', currentPlan: 'Current plan', versionLabel: 'App version',
    navHome: 'Home', back: 'Back', send: 'Send',
    demoChatNote: 'Demo chat — no real astrologer is connected yet.',
    greetGuest: 'Welcome, guest', greetPhone: 'Welcome back',
    greetSub: 'Your stars, your language, your privacy — all in one place.',
    guestSession: 'Signed in as guest (demo)', phoneSession: 'Signed in with {phone} (demo OTP)',
    noPlan: 'No plan yet', planActive: '{plan} · {min} min (demo)',
    all: 'All', wait: 'Wait', minutes: 'min',
    topicCareer: 'Career', topicLove: 'Love', topicMarriage: 'Marriage',
    topicFinance: 'Finance', topicHealth: 'Health', topicEducation: 'Education',
    topicProperty: 'Property',
    featHoroscope: 'Daily horoscope in your language',
    featKundli: 'Free kundli + matching',
    featQueueStd: 'Queue: standard', featQueuePri: 'Queue: priority', featQueueFeat: 'Queue: featured first',
    featProfiles1: 'Birth profiles: 1', featProfiles3: 'Birth profiles: 3',
    featProfilesUnlimited: 'Birth profiles: unlimited',
    featEverythingJyoti: 'Everything in Mitra Jyoti',
    featEverythingNakshatra: 'Everything in Mitra Nakshatra',
    featMonthly: 'Monthly personal prediction', featPanchangAlerts: 'Panchang alerts',
    featStore10: '10% remedies store discount', featStore20: '20% remedies store discount',
    featDedicated: 'Dedicated monthly consultation', featRemedies: 'Exclusive remedies access',
    appearance: 'Appearance', themeSystem: 'System', themeLight: 'Light', themeDark: 'Dark',
    clearFilters: 'Clear filters', retry: 'Retry',
    offlineMsg: 'You are offline. Some things may not update.',
    backOnline: 'Back online', planActivated: '{plan} active (demo)',
    favAdded: 'Saved to favourites', favRemoved: 'Removed from favourites',
    termsPre: "By continuing, you agree to our",
    termsAnd: "and",
    termsLink: "Terms of Service",
    privacyLink: "Privacy Policy", termsEnd: ".",
    offlineHint: "You are offline. You can still browse the demo — updates and install need internet.",
    stillOffline: "Still offline. Check your connection and try again.",
    favourites: "Favourites",
    noFavourites: "No favourites yet. Tap the heart on an astrologer to save them here.",
    includedNoMeter: "Included in plans · no per-minute meter",
    featuredBio: "Featured Vedic astrologer from Palakkad, Kerala, rooted in Kerala's jyotisham tradition. Known for precise dasha-based career and marriage timing predictions, in Malayalam, Hindi and English.",
    invalidPhoneLong: "That number is too long. Enter exactly 10 digits (you may include +91).",
    invalidPhoneChars: "Enter digits only — a 10-digit Indian mobile number.",
    otpLocked: "Too many wrong attempts. Please wait {s}s and try again.",
    otpAttemptsLeft: "Wrong OTP. {n} attempt(s) left. The demo OTP is 123456.",
    otpResendLimit: "Resend limit reached for this demo session. Change the number or wait and reopen.",
    close: "Close",
    messagePh: "Type your question…",
    messageLabel: "Message",
    typing: "Typing…",
    favLabel: "Favourite {name}",
    searchLabel: "Search astrologers",
    toolDob: "Date of birth",
    toolTob: "Time of birth",
    toolPlace: "Place of birth",
    toolPlacePh: "City, State",
    toolDate: "Date",
    toolPartner1: "Partner 1 — date of birth",
    toolPartner2: "Partner 2 — date of birth",
    toolQuestion: "Your question (optional)",
    toolQuestionPh: "What would you like guidance on?",
    toolContinue: "Continue (demo)",
    toolErrDob: "Please enter a valid date of birth in the past.",
    toolErrDate: "Please enter a valid date.",
    toolErrPlace: "Please enter your place of birth (city, state).",
    engineNote: "The full Lahiri-sidereal engine is coming to this PWA. Until then AstroMitra will not fake a calculation — no chart, dasha or panchang value is invented here. Your details stay on this device only.",
    toolDemoOut: "Demo: the precise engine is not connected in the PWA yet, so no result is shown rather than a guessed one.",
    toolDateNote: " Selected date: {date} (calendar date only — tithi/nakshatra are not calculated in this demo).",
    checkoutTitle: "{plan} — demo checkout",
    checkoutNote: "Demo checkout: no real payment is taken and no card/UPI details are asked for. Razorpay will be connected before launch.",
    checkoutMonth: "{plan} (1 month)",
    checkoutHidden: "Hidden charges",
    checkoutHiddenVal: "₹0 — none",
    checkoutTotal: "Total today (demo)",
    checkoutConfirm: "Confirm demo subscription",
    checkoutActiveTitle: "{plan} active (demo)",
    checkoutActiveBody: "Your demo {plan} plan with {min} included minutes is active on this device. No real payment was taken.",
    done: "Done",
    cancel: "Cancel",
    callNote: "Demo: voice calling is not connected yet, so no real call is placed and nothing is charged.",
    callBody: "When calling launches, the price will be shown before the call starts — no hidden charges, ever.",
    callToChat: "Start demo chat instead",
    privacyDemoNote: "Demo: your session, language and demo plan are stored only on this device (localStorage). No app-scanning, no hidden charges, and prices are shown before you pay.",
    deleteTitle: "Delete my data",
    deleteBody: "This permanently clears everything AstroMitra stored on this device: session, demo plan, favourites, rashi, chat history, language and theme. This cannot be undone.",
    deleteConfirm: "Delete everything",
    deletedToast: "All AstroMitra data on this device was deleted.",
    logoutTitle: "Logout?",
    logoutBody: "You will be signed out, and your demo plan, favourites, rashi and chat history on this device will be cleared so the next person starts fresh. Language and theme stay.",
    resetTitle: "Reset app & onboarding?",
    resetBody: "This signs you out, clears your demo plan, favourites, rashi and chat history on this device, and shows onboarding again. Language and theme stay.",
    installTitle: "Install AstroMitra",
    installBody: "If no install prompt appeared, add AstroMitra from your browser menu:",
    installIos: "iPhone/iPad: tap Share, then Add to Home Screen.",
    installAndroid: "Android: open the browser menu (⋮), then Install app / Add to Home screen.",
    installDesktop: "Desktop: use the install icon in the address bar, or the browser menu → Install AstroMitra.",
    updateTitle: "New version available",
    updateInstant: "Updates apply instantly — no need to install a new APK.",
    updateNow: "Update now",
    later: "Later",
    versionWord: "Version {v}",
    chatGreeting: "Namaste, I am {name}. ",
    sessionExpired: "Your demo session expired. Please sign in again.",
    checkingUpdate: "Checking for updates…",
    upToDate: "You are on the latest version ({v}).",
    iosHint: "To install on iPhone/iPad: tap Share, then Add to Home Screen.",
    topicBusiness: "Business",
    resendToast: "Demo OTP resent (no SMS is sent in demo mode).",
    activePlan: "Active (demo)",
    toolName: "Full name",
    toolNamePh: "Your full name",
    toolErrName: "Please enter your full name.",
    toolSign: "Rashi (moon sign)",
    noResults: 'No astrologers match your filters yet.'
  },
  hi: {
    tagline: 'भारत के भरोसेमंद ज्योतिषियों से बात करें', skip: 'छोड़ें', next: 'आगे',
    getStarted: 'शुरू करें', demoMode: 'डेमो मोड',
    s1t: 'सटीक ज्योतिष, गणना से — अनुमान से नहीं',
    s1b: 'निर्धारित लाहिरी निरयन एफेमेरिस इंजन: ग्रह देशांतर, लग्न, दशा और पंचांग, आपके जन्म क्षण के लिए बिल्कुल सटीक।',
    s2t: 'गोपनीयता सबसे पहले, हमेशा',
    s2b: 'कोई ऐप-स्कैनिंग नहीं। कोई छिपा शुल्क नहीं। गुमनाम चैट और पूरी कीमत पारदर्शिता — भुगतान से पहले हर रुपया देखें।',
    s3t: 'एक सदस्यता, आपकी भाषा में',
    s3b: 'मित्र ज्योति ₹299 · मित्र नक्षत्र ₹699 · मित्र राजयोग ₹1,299 प्रति माह — अंग्रेज़ी, हिन्दी और मलयालम में अभी, और भारतीय भाषाएँ जल्द आ रही हैं।',
    loginTitle: 'मोबाइल नंबर से लॉगिन करें',
    loginSub: 'जारी रखने के लिए अपना 10 अंकों का मोबाइल नंबर डालें।',
    phoneLabel: 'मोबाइल नंबर', sendOtp: 'OTP भेजें',
    demoNote: 'डेमो मोड: अभी कोई SMS प्रदाता जुड़ा नहीं है, इसलिए कोई असली SMS नहीं भेजा जाता। अगली स्क्रीन पर डेमो OTP 123456 है।',
    guest: 'अतिथि के रूप में जारी रखें',
    install: 'AstroMitra ऐप इंस्टॉल करें', reset: 'ऐप और ऑनबोर्डिंग रीसेट करें',
    otpTitle: 'OTP डालें',
    otpSub: 'डेमो मोड: +91 {phone} पर कोई SMS नहीं भेजा गया। नीचे दिया डेमो OTP डालें।',
    demoOtpLabel: 'आपका डेमो OTP है', tapAutofill: 'ऑटोफ़िल के लिए टैप करें',
    verify: 'सत्यापित करें और आगे बढ़ें', resend: 'OTP फिर भेजें (डेमो)',
    resendIn: '{s} सेकंड में OTP फिर भेजें', changeNumber: 'नंबर बदलें',
    logout: 'लॉगआउट',
    invalidPhone: 'कृपया सही 10 अंकों का भारतीय मोबाइल नंबर डालें।',
    invalidOtp: 'गलत OTP। डेमो OTP 123456 है।',
    plansTitle: 'हर साधक के लिए मित्र प्लान',
    plansSub: 'हर महीने चैट व कॉल मिनट शामिल — प्रति-मिनट मीटर नहीं।',
    freeFirst: 'पहली चैट/कॉल बिल्कुल मुफ़्त', freeFirstSub: 'किसी भी ज्योतिषी के साथ 5 मिनट मुफ़्त · कार्ड की ज़रूरत नहीं',
    plans: 'मित्र प्लान', plansShort: 'प्लान', astrologers: 'ज्योतिषी',
    online: 'ऑनलाइन', offline: 'ऑफ़लाइन', language: 'भाषा',
    moreLangs: 'और भारतीय भाषाएँ जल्द आ रही हैं',
    featured: 'प्रमुख ज्योतिषी',
    yearsExp: 'वर्ष अनुभव', orders: 'ऑर्डर', chat: 'चैट', call: 'कॉल',
    inPlansFrom: 'प्लान में', perMonth: '/माह', perMin: '/मिनट',
    priorityVaishnav: 'वैष्णव पणिक्कर तक प्राथमिकता पहुँच',
    demoAstroNote: 'डेमो प्रोफ़ाइल — यहाँ चैट डेमो है, अभी कोई असली ज्योतिषी जुड़ा नहीं है।',
    trustPromise: 'कोई ऐप-स्कैनिंग नहीं। कोई छिपा शुल्क नहीं।',
    trustPromiseSub: 'हम कभी नहीं देखते कि आपके फ़ोन में कौन-से ऐप हैं, और हर कीमत भुगतान से पहले दिखती है।',
    anonymousMode: 'गुमनाम मोड', inclGst: 'कीमतों में GST शामिल', deleteData: 'मेरा डेटा हटाएँ',
    privacyTitle: 'गोपनीयता का वादा',
    privacyBody: 'कोई ऐप-स्कैनिंग नहीं · कोई छिपा शुल्क नहीं · गुमनाम चैट · भुगतान से पहले कीमत स्पष्ट',
    searchAstro: 'नाम, विषय, भाषा खोजें…',
    services: 'मुफ़्त सेवाएँ', freeKundli: 'मुफ़्त कुंडली', kundli: 'कुंडली',
    kundliMatching: 'कुंडली मिलान', matching: 'मिलान',
    dailyHoroscope: 'दैनिक राशिफल', panchang: 'पंचांग',
    tarot: 'टैरो', numerology: 'अंक ज्योतिष', liveNow: 'अभी लाइव',
    rashiLabel: 'आपकी राशि (चन्द्र राशि)',
    horoscopeNote: 'इस राशि के सभी लोगों के लिए सामान्य दैनिक मार्गदर्शन — यह व्यक्तिगत कुंडली नहीं है।',
    panchangNote: 'तिथि, नक्षत्र और मुहूर्त सटीक इंजन से गणना होते हैं — इस डेमो में अनुमान नहीं लगाया जाता।', seeAll: 'सभी देखें',
    astroSub: 'पारदर्शी कीमत के साथ डेमो प्रोफ़ाइल। अभी कोई असली ज्योतिषी जुड़ा नहीं है।',
    includedMinutes: 'शामिल मिनट', subscribe: 'सदस्यता लें (डेमो)',
    popular: 'सबसे लोकप्रिय', cancelAnytime: 'कभी भी रद्द करें · कीमतों में GST शामिल · कोई छिपा शुल्क नहीं',
    profile: 'प्रोफ़ाइल', currentPlan: 'वर्तमान प्लान', versionLabel: 'ऐप संस्करण',
    navHome: 'होम', back: 'वापस', send: 'भेजें',
    demoChatNote: 'डेमो चैट — अभी कोई असली ज्योतिषी जुड़ा नहीं है।',
    greetGuest: 'स्वागत है, अतिथि', greetPhone: 'फिर से स्वागत है',
    greetSub: 'आपके तारे, आपकी भाषा, आपकी गोपनीयता — सब एक जगह।',
    guestSession: 'अतिथि के रूप में साइन इन (डेमो)', phoneSession: '{phone} से साइन इन (डेमो OTP)',
    noPlan: 'अभी कोई प्लान नहीं', planActive: '{plan} · {min} मिनट (डेमो)',
    all: 'सभी', wait: 'प्रतीक्षा', minutes: 'मिनट',
    topicCareer: 'करियर', topicLove: 'प्रेम', topicMarriage: 'विवाह',
    topicFinance: 'धन', topicHealth: 'स्वास्थ्य', topicEducation: 'शिक्षा',
    topicProperty: 'संपत्ति',
    featHoroscope: 'आपकी भाषा में दैनिक राशिफल',
    featKundli: 'मुफ़्त कुंडली + मिलान',
    featQueueStd: 'कतार: सामान्य', featQueuePri: 'कतार: प्राथमिकता', featQueueFeat: 'कतार: सबसे पहले',
    featProfiles1: 'जन्म प्रोफ़ाइल: 1', featProfiles3: 'जन्म प्रोफ़ाइल: 3',
    featProfilesUnlimited: 'जन्म प्रोफ़ाइल: असीमित',
    featEverythingJyoti: 'मित्र ज्योति की सभी सुविधाएँ',
    featEverythingNakshatra: 'मित्र नक्षत्र की सभी सुविधाएँ',
    featMonthly: 'मासिक व्यक्तिगत भविष्यवाणी', featPanchangAlerts: 'पंचांग अलर्ट',
    featStore10: 'उपाय स्टोर पर 10% छूट', featStore20: 'उपाय स्टोर पर 20% छूट',
    featDedicated: 'समर्पित मासिक परामर्श', featRemedies: 'विशेष उपाय पहुँच',
    appearance: 'रूप', themeSystem: 'सिस्टम', themeLight: 'हल्का', themeDark: 'गहरा',
    clearFilters: 'फ़िल्टर हटाएँ', retry: 'फिर कोशिश करें',
    offlineMsg: 'आप ऑफ़लाइन हैं। कुछ चीज़ें अपडेट नहीं होंगी।',
    backOnline: 'फिर ऑनलाइन', planActivated: '{plan} सक्रिय (डेमो)',
    favAdded: 'पसंदीदा में जोड़ा', favRemoved: 'पसंदीदा से हटाया',
    termsPre: "जारी रखकर आप हमारी",
    termsAnd: "और",
    termsLink: "सेवा शर्तों",
    privacyLink: "गोपनीयता नीति", termsEnd: "से सहमत होते हैं।",
    offlineHint: "आप ऑफ़लाइन हैं। डेमो फिर भी देख सकते हैं — अपडेट और इंस्टॉल के लिए इंटरनेट चाहिए।",
    stillOffline: "अभी भी ऑफ़लाइन हैं। कनेक्शन जाँचकर फिर कोशिश करें।",
    favourites: "पसंदीदा",
    noFavourites: "अभी कोई पसंदीदा नहीं। किसी ज्योतिषी पर दिल दबाकर यहाँ सहेजें।",
    includedNoMeter: "प्लान में शामिल · प्रति-मिनट मीटर नहीं",
    featuredBio: "केरल के पालक्काड के प्रमुख वैदिक ज्योतिषी, केरल की ज्योतिष परंपरा में निपुण। दशा-आधारित करियर और विवाह समय की सटीक भविष्यवाणी के लिए जाने जाते हैं — मलयालम, हिन्दी और अंग्रेज़ी में।",
    invalidPhoneLong: "यह नंबर बहुत लंबा है। ठीक 10 अंक डालें (+91 शामिल कर सकते हैं)।",
    invalidPhoneChars: "केवल अंक डालें — 10 अंकों का भारतीय मोबाइल नंबर।",
    otpLocked: "बहुत अधिक गलत प्रयास। कृपया {s} सेकंड प्रतीक्षा करके फिर कोशिश करें।",
    otpAttemptsLeft: "गलत OTP। {n} प्रयास शेष। डेमो OTP 123456 है।",
    otpResendLimit: "इस डेमो सत्र के लिए पुनः भेजने की सीमा पूरी हुई। नंबर बदलें या प्रतीक्षा करके फिर खोलें।",
    close: "बंद करें",
    messagePh: "अपना प्रश्न लिखें…",
    messageLabel: "संदेश",
    typing: "लिख रहे हैं…",
    favLabel: "{name} को पसंदीदा बनाएँ",
    searchLabel: "ज्योतिषी खोजें",
    toolDob: "जन्म तिथि",
    toolTob: "जन्म समय",
    toolPlace: "जन्म स्थान",
    toolPlacePh: "शहर, राज्य",
    toolDate: "तिथि",
    toolPartner1: "साथी 1 — जन्म तिथि",
    toolPartner2: "साथी 2 — जन्म तिथि",
    toolQuestion: "आपका प्रश्न (वैकल्पिक)",
    toolQuestionPh: "आप किस बारे में मार्गदर्शन चाहते हैं?",
    toolContinue: "आगे बढ़ें (डेमो)",
    toolErrDob: "कृपया अतीत की सही जन्म तिथि डालें।",
    toolErrDate: "कृपया सही तिथि डालें।",
    toolErrPlace: "कृपया अपना जन्म स्थान डालें (शहर, राज्य)।",
    engineNote: "पूरा लाहिरी निरयन इंजन इस PWA में आ रहा है। तब तक AstroMitra कोई गणना नहीं गढ़ेगा — यहाँ कोई कुंडली, दशा या पंचांग मान नहीं बनाया जाता। आपका विवरण केवल इस डिवाइस पर रहता है।",
    toolDemoOut: "डेमो: सटीक इंजन अभी PWA से जुड़ा नहीं है, इसलिए अनुमानित परिणाम के बजाय कोई परिणाम नहीं दिखाया जाता।",
    toolDateNote: " चुनी तिथि: {date} (केवल कैलेंडर तिथि — इस डेमो में तिथि/नक्षत्र की गणना नहीं होती)।",
    checkoutTitle: "{plan} — डेमो चेकआउट",
    checkoutNote: "डेमो चेकआउट: कोई असली भुगतान नहीं लिया जाता और कार्ड/UPI विवरण नहीं माँगा जाता। लॉन्च से पहले Razorpay जुड़ेगा।",
    checkoutMonth: "{plan} (1 माह)",
    checkoutHidden: "छिपे शुल्क",
    checkoutHiddenVal: "₹0 — कोई नहीं",
    checkoutTotal: "आज का कुल (डेमो)",
    checkoutConfirm: "डेमो सदस्यता की पुष्टि करें",
    checkoutActiveTitle: "{plan} सक्रिय (डेमो)",
    checkoutActiveBody: "आपका डेमो {plan} प्लान {min} शामिल मिनट के साथ इस डिवाइस पर सक्रिय है। कोई असली भुगतान नहीं लिया गया।",
    done: "हो गया",
    cancel: "रद्द करें",
    callNote: "डेमो: वॉइस कॉलिंग अभी जुड़ी नहीं है, इसलिए कोई असली कॉल नहीं लगती और कोई शुल्क नहीं लगता।",
    callBody: "जब कॉलिंग शुरू होगी, कॉल शुरू होने से पहले कीमत दिखेगी — कोई छिपा शुल्क कभी नहीं।",
    callToChat: "इसके बजाय डेमो चैट शुरू करें",
    privacyDemoNote: "डेमो: आपका सत्र, भाषा और डेमो प्लान केवल इस डिवाइस पर संग्रहीत हैं (localStorage)। कोई ऐप-स्कैनिंग नहीं, कोई छिपा शुल्क नहीं, और कीमत भुगतान से पहले दिखती है।",
    deleteTitle: "मेरा डेटा हटाएँ",
    deleteBody: "इससे इस डिवाइस पर AstroMitra का संग्रहीत सब कुछ स्थायी रूप से मिट जाएगा: सत्र, डेमो प्लान, पसंदीदा, राशि, चैट इतिहास, भाषा और थीम। यह वापस नहीं होगा।",
    deleteConfirm: "सब कुछ हटाएँ",
    deletedToast: "इस डिवाइस का सारा AstroMitra डेटा हटा दिया गया।",
    logoutTitle: "लॉगआउट करें?",
    logoutBody: "आप साइन आउट हो जाएँगे, और इस डिवाइस पर आपका डेमो प्लान, पसंदीदा, राशि और चैट इतिहास मिट जाएगा ताकि अगला व्यक्ति नए सिरे से शुरू करे। भाषा और थीम रहेंगे।",
    resetTitle: "ऐप और ऑनबोर्डिंग रीसेट करें?",
    resetBody: "इससे आप साइन आउट होंगे, इस डिवाइस पर डेमो प्लान, पसंदीदा, राशि और चैट इतिहास मिटेगा, और ऑनबोर्डिंग फिर दिखेगा। भाषा और थीम रहेंगे।",
    installTitle: "AstroMitra इंस्टॉल करें",
    installBody: "यदि इंस्टॉल प्रॉम्प्ट नहीं आया, तो ब्राउज़र मेनू से AstroMitra जोड़ें:",
    installIos: "iPhone/iPad: Share दबाएँ, फिर Add to Home Screen।",
    installAndroid: "Android: ब्राउज़र मेनू (⋮) खोलें, फिर Install app / Add to Home screen।",
    installDesktop: "डेस्कटॉप: एड्रेस बार में इंस्टॉल आइकन, या ब्राउज़र मेनू → Install AstroMitra।",
    updateTitle: "नया संस्करण उपलब्ध है",
    updateInstant: "अपडेट तुरंत लागू होते हैं — नया APK इंस्टॉल करने की ज़रूरत नहीं।",
    updateNow: "अभी अपडेट करें",
    later: "बाद में",
    versionWord: "संस्करण {v}",
    chatGreeting: "नमस्ते, मैं {name} हूँ। ",
    sessionExpired: "आपका डेमो सत्र समाप्त हो गया। कृपया फिर साइन इन करें।",
    checkingUpdate: "अपडेट जाँच रहे हैं…",
    upToDate: "आप नवीनतम संस्करण ({v}) पर हैं।",
    iosHint: "iPhone/iPad पर इंस्टॉल करने के लिए: Share दबाएँ, फिर Add to Home Screen।",
    topicBusiness: "व्यवसाय",
    resendToast: "डेमो OTP फिर भेजा गया (डेमो में कोई SMS नहीं भेजा जाता)।",
    activePlan: "सक्रिय (डेमो)",
    toolName: "पूरा नाम",
    toolNamePh: "आपका पूरा नाम",
    toolErrName: "कृपया अपना पूरा नाम डालें।",
    toolSign: "राशि (चन्द्र राशि)",
    noResults: 'आपके फ़िल्टर से कोई ज्योतिषी मेल नहीं खाता।'
  },
  ml: {
    tagline: 'ഇന്ത്യയിലെ വിശ്വസ്ത ജ്യോതിഷികളോട് സംസാരിക്കൂ', skip: 'ഒഴിവാക്കുക', next: 'അടുത്തത്',
    getStarted: 'തുടങ്ങാം', demoMode: 'ഡെമോ മോഡ്',
    s1t: 'കൃത്യമായ ജ്യോതിഷം, കണക്കാക്കിയത് — ഊഹമല്ല',
    s1b: 'ലാഹിരി നിരയന എഫെമെറിസ് എഞ്ചിൻ: ഗ്രഹസ്ഥാനങ്ങൾ, ലഗ്നം, ദശ, പഞ്ചാംഗം — നിങ്ങളുടെ ജനന നിമിഷത്തിന് കൃത്യമായി കണക്കാക്കുന്നു.',
    s2t: 'സ്വകാര്യത ആദ്യം, എപ്പോഴും',
    s2b: 'ആപ്പ് സ്കാനിംഗ് ഇല്ല. മറഞ്ഞിരിക്കുന്ന ചാർജുകൾ ഇല്ല. അജ്ഞാത ചാറ്റും പൂർണ്ണ വില സുതാര്യതയും — പണം നൽകുന്നതിന് മുമ്പ് ഓരോ രൂപയും കാണുക.',
    s3t: 'ഒരു സബ്സ്ക്രിപ്ഷൻ, നിങ്ങളുടെ ഭാഷയിൽ',
    s3b: 'മിത്ര ജ്യോതി ₹299 · മിത്ര നക്ഷത്രം ₹699 · മിത്ര രാജയോഗം ₹1,299 പ്രതിമാസം — ഇംഗ്ലീഷ്, ഹിന്ദി, മലയാളം എന്നിവയിൽ ഇപ്പോൾ; കൂടുതൽ ഇന്ത്യൻ ഭാഷകൾ ഉടൻ വരുന്നു.',
    loginTitle: 'മൊബൈൽ നമ്പർ ഉപയോഗിച്ച് ലോഗിൻ ചെയ്യുക',
    loginSub: 'തുടരാൻ നിങ്ങളുടെ 10 അക്ക മൊബൈൽ നമ്പർ നൽകുക.',
    phoneLabel: 'മൊബൈൽ നമ്പർ', sendOtp: 'OTP അയയ്ക്കുക',
    demoNote: 'ഡെമോ മോഡ്: ഇതുവരെ SMS ദാതാവ് ബന്ധിപ്പിച്ചിട്ടില്ല, അതിനാൽ യഥാർത്ഥ SMS അയയ്ക്കുന്നില്ല. അടുത്ത സ്ക്രീനിലെ ഡെമോ OTP 123456 ആണ്.',
    guest: 'അതിഥിയായി തുടരുക',
    install: 'AstroMitra ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക', reset: 'ആപ്പും ഓൺബോർഡിംഗും റീസെറ്റ് ചെയ്യുക',
    otpTitle: 'OTP നൽകുക',
    otpSub: 'ഡെമോ മോഡ്: +91 {phone} എന്ന നമ്പറിലേക്ക് SMS അയച്ചിട്ടില്ല. താഴെയുള്ള ഡെമോ OTP നൽകുക.',
    demoOtpLabel: 'നിങ്ങളുടെ ഡെമോ OTP', tapAutofill: 'ഓട്ടോഫില്ലിന് ടാപ്പ് ചെയ്യുക',
    verify: 'സ്ഥിരീകരിച്ച് തുടരുക', resend: 'OTP വീണ്ടും അയയ്ക്കുക (ഡെമോ)',
    resendIn: '{s} സെക്കൻഡിൽ OTP വീണ്ടും അയയ്ക്കുക', changeNumber: 'നമ്പർ മാറ്റുക',
    logout: 'ലോഗൗട്ട്',
    invalidPhone: 'സാധുവായ 10 അക്ക ഇന്ത്യൻ മൊബൈൽ നമ്പർ നൽകുക.',
    invalidOtp: 'തെറ്റായ OTP. ഡെമോ OTP 123456 ആണ്.',
    plansTitle: 'എല്ലാ അന്വേഷകർക്കും മിത്ര പ്ലാനുകൾ',
    plansSub: 'എല്ലാ മാസവും ചാറ്റ് & കോൾ മിനിറ്റുകൾ ഉൾപ്പെടുന്നു — മിനിറ്റ് മീറ്റർ ഇല്ല.',
    freeFirst: 'ആദ്യ ചാറ്റ്/കോൾ സൗജന്യം', freeFirstSub: 'ഏത് ജ്യോതിഷിയോടും 5 മിനിറ്റ് സൗജന്യം · കാർഡ് വേണ്ട',
    plans: 'മിത്ര പ്ലാനുകൾ', plansShort: 'പ്ലാനുകൾ', astrologers: 'ജ്യോതിഷികൾ',
    online: 'ഓൺലൈൻ', offline: 'ഓഫ്‌ലൈൻ', language: 'ഭാഷ',
    moreLangs: 'കൂടുതൽ ഇന്ത്യൻ ഭാഷകൾ ഉടൻ വരുന്നു',
    featured: 'പ്രമുഖ ജ്യോതിഷി',
    yearsExp: 'വർഷ പരിചയം', orders: 'ഓർഡറുകൾ', chat: 'ചാറ്റ്', call: 'കോൾ',
    inPlansFrom: 'പ്ലാനുകളിൽ', perMonth: '/മാസം', perMin: '/മിനിറ്റ്',
    priorityVaishnav: 'വൈഷ്ണവ് പണിക്കർക്ക് മുൻഗണന',
    demoAstroNote: 'ഡെമോ പ്രൊഫൈൽ — ഇവിടത്തെ ചാറ്റ് ഡെമോയാണ്, യഥാർത്ഥ ജ്യോതിഷി ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല.',
    trustPromise: 'ആപ്പ് സ്കാനിംഗ് ഇല്ല. മറഞ്ഞ ചാർജുകൾ ഇല്ല.',
    trustPromiseSub: 'നിങ്ങളുടെ ഫോണിൽ ഏത് ആപ്പുകളുണ്ടെന്ന് ഞങ്ങൾ ഒരിക്കലും നോക്കില്ല; എല്ലാ വിലയും അടയ്ക്കുന്നതിന് മുമ്പ് കാണാം.',
    anonymousMode: 'അജ്ഞാത മോഡ്', inclGst: 'വിലയിൽ GST ഉൾപ്പെടുന്നു', deleteData: 'എന്റെ ഡാറ്റ ഇല്ലാതാക്കുക',
    privacyTitle: 'സ്വകാര്യതാ വാഗ്ദാനം',
    privacyBody: 'ആപ്പ് സ്കാനിംഗ് ഇല്ല · മറഞ്ഞ ചാർജുകളില്ല · അജ്ഞാത ചാറ്റ് · പണം നൽകും മുമ്പ് വില വ്യക്തം',
    searchAstro: 'പേര്, വിഷയം, ഭാഷ തിരയുക…',
    services: 'സൗജന്യ സേവനങ്ങൾ', freeKundli: 'സൗജന്യ കുണ്ഡലി', kundli: 'കുണ്ഡലി',
    kundliMatching: 'ജാതക പൊരുത്തം', matching: 'പൊരുത്തം',
    dailyHoroscope: 'ദൈനംദിന രാശിഫലം', panchang: 'പഞ്ചാംഗം',
    tarot: 'ടാരോ', numerology: 'സംഖ്യാശാസ്ത്രം', liveNow: 'ഇപ്പോൾ ലൈവ്',
    rashiLabel: 'നിങ്ങളുടെ രാശി (ചന്ദ്ര രാശി)',
    horoscopeNote: 'ഈ രാശിയിലുള്ള എല്ലാവർക്കുമുള്ള പൊതുവായ ദൈനംദിന മാർഗ്ഗനിർദ്ദേശം — വ്യക്തിഗത കുണ്ഡലി അല്ല.',
    panchangNote: 'തിഥി, നക്ഷത്രം, മുഹൂർത്തം എന്നിവ കൃത്യമായ എഞ്ചിൻ കണക്കാക്കുന്നു — ഈ ഡെമോയിൽ ഊഹിക്കുന്നില്ല.', seeAll: 'എല്ലാം കാണുക',
    astroSub: 'സുതാര്യമായ വിലയുള്ള ഡെമോ പ്രൊഫൈലുകൾ. യഥാർത്ഥ ജ്യോതിഷി ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല.',
    includedMinutes: 'ഉൾപ്പെട്ട മിനിറ്റുകൾ', subscribe: 'സബ്സ്ക്രൈബ് (ഡെമോ)',
    popular: 'ഏറ്റവും ജനപ്രിയം', cancelAnytime: 'എപ്പോൾ വേണമെങ്കിലും റദ്ദാക്കാം · വിലയിൽ GST ഉൾപ്പെടുന്നു · മറഞ്ഞ ചാർജുകളില്ല',
    profile: 'പ്രൊഫൈൽ', currentPlan: 'നിലവിലെ പ്ലാൻ', versionLabel: 'ആപ്പ് പതിപ്പ്',
    navHome: 'ഹോം', back: 'തിരികെ', send: 'അയയ്ക്കുക',
    demoChatNote: 'ഡെമോ ചാറ്റ് — യഥാർത്ഥ ജ്യോതിഷി ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല.',
    greetGuest: 'സ്വാഗതം, അതിഥി', greetPhone: 'വീണ്ടും സ്വാഗതം',
    greetSub: 'നിങ്ങളുടെ നക്ഷത്രങ്ങൾ, ഭാഷ, സ്വകാര്യത — എല്ലാം ഒരിടത്ത്.',
    guestSession: 'അതിഥിയായി സൈൻ ഇൻ (ഡെമോ)', phoneSession: '{phone} ഉപയോഗിച്ച് സൈൻ ഇൻ (ഡെമോ OTP)',
    noPlan: 'പ്ലാൻ ഇതുവരെയില്ല', planActive: '{plan} · {min} മിനിറ്റ് (ഡെമോ)',
    all: 'എല്ലാം', wait: 'കാത്തിരിപ്പ്', minutes: 'മിനിറ്റ്',
    topicCareer: 'കരിയർ', topicLove: 'പ്രണയം', topicMarriage: 'വിവാഹം',
    topicFinance: 'ധനം', topicHealth: 'ആരോഗ്യം', topicEducation: 'വിദ്യാഭ്യാസം',
    topicProperty: 'സ്വത്ത്',
    featHoroscope: 'നിങ്ങളുടെ ഭാഷയിൽ ദൈനംദിന രാശിഫലം',
    featKundli: 'സൗജന്യ കുണ്ഡലി + പൊരുത്തം',
    featQueueStd: 'ക്യൂ: സാധാരണം', featQueuePri: 'ക്യൂ: മുൻഗണന', featQueueFeat: 'ക്യൂ: ആദ്യം',
    featProfiles1: 'ജനന പ്രൊഫൈലുകൾ: 1', featProfiles3: 'ജനന പ്രൊഫൈലുകൾ: 3',
    featProfilesUnlimited: 'ജനന പ്രൊഫൈലുകൾ: പരിധിയില്ല',
    featEverythingJyoti: 'മിത്ര ജ്യോതിയിലെ എല്ലാം',
    featEverythingNakshatra: 'മിത്ര നക്ഷത്രത്തിലെ എല്ലാം',
    featMonthly: 'പ്രതിമാസ വ്യക്തിഗത പ്രവചനം', featPanchangAlerts: 'പഞ്ചാംഗ അലേർട്ടുകൾ',
    featStore10: 'പരിഹാര സ്റ്റോറിൽ 10% കിഴിവ്', featStore20: 'പരിഹാര സ്റ്റോറിൽ 20% കിഴിവ്',
    featDedicated: 'പ്രത്യേക പ്രതിമാസ കൺസൾട്ടേഷൻ', featRemedies: 'പ്രത്യേക പരിഹാര പ്രവേശനം',
    appearance: 'രൂപം', themeSystem: 'സിസ്റ്റം', themeLight: 'ലൈറ്റ്', themeDark: 'ഡാർക്ക്',
    clearFilters: 'ഫിൽട്ടറുകൾ മായ്ക്കുക', retry: 'വീണ്ടും ശ്രമിക്കുക',
    offlineMsg: 'നിങ്ങൾ ഓഫ്‌ലൈനാണ്. ചിലത് അപ്ഡേറ്റ് ആകില്ല.',
    backOnline: 'വീണ്ടും ഓൺലൈൻ', planActivated: '{plan} സജീവം (ഡെമോ)',
    favAdded: 'പ്രിയപ്പെട്ടവയിൽ ചേർത്തു', favRemoved: 'പ്രിയപ്പെട്ടവയിൽ നിന്ന് നീക്കി',
    termsPre: "തുടരുന്നതിലൂടെ നിങ്ങൾ ഞങ്ങളുടെ",
    termsAnd: "ഉം",
    termsLink: "നിബന്ധനകൾ",
    privacyLink: "സ്വകാര്യതാ നയവും", termsEnd: "അംഗീകരിക്കുന്നു.",
    offlineHint: "നിങ്ങൾ ഓഫ്‌ലൈനാണ്. ഡെമോ ഇപ്പോഴും കാണാം — അപ്ഡേറ്റിനും ഇൻസ്റ്റാളിനും ഇന്റർനെറ്റ് വേണം.",
    stillOffline: "ഇപ്പോഴും ഓഫ്‌ലൈനാണ്. കണക്ഷൻ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
    favourites: "പ്രിയപ്പെട്ടവ",
    noFavourites: "ഇതുവരെ പ്രിയപ്പെട്ടവയില്ല. ഒരു ജ്യോതിഷിയുടെ ഹൃദയ ചിഹ്നം അമർത്തി ഇവിടെ സൂക്ഷിക്കുക.",
    includedNoMeter: "പ്ലാനുകളിൽ ഉൾപ്പെടുന്നു · മിനിറ്റ് മീറ്റർ ഇല്ല",
    featuredBio: "കേരളത്തിലെ പാലക്കാടിൽ നിന്നുള്ള പ്രമുഖ വൈദിക ജ്യോതിഷി, കേരള ജ്യോതിഷ പാരമ്പര്യത്തിൽ വേരൂന്നിയവർ. ദശ അടിസ്ഥാനമാക്കിയ കരിയർ, വിവാഹ സമയ പ്രവചനങ്ങൾക്ക് പേരുകേട്ടവർ — മലയാളം, ഹിന്ദി, ഇംഗ്ലീഷ് ഭാഷകളിൽ.",
    invalidPhoneLong: "ഈ നമ്പർ വളരെ നീളമുള്ളതാണ്. കൃത്യം 10 അക്കങ്ങൾ നൽകുക (+91 ഉൾപ്പെടുത്താം).",
    invalidPhoneChars: "അക്കങ്ങൾ മാത്രം നൽകുക — 10 അക്ക ഇന്ത്യൻ മൊബൈൽ നമ്പർ.",
    otpLocked: "തെറ്റായ ശ്രമങ്ങൾ വളരെയധികം. {s} സെക്കൻഡ് കാത്തിരുന്ന് വീണ്ടും ശ്രമിക്കുക.",
    otpAttemptsLeft: "തെറ്റായ OTP. {n} ശ്രമം ബാക്കി. ഡെമോ OTP 123456 ആണ്.",
    otpResendLimit: "ഈ ഡെമോ സെഷനിൽ വീണ്ടും അയയ്ക്കാനുള്ള പരിധി കഴിഞ്ഞു. നമ്പർ മാറ്റുക അല്ലെങ്കിൽ കാത്തിരുന്ന് വീണ്ടും തുറക്കുക.",
    close: "അടയ്ക്കുക",
    messagePh: "നിങ്ങളുടെ ചോദ്യം എഴുതുക…",
    messageLabel: "സന്ദേശം",
    typing: "എഴുതുന്നു…",
    favLabel: "{name} പ്രിയപ്പെട്ടതാക്കുക",
    searchLabel: "ജ്യോതിഷികളെ തിരയുക",
    toolDob: "ജനന തീയതി",
    toolTob: "ജനന സമയം",
    toolPlace: "ജനന സ്ഥലം",
    toolPlacePh: "നഗരം, സംസ്ഥാനം",
    toolDate: "തീയതി",
    toolPartner1: "പങ്കാളി 1 — ജനന തീയതി",
    toolPartner2: "പങ്കാളി 2 — ജനന തീയതി",
    toolQuestion: "നിങ്ങളുടെ ചോദ്യം (ഓപ്ഷണൽ)",
    toolQuestionPh: "എന്തിനെക്കുറിച്ചാണ് മാർഗ്ഗനിർദ്ദേശം വേണ്ടത്?",
    toolContinue: "തുടരുക (ഡെമോ)",
    toolErrDob: "കഴിഞ്ഞ കാലത്തെ സാധുവായ ജനന തീയതി നൽകുക.",
    toolErrDate: "സാധുവായ തീയതി നൽകുക.",
    toolErrPlace: "നിങ്ങളുടെ ജനന സ്ഥലം നൽകുക (നഗരം, സംസ്ഥാനം).",
    engineNote: "പൂർണ്ണ ലാഹിരി നിരയന എഞ്ചിൻ ഈ PWA-യിലേക്ക് വരുന്നു. അതുവരെ AstroMitra കണക്കുകൂട്ടൽ കെട്ടിച്ചമയ്ക്കില്ല — ഇവിടെ കുണ്ഡലിയോ ദശയോ പഞ്ചാംഗ മൂല്യമോ കണ്ടുപിടിക്കുന്നില്ല. നിങ്ങളുടെ വിവരങ്ങൾ ഈ ഉപകരണത്തിൽ മാത്രം.",
    toolDemoOut: "ഡെമോ: കൃത്യമായ എഞ്ചിൻ ഇതുവരെ PWA-യിൽ ബന്ധിപ്പിച്ചിട്ടില്ല, അതിനാൽ ഊഹിച്ച ഫലത്തിന് പകരം ഫലമൊന്നും കാണിക്കുന്നില്ല.",
    toolDateNote: " തിരഞ്ഞെടുത്ത തീയതി: {date} (കലണ്ടർ തീയതി മാത്രം — ഈ ഡെമോയിൽ തിഥി/നക്ഷത്രം കണക്കാക്കുന്നില്ല).",
    checkoutTitle: "{plan} — ഡെമോ ചെക്ക്ഔട്ട്",
    checkoutNote: "ഡെമോ ചെക്ക്ഔട്ട്: യഥാർത്ഥ പേയ്‌മെന്റ് എടുക്കുന്നില്ല, കാർഡ്/UPI വിവരങ്ങൾ ചോദിക്കുന്നില്ല. ലോഞ്ചിന് മുമ്പ് Razorpay ബന്ധിപ്പിക്കും.",
    checkoutMonth: "{plan} (1 മാസം)",
    checkoutHidden: "മറഞ്ഞ ചാർജുകൾ",
    checkoutHiddenVal: "₹0 — ഇല്ല",
    checkoutTotal: "ഇന്നത്തെ ആകെ (ഡെമോ)",
    checkoutConfirm: "ഡെമോ സബ്സ്ക്രിപ്ഷൻ സ്ഥിരീകരിക്കുക",
    checkoutActiveTitle: "{plan} സജീവം (ഡെമോ)",
    checkoutActiveBody: "നിങ്ങളുടെ ഡെമോ {plan} പ്ലാൻ {min} ഉൾപ്പെട്ട മിനിറ്റുകളോടെ ഈ ഉപകരണത്തിൽ സജീവമാണ്. യഥാർത്ഥ പേയ്‌മെന്റ് എടുത്തിട്ടില്ല.",
    done: "കഴിഞ്ഞു",
    cancel: "റദ്ദാക്കുക",
    callNote: "ഡെമോ: വോയ്‌സ് കോളിംഗ് ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല, അതിനാൽ യഥാർത്ഥ കോൾ പോകില്ല, ചാർജും ഇല്ല.",
    callBody: "കോളിംഗ് ആരംഭിക്കുമ്പോൾ, കോൾ തുടങ്ങുന്നതിന് മുമ്പ് വില കാണാം — മറഞ്ഞ ചാർജുകൾ ഒരിക്കലുമില്ല.",
    callToChat: "പകരം ഡെമോ ചാറ്റ് തുടങ്ങുക",
    privacyDemoNote: "ഡെമോ: നിങ്ങളുടെ സെഷൻ, ഭാഷ, ഡെമോ പ്ലാൻ എന്നിവ ഈ ഉപകരണത്തിൽ മാത്രം സൂക്ഷിക്കുന്നു (localStorage). ആപ്പ് സ്കാനിംഗ് ഇല്ല, മറഞ്ഞ ചാർജുകളില്ല, വില അടയ്ക്കുന്നതിന് മുമ്പ് കാണാം.",
    deleteTitle: "എന്റെ ഡാറ്റ ഇല്ലാതാക്കുക",
    deleteBody: "ഇത് ഈ ഉപകരണത്തിൽ AstroMitra സൂക്ഷിച്ചതെല്ലാം സ്ഥിരമായി മായ്ക്കും: സെഷൻ, ഡെമോ പ്ലാൻ, പ്രിയപ്പെട്ടവ, രാശി, ചാറ്റ് ചരിത്രം, ഭാഷ, തീം. ഇത് തിരികെ ലഭിക്കില്ല.",
    deleteConfirm: "എല്ലാം ഇല്ലാതാക്കുക",
    deletedToast: "ഈ ഉപകരണത്തിലെ എല്ലാ AstroMitra ഡാറ്റയും ഇല്ലാതാക്കി.",
    logoutTitle: "ലോഗൗട്ട് ചെയ്യണോ?",
    logoutBody: "നിങ്ങൾ സൈൻ ഔട്ട് ആകും, അടുത്ത ആൾ പുതുതായി തുടങ്ങാൻ ഈ ഉപകരണത്തിലെ ഡെമോ പ്ലാൻ, പ്രിയപ്പെട്ടവ, രാശി, ചാറ്റ് ചരിത്രം എന്നിവ മായ്ക്കും. ഭാഷയും തീമും നിലനിൽക്കും.",
    resetTitle: "ആപ്പും ഓൺബോർഡിംഗും റീസെറ്റ് ചെയ്യണോ?",
    resetBody: "ഇത് സൈൻ ഔട്ട് ചെയ്യും, ഈ ഉപകരണത്തിലെ ഡെമോ പ്ലാൻ, പ്രിയപ്പെട്ടവ, രാശി, ചാറ്റ് ചരിത്രം എന്നിവ മായ്ക്കും, ഓൺബോർഡിംഗ് വീണ്ടും കാണിക്കും. ഭാഷയും തീമും നിലനിൽക്കും.",
    installTitle: "AstroMitra ഇൻസ്റ്റാൾ ചെയ്യുക",
    installBody: "ഇൻസ്റ്റാൾ പ്രോംപ്റ്റ് വന്നില്ലെങ്കിൽ, ബ്രൗസർ മെനുവിൽ നിന്ന് AstroMitra ചേർക്കുക:",
    installIos: "iPhone/iPad: Share അമർത്തുക, പിന്നെ Add to Home Screen.",
    installAndroid: "Android: ബ്രൗസർ മെനു (⋮) തുറക്കുക, പിന്നെ Install app / Add to Home screen.",
    installDesktop: "ഡെസ്ക്ടോപ്പ്: അഡ്രസ് ബാറിലെ ഇൻസ്റ്റാൾ ഐക്കൺ, അല്ലെങ്കിൽ ബ്രൗസർ മെനു → Install AstroMitra.",
    updateTitle: "പുതിയ പതിപ്പ് ലഭ്യമാണ്",
    updateInstant: "അപ്ഡേറ്റുകൾ ഉടൻ ബാധകമാകും — പുതിയ APK ഇൻസ്റ്റാൾ ചെയ്യേണ്ടതില്ല.",
    updateNow: "ഇപ്പോൾ അപ്ഡേറ്റ് ചെയ്യുക",
    later: "പിന്നീട്",
    versionWord: "പതിപ്പ് {v}",
    chatGreeting: "നമസ്കാരം, ഞാൻ {name}. ",
    sessionExpired: "നിങ്ങളുടെ ഡെമോ സെഷൻ കാലഹരണപ്പെട്ടു. വീണ്ടും സൈൻ ഇൻ ചെയ്യുക.",
    checkingUpdate: "അപ്ഡേറ്റുകൾ പരിശോധിക്കുന്നു…",
    upToDate: "നിങ്ങൾ ഏറ്റവും പുതിയ പതിപ്പിലാണ് ({v}).",
    iosHint: "iPhone/iPad-ൽ ഇൻസ്റ്റാൾ ചെയ്യാൻ: Share അമർത്തുക, പിന്നെ Add to Home Screen.",
    topicBusiness: "ബിസിനസ്",
    resendToast: "ഡെമോ OTP വീണ്ടും അയച്ചു (ഡെമോയിൽ SMS അയയ്ക്കുന്നില്ല).",
    activePlan: "സജീവം (ഡെമോ)",
    toolName: "മുഴുവൻ പേര്",
    toolNamePh: "നിങ്ങളുടെ മുഴുവൻ പേര്",
    toolErrName: "നിങ്ങളുടെ മുഴുവൻ പേര് നൽകുക.",
    toolSign: "രാശി (ചന്ദ്ര രാശി)",
    noResults: 'നിങ്ങളുടെ ഫിൽട്ടറുകളുമായി പൊരുത്തപ്പെടുന്ന ജ്യോതിഷികളില്ല.'
  }
};
var lang = read(LANG_KEY);
if (!I18N[lang]) lang = 'en';
function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key; }
var LANG_NAMES = { en: 'English', hi: 'हिन्दी', ml: 'മലയാളം' };

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(function (node) {
    var key = node.getAttribute('data-i18n');
    if (key === 'next') return; // onboarding button follows slide state
    node.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-ph]').forEach(function (node) {
    node.placeholder = t(node.getAttribute('data-i18n-ph'));
  });
  ['lang-select', 'lang-select-login', 'lang-select-profile'].forEach(function (id) {
    if ($(id)) $(id).value = lang;
  });
  updateOnboarding();
  updateOtpSub();
  updateResendLabel();
  /* localised aria-labels / placeholders (QA-06, QA-26) */
  $('sheet-close').setAttribute('aria-label', t('close'));
  $('chat-back').setAttribute('aria-label', t('back'));
  $('chat-call').setAttribute('aria-label', t('call'));
  $('privacy-btn').setAttribute('aria-label', t('privacyTitle'));
  $('astro-search').setAttribute('aria-label', t('searchLabel'));
  $('chat-input').placeholder = t('messagePh');
  $('chat-input-label').textContent = t('messageLabel');
  $('update-title').textContent = t('updateTitle');
  $('update-now').textContent = t('updateNow');
  $('update-later').textContent = t('later');
  if ($('update-instant')) $('update-instant').textContent = t('updateInstant');
  renderHome();
  document.querySelectorAll('[data-fav]').forEach(function (btn) {
    btn.setAttribute('aria-label', t('favLabel').replace('{name}', btn.getAttribute('data-fav')));
  });
}
function setLang(next) {
  if (!I18N[next]) return;
  lang = next;
  store(LANG_KEY, lang);
  applyLang();
}
['lang-select', 'lang-select-login', 'lang-select-profile'].forEach(function (id) {
  if (!$(id)) return;
  var onLang = function () { setLang(this.value); };
  $(id).addEventListener('change', onLang);
  $(id).addEventListener('input', onLang);
});

/* ---------- screens / flow state ---------- */
var SCREENS = ['splash', 'onboarding', 'login', 'otp', 'home'];
var currentScreen = 'splash';
var forceOnboarding = false;

function show(name, opts) {
  if (opts && opts.push && currentScreen !== name) {
    navPush({ kind: 'screen', name: currentScreen });
  }
  currentScreen = name;
  SCREENS.forEach(function (s) { $('screen-' + s).hidden = s !== name; });
  if (name === 'home') window.scrollTo(0, 0);
  if (name === 'login') { reflectOnline(); setTimeout(function () { $('phone-input').focus(); }, 80); }
  if (name === 'otp') setTimeout(function () { otpBoxes[0].focus(); }, 80);
}
var sessionInvalidNotice = false;
function validSession(sess) {
  if (!sess || typeof sess !== 'object') return false;
  if (typeof sess.ts !== 'number' || !isFinite(sess.ts)) return false;
  var age = Date.now() - sess.ts;
  if (age < -5 * 60 * 1000 || age > SESSION_MAX_AGE) return false;
  if (sess.type === 'guest') return true;
  if (sess.type === 'phone') return /^\+91[6-9]\d{9}$/.test(sess.phone || '');
  return false; /* admin / unknown / phoneless sessions are rejected */
}
function getSession() {
  var raw = read(SESSION_KEY);
  if (!raw) return null;
  var sess = null;
  try { sess = JSON.parse(raw); } catch (e) { sess = null; }
  if (!validSession(sess)) {
    store(SESSION_KEY, null);
    sessionInvalidNotice = true;
    return null;
  }
  return sess;
}
function afterSplash() {
  if (forceOnboarding || !read(ONBOARDED_KEY)) { show('onboarding'); return; }
  if (getSession()) { goHome(); return; }
  var pending = null;
  try { pending = sessionStorage.getItem('astromitra.pendingPhone'); } catch (e) {}
  if (pending && isValidPhone(pending)) {
    pendingPhone = pending;
    otpEnteredAt = Date.now();
    clearOtp();
    updateOtpSub();
    startResendTimer();
    show('otp');
    return;
  }
  show('login');
  if (sessionInvalidNotice) { sessionInvalidNotice = false; toast(t('sessionExpired')); }
}
function finishOnboarding() {
  store(ONBOARDED_KEY, '1');
  forceOnboarding = false;
  if (getSession()) goHome(); else show('login');
}
(function handleParams() {
  var q = new URLSearchParams(location.search);
  if (q.get('reset') === '1') { clearUserData(); store(ONBOARDED_KEY, null); }
  else if (q.get('logout') === '1') { clearUserData(); }
  if (q.get('onboarding') === '1' || q.get('reset') === '1') forceOnboarding = true;
  if (q.toString() && history.replaceState) {
    history.replaceState(null, '', location.pathname + location.hash);
  }
})();

/* ---------- splash (1.2s, tap to skip; waits for update sheet) ---------- */
var splashStarted = Date.now();
var splashReady = false;
var updateSettled = false;
function tryLeaveSplash() {
  if (!splashReady || currentScreen !== 'splash') return;
  if (!$('update-overlay').hidden) return;
  if (!updateSettled && Date.now() - splashStarted < 1200) {
    setTimeout(tryLeaveSplash, 100);
    return;
  }
  afterSplash();
  if (pendingUpdateSheet) {
    pendingUpdateSheet = false;
    setTimeout(showUpdateSheet, 350);
  }
}
setTimeout(function () { splashReady = true; tryLeaveSplash(); }, read(ONBOARDED_KEY) ? 450 : 900); /* QA-14 */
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
  $('onb-back').hidden = slideIndex === 0;
  for (var j = 0; j < dots.length; j++) {
    dots[j].setAttribute('aria-current', j === slideIndex ? 'true' : 'false');
  }
}
function goSlide(next) {
  slideIndex = Math.max(0, Math.min(SLIDE_COUNT - 1, next));
  updateOnboarding();
}
var onbLastTap = 0;
$('onb-next').addEventListener('click', function () {
  var nowMs = Date.now();
  if (nowMs - onbLastTap < 400) return; /* double-tap must not skip a slide */
  onbLastTap = nowMs;
  if (slideIndex === SLIDE_COUNT - 1) finishOnboarding();
  else goSlide(slideIndex + 1);
});
$('onb-skip').addEventListener('click', finishOnboarding);
$('onb-back').addEventListener('click', function () { goSlide(slideIndex - 1); });
document.querySelectorAll('#onb-dots .dot').forEach(function (dot) {
  dot.addEventListener('click', function () { goSlide(parseInt(dot.getAttribute('data-slide'), 10) || 0); });
});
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
function transliterateDigits(str) {
  var starts = [0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66];
  return String(str || '').replace(/[^\x00-\x7F]/g, function (c) {
    var code = c.charCodeAt(0);
    for (var i = 0; i < starts.length; i++) {
      if (code >= starts[i] && code <= starts[i] + 9) return String(code - starts[i]);
    }
    return c;
  });
}
function parsePhone(raw) {
  /* Returns {phone} or {error:'long'|'chars'|'invalid'} — never truncates. */
  var cleaned = transliterateDigits(raw).trim().replace(/[\s\-()]/g, '');
  if (!cleaned) return { error: 'invalid' };
  if (/[^+\d]/.test(cleaned) || cleaned.indexOf('+', 1) !== -1) return { error: 'chars' };
  var digits = cleaned.replace(/\D/g, '');
  if (cleaned.charAt(0) === '+') {
    if (digits.indexOf('91') !== 0) return { error: 'invalid' };
    digits = digits.slice(2);
  } else if (digits.length === 12 && digits.indexOf('91') === 0) digits = digits.slice(2);
  else if (digits.length === 11 && digits.charAt(0) === '0') digits = digits.slice(1);
  if (digits.length > 10) return { error: 'long' };
  if (!/^[6-9]\d{9}$/.test(digits)) return { error: 'invalid' };
  return { phone: digits };
}
function isValidPhone(digits) { return /^[6-9]\d{9}$/.test(digits); }
$('phone-input').addEventListener('input', function () {
  var fixed = transliterateDigits(this.value);
  if (fixed !== this.value) this.value = fixed;
  $('phone-error').hidden = true;
  this.removeAttribute('aria-invalid');
});
$('login-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var parsed = parsePhone($('phone-input').value);
  if (!parsed.phone) {
    $('phone-error').textContent = t(parsed.error === 'long' ? 'invalidPhoneLong'
      : parsed.error === 'chars' ? 'invalidPhoneChars' : 'invalidPhone');
    $('phone-error').hidden = false;
    $('phone-input').setAttribute('aria-invalid', 'true');
    $('phone-input').focus();
    return;
  }
  pendingPhone = parsed.phone;
  otpEnteredAt = Date.now();
  try { sessionStorage.setItem('astromitra.pendingPhone', pendingPhone); } catch (e) {}
  $('send-otp').disabled = true;
  setTimeout(function () { $('send-otp').disabled = false; }, 600);
  clearOtp();
  resetOtpLimits();
  updateOtpSub();
  startResendTimer();
  show('otp', { push: true });
});
$('guest-btn').addEventListener('click', function () {
  store(SESSION_KEY, JSON.stringify({ type: 'guest', ts: Date.now() }));
  goHome();
});

/* ---------- OTP (demo OTP 123456 shown on screen; no SMS is sent) ---------- */
var DEMO_OTP = '123456';
var otpAttempts = 0;
var otpEnteredAt = 0;
var otpResends = 0;
var otpLockedUntil = 0;
function resetOtpLimits() { otpAttempts = 0; otpResends = 0; otpLockedUntil = 0; }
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
    var digits = transliterateDigits(box.value).replace(/\D/g, '');
    if (digits.length > 1) {
      digits.slice(0, 6 - i).split('').forEach(function (d, j) { if (otpBoxes[i + j]) otpBoxes[i + j].value = d; });
      otpBoxes[Math.min(5, i + digits.length - 1)].focus();
    } else {
      box.value = digits;
      if (digits && i < 5) otpBoxes[i + 1].focus();
    }
    $('otp-error').hidden = true;
    /* QA-10: completing the 6th digit does NOT move focus to Verify */
  });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'Backspace' && !box.value && i > 0) otpBoxes[i - 1].focus();
  });
  box.addEventListener('paste', function (e) {
    e.preventDefault();
    var text = transliterateDigits((e.clipboardData || window.clipboardData).getData('text'))
      .replace(/\D/g, '').slice(0, 6 - i);
    text.split('').forEach(function (d, j) { otpBoxes[i + j].value = d; });
    if (text.length) otpBoxes[Math.min(5, i + text.length - 1)].focus();
  });
});
$('otp-form').addEventListener('submit', function (e) {
  e.preventDefault();
  if (Date.now() - otpEnteredAt < 700) return; /* stray double-tap from Send OTP */
  var lockLeft = Math.ceil((otpLockedUntil - Date.now()) / 1000);
  if (lockLeft > 0) {
    $('otp-error').textContent = t('otpLocked').replace('{s}', lockLeft);
    $('otp-error').hidden = false;
    return;
  }
  if (otpValue() !== DEMO_OTP) {
    otpAttempts += 1;
    if (otpAttempts >= 5) {
      otpLockedUntil = Date.now() + 30000;
      otpAttempts = 0;
      $('otp-error').textContent = t('otpLocked').replace('{s}', 30);
    } else {
      $('otp-error').textContent = t('otpAttemptsLeft').replace('{n}', 5 - otpAttempts);
    }
    $('otp-error').hidden = false;
    return;
  }
  $('verify-otp').disabled = true;
  setTimeout(function () {
    $('verify-otp').disabled = false;
    try { sessionStorage.removeItem('astromitra.pendingPhone'); } catch (e) {}
    store(SESSION_KEY, JSON.stringify({ type: 'phone', phone: '+91' + pendingPhone, ts: Date.now() }));
    goHome();
  }, 500);
});
$('demo-otp-banner').addEventListener('click', function () {
  DEMO_OTP.split('').forEach(function (d, j) { otpBoxes[j].value = d; });
  $('otp-error').hidden = true;
  $('verify-otp').focus();
});
$('change-number').addEventListener('click', function () {
  stopResendTimer();
  try { sessionStorage.removeItem('astromitra.pendingPhone'); } catch (e) {}
  pendingPhone = '';
  if (!navConsume('screen')) show('login');
  else show('login');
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
  if (otpResends >= 3) {
    $('otp-error').textContent = t('otpResendLimit');
    $('otp-error').hidden = false;
    $('resend-btn').disabled = true;
    return;
  }
  otpResends += 1;
  toast(t('resendToast'));
  clearOtp();
  updateOtpSub(); // still demo: nothing is actually sent
  startResendTimer();
  otpBoxes[0].focus();
});

/* ---------- home app data (mirrors the original app catalog) ---------- */
var LANG_NATIVE = { en: 'English', hi: 'हिन्दी', ml: 'മലയാളം', ta: 'தமிழ்', te: 'తెలుగు',
  kn: 'ಕನ್ನಡ', bn: 'বাংলা', mr: 'मराठी', gu: 'ગુજરાતી', pa: 'ਪੰਜਾਬੀ' };
var TOPICS = ['Career', 'Business', 'Love', 'Marriage', 'Finance', 'Health', 'Education', 'Property'];
var ASTROLOGERS = [
  { name: 'Vaishnav Panicker', initials: 'VP', color: '#7a5a12', expertise: ['Vedic', 'KP Astrology'], topics: ['Career', 'Marriage', 'Finance'], langs: ['ml', 'hi', 'en'], exp: 18, rating: 4.98, orders: 78420, price: 32, online: true, wait: 0, city: 'Palakkad, Kerala' },
  { name: 'Dr. Meera Nair', initials: 'MN', color: '#831843', expertise: ['Vedic', 'Nadi'], topics: ['Love', 'Marriage', 'Health'], langs: ['ml', 'en', 'ta'], exp: 15, rating: 4.95, orders: 61430, price: 41, online: true, wait: 2, city: 'Kochi' },
  { name: 'Tarot Ananya', initials: 'TA', color: '#4a2c6d', expertise: ['Tarot', 'Psychic'], topics: ['Love', 'Career'], langs: ['en', 'hi', 'bn'], exp: 9, rating: 4.88, orders: 38920, price: 27, online: true, wait: 0, city: 'Kolkata' },
  { name: 'Pandit Suresh Joshi', initials: 'SJ', color: '#7c2d12', expertise: ['Vedic', 'Lal Kitab'], topics: ['Finance', 'Career', 'Property'], langs: ['mr', 'hi', 'en'], exp: 22, rating: 4.92, orders: 52140, price: 45, online: true, wait: 4, city: 'Pune' },
  { name: 'Jyotishi Karthik Iyer', initials: 'KI', color: '#155e75', expertise: ['Vedic', 'Prashna'], topics: ['Marriage', 'Career', 'Education'], langs: ['ta', 'en', 'te'], exp: 14, rating: 4.90, orders: 29870, price: 36, online: true, wait: 1, city: 'Chennai' },
  { name: 'Astro Priya Sharma', initials: 'PS', color: '#831843', expertise: ['Vedic', 'Numerology'], topics: ['Love', 'Marriage', 'Health'], langs: ['hi', 'pa', 'en'], exp: 11, rating: 4.86, orders: 41260, price: 24, online: true, wait: 0, city: 'Delhi' },
  { name: 'Guru Venkatesh Rao', initials: 'VR', color: '#14532d', expertise: ['Vedic', 'Vastu'], topics: ['Property', 'Finance', 'Career'], langs: ['te', 'kn', 'en'], exp: 20, rating: 4.93, orders: 33780, price: 48, online: false, wait: 18, city: 'Hyderabad' },
  { name: 'Smt. Lakshmi Devi', initials: 'LD', color: '#854d0e', expertise: ['Vedic', 'Palmistry'], topics: ['Health', 'Marriage', 'Finance'], langs: ['kn', 'ta', 'en'], exp: 25, rating: 4.97, orders: 72050, price: 52, online: true, wait: 6, city: 'Mysuru' },
  { name: 'Numerologist Arjun Mehta', initials: 'AM', color: '#3730a3', expertise: ['Numerology', 'Western'], topics: ['Career', 'Finance', 'Love'], langs: ['gu', 'hi', 'en'], exp: 10, rating: 4.84, orders: 21430, price: 29, online: true, wait: 0, city: 'Ahmedabad' },
  { name: 'Acharya Debabrata Sen', initials: 'DS', color: '#14532d', expertise: ['Vedic', 'KP Astrology'], topics: ['Education', 'Career', 'Health'], langs: ['bn', 'en', 'hi'], exp: 16, rating: 4.91, orders: 27640, price: 34, online: true, wait: 3, city: 'Siliguri' },
  { name: 'Tarot Simran Kaur', initials: 'SK', color: '#831843', expertise: ['Tarot', 'Psychic'], topics: ['Love', 'Marriage'], langs: ['pa', 'hi', 'en'], exp: 8, rating: 4.89, orders: 19870, price: 22, online: true, wait: 0, city: 'Ludhiana' },
  { name: 'Pandit Narayan Bhatt', initials: 'NB', color: '#854d0e', expertise: ['Vedic', 'Nadi'], topics: ['Career', 'Finance', 'Property'], langs: ['kn', 'ml', 'en'], exp: 19, rating: 4.90, orders: 31020, price: 39, online: false, wait: 25, city: 'Udupi' },
  { name: 'Astro Kavitha Reddy', initials: 'KR', color: '#831843', expertise: ['Vedic', 'Western'], topics: ['Love', 'Career', 'Health'], langs: ['te', 'en', 'hi'], exp: 12, rating: 4.87, orders: 25410, price: 31, online: true, wait: 1, city: 'Vijayawada' },
  { name: 'Acharya Vikram Singh', initials: 'VS', color: '#3730a3', expertise: ['Vedic', 'Lal Kitab'], topics: ['Finance', 'Career'], langs: ['hi', 'en'], exp: 13, rating: 4.85, orders: 44190, price: 26, online: true, wait: 0, city: 'Jaipur' },
  { name: 'Jyotishacharya Sunita Patil', initials: 'SP', color: '#7c2d12', expertise: ['Vedic', 'Vastu'], topics: ['Marriage', 'Property', 'Health'], langs: ['mr', 'hi', 'en'], exp: 17, rating: 4.94, orders: 36540, price: 38, online: true, wait: 5, city: 'Nashik' },
  { name: 'Dr. Rajan Pillai', initials: 'RP', color: '#155e75', expertise: ['Nadi', 'Vedic'], topics: ['Health', 'Career', 'Education'], langs: ['ml', 'ta', 'en'], exp: 21, rating: 4.96, orders: 29810, price: 55, online: true, wait: 8, city: 'Thiruvananthapuram' },
  { name: 'Astro Hetal Shah', initials: 'HS', color: '#4a2c6d', expertise: ['Numerology', 'Tarot'], topics: ['Love', 'Finance'], langs: ['gu', 'en', 'hi'], exp: 7, rating: 4.82, orders: 15230, price: 21, online: true, wait: 0, city: 'Surat' },
  { name: 'Pandit Harpreet Gill', initials: 'HG', color: '#14532d', expertise: ['Vedic', 'Palmistry'], topics: ['Career', 'Property', 'Marriage'], langs: ['pa', 'hi', 'en'], exp: 15, rating: 4.90, orders: 22960, price: 33, online: false, wait: 30, city: 'Amritsar' }
];
var PLANS = [
  { id: 'jyoti', name: 'Mitra Jyoti', price: 299, minutes: 30, icon: 'sparkle', dark: false,
    features: ['featHoroscope', 'featKundli', 'featQueueStd', 'featProfiles1'] },
  { id: 'nakshatra', name: 'Mitra Nakshatra', price: 699, minutes: 120, icon: 'moon', dark: true, popular: true,
    features: ['featEverythingJyoti', 'featQueuePri', 'featMonthly', 'featPanchangAlerts', 'featProfiles3', 'featStore10'] },
  { id: 'rajayoga', name: 'Mitra Rajayoga', price: 1299, minutes: 300, icon: 'crown', dark: false,
    features: ['featEverythingNakshatra', 'priorityVaishnav', 'featDedicated', 'featProfilesUnlimited', 'featStore20', 'featRemedies'] }
];
var TEASERS = {
  en: [
    'A steady day to finish one pending task before starting anything new. Keep conversations simple and kind.',
    'Money matters favour patience today — review before you commit, and avoid lending on impulse.',
    'Family time brings clarity. A short walk or quiet prayer can settle a restless mind.',
    'Work rewards preparation: list your top three priorities and protect time for the first one.',
    'A good day for learning something small and useful. Listen more than you speak in group settings.',
    'Health routines matter more than intensity today — regular meals, water and sleep go a long way.',
    'An old contact may resurface with useful news. Verify details before acting on them.'
  ],
  hi: [
    'आज एक अधूरा काम पूरा करने का स्थिर दिन है, नया शुरू करने से पहले। बातचीत सरल और स्नेहपूर्ण रखें।',
    'आज धन के मामलों में धैर्य लाभदायक है — प्रतिबद्ध होने से पहले समीक्षा करें, और आवेश में उधार न दें।',
    'परिवार के साथ समय स्पष्टता लाता है। छोटी सैर या शांत प्रार्थना बेचैन मन को शांत कर सकती है।',
    'काम में तैयारी का फल मिलता है: अपनी तीन प्रमुख प्राथमिकताएँ लिखें और पहली के लिए समय सुरक्षित रखें।',
    'कुछ छोटा और उपयोगी सीखने का अच्छा दिन है। समूह में बोलने से अधिक सुनें।',
    'आज स्वास्थ्य में तीव्रता से अधिक नियमितता महत्वपूर्ण है — नियमित भोजन, पानी और नींद बहुत काम आते हैं।',
    'कोई पुराना संपर्क उपयोगी समाचार के साथ फिर आ सकता है। कार्य करने से पहले विवरण सत्यापित करें।'
  ],
  ml: [
    'പുതിയതൊന്നും തുടങ്ങുന്നതിന് മുമ്പ് ഒരു ബാക്കിയുള്ള ജോലി പൂർത്തിയാക്കാൻ അനുയോജ്യമായ സ്ഥിരതയുള്ള ദിവസം. സംഭാഷണങ്ങൾ ലളിതവും സ്നേഹപൂർണ്ണവുമാക്കുക.',
    'ഇന്ന് പണകാര്യങ്ങളിൽ ക്ഷമ അനുകൂലമാണ് — പ്രതിജ്ഞാബദ്ധമാകുന്നതിന് മുമ്പ് പരിശോധിക്കുക, ആവേശത്തിൽ കടം കൊടുക്കരുത്.',
    'കുടുംബത്തോടൊപ്പമുള്ള സമയം വ്യക്തത നൽകുന്നു. ചെറിയ നടത്തമോ ശാന്തമായ പ്രാർത്ഥനയോ അസ്വസ്ഥമായ മനസ്സിനെ ശാന്തമാക്കും.',
    'ജോലിയിൽ തയ്യാറെടുപ്പിന് ഫലം ലഭിക്കും: നിങ്ങളുടെ മൂന്ന് പ്രധാന മുൻഗണനകൾ എഴുതുക, ആദ്യത്തേതിന് സമയം സംരക്ഷിക്കുക.',
    'ചെറുതും ഉപയോഗപ്രദവുമായ എന്തെങ്കിലും പഠിക്കാൻ നല്ല ദിവസം. കൂട്ടത്തിൽ സംസാരിക്കുന്നതിനേക്കാൾ കേൾക്കുക.',
    'ഇന്ന് ആരോഗ്യത്തിൽ തീവ്രതയേക്കാൾ ക്രമം പ്രധാനമാണ് — ക്രമമായ ഭക്ഷണം, വെള്ളം, ഉറക്കം എന്നിവ ഏറെ സഹായിക്കും.',
    'ഒരു പഴയ ബന്ധം ഉപയോഗപ്രദമായ വാർത്തയുമായി വീണ്ടും വരാം. പ്രവർത്തിക്കുന്നതിന് മുമ്പ് വിവരങ്ങൾ സ്ഥിരീകരിക്കുക.'
  ]
};

var astroFilter = 'all';
var topicFilter = 'all';
var astroQuery = '';
var favOnly = false;
function favourites() {
  try {
    var v = JSON.parse(read(FAV_KEY) || '[]');
    return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : [];
  } catch (e) { return []; }
}
function fmtOrders(n) {
  return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
}
function dayOfYear(d) {
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}
function locale() { return lang === 'hi' ? 'hi-IN' : lang === 'ml' ? 'ml-IN' : 'en-IN'; }

var currentRashi = (function () {
  var v = parseInt(read(RASHI_KEY), 10);
  if (!isFinite(v) || v < 0 || v > 11) { /* QA-19 corrupt-rashi guard */
    if (read(RASHI_KEY) !== null) store(RASHI_KEY, '0');
    return 0;
  }
  return v;
})();
function renderHoroscope() {
  var now = new Date();
  var dateStr = now.toLocaleDateString(locale(),
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('horoscope-date').textContent = dateStr;
  $('panchang-date').textContent = dateStr;
  var idx = currentRashi;
  $('sign-grid').innerHTML = SIGNS.map(function (sg, i) {
    return '<button type="button" class="sign-btn' + (i === idx ? ' active' : '') +
      '" data-sign="' + i + '" aria-label="' + esc(t('dailyHoroscope') + ' ' + sg.vedic) +
      '" aria-pressed="' + (i === idx) + '"><span class="sign-sym" aria-hidden="true">' +
      sg.symbol + '︎</span><span class="sign-name">' + sg.vedic + '</span></button>';
  }).join('');
  var list = TEASERS[lang] || TEASERS.en;
  var tIdx = (dayOfYear(now) + idx) % list.length;
  var textEl = $('horoscope-text');
  textEl.textContent = SIGNS[idx].vedic + ' (' + SIGNS[idx].en + ') — ' + list[tIdx];
  textEl.classList.remove('horoscope-reveal');
  void textEl.offsetWidth;
  textEl.classList.add('horoscope-reveal');
}

function avatarHtml(a, cls) {
  return '<span class="avatar-wrap"><span class="avatar ' + cls +
    '" style="background:' + a.color + '" aria-hidden="true">' +
    esc(a.initials) + '</span><span class="online-dot' + (a.online ? '' : ' off') +
    '" aria-hidden="true"></span></span>';
}
function astroCard(a) {
  var fav = favourites().indexOf(a.name) !== -1;
  return '<article class="card"><div class="astro-main">' + avatarHtml(a, 'avatar-md') +
    '<div class="astro-meta"><div class="astro-name-row">' +
    '<span class="astro-name">' + esc(a.name) + icon('verified', 'ic-sm accent') + '</span>' +
    '<button type="button" class="icon-btn fav-btn" data-fav="' + esc(a.name) +
    '" aria-label="' + esc(t('favLabel').replace('{name}', a.name)) + '" aria-pressed="' + fav + '">' + icon('heart') + '</button></div>' +
    '<p class="t-caption muted">' + esc(a.expertise.join(', ')) + ' · ' + esc(a.city) + '</p>' +
    (a.name === 'Vaishnav Panicker'
      ? '<span class="featured-tag">' + esc(t('featured')) + '</span>' : '') +
    '<p class="t-caption muted">' + a.langs.map(function (l) { return LANG_NATIVE[l]; }).join(', ') + '</p>' +
    '<p class="astro-stats"><span class="rating">' + icon('star', 'ic-sm') + a.rating.toFixed(2) + '</span>' +
    '<span>' + a.exp + ' ' + esc(t('yearsExp')) + '</span>' +
    '<span>' + fmtOrders(a.orders) + ' ' + esc(t('orders')) + '</span>' +
    (a.online
      ? '<span class="online-text">' + esc(t('online')) + '</span>'
      : '<span>' + esc(t('wait')) + ' ~' + a.wait + ' ' + esc(t('minutes')) + '</span>') +
    '</p></div></div>' +
    '<div class="astro-price"><b>' + esc(t('inPlansFrom')) + ' ₹299' + esc(t('perMonth')) + '</b>' +
    '<span>' + esc(t('includedNoMeter')) + '</span></div>' +
    '<div class="btn-row">' +
    '<button type="button" class="btn btn-primary" data-chat="' + esc(a.name) + '"' +
    (a.online ? '' : ' disabled') + '>' + icon('chat') + esc(t('chat')) + '</button>' +
    '<button type="button" class="btn btn-secondary" data-call="' + esc(a.name) + '"' +
    (a.online ? '' : ' disabled') + '>' + icon('phone') + esc(t('call')) + '</button>' +
    '</div></article>';
}
function topicChipsHtml() {
  return ['all'].concat(TOPICS).map(function (tp) {
    return '<button type="button" class="chip' + (topicFilter === tp ? ' active' : '') +
      '" data-topic="' + tp + '" aria-pressed="' + (topicFilter === tp) + '">' +
      esc(tp === 'all' ? t('all') : t('topic' + tp)) + '</button>';
  }).join('');
}
function renderAstrologers() {
  $('topic-chips').innerHTML = topicChipsHtml();
  var codes = ['all', 'en', 'hi', 'ml', 'ta', 'te', 'kn', 'bn', 'mr', 'gu', 'pa'];
  $('lang-chips').innerHTML = codes.map(function (code) {
    return '<button type="button" class="chip' + (astroFilter === code ? ' active' : '') +
      '" data-filter="' + code + '" aria-pressed="' + (astroFilter === code) + '">' +
      (code === 'all' ? icon('globe') + esc(t('all')) : esc(LANG_NATIVE[code])) + '</button>';
  }).join('');
  var favBtn = $('fav-filter');
  if (favBtn) {
    favBtn.classList.toggle('active', favOnly);
    favBtn.setAttribute('aria-pressed', favOnly);
  }
  var q = astroQuery.trim().toLowerCase();
  var favs = favourites();
  var list = ASTROLOGERS.filter(function (a) {
    if (favOnly && favs.indexOf(a.name) === -1) return false;
    if (astroFilter !== 'all' && a.langs.indexOf(astroFilter) === -1) return false;
    if (topicFilter === 'Business') {
      if (a.topics.indexOf('Finance') === -1 && a.topics.indexOf('Career') === -1) return false;
    } else if (topicFilter !== 'all' && a.topics.indexOf(topicFilter) === -1) return false;
    if (q) {
      var topicWords = ((a.topics.indexOf('Finance') !== -1 || a.topics.indexOf('Career') !== -1)
        ? 'business ' + I18N.hi.topicBusiness + ' ' + I18N.ml.topicBusiness + ' ' : '') +
        a.topics.map(function (tp) {
        return tp + ' ' + I18N.en['topic' + tp] + ' ' + I18N.hi['topic' + tp] + ' ' + I18N.ml['topic' + tp];
      }).join(' ');
      var hay = (a.name + ' ' + a.city + ' ' + a.expertise.join(' ') + ' ' + topicWords + ' ' +
        a.langs.map(function (l) { return LANG_NATIVE[l] + ' ' + l; }).join(' ')).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
  $('astro-list').innerHTML = list.length
    ? list.map(astroCard).join('')
    : '<div class="empty-state">' + icon(favOnly ? 'heart' : 'search') +
      '<p class="t-body">' + esc(favOnly && !favs.length ? t('noFavourites') : t('noResults')) + '</p>' +
      '<button type="button" class="btn btn-secondary" id="clear-filters">' +
      esc(t('clearFilters')) + '</button></div>';
  var clearBtn = $('clear-filters');
  if (clearBtn) clearBtn.addEventListener('click', function () {
    astroFilter = 'all'; topicFilter = 'all'; astroQuery = ''; favOnly = false;
    $('astro-search').value = '';
    renderAstrologers();
    $('astro-search').focus();
  });
  var live = ASTROLOGERS.filter(function (a) { return a.online; }).slice(0, 6);
  $('live-row').innerHTML = live.map(function (a) {
    return '<button type="button" class="list-item" data-chat="' + esc(a.name) +
      '" aria-label="' + esc(t('chat')) + ' — ' + esc(a.name) + '">' +
      avatarHtml(a, 'avatar-md') +
      '<span class="list-item-text"><span class="astro-name">' + esc(a.name) + '</span>' +
      '<span class="t-caption muted">' + esc(a.expertise.join(', ')) + ' · ' +
      a.langs.map(function (l) { return LANG_NATIVE[l]; }).join(', ') + '</span>' +
      '<span class="astro-stats"><span class="rating">' + icon('star', 'ic-sm') +
      a.rating.toFixed(2) + '</span><span class="online-text">' + esc(t('liveNow')) +
      '</span></span></span>' + icon('chevron', 'muted') + '</button>';
  }).join('');
}
var searchTimer = null;
$('astro-search').addEventListener('input', function () {
  astroQuery = this.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(renderAstrologers, 120);
});
$('home-search-btn').addEventListener('click', function () {
  switchView('astrologers', { push: true });
  $('astro-search').focus();
});
$('fav-filter').addEventListener('click', function () {
  favOnly = !favOnly;
  renderAstrologers();
  var btn = $('fav-filter');
  if (btn) btn.focus();
});

function planCard(p) {
  var active = getPlan() && getPlan().name === p.name;
  return '<article class="card plan-card' + (p.popular ? ' popular lux-frame' : '') + '">' +
    (active ? '<span class="featured-tag active-tag">' + esc(t('activePlan')) + '</span>'
      : p.popular ? '<span class="featured-tag">' + esc(t('popular')) + '</span>' : '') +
    '<div class="plan-top"><span class="plan-ic">' + icon(p.icon) + '</span>' +
    '<h3 class="t-heading">' + esc(p.name) + '</h3></div>' +
    '<p class="plan-price"><span class="amount">₹' + p.price.toLocaleString('en-IN') +
    '</span><span class="muted">' + esc(t('perMonth')) + '</span></p>' +
    '<p class="t-caption muted">' + p.minutes + ' ' + esc(t('includedMinutes')) +
    ' · ' + esc(t('inclGst')) + '</p>' +
    '<ul class="plan-features">' + p.features.map(function (f) {
      return '<li>' + icon('check') + '<span>' + esc(t(f)) + '</span></li>';
    }).join('') + '</ul>' +
    '<button type="button" class="btn ' + (p.popular ? 'btn-primary' : 'btn-secondary') +
    ' btn-block" data-plan="' + esc(p.name) + '|' + p.price + '|' + p.minutes + '"' +
    (active ? ' disabled' : '') + '>' +
    esc(active ? t('activePlan') : t('subscribe')) + '</button></article>';
}
function renderPlans() {
  $('plans-stack').innerHTML = PLANS.map(planCard).join('');
}
function getPlan() {
  try {
    var plan = JSON.parse(read(PLAN_KEY) || 'null');
    if (!plan || typeof plan.name !== 'string' || !plan.name) return null;
    return plan;
  } catch (e) { return null; }
}
function maskedPhone(phone) {
  var digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 4 ? '+91 ••••••' + digits.slice(-4) : phone;
}
function renderProfile() {
  var session = getSession();
  var isPhone = session && session.type === 'phone';
  $('profile-session').textContent = isPhone
    ? t('phoneSession').replace('{phone}', maskedPhone(session.phone))
    : t('guestSession');
  $('profile-name').textContent = isPhone ? maskedPhone(session.phone) : t('greetGuest');
  var plan = getPlan();
  $('profile-plan').textContent = plan
    ? t('planActive').replace('{plan}', plan.name).replace('{min}', plan.minutes)
    : t('noPlan');
}
function renderHome() {
  if (!$('greeting')) return;
  var session = getSession();
  $('greeting').textContent = session && session.type === 'phone'
    ? t('greetPhone') : t('greetGuest');
  var plan = getPlan();
  $('greeting-sub').textContent = plan
    ? plan.name + ' · ' + plan.minutes + ' ' + t('includedMinutes') + ' · ' + t('plans')
    : (session && session.type === 'phone'
      ? maskedPhone(session.phone) + ' · ' + t('greetSub') : t('greetSub'));
  $('free-pill').hidden = !!plan;
  if ($('plans-badge')) $('plans-badge').hidden = !plan;
  renderHoroscope();
  renderAstrologers();
  renderPlans();
  renderProfile();
}
function goHome() {
  navStack = [];
  renderHome();
  show('home');
  switchView('home');
}
var VIEW_TITLES = { home: 'navHome', astrologers: 'astrologers', plans: 'plans', profile: 'profile' };
var currentView = 'home';
function switchView(view, opts) {
  if (opts && opts.push && currentView !== view && currentScreen === 'home') {
    navPush({ kind: 'view', view: currentView });
  }
  currentView = view;
  ['home', 'astrologers', 'plans', 'profile'].forEach(function (v) {
    $('view-' + v).hidden = v !== view;
  });
  document.querySelectorAll('.tab-bar button').forEach(function (btn) {
    var active = btn.getAttribute('data-view') === view;
    btn.classList.toggle('active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  $('top-bar-title').textContent = view === 'home' ? 'AstroMitra' : t(VIEW_TITLES[view]);
  var el = $('view-' + view);
  el.classList.remove('view-enter');
  void el.offsetWidth;
  el.classList.add('view-enter');
  $('app-scroll').scrollTop = 0;
}
document.querySelectorAll('.tab-bar button').forEach(function (btn) {
  btn.addEventListener('click', function () { switchView(btn.getAttribute('data-view'), { push: true }); });
});
$('profile-plan-row').addEventListener('click', function () { switchView('plans', { push: true }); });
$('profile-version-row').addEventListener('click', function () {
  toast(t('checkingUpdate'));
  checkForUpdate(true);
});

/* ----- demo sheet (checkout / tools / call / privacy) ----- */
var sheetReturnFocus = null;
function openSheet(title, bodyHtml, eyebrow) {
  if ($('sheet-overlay').hidden) {
    sheetReturnFocus = document.activeElement;
    navPush({ kind: 'sheet' });
  }
  $('sheet-title').textContent = title;
  $('sheet-eyebrow').textContent = eyebrow || 'AstroMitra';
  $('sheet-body').innerHTML = bodyHtml;
  $('sheet-overlay').hidden = false;
  setTimeout(function () { $('sheet-close').focus(); }, 60);
}
function closeSheetUI() {
  if ($('sheet-overlay').hidden) return;
  $('sheet-overlay').hidden = true;
  restoreFocus(sheetReturnFocus);
  sheetReturnFocus = null;
}
function closeSheet() {
  if ($('sheet-overlay').hidden) return;
  navConsume('sheet');
  closeSheetUI();
}
$('sheet-close').addEventListener('click', closeSheet);
$('sheet-overlay').addEventListener('click', function (e) {
  if (e.target === this) closeSheet();
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  if (!$('sheet-overlay').hidden) closeSheet();
  else if (!$('chat-overlay').hidden) closeChat();
  else if (!$('update-overlay').hidden) dismissUpdate();
});
(function sheetSwipe() {
  var startY = null;
  var panel = $('sheet-panel');
  panel.addEventListener('touchstart', function (e) {
    if (panel.scrollTop <= 0) startY = e.changedTouches[0].clientY;
  }, { passive: true });
  panel.addEventListener('touchend', function (e) {
    if (startY === null) return;
    var dy = e.changedTouches[0].clientY - startY;
    startY = null;
    if (dy > 80) closeSheet();
  }, { passive: true });
})();

function validDateValue(v, pastOnly) {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  var d = new Date(v + 'T00:00:00');
  if (isNaN(d.getTime())) return false;
  var y = d.getFullYear();
  if (y < 1900 || y > 2100) return false;
  if (pastOnly && d.getTime() > Date.now()) return false;
  return true;
}
function openTool(tool) {
  var titles = { kundli: t('freeKundli'), panchang: t('panchang'),
    matching: t('kundliMatching'), horoscope: t('dailyHoroscope'),
    tarot: t('tarot'), numerology: t('numerology') };
  var fields = '';
  if (tool === 'kundli') {
    fields = '<label class="field-label" for="tool-dob">' + esc(t('toolDob')) + '</label><input class="input" type="date" id="tool-dob" required>' +
      '<label class="field-label" for="tool-tob">' + esc(t('toolTob')) + '</label><input class="input" type="time" id="tool-tob">' +
      '<label class="field-label" for="tool-place">' + esc(t('toolPlace')) + '</label><input class="input" type="text" id="tool-place" maxlength="80" placeholder="' + esc(t('toolPlacePh')) + '" autocomplete="address-level2" required>';
  } else if (tool === 'panchang') {
    fields = '<label class="field-label" for="tool-dob">' + esc(t('toolDate')) + '</label><input class="input" type="date" id="tool-dob" required>' +
      '<label class="field-label" for="tool-place">' + esc(t('toolPlace')) + '</label><input class="input" type="text" id="tool-place" maxlength="80" placeholder="' + esc(t('toolPlacePh')) + '" autocomplete="address-level2">';
  } else if (tool === 'horoscope') {
    fields = '<label class="field-label" for="tool-dob">' + esc(t('toolDate')) + '</label><input class="input" type="date" id="tool-dob" required>' +
      '<label class="field-label" for="tool-sign">' + esc(t('toolSign')) + '</label><select class="input" id="tool-sign">' +
      SIGNS.map(function (sg, i) {
        return '<option value="' + i + '"' + (i === currentRashi ? ' selected' : '') + '>' +
          esc(sg.vedic + ' (' + sg.en + ')') + '</option>';
      }).join('') + '</select>';
  } else if (tool === 'matching') {
    fields = '<label class="field-label" for="tool-dob">' + esc(t('toolPartner1')) + '</label><input class="input" type="date" id="tool-dob" required>' +
      '<label class="field-label" for="tool-dob2">' + esc(t('toolPartner2')) + '</label><input class="input" type="date" id="tool-dob2" required>';
  } else if (tool === 'numerology') {
    fields = '<label class="field-label" for="tool-name">' + esc(t('toolName')) + '</label>' +
      '<input class="input" type="text" id="tool-name" maxlength="60" placeholder="' + esc(t('toolNamePh')) + '" autocomplete="name" required>' +
      '<label class="field-label" for="tool-dob">' + esc(t('toolDob')) + '</label><input class="input" type="date" id="tool-dob" required>';
  } else if (tool === 'tarot') {
    fields = '<label class="field-label" for="tool-question">' + esc(t('toolQuestion')) + '</label>' +
      '<input class="input" type="text" id="tool-question" maxlength="120" placeholder="' + esc(t('toolQuestionPh')) + '">';
  }
  openSheet(titles[tool] || tool,
    '<p>' + esc(t('engineNote')) + '</p>' + fields +
    '<p class="error" id="tool-error" role="alert" hidden></p>' +
    '<button class="btn btn-primary btn-block" type="button" id="tool-go">' + esc(t('toolContinue')) + '</button>' +
    '<p class="t-caption muted" id="tool-out"></p>', t('services'));
  $('tool-go').addEventListener('click', function () {
    var err = '';
    var badField = null;
    function check(id, ok, msg) {
      var el = $(id);
      if (!el) return;
      if (!ok && !err) { err = msg; badField = el; }
      el.setAttribute('aria-invalid', ok ? 'false' : 'true');
    }
    if (tool === 'kundli' || tool === 'numerology') {
      check('tool-dob', validDateValue($('tool-dob').value, true), t('toolErrDob'));
    }
    if (tool === 'kundli') {
      var place = $('tool-place').value.trim();
      check('tool-place', place.length >= 2 && place.length <= 80, t('toolErrPlace'));
    }
    if (tool === 'matching') {
      check('tool-dob', validDateValue($('tool-dob').value, true), t('toolErrDob'));
      check('tool-dob2', validDateValue($('tool-dob2').value, true), t('toolErrDob'));
    }
    if (tool === 'panchang' || tool === 'horoscope') {
      check('tool-dob', validDateValue($('tool-dob').value, false), t('toolErrDate'));
    }
    if (tool === 'numerology') {
      var nm = $('tool-name').value.trim();
      check('tool-name', nm.length >= 2 && nm.length <= 60, t('toolErrName'));
    }
    if (err) {
      $('tool-error').textContent = err;
      $('tool-error').hidden = false;
      $('tool-out').textContent = '';
      if (badField) badField.focus();
      return;
    }
    $('tool-error').hidden = true;
    var d = $('tool-dob') && $('tool-dob').value;
    var extra = '';
    if ((tool === 'panchang' || tool === 'horoscope') && d) {
      extra = t('toolDateNote').replace('{date}',
        new Date(d + 'T00:00:00').toLocaleDateString(locale(),
          { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    }
    $('tool-out').textContent = t('toolDemoOut') + extra;
  });
}
function openCheckout(planStr) {
  var parts = planStr.split('|');
  var name = parts[0], price = parts[1], minutes = parts[2];
  openSheet(t('checkoutTitle').replace('{plan}', name),
    '<p class="note">' + icon('lock') + '<span>' + esc(t('checkoutNote')) + '</span></p>' +
    '<div class="row-line"><span>' + esc(t('checkoutMonth').replace('{plan}', name)) + '</span><strong>₹' + Number(price).toLocaleString('en-IN') + '</strong></div>' +
    '<div class="row-line"><span>' + esc(t('includedMinutes')) + '</span><strong>' + esc(minutes) + ' ' + esc(t('minutes')) + '</strong></div>' +
    '<div class="row-line"><span>' + esc(t('checkoutHidden')) + '</span><strong>' + esc(t('checkoutHiddenVal')) + '</strong></div>' +
    '<div class="row-line row-line-last"><span>' + esc(t('checkoutTotal')) + '</span><strong>₹0</strong></div>' +
    '<button class="btn btn-primary btn-block" type="button" id="checkout-confirm">' + esc(t('checkoutConfirm')) + '</button>' +
    '<button class="btn btn-ghost btn-block" type="button" id="checkout-cancel">' + esc(t('cancel')) + '</button>',
    t('plans'));
  $('checkout-cancel').addEventListener('click', closeSheet);
  $('checkout-confirm').addEventListener('click', function () {
    this.disabled = true;
    setTimeout(function () {
    store(PLAN_KEY, JSON.stringify({ name: name, minutes: minutes, ts: Date.now() }));
    renderHome();
    toast(t('planActivated').replace('{plan}', name));
    openSheet(t('checkoutActiveTitle').replace('{plan}', name),
      '<p>' + esc(t('checkoutActiveBody').replace('{plan}', name).replace('{min}', minutes)) + '</p>' +
      '<button class="btn btn-primary btn-block" type="button" id="sheet-done">' + esc(t('done')) + '</button>', t('plans'));
    $('sheet-done').addEventListener('click', closeSheet);
    }, 600);
  });
}
function openCall(name) {
  openSheet(t('call') + ' — ' + name,
    '<p class="note">' + icon('lock') + '<span>' + esc(t('callNote')) + '</span></p>' +
    '<p>' + esc(t('callBody')) + '</p>' +
    '<button class="btn btn-primary btn-block" type="button" id="call-to-chat">' + esc(t('callToChat')) + '</button>');
  $('call-to-chat').addEventListener('click', function () {
    var chatOpen = !$('chat-overlay').hidden;
    closeSheet();
    if (!chatOpen) openChat(name);
  });
}
function openPrivacy() {
  openSheet(t('privacyTitle'),
    '<p><strong>' + esc(t('trustPromise')) + '</strong></p>' +
    '<p>' + esc(t('trustPromiseSub')) + '</p>' +
    '<div class="row-line"><span>' + esc(t('anonymousMode')) + '</span><strong>✓</strong></div>' +
    '<div class="row-line"><span>' + esc(t('inclGst')) + '</span><strong>✓</strong></div>' +
    '<p class="t-caption muted">' + esc(t('privacyDemoNote')) + '</p>' +
    '<button class="btn btn-secondary btn-block" type="button" id="privacy-terms">' + esc(t('termsLink')) + '</button>' +
    '<button class="btn btn-secondary btn-block" type="button" id="privacy-policy">' + esc(t('privacyLink')) + '</button>' +
    '<button class="btn btn-secondary btn-block" type="button" id="privacy-delete">' + esc(t('deleteData')) + '</button>' +
    '<button class="btn btn-primary btn-block" type="button" id="sheet-done">' + esc(t('done')) + '</button>', t('privacyTitle'));
  $('sheet-done').addEventListener('click', closeSheet);
  $('privacy-terms').addEventListener('click', function () { openLegal('terms'); });
  $('privacy-policy').addEventListener('click', function () { openLegal('privacy'); });
  $('privacy-delete').addEventListener('click', openDeleteData);
}
/* Terms / Privacy content (QA-03) — honest demo scope, EN/HI/ML */
var LEGAL = {
  terms: {
    en: ['AstroMitra is currently a demo. No real astrologer, voice call, SMS OTP or payment is connected yet, and nothing in this demo is a personal astrological reading.',
      'Demo plans (Mitra Jyoti ₹299, Mitra Nakshatra ₹699, Mitra Rajayoga ₹1,299 per month) show intended pricing including GST. No money is taken in the demo; when payments launch, the full price will always be shown before you pay, with no hidden charges.',
      'Astrology content is for guidance and entertainment. It is not medical, legal, financial or other professional advice, and decisions remain yours.',
      'Do not misuse the demo (for example, trying to access other people\'s data). We may change or withdraw demo features at any time.',
      'When the production service launches, updated Terms will be published here before you subscribe or pay.'],
    hi: ['AstroMitra अभी डेमो है। अभी कोई असली ज्योतिषी, वॉइस कॉल, SMS OTP या भुगतान जुड़ा नहीं है, और इस डेमो में कुछ भी व्यक्तिगत ज्योतिषीय पठन नहीं है।',
      'डेमो प्लान (मित्र ज्योति ₹299, मित्र नक्षत्र ₹699, मित्र राजयोग ₹1,299 प्रति माह) GST सहित प्रस्तावित कीमत दिखाते हैं। डेमो में कोई पैसा नहीं लिया जाता; भुगतान शुरू होने पर पूरी कीमत हमेशा भुगतान से पहले दिखेगी, कोई छिपा शुल्क नहीं।',
      'ज्योतिष सामग्री मार्गदर्शन और मनोरंजन के लिए है। यह चिकित्सा, कानूनी, वित्तीय या अन्य पेशेवर सलाह नहीं है, और निर्णय आपके ही रहते हैं।',
      'डेमो का दुरुपयोग न करें (उदाहरण के लिए, दूसरों के डेटा तक पहुँचने का प्रयास)। हम कभी भी डेमो सुविधाएँ बदल या वापस ले सकते हैं।',
      'जब उत्पादन सेवा शुरू होगी, सदस्यता या भुगतान से पहले अद्यतन शर्तें यहाँ प्रकाशित होंगी।'],
    ml: ['AstroMitra ഇപ്പോൾ ഒരു ഡെമോയാണ്. യഥാർത്ഥ ജ്യോതിഷിയോ വോയ്‌സ് കോളോ SMS OTP-യോ പേയ്‌മെന്റോ ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല, ഈ ഡെമോയിലെ ഒന്നും വ്യക്തിഗത ജ്യോതിഷ വായനയല്ല.',
      'ഡെമോ പ്ലാനുകൾ (മിത്ര ജ്യോതി ₹299, മിത്ര നക്ഷത്രം ₹699, മിത്ര രാജയോഗം ₹1,299 പ്രതിമാസം) GST ഉൾപ്പെടെയുള്ള ഉദ്ദേശിച്ച വില കാണിക്കുന്നു. ഡെമോയിൽ പണം എടുക്കുന്നില്ല; പേയ്‌മെന്റ് ആരംഭിക്കുമ്പോൾ മുഴുവൻ വിലയും അടയ്ക്കുന്നതിന് മുമ്പ് എപ്പോഴും കാണാം, മറഞ്ഞ ചാർജുകളില്ല.',
      'ജ്യോതിഷ ഉള്ളടക്കം മാർഗ്ഗനിർദ്ദേശത്തിനും വിനോദത്തിനുമാണ്. ഇത് വൈദ്യ, നിയമ, സാമ്പത്തിക അല്ലെങ്കിൽ മറ്റ് പ്രൊഫഷണൽ ഉപദേശമല്ല; തീരുമാനങ്ങൾ നിങ്ങളുടേതാണ്.',
      'ഡെമോ ദുരുപയോഗം ചെയ്യരുത് (ഉദാഹരണത്തിന്, മറ്റുള്ളവരുടെ ഡാറ്റ ആക്സസ് ചെയ്യാൻ ശ്രമിക്കുക). ഡെമോ സവിശേഷതകൾ എപ്പോൾ വേണമെങ്കിലും മാറ്റുകയോ പിൻവലിക്കുകയോ ചെയ്യാം.',
      'പ്രൊഡക്ഷൻ സേവനം ആരംഭിക്കുമ്പോൾ, സബ്സ്ക്രൈബ് ചെയ്യുന്നതിനോ പണം അടയ്ക്കുന്നതിനോ മുമ്പ് പുതുക്കിയ നിബന്ധനകൾ ഇവിടെ പ്രസിദ്ധീകരിക്കും.']
  },
  privacy: {
    en: ['No app-scanning: AstroMitra never checks which other apps are on your phone.',
      'In this demo, your session, language, theme, demo plan, favourites, rashi and demo chat history are stored only on this device (browser localStorage). They are not sent to a server by this PWA.',
      'Anonymous chat is a core promise: when real astrologers launch, they will not see your phone number.',
      'Prices are shown before you pay, including GST, with no hidden charges.',
      'Delete my data (Profile, or below) permanently clears everything AstroMitra stored on this device. Logout also clears your demo plan, favourites, rashi and chat history so the next person on this device starts fresh; language and theme stay.',
      'When accounts, payments or real astrologers launch, an updated Privacy Policy will be published here first.'],
    hi: ['कोई ऐप-स्कैनिंग नहीं: AstroMitra कभी नहीं देखता कि आपके फ़ोन में कौन-से अन्य ऐप हैं।',
      'इस डेमो में आपका सत्र, भाषा, थीम, डेमो प्लान, पसंदीदा, राशि और डेमो चैट इतिहास केवल इस डिवाइस पर संग्रहीत हैं (ब्राउज़र localStorage)। यह PWA उन्हें किसी सर्वर पर नहीं भेजता।',
      'गुमनाम चैट मुख्य वादा है: जब असली ज्योतिषी आएँगे, वे आपका फ़ोन नंबर नहीं देखेंगे।',
      'कीमतें GST सहित भुगतान से पहले दिखती हैं, कोई छिपा शुल्क नहीं।',
      'मेरा डेटा हटाएँ (प्रोफ़ाइल, या नीचे) इस डिवाइस पर AstroMitra का संग्रहीत सब कुछ स्थायी रूप से मिटा देता है। लॉगआउट भी आपका डेमो प्लान, पसंदीदा, राशि और चैट इतिहास मिटा देता है ताकि इस डिवाइस पर अगला व्यक्ति नए सिरे से शुरू करे; भाषा और थीम रहते हैं।',
      'जब खाते, भुगतान या असली ज्योतिषी शुरू होंगे, अद्यतन गोपनीयता नीति पहले यहाँ प्रकाशित होगी।'],
    ml: ['ആപ്പ് സ്കാനിംഗ് ഇല്ല: നിങ്ങളുടെ ഫോണിൽ മറ്റ് ഏത് ആപ്പുകളുണ്ടെന്ന് AstroMitra ഒരിക്കലും നോക്കില്ല.',
      'ഈ ഡെമോയിൽ നിങ്ങളുടെ സെഷൻ, ഭാഷ, തീം, ഡെമോ പ്ലാൻ, പ്രിയപ്പെട്ടവ, രാശി, ഡെമോ ചാറ്റ് ചരിത്രം എന്നിവ ഈ ഉപകരണത്തിൽ മാത്രം സൂക്ഷിക്കുന്നു (ബ്രൗസർ localStorage). ഈ PWA അവ സെർവറിലേക്ക് അയയ്ക്കുന്നില്ല.',
      'അജ്ഞാത ചാറ്റ് പ്രധാന വാഗ്ദാനമാണ്: യഥാർത്ഥ ജ്യോതിഷികൾ വരുമ്പോൾ അവർ നിങ്ങളുടെ ഫോൺ നമ്പർ കാണില്ല.',
      'വിലകൾ GST ഉൾപ്പെടെ അടയ്ക്കുന്നതിന് മുമ്പ് കാണാം, മറഞ്ഞ ചാർജുകളില്ല.',
      'എന്റെ ഡാറ്റ ഇല്ലാതാക്കുക (പ്രൊഫൈൽ, അല്ലെങ്കിൽ താഴെ) ഈ ഉപകരണത്തിൽ AstroMitra സൂക്ഷിച്ചതെല്ലാം സ്ഥിരമായി മായ്ക്കുന്നു. ലോഗൗട്ടും നിങ്ങളുടെ ഡെമോ പ്ലാൻ, പ്രിയപ്പെട്ടവ, രാശി, ചാറ്റ് ചരിത്രം എന്നിവ മായ്ക്കുന്നു, അങ്ങനെ ഈ ഉപകരണത്തിലെ അടുത്ത ആൾ പുതുതായി തുടങ്ങും; ഭാഷയും തീമും നിലനിൽക്കും.',
      'അക്കൗണ്ടുകളോ പേയ്‌മെന്റുകളോ യഥാർത്ഥ ജ്യോതിഷികളോ ആരംഭിക്കുമ്പോൾ, പുതുക്കിയ സ്വകാര്യതാ നയം ആദ്യം ഇവിടെ പ്രസിദ്ധീകരിക്കും.']
  }
};
function openLegal(kind) {
  var paras = (LEGAL[kind] && (LEGAL[kind][lang] || LEGAL[kind].en)) || [];
  openSheet(kind === 'terms' ? t('termsLink') : t('privacyLink'),
    paras.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') +
    (kind === 'privacy'
      ? '<button class="btn btn-secondary btn-block" type="button" id="legal-delete">' + esc(t('deleteData')) + '</button>' : '') +
    '<button class="btn btn-primary btn-block" type="button" id="sheet-done">' + esc(t('done')) + '</button>',
    'AstroMitra');
  $('sheet-done').addEventListener('click', closeSheet);
  if ($('legal-delete')) $('legal-delete').addEventListener('click', openDeleteData);
}
function openConfirm(title, body, confirmLabel, onConfirm) {
  openSheet(title,
    '<p>' + esc(body) + '</p>' +
    '<button class="btn btn-primary btn-block" type="button" id="confirm-yes">' + esc(confirmLabel) + '</button>' +
    '<button class="btn btn-ghost btn-block" type="button" id="confirm-no">' + esc(t('cancel')) + '</button>',
    'AstroMitra');
  $('confirm-no').addEventListener('click', closeSheet);
  $('confirm-yes').addEventListener('click', function () { closeSheet(); onConfirm(); });
}
function openDeleteData() {
  openConfirm(t('deleteTitle'), t('deleteBody'), t('deleteConfirm'), function () {
    deleteAllData();
    navStack = [];
    lang = 'en';
    applyTheme('system');
    currentRashi = 0;
    favOnly = false;
    slideIndex = 0;
    pendingPhone = '';
    $('phone-input').value = '';
    try { sessionStorage.removeItem('astromitra.pendingPhone'); } catch (e) {}
    applyLang();
    show('onboarding');
    toast(t('deletedToast'));
  });
}
['privacy-btn', 'privacy-card-2', 'privacy-card-3'].forEach(function (id) {
  if ($(id)) $(id).addEventListener('click', openPrivacy);
});

/* ----- demo chat (persisted per astrologer, typing, localised) ----- */
var CHAT_REPLIES = {
  en: [
    'This is a demo chat, so I can only share general guidance — a real astrologer will give a personal reading once connected.',
    'In general, steady effort and patience serve most charts well. For anything precise, your exact birth date, time and place are needed.',
    'I cannot calculate a kundli or dasha in this demo, and AstroMitra will not guess one. The precise Lahiri engine is coming to this app.',
    'A gentle general suggestion: keep your routine regular, avoid major money commitments when rushed, and review details twice.',
    'Thank you for trying the demo. When live astrologers join, your chat stays anonymous and the price is shown upfront.',
    'For a personal answer, a verified astrologer will look at your full chart. Until then, treat this as general guidance only.'
  ],
  hi: [
    'यह डेमो चैट है, इसलिए मैं केवल सामान्य मार्गदर्शन दे सकता हूँ — असली ज्योतिषी जुड़ने पर व्यक्तिगत पठन देंगे।',
    'सामान्यतः स्थिर प्रयास और धैर्य अधिकांश कुंडलियों के लिए अच्छे होते हैं। सटीक जानकारी के लिए आपकी सही जन्म तिथि, समय और स्थान चाहिए।',
    'मैं इस डेमो में कुंडली या दशा की गणना नहीं कर सकता, और AstroMitra अनुमान नहीं लगाएगा। सटीक लाहिरी इंजन इस ऐप में आ रहा है।',
    'एक सौम्य सामान्य सुझाव: दिनचर्या नियमित रखें, जल्दबाज़ी में बड़े धन निर्णय न लें, और विवरण दो बार जाँचें।',
    'डेमो आज़माने के लिए धन्यवाद। जब लाइव ज्योतिषी आएँगे, आपकी चैट गुमनाम रहेगी और कीमत पहले दिखेगी।',
    'व्यक्तिगत उत्तर के लिए सत्यापित ज्योतिषी आपकी पूरी कुंडली देखेंगे। तब तक इसे केवल सामान्य मार्गदर्शन मानें।'
  ],
  ml: [
    'ഇത് ഡെമോ ചാറ്റാണ്, അതിനാൽ പൊതുവായ മാർഗ്ഗനിർദ്ദേശം മാത്രമേ നൽകാൻ കഴിയൂ — യഥാർത്ഥ ജ്യോതിഷി ബന്ധിപ്പിക്കുമ്പോൾ വ്യക്തിഗത വായന നൽകും.',
    'പൊതുവേ, സ്ഥിരമായ പരിശ്രമവും ക്ഷമയും മിക്ക ജാതകങ്ങൾക്കും നല്ലതാണ്. കൃത്യമായ വിവരങ്ങൾക്ക് നിങ്ങളുടെ കൃത്യമായ ജനന തീയതി, സമയം, സ്ഥലം എന്നിവ വേണം.',
    'ഈ ഡെമോയിൽ കുണ്ഡലിയോ ദശയോ കണക്കാക്കാൻ കഴിയില്ല, AstroMitra ഊഹിക്കുകയുമില്ല. കൃത്യമായ ലാഹിരി എഞ്ചിൻ ഈ ആപ്പിലേക്ക് വരുന്നു.',
    'ഒരു സൗമ്യമായ പൊതു നിർദ്ദേശം: ദിനചര്യ ക്രമമാക്കുക, തിരക്കിൽ വലിയ പണ തീരുമാനങ്ങൾ എടുക്കരുത്, വിവരങ്ങൾ രണ്ടുതവണ പരിശോധിക്കുക.',
    'ഡെമോ പരീക്ഷിച്ചതിന് നന്ദി. ലൈവ് ജ്യോതിഷികൾ വരുമ്പോൾ നിങ്ങളുടെ ചാറ്റ് അജ്ഞാതമായി തുടരും, വില ആദ്യം കാണാം.',
    'വ്യക്തിഗത ഉത്തരത്തിനായി സ്ഥിരീകരിച്ച ജ്യോതിഷി നിങ്ങളുടെ മുഴുവൻ ജാതകവും നോക്കും. അതുവരെ ഇത് പൊതു മാർഗ്ഗനിർദ്ദേശമായി മാത്രം കാണുക.'
  ]
};
var chatName = '';
var chatTurn = 0;
var chatReturnFocus = null;
function chatKey(name) { return CHAT_PREFIX + name; }
function loadChat(name) {
  try {
    var v = JSON.parse(read(chatKey(name)) || '[]');
    return Array.isArray(v) ? v.filter(function (m) {
      return m && typeof m.text === 'string' && (m.who === 'me' || m.who === 'them');
    }) : [];
  } catch (e) { return []; }
}
function saveChat(name, msgs) {
  store(chatKey(name), JSON.stringify(msgs.slice(-100)));
}
function bubbleTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });
  } catch (e) { return ''; }
}
function addBubble(text, who, ts) {
  var div = document.createElement('div');
  div.className = 'bubble ' + who;
  div.textContent = text;
  var time = bubbleTime(ts || Date.now());
  if (time) {
    var small = document.createElement('span');
    small.className = 'bubble-time';
    small.textContent = time;
    div.appendChild(small);
  }
  $('chat-messages').appendChild(div);
  $('chat-messages').scrollTop = $('chat-messages').scrollHeight;
  return div;
}
function openChat(name) {
  chatName = name;
  $('chat-title').textContent = name;
  var astro = ASTROLOGERS.filter(function (a) { return a.name === name; })[0];
  $('chat-avatar').textContent = astro ? astro.initials : name.charAt(0);
  if (astro) $('chat-avatar').style.background = astro.color;
  $('chat-messages').innerHTML = '';
  var historyMsgs = loadChat(name);
  chatTurn = historyMsgs.filter(function (m) { return m.who === 'them'; }).length;
  if ($('chat-overlay').hidden) {
    chatReturnFocus = document.activeElement;
    navPush({ kind: 'chat' });
  }
  $('chat-overlay').hidden = false;
  if (historyMsgs.length) {
    historyMsgs.forEach(function (m) { addBubble(m.text, m.who, m.ts); });
  } else {
    var replies = CHAT_REPLIES[lang] || CHAT_REPLIES.en;
    var greet = t('chatGreeting').replace('{name}', name) + replies[0];
    addBubble(greet, 'them');
    saveChat(name, [{ who: 'them', text: greet, ts: Date.now() }]);
    chatTurn = 1;
  }
  updateChatCounter();
  setTimeout(function () { $('chat-input').focus(); }, 120);
}
function closeChatUI() {
  if ($('chat-overlay').hidden) return;
  $('chat-overlay').hidden = true;
  restoreFocus(chatReturnFocus);
  chatReturnFocus = null;
}
function closeChat() {
  if ($('chat-overlay').hidden) return;
  navConsume('chat');
  closeChatUI();
}
function updateChatCounter() {
  var n = $('chat-input').value.length;
  $('chat-counter').textContent = n + '/300';
}
$('chat-input').addEventListener('input', updateChatCounter);
$('chat-back').addEventListener('click', closeChat);
$('chat-call').addEventListener('click', function () {
  openCall($('chat-title').textContent);
});
(function chatSwipeBack() {
  var startX = null;
  var el = $('chat-overlay');
  el.addEventListener('touchstart', function (e) {
    var x = e.changedTouches[0].clientX;
    startX = x < 28 ? x : null;
  }, { passive: true });
  el.addEventListener('touchend', function (e) {
    if (startX === null) return;
    var dx = e.changedTouches[0].clientX - startX;
    startX = null;
    if (dx > 70) closeChat();
  }, { passive: true });
})();
$('chat-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var text = $('chat-input').value.trim();
  if (!text) return;
  $('chat-input').value = '';
  updateChatCounter();
  var name = chatName;
  addBubble(text, 'me');
  var msgs = loadChat(name);
  msgs.push({ who: 'me', text: text, ts: Date.now() });
  saveChat(name, msgs);
  var typing = document.createElement('div');
  typing.className = 'bubble them typing';
  typing.setAttribute('aria-label', t('typing'));
  typing.innerHTML = '<i></i><i></i><i></i>';
  $('chat-messages').appendChild(typing);
  $('chat-messages').scrollTop = $('chat-messages').scrollHeight;
  setTimeout(function () {
    if (typing.parentNode) typing.parentNode.removeChild(typing);
    var replies = CHAT_REPLIES[lang] || CHAT_REPLIES.en;
    var reply = replies[chatTurn % replies.length];
    chatTurn += 1;
    if (chatName === name && !$('chat-overlay').hidden) addBubble(reply, 'them');
    var cur = loadChat(name);
    cur.push({ who: 'them', text: reply, ts: Date.now() });
    saveChat(name, cur);
  }, 800);
});

/* delegated clicks: nav shortcuts, chat/call/plans/tools/filters/favourites/signs */
document.addEventListener('click', function (e) {
  var el = e.target.closest
    ? e.target.closest('[data-goto],[data-chat],[data-call],[data-plan],[data-tool],[data-filter],[data-topic],[data-fav],[data-sign],[data-legal]')
    : null;
  if (!el) return;
  if (el.hasAttribute('data-legal')) openLegal(el.getAttribute('data-legal'));
  else if (el.hasAttribute('data-goto')) switchView(el.getAttribute('data-goto'), { push: true });
  else if (el.hasAttribute('data-sign')) {
    currentRashi = parseInt(el.getAttribute('data-sign'), 10) || 0;
    store(RASHI_KEY, String(currentRashi));
    renderHoroscope();
    var signBtn = document.querySelector('[data-sign="' + currentRashi + '"]');
    if (signBtn) signBtn.focus();
  } else if (el.hasAttribute('data-fav')) {
    var name = el.getAttribute('data-fav');
    var favs = favourites();
    var i = favs.indexOf(name);
    if (i === -1) favs.push(name); else favs.splice(i, 1);
    store(FAV_KEY, JSON.stringify(favs));
    document.querySelectorAll('[data-fav="' + name + '"]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', i === -1 ? 'true' : 'false');
    });
    toast(t(i === -1 ? 'favAdded' : 'favRemoved'));
    if (favOnly && i !== -1) {
      renderAstrologers();
      var fb = $('fav-filter');
      if (fb) fb.focus();
    }
  } else if (el.hasAttribute('data-chat')) { if (!el.disabled) openChat(el.getAttribute('data-chat')); }
  else if (el.hasAttribute('data-call')) { if (!el.disabled) openCall(el.getAttribute('data-call')); }
  else if (el.hasAttribute('data-plan')) openCheckout(el.getAttribute('data-plan'));
  else if (el.hasAttribute('data-tool')) openTool(el.getAttribute('data-tool'));
  else if (el.hasAttribute('data-filter')) {
    astroFilter = el.getAttribute('data-filter');
    renderAstrologers();
    var chip = document.querySelector('[data-filter="' + astroFilter + '"]');
    if (chip) chip.focus();
  } else if (el.hasAttribute('data-topic')) {
    topicFilter = el.getAttribute('data-topic');
    renderAstrologers();
    var tchip = document.querySelector('[data-topic="' + topicFilter + '"]');
    if (tchip) tchip.focus();
  }
});

$('logout-btn').addEventListener('click', function () {
  openConfirm(t('logoutTitle'), t('logoutBody'), t('logout'), function () {
    clearUserData();
    navStack = [];
    favOnly = false;
    currentRashi = 0;
    pendingPhone = '';
    $('phone-input').value = '';
    try { sessionStorage.removeItem('astromitra.pendingPhone'); } catch (e) {}
    renderHome();
    show('login');
  });
});
$('profile-reset').addEventListener('click', function () {
  openConfirm(t('resetTitle'), t('resetBody'), t('reset'), function () {
    clearUserData();
    store(ONBOARDED_KEY, null);
    navStack = [];
    favOnly = false;
    currentRashi = 0;
    slideIndex = 0;
    renderHome();
    updateOnboarding();
    show('onboarding');
  });
});
$('profile-delete').addEventListener('click', openDeleteData);
window.addEventListener('pageshow', function () { checkForUpdate(); });

/* ---------- service worker ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () { /* shell still works */ });
  });
}

/* ---------- update check (semver-greater only, throttled) ---------- */
function semverGt(a, b) {
  var pa = String(a).split('.').map(function (x) { return parseInt(x, 10) || 0; });
  var pb = String(b).split('.').map(function (x) { return parseInt(x, 10) || 0; });
  for (var i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}
var lastUpdateCheck = 0;
var pendingUpdateSheet = false;
function showUpdateSheet() {
  if ($('update-overlay').hidden) {
    updateReturnFocus = document.activeElement;
    navPush({ kind: 'update' });
  }
  $('update-overlay').hidden = false;
  setTimeout(function () { $('update-now').focus(); }, 60);
}
var updateReturnFocus = null;
function checkForUpdate(force) {
  var nowMs = Date.now();
  if (!force && nowMs - lastUpdateCheck < 60000) {
    updateSettled = true;
    tryLeaveSplash();
    return;
  }
  lastUpdateCheck = nowMs;
  fetch('version.json', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (info) {
      if (!info || !info.version) return;
      if ($('profile-version')) $('profile-version').textContent = info.version;
      var seen = read(SEEN_KEY);
      if (!seen) { store(SEEN_KEY, info.version); return; }
      if (!semverGt(info.version, seen)) {
        /* same or older (downgrade): never prompt; record current */
        if (info.version !== seen) store(SEEN_KEY, info.version);
        if (force) toast(t('upToDate').replace('{v}', info.version));
        return;
      }
      var dismissed = null;
      try { dismissed = sessionStorage.getItem(DISMISSED_KEY); } catch (e) {}
      if (dismissed === info.version) return;
      pendingVersion = info.version;
      $('update-version').textContent = t('versionWord').replace('{v}', info.version);
      $('update-notes').textContent = info.notes || '';
      if (currentScreen === 'splash') { pendingUpdateSheet = true; return; }
      showUpdateSheet();
    })
    .catch(function () { /* offline: stay quiet */ })
    .then(function () { updateSettled = true; tryLeaveSplash(); });
}
var updateReloading = false;
$('update-now').addEventListener('click', function () {
  if (updateReloading) return;
  updateReloading = true;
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
  var reloaded = false;
  var reloadOnce = function () { if (!reloaded) { reloaded = true; done(); } };
  Promise.all(jobs).then(reloadOnce, reloadOnce);
  setTimeout(reloadOnce, 2500);
});
function dismissUpdateUI() {
  try { if (pendingVersion) sessionStorage.setItem(DISMISSED_KEY, pendingVersion); } catch (e) {}
  $('update-overlay').hidden = true;
  restoreFocus(updateReturnFocus);
  updateReturnFocus = null;
  tryLeaveSplash();
}
function dismissUpdate() {
  if ($('update-overlay').hidden) return;
  navConsume('update');
  dismissUpdateUI();
}
$('update-later').addEventListener('click', dismissUpdate);
$('update-overlay').addEventListener('click', function (e) {
  if (e.target === this) dismissUpdate();
});

/* ---------- install prompt ---------- */
var deferredInstall = null;
var isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
                   window.navigator.standalone === true;
var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
function reflectInstallButtons() {
  /* Buttons stay visible (with manual guidance) unless already installed. */
  $('install-btn').hidden = isStandalone;
  if ($('profile-install')) $('profile-install').hidden = isStandalone;
  $('ios-hint').hidden = !(isIOS && !isStandalone);
}
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredInstall = e;
  reflectInstallButtons();
});
function openInstallGuidance() {
  openSheet(t('installTitle'),
    '<p>' + esc(t('installBody')) + '</p><ul>' +
    '<li>' + esc(t('installIos')) + '</li>' +
    '<li>' + esc(t('installAndroid')) + '</li>' +
    '<li>' + esc(t('installDesktop')) + '</li></ul>' +
    '<button class="btn btn-primary btn-block" type="button" id="sheet-done">' + esc(t('done')) + '</button>',
    'AstroMitra');
  $('sheet-done').addEventListener('click', closeSheet);
}
function promptInstall() {
  if (!deferredInstall) { openInstallGuidance(); return; }
  deferredInstall.prompt();
  deferredInstall.userChoice.then(function (choice) {
    deferredInstall = null;
    reflectInstallButtons(); /* denied: keep buttons + guidance path */
    if (choice && choice.outcome !== 'accepted') openInstallGuidance();
  }).catch(function () { deferredInstall = null; openInstallGuidance(); });
}
$('install-btn').addEventListener('click', promptInstall);
if ($('profile-install')) $('profile-install').addEventListener('click', promptInstall);
window.addEventListener('appinstalled', function () {
  isStandalone = true;
  reflectInstallButtons();
});
reflectInstallButtons();

/* ---------- offline hint ---------- */
function reflectOnline() {
  $('offline-hint').hidden = navigator.onLine;
  $('offline-banner').hidden = navigator.onLine;
}
window.addEventListener('online', function () { reflectOnline(); toast(t('backOnline')); checkForUpdate(); });
window.addEventListener('offline', reflectOnline);
$('offline-retry').addEventListener('click', function () {
  reflectOnline();
  if (!navigator.onLine) toast(t('stillOffline'));
  else { toast(t('backOnline')); checkForUpdate(true); }
});
reflectOnline();

applyLang();
checkForUpdate();
