'use strict';
/* AstroMitra PWA shell — splash -> onboarding (first run) -> mobile login -> home.
   - Splash: luxury logo animation, ~1.8s, tap to skip.
   - Onboarding: 3 slides, shown once (localStorage astromitra.onboarded).
   - Login: +91 mobile number + 6-digit OTP. DEMO ONLY: no SMS provider is
     connected yet, so the UI says so plainly and any 6 digits are accepted.
     Never claim a real SMS was sent. Session: localStorage astromitra.session.
     "Continue as guest" is always available.
   - Home: the full AstroMitra home lives INSIDE this PWA (daily teaser,
     astrologers, Mitra Plans, Kundli/Panchang/Matching entry cards,
     profile) — no external redirect after login. Returning users:
     splash -> home. Logout/reset are in Profile; ?logout=1 / ?reset=1 /
     ?onboarding=1 also work (reset = logout + show onboarding again).
     Astrologer chat, checkout and tools are clearly labelled demo until
     real astrologers, payments and the full engine are connected.
   - Update popup on every open (version.json, no-cache) + install prompt +
     service worker, as before. The Android WebView loads this same PWA, so
     the APK gets this whole flow with no new APK / reinstall. */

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
/* Home-app strings (EN/HI/ML shell; deeper content follows the same keys) */
var HOME_I18N = {
  en: { dailyTitle:'Daily horoscope teaser', rashiLabel:'Your rashi (moon sign)',
    horoscopeNote:'General daily guidance for everyone with this rashi — not a personal kundli reading.',
    featured:'Featured astrologer', online:'Online', offline:'Offline', vedic:'Vedic astrology',
    chat:'Chat', call:'Call', demoAstroNote:'Demo profile — chat here is a demo, no real astrologer is connected yet.',
    toolsTitle:'Kundli, Panchang & Matching', kundli:'Kundli', kundliSub:'Birth chart',
    panchang:'Panchang', panchangSub:'Daily almanac', matching:'Matching', matchingSub:'Compatibility',
    privacyTitle:'Privacy promise', privacyBody:'No app-scanning · No hidden charges · Anonymous chat · Price shown before you pay',
    astrologers:'Astrologers', astroSub:'Demo profiles with transparent per-minute pricing. No real astrologer is connected yet.',
    plans:'Mitra Plans', plansSub:'One subscription, clear minutes, no hidden charges. Demo checkout — no real payment is taken.',
    includedMinutes:'included minutes', subscribe:'Subscribe (demo)', popular:'Most popular',
    profile:'Profile', versionLabel:'App version', navHome:'Home', back:'Back', send:'Send',
    demoChatNote:'Demo chat — no real astrologer is connected yet.',
    greetGuest:'Welcome, guest', greetPhone:'Welcome back', greetSub:'Your stars, your language, your privacy — all in one place.',
    guestSession:'Signed in as guest (demo)', phoneSession:'Signed in with {phone} (demo OTP)',
    noPlan:'No Mitra Plan yet — see the Plans tab.', planActive:'Demo plan active: {plan} ({min} included minutes). No real payment was taken.',
    all:'All', perMin:'/min', yearsExp:'yrs experience' },
  hi: { dailyTitle:'दैनिक राशिफल झलक', rashiLabel:'आपकी राशि (चन्द्र राशि)',
    horoscopeNote:'इस राशि के सभी लोगों के लिए सामान्य दैनिक मार्गदर्शन — यह व्यक्तिगत कुंडली नहीं है।',
    featured:'विशेष ज्योतिषी', online:'ऑनलाइन', offline:'ऑफ़लाइन', vedic:'वैदिक ज्योतिष',
    chat:'चैट', call:'कॉल', demoAstroNote:'डेमो प्रोफ़ाइल — यहाँ चैट डेमो है, अभी कोई असली ज्योतिषी जुड़ा नहीं है।',
    toolsTitle:'कुंडली, पंचांग और मिलान', kundli:'कुंडली', kundliSub:'जन्म कुंडली',
    panchang:'पंचांग', panchangSub:'दैनिक पंचांग', matching:'मिलान', matchingSub:'अनुकूलता',
    privacyTitle:'गोपनीयता का वादा', privacyBody:'कोई ऐप-स्कैनिंग नहीं · कोई छिपा शुल्क नहीं · गुमनाम चैट · भुगतान से पहले कीमत स्पष्ट',
    astrologers:'ज्योतिषी', astroSub:'पारदर्शी प्रति-मिनट कीमत के साथ डेमो प्रोफ़ाइल। अभी कोई असली ज्योतिषी जुड़ा नहीं है।',
    plans:'मित्र प्लान', plansSub:'एक सदस्यता, स्पष्ट मिनट, कोई छिपा शुल्क नहीं। डेमो चेकआउट — कोई असली भुगतान नहीं लिया जाता।',
    includedMinutes:'शामिल मिनट', subscribe:'सदस्यता लें (डेमो)', popular:'सबसे लोकप्रिय',
    profile:'प्रोफ़ाइल', versionLabel:'ऐप संस्करण', navHome:'होम', back:'वापस', send:'भेजें',
    demoChatNote:'डेमो चैट — अभी कोई असली ज्योतिषी जुड़ा नहीं है।',
    greetGuest:'स्वागत है, अतिथि', greetPhone:'फिर से स्वागत है', greetSub:'आपके तारे, आपकी भाषा, आपकी गोपनीयता — सब एक जगह।',
    guestSession:'अतिथि के रूप में साइन इन (डेमो)', phoneSession:'{phone} से साइन इन (डेमो OTP)',
    noPlan:'अभी कोई मित्र प्लान नहीं — प्लान टैब देखें।', planActive:'डेमो प्लान सक्रिय: {plan} ({min} शामिल मिनट)। कोई असली भुगतान नहीं लिया गया।',
    all:'सभी', perMin:'/मिनट', yearsExp:'वर्ष अनुभव' },
  ml: { dailyTitle:'ദൈനംദിന രാശിഫലം', rashiLabel:'നിങ്ങളുടെ രാശി (ചന്ദ്ര രാശി)',
    horoscopeNote:'ഈ രാശിയിലുള്ള എല്ലാവർക്കുമുള്ള പൊതുവായ ദൈനംദിന മാർഗ്ഗനിർദ്ദേശം — വ്യക്തിഗത കുണ്ഡലി അല്ല.',
    featured:'പ്രത്യേക ജ്യോതിഷി', online:'ഓൺലൈൻ', offline:'ഓഫ്‌ലൈൻ', vedic:'വൈദിക ജ്യോതിഷം',
    chat:'ചാറ്റ്', call:'കോൾ', demoAstroNote:'ഡെമോ പ്രൊഫൈൽ — ഇവിടത്തെ ചാറ്റ് ഡെമോയാണ്, യഥാർത്ഥ ജ്യോതിഷി ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല.',
    toolsTitle:'കുണ്ഡലി, പഞ്ചാംഗം, പൊരുത്തം', kundli:'കുണ്ഡലി', kundliSub:'ജനന ചാർട്ട്',
    panchang:'പഞ്ചാംഗം', panchangSub:'ദൈനംദിന പഞ്ചാംഗം', matching:'പൊരുത്തം', matchingSub:'ചേർച്ച',
    privacyTitle:'സ്വകാര്യതാ വാഗ്ദാനം', privacyBody:'ആപ്പ് സ്കാനിംഗ് ഇല്ല · മറഞ്ഞ ചാർജുകൾ ഇല്ല · അജ്ഞാത ചാറ്റ് · പണം നൽകും മുമ്പ് വില വ്യക്തം',
    astrologers:'ജ്യോതിഷികൾ', astroSub:'സുതാര്യമായ മിനിറ്റ് വിലയുള്ള ഡെമോ പ്രൊഫൈലുകൾ. യഥാർത്ഥ ജ്യോതിഷി ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല.',
    plans:'മിത്ര പ്ലാനുകൾ', plansSub:'ഒരു സബ്സ്ക്രിപ്ഷൻ, വ്യക്തമായ മിനിറ്റുകൾ, മറഞ്ഞ ചാർജുകളില്ല. ഡെമോ ചെക്ക്ഔട്ട് — യഥാർത്ഥ പേയ്‌മെന്റ് എടുക്കുന്നില്ല.',
    includedMinutes:'ഉൾപ്പെട്ട മിനിറ്റുകൾ', subscribe:'സബ്സ്ക്രൈബ് (ഡെമോ)', popular:'ഏറ്റവും ജനപ്രിയം',
    profile:'പ്രൊഫൈൽ', versionLabel:'ആപ്പ് പതിപ്പ്', navHome:'ഹോം', back:'തിരികെ', send:'അയയ്ക്കുക',
    demoChatNote:'ഡെമോ ചാറ്റ് — യഥാർത്ഥ ജ്യോതിഷി ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല.',
    greetGuest:'സ്വാഗതം, അതിഥി', greetPhone:'വീണ്ടും സ്വാഗതം', greetSub:'നിങ്ങളുടെ നക്ഷത്രങ്ങൾ, ഭാഷ, സ്വകാര്യത — എല്ലാം ഒരിടത്ത്.',
    guestSession:'അതിഥിയായി സൈൻ ഇൻ (ഡെമോ)', phoneSession:'{phone} ഉപയോഗിച്ച് സൈൻ ഇൻ (ഡെമോ OTP)',
    noPlan:'മിത്ര പ്ലാൻ ഇതുവരെയില്ല — പ്ലാൻ ടാബ് കാണുക.', planActive:'ഡെമോ പ്ലാൻ സജീവം: {plan} ({min} മിനിറ്റ്). യഥാർത്ഥ പേയ്‌മെന്റ് എടുത്തിട്ടില്ല.',
    all:'എല്ലാം', perMin:'/മിനിറ്റ്', yearsExp:'വർഷം പരിചയം' }
};
Object.keys(HOME_I18N).forEach(function (code) {
  Object.keys(HOME_I18N[code]).forEach(function (k) { I18N[code][k] = HOME_I18N[code][k]; });
});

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
  if ($('lang-select-home')) $('lang-select-home').value = lang;
  updateOnboarding();
  updateOtpSub();
  updateResendLabel();
  renderHome();
}
function setLang(next) {
  if (!I18N[next]) return;
  lang = next;
  store(LANG_KEY, lang);
  applyLang();
}
$('lang-select').addEventListener('change', function () { setLang(this.value); });
$('lang-select-login').addEventListener('change', function () { setLang(this.value); });
$('lang-select-home').addEventListener('change', function () { setLang(this.value); });

/* ---------- screens / flow state ---------- */
var SCREENS = ['splash', 'onboarding', 'login', 'otp', 'home'];
var currentScreen = 'splash';
var forceOnboarding = false;

function show(name) {
  currentScreen = name;
  SCREENS.forEach(function (s) { $('screen-' + s).hidden = s !== name; });
  document.body.classList.toggle('app-mode', name === 'home');
  if (name === 'home') window.scrollTo(0, 0);
  if (name === 'login') { reflectOnline(); setTimeout(function () { $('phone-input').focus(); }, 350); }
  if (name === 'otp') setTimeout(function () { otpBoxes[0].focus(); }, 350);
}
function getSession() {
  try { return JSON.parse(read(SESSION_KEY) || 'null'); } catch (e) { return null; }
}
function afterSplash() {
  if (forceOnboarding || !read(ONBOARDED_KEY)) { show('onboarding'); return; }
  if (getSession()) { goHome(); return; }
  show('login');
}
function finishOnboarding() {
  store(ONBOARDED_KEY, '1');
  forceOnboarding = false;
  if (getSession()) goHome(); else show('login');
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
  goHome();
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
  goHome();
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

/* ---------- home app (inside the PWA — no external redirect) ---------- */
var PLAN_KEY = 'astromitra.demoPlan';
var RASHI_KEY = 'astromitra.rashi';
var RASHIS = ['Mesha (Aries)','Vrishabha (Taurus)','Mithuna (Gemini)','Karka (Cancer)',
  'Simha (Leo)','Kanya (Virgo)','Tula (Libra)','Vrishchika (Scorpio)','Dhanu (Sagittarius)',
  'Makara (Capricorn)','Kumbha (Aquarius)','Meena (Pisces)'];
var TEASERS = [
  'A steady day to finish one pending task before starting anything new. Keep conversations simple and kind.',
  'Money matters favour patience today — review before you commit, and avoid lending on impulse.',
  'Family time brings clarity. A short walk or quiet prayer can settle a restless mind.',
  'Work rewards preparation: list your top three priorities and protect time for the first one.',
  'A good day for learning something small and useful. Listen more than you speak in group settings.',
  'Health routines matter more than intensity today — regular meals, water and sleep go a long way.',
  'An old contact may resurface with useful news. Verify details before acting on them.'
];
var ASTROLOGERS = [
  { name:'Vaishnav Panicker', place:'Palakkad, Kerala', langs:['Malayalam','Hindi','English'], rating:'4.9', price:30, online:true, exp:12, spec:'Vedic astrology' },
  { name:'Demo Astrologer — Ananya', place:'Bengaluru, Karnataka', langs:['Kannada','English','Hindi'], rating:'4.8', price:25, online:true, exp:9, spec:'Career & education' },
  { name:'Demo Astrologer — Rohit', place:'Jaipur, Rajasthan', langs:['Hindi','English'], rating:'4.7', price:20, online:true, exp:8, spec:'Vastu & remedies' },
  { name:'Demo Astrologer — Meera', place:'Chennai, Tamil Nadu', langs:['Tamil','English'], rating:'4.9', price:28, online:false, exp:14, spec:'Marriage matching' },
  { name:'Demo Astrologer — Srinivas', place:'Hyderabad, Telangana', langs:['Telugu','Hindi','English'], rating:'4.6', price:22, online:true, exp:10, spec:'Panchang & muhurta' },
  { name:'Demo Astrologer — Priya', place:'Kolkata, West Bengal', langs:['Bengali','Hindi','English'], rating:'4.8', price:24, online:false, exp:11, spec:'Numerology' }
];
var astroFilter = 'All';

function esc(str) {
  return String(str).replace(/[&<>"']/g, function (c) {
    return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c];
  });
}
function dayOfYear(d) {
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}
function renderHoroscope() {
  var sel = $('rashi-select');
  if (!sel.options.length) {
    RASHIS.forEach(function (r, i) {
      var o = document.createElement('option'); o.value = i; o.textContent = r; sel.appendChild(o);
    });
    sel.value = read(RASHI_KEY) || '0';
  }
  var now = new Date();
  $('horoscope-date').textContent = now.toLocaleDateString(
    lang === 'hi' ? 'hi-IN' : lang === 'ml' ? 'ml-IN' : 'en-IN',
    { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  var idx = (dayOfYear(now) + parseInt(sel.value, 10)) % TEASERS.length;
  $('horoscope-text').textContent = RASHIS[sel.value] + ' — ' + TEASERS[idx];
}
$('rashi-select').addEventListener('change', function () {
  store(RASHI_KEY, this.value); renderHoroscope();
});

function renderAstrologers() {
  var langs = ['All'];
  ASTROLOGERS.forEach(function (a) { a.langs.forEach(function (l) {
    if (langs.indexOf(l) === -1) langs.push(l);
  }); });
  $('lang-chips').innerHTML = langs.map(function (l) {
    return '<button type="button" class="chip' + (l === astroFilter ? ' active' : '') +
      '" data-filter="' + esc(l) + '">' + esc(l === 'All' ? t('all') : l) + '</button>';
  }).join('');
  var list = ASTROLOGERS.filter(function (a) {
    return astroFilter === 'All' || a.langs.indexOf(astroFilter) !== -1;
  });
  $('astro-list').innerHTML = list.map(function (a) {
    return '<article class="card"><div class="astro-row">' +
      '<div class="avatar" aria-hidden="true">' + esc(a.name.replace('Demo Astrologer — ','').charAt(0)) + '</div>' +
      '<div class="astro-meta"><h3>' + esc(a.name) + ' ' +
      (a.online ? '<span class="online-badge">● ' + t('online') + '</span>'
                : '<span class="offline-badge">● ' + t('offline') + '</span>') + '</h3>' +
      '<p>' + esc(a.place) + ' · ' + esc(a.langs.join(' · ')) + '</p>' +
      '<p>★ ' + a.rating + ' · ' + esc(a.spec) + ' · ' + a.exp + ' ' + t('yearsExp') +
      ' · <strong>₹' + a.price + t('perMin') + '</strong></p></div></div>' +
      '<div class="btn-row"><button class="btn btn-gold btn-half" type="button" data-chat="' +
      esc(a.name) + '">' + t('chat') + '</button>' +
      '<button class="btn btn-ghost btn-half" type="button" data-call="' + esc(a.name) + '">' +
      t('call') + '</button></div></article>';
  }).join('') || '<p class="sub">' + t('astrologers') + ': —</p>';
}

function renderProfile() {
  var session = getSession();
  $('profile-session').textContent = session && session.type === 'phone'
    ? t('phoneSession').replace('{phone}', session.phone) : t('guestSession');
  var plan = null;
  try { plan = JSON.parse(read(PLAN_KEY) || 'null'); } catch (e) {}
  $('profile-plan').textContent = plan
    ? t('planActive').replace('{plan}', plan.name).replace('{min}', plan.minutes)
    : t('noPlan');
}
function renderHome() {
  if (!$('greeting')) return;
  var session = getSession();
  $('greeting').textContent = session && session.type === 'phone'
    ? t('greetPhone') + ' · ' + session.phone : t('greetGuest');
  $('greeting-sub').textContent = t('greetSub');
  renderHoroscope();
  renderAstrologers();
  renderProfile();
}
function goHome() {
  renderHome();
  show('home');
  switchView('home');
}
function switchView(view) {
  ['home','astrologers','plans','profile'].forEach(function (v) {
    $('view-' + v).hidden = v !== view;
  });
  var nav = document.querySelectorAll('.bottom-nav button');
  for (var i = 0; i < nav.length; i++) {
    nav[i].classList.toggle('active', nav[i].getAttribute('data-view') === view);
  }
  window.scrollTo(0, 0);
}
document.querySelectorAll('.bottom-nav button').forEach(function (btn) {
  btn.addEventListener('click', function () { switchView(btn.getAttribute('data-view')); });
});

/* ----- demo sheet (checkout / tools / call) ----- */
function openSheet(title, bodyHtml) {
  $('sheet-title').textContent = title;
  $('sheet-body').innerHTML = bodyHtml;
  $('sheet-overlay').hidden = false;
}
function closeSheet() { $('sheet-overlay').hidden = true; }
$('sheet-close').addEventListener('click', closeSheet);
$('sheet-overlay').addEventListener('click', function (e) {
  if (e.target === this) closeSheet();
});

var ENGINE_NOTE = 'The full Lahiri-sidereal engine is coming to this PWA. ' +
  'Until then AstroMitra will not fake a calculation — no chart, dasha or ' +
  'panchang value is invented here. Your details stay on this device only.';
function openTool(tool) {
  if (tool === 'kundli') {
    openSheet(t('kundli'),
      '<p>' + ENGINE_NOTE + '</p>' +
      '<label class="field-label">Date of birth</label><input type="date" id="tool-dob">' +
      '<label class="field-label">Time of birth</label><input type="time" id="tool-tob">' +
      '<label class="field-label">Place of birth</label><input type="text" id="tool-place" placeholder="City, State">' +
      '<button class="btn btn-gold" type="button" id="tool-go">Generate kundli (demo)</button>' +
      '<p class="fineprint" id="tool-out"></p>');
  } else if (tool === 'panchang') {
    openSheet(t('panchang'),
      '<p>' + ENGINE_NOTE + '</p>' +
      '<label class="field-label">Date</label><input type="date" id="tool-dob">' +
      '<button class="btn btn-gold" type="button" id="tool-go">Show panchang (demo)</button>' +
      '<p class="fineprint" id="tool-out"></p>');
  } else {
    openSheet(t('matching'),
      '<p>' + ENGINE_NOTE + '</p>' +
      '<label class="field-label">Partner 1 — date of birth</label><input type="date" id="tool-dob">' +
      '<label class="field-label">Partner 2 — date of birth</label><input type="date" id="tool-dob2">' +
      '<button class="btn btn-gold" type="button" id="tool-go">Check matching (demo)</button>' +
      '<p class="fineprint" id="tool-out"></p>');
  }
  $('tool-go').addEventListener('click', function () {
    var d = $('tool-dob') && $('tool-dob').value;
    var extra = '';
    if (tool === 'panchang' && d) {
      extra = ' Selected date: ' + new Date(d + 'T00:00:00').toLocaleDateString('en-IN',
        { weekday:'long', day:'numeric', month:'long', year:'numeric' }) +
        ' (calendar date only — tithi/nakshatra are not calculated in this demo).';
    }
    $('tool-out').textContent =
      'Demo: the precise engine is not connected in the PWA yet, so no result is shown rather than a guessed one.' + extra;
  });
}
function openCheckout(planStr) {
  var parts = planStr.split('|');
  var name = parts[0], price = parts[1], minutes = parts[2];
  openSheet(name + ' — demo checkout',
    '<p class="demo-note">Demo checkout: no real payment is taken and no card/UPI details are asked for. Razorpay will be connected before launch.</p>' +
    '<div class="row-line"><span>' + esc(name) + ' (1 month)</span><strong>₹' + Number(price).toLocaleString('en-IN') + '</strong></div>' +
    '<div class="row-line"><span>Included minutes</span><strong>' + esc(minutes) + ' min</strong></div>' +
    '<div class="row-line"><span>Hidden charges</span><strong>₹0 — none</strong></div>' +
    '<div class="row-line"><span>Total today (demo)</span><strong>₹0</strong></div>' +
    '<p></p><button class="btn btn-gold" type="button" id="checkout-confirm">Confirm demo subscription</button>');
  $('checkout-confirm').addEventListener('click', function () {
    store(PLAN_KEY, JSON.stringify({ name: name, minutes: minutes, ts: Date.now() }));
    renderProfile();
    openSheet(name + ' active (demo)',
      '<p>Your demo ' + esc(name) + ' plan with ' + esc(minutes) +
      ' included minutes is active on this device. No real payment was taken.</p>' +
      '<button class="btn btn-gold" type="button" id="sheet-done">Done</button>');
    $('sheet-done').addEventListener('click', closeSheet);
  });
}
function openCall(name) {
  openSheet(t('call') + ' — ' + name,
    '<p class="demo-note">Demo: voice calling is not connected yet, so no real call is placed and nothing is charged.</p>' +
    '<p>When calling launches, the per-minute price will be shown before the call starts — no hidden charges, ever.</p>' +
    '<button class="btn btn-gold" type="button" id="call-to-chat">Start demo chat instead</button>');
  $('call-to-chat').addEventListener('click', function () { closeSheet(); openChat(name); });
}

/* ----- demo chat (general replies only, clearly labelled) ----- */
var chatName = '';
var chatTurn = 0;
var CHAT_REPLIES = [
  'Namaste. This is a demo chat, so I can only share general guidance — a real astrologer will give a personal reading once connected.',
  'In general, steady effort and patience serve most charts well. For anything precise, your exact birth date, time and place are needed.',
  'I cannot calculate a kundli or dasha in this demo, and AstroMitra will not guess one. The precise Lahiri engine is coming to this app.',
  'A gentle general suggestion: keep your routine regular, avoid major money commitments when rushed, and review details twice.',
  'Thank you for trying the demo. When live astrologers join, your chat stays anonymous and the per-minute price is shown upfront.'
];
function addBubble(text, who) {
  var div = document.createElement('div');
  div.className = 'bubble ' + who;
  div.textContent = text;
  $('chat-messages').appendChild(div);
  $('chat-messages').scrollTop = $('chat-messages').scrollHeight;
}
function openChat(name) {
  chatName = name; chatTurn = 0;
  $('chat-title').textContent = name;
  $('chat-messages').innerHTML = '';
  $('chat-overlay').hidden = false;
  addBubble('Namaste, I am ' + name + '. ' + CHAT_REPLIES[0], 'them');
  chatTurn = 1;
  setTimeout(function () { $('chat-input').focus(); }, 250);
}
$('chat-back').addEventListener('click', function () { $('chat-overlay').hidden = true; });
$('chat-form').addEventListener('submit', function (e) {
  e.preventDefault();
  var text = $('chat-input').value.trim();
  if (!text) return;
  $('chat-input').value = '';
  addBubble(text, 'me');
  setTimeout(function () {
    addBubble(CHAT_REPLIES[Math.min(chatTurn, CHAT_REPLIES.length - 1)], 'them');
    chatTurn += 1;
  }, 650);
});

/* delegated clicks: chat / call / plans / tools / filter chips */
document.addEventListener('click', function (e) {
  var el = e.target.closest ? e.target.closest('[data-chat],[data-call],[data-plan],[data-tool],[data-filter]') : null;
  if (!el) return;
  if (el.hasAttribute('data-chat')) openChat(el.getAttribute('data-chat'));
  else if (el.hasAttribute('data-call')) openCall(el.getAttribute('data-call'));
  else if (el.hasAttribute('data-plan')) openCheckout(el.getAttribute('data-plan'));
  else if (el.hasAttribute('data-tool')) openTool(el.getAttribute('data-tool'));
  else if (el.hasAttribute('data-filter')) { astroFilter = el.getAttribute('data-filter'); renderAstrologers(); }
});

$('logout-btn').addEventListener('click', function () {
  store(SESSION_KEY, null);
  show('login');
});
$('profile-reset').addEventListener('click', function () {
  store(SESSION_KEY, null);
  store(ONBOARDED_KEY, null);
  slideIndex = 0;
  updateOnboarding();
  show('onboarding');
});
window.addEventListener('pageshow', function () { checkForUpdate(); });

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
      if ($('profile-version')) $('profile-version').textContent = info.version;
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
  if ($('profile-install')) $('profile-install').hidden = false;
});
$('install-btn').addEventListener('click', function () {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  deferredInstall.userChoice.then(function () {
    deferredInstall = null;
    $('install-btn').hidden = true;
  });
});
if ($('profile-install')) $('profile-install').addEventListener('click', function () {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  deferredInstall.userChoice.then(function () {
    deferredInstall = null;
    $('install-btn').hidden = true;
    $('profile-install').hidden = true;
  });
});
window.addEventListener('appinstalled', function () {
  $('install-btn').hidden = true;
  if ($('profile-install')) $('profile-install').hidden = true;
});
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
