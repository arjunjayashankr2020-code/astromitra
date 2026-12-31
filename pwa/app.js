'use strict';
/* AstroMitra PWA v0.7.0 — native minimal redesign (tokens, bottom tab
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
  if (meta) meta.setAttribute('content', dark ? '#0e0f13' : '#fafaf8');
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
  toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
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
/* ---------- i18n (EN/HI/ML shell; strings mirror the original app) ---------- */
var I18N = {
  en: {
    tagline: "Talk to India's trusted astrologers", skip: 'Skip', next: 'Next',
    getStarted: 'Get started', demoMode: 'Demo mode',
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
    demoOtpLabel: 'Your demo OTP is', tapAutofill: 'Tap to autofill',
    verify: 'Verify & continue', resend: 'Resend OTP (demo)',
    resendIn: 'Resend OTP in {s}s', changeNumber: 'Change number',
    logout: 'Logout',
    invalidPhone: 'Please enter a valid 10-digit Indian mobile number.',
    invalidOtp: 'Wrong OTP. The demo OTP is 123456.',
    plansTitle: 'One plan. Every answer.',
    plansSub: 'Chat & call minutes included every month — no per-minute meter running.',
    freeFirst: 'First chat/call FREE', freeFirstSub: '5 minutes free with any astrologer · No card needed',
    talkNow: 'Talk now', viewPlans: 'View plans', comparePlans: 'Compare plans',
    plans: 'Mitra Plans', plansShort: 'Plans', astrologers: 'Astrologers',
    online: 'Online', offline: 'Offline', languages: 'Languages', language: 'Language',
    moreLangs: '+ 7 more Indian languages',
    featured: 'Featured astrologer', featuredSub: 'Our most-loved guide, live now',
    yearsExp: 'yrs exp', orders: 'orders', chat: 'Chat', call: 'Call',
    inPlansFrom: 'In plans from', perMonth: '/month', perMin: '/min',
    priorityVaishnav: 'Priority access to Vaishnav Panicker',
    demoAstroNote: 'Demo profile — chat here is a demo, no real astrologer is connected yet.',
    trustPromise: 'No app-scanning. No hidden charges.',
    trustPromiseSub: 'We never check which apps are on your phone, and every price is shown before you pay.',
    anonymousMode: 'Anonymous mode', inclGst: 'Prices include GST', deleteData: 'Delete my data',
    privacyTitle: 'Privacy promise',
    privacyBody: 'No app-scanning · No hidden charges · Anonymous chat · Price shown before you pay',
    searchAstro: 'Search astrologers, topics, languages…',
    services: 'Free services', freeKundli: 'Free Kundli', kundli: 'Kundli',
    kundliMatching: 'Kundli Matching', matching: 'Matching',
    dailyHoroscope: 'Daily Horoscope', panchang: 'Panchang',
    tarot: 'Tarot', numerology: 'Numerology', open: 'Open',
    live: 'Live', liveNow: 'Live now',
    rashiLabel: 'Your rashi (moon sign)',
    horoscopeNote: 'General daily guidance for everyone with this rashi — not a personal kundli reading.',
    panchangNote: 'Tithi, nakshatra and muhurta are calculated by the precise engine — not guessed in this demo.',
    topAstrologers: 'Top astrologers online', seeAll: 'See all',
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
    noResults: 'No astrologers match your filters yet.'
  },
  hi: {
    tagline: 'भारत के भरोसेमंद ज्योतिषियों से बात करें', skip: 'छोड़ें', next: 'आगे',
    getStarted: 'शुरू करें', demoMode: 'डेमो मोड',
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
    demoOtpLabel: 'आपका डेमो OTP है', tapAutofill: 'ऑटोफ़िल के लिए टैप करें',
    verify: 'सत्यापित करें और आगे बढ़ें', resend: 'OTP फिर भेजें (डेमो)',
    resendIn: '{s} सेकंड में OTP फिर भेजें', changeNumber: 'नंबर बदलें',
    logout: 'लॉगआउट',
    invalidPhone: 'कृपया सही 10 अंकों का भारतीय मोबाइल नंबर डालें।',
    invalidOtp: 'गलत OTP। डेमो OTP 123456 है।',
    plansTitle: 'एक प्लान। हर जवाब।',
    plansSub: 'हर महीने चैट व कॉल मिनट शामिल — प्रति-मिनट मीटर नहीं।',
    freeFirst: 'पहली चैट/कॉल बिल्कुल मुफ़्त', freeFirstSub: 'किसी भी ज्योतिषी के साथ 5 मिनट मुफ़्त · कार्ड की ज़रूरत नहीं',
    talkNow: 'अभी बात करें', viewPlans: 'प्लान देखें', comparePlans: 'प्लान तुलना',
    plans: 'मित्र प्लान', plansShort: 'प्लान', astrologers: 'ज्योतिषी',
    online: 'ऑनलाइन', offline: 'ऑफ़लाइन', languages: 'भाषाएँ', language: 'भाषा',
    moreLangs: '+ 7 अन्य भारतीय भाषाएँ',
    featured: 'प्रमुख ज्योतिषी', featuredSub: 'हमारे सबसे प्रिय मार्गदर्शक, अभी ऑनलाइन',
    yearsExp: 'वर्ष अनुभव', orders: 'ऑर्डर', chat: 'चैट', call: 'कॉल',
    inPlansFrom: 'प्लान में', perMonth: '/माह', perMin: '/मिनट',
    priorityVaishnav: 'वैष्णव पणिक्कर तक प्राथमिकता पहुँच',
    demoAstroNote: 'डेमो प्रोफ़ाइल — यहाँ चैट डेमो है, अभी कोई असली ज्योतिषी जुड़ा नहीं है।',
    trustPromise: 'कोई ऐप-स्कैनिंग नहीं। कोई छिपा शुल्क नहीं।',
    trustPromiseSub: 'हम कभी नहीं देखते कि आपके फ़ोन में कौन-से ऐप हैं, और हर कीमत भुगतान से पहले दिखती है।',
    anonymousMode: 'गुमनाम मोड', inclGst: 'कीमतों में GST शामिल', deleteData: 'मेरा डेटा हटाएँ',
    privacyTitle: 'गोपनीयता का वादा',
    privacyBody: 'कोई ऐप-स्कैनिंग नहीं · कोई छिपा शुल्क नहीं · गुमनाम चैट · भुगतान से पहले कीमत स्पष्ट',
    searchAstro: 'ज्योतिषी, विषय, भाषा खोजें…',
    services: 'मुफ़्त सेवाएँ', freeKundli: 'मुफ़्त कुंडली', kundli: 'कुंडली',
    kundliMatching: 'कुंडली मिलान', matching: 'मिलान',
    dailyHoroscope: 'दैनिक राशिफल', panchang: 'पंचांग',
    tarot: 'टैरो', numerology: 'अंक ज्योतिष', open: 'खोलें',
    live: 'लाइव', liveNow: 'अभी लाइव',
    rashiLabel: 'आपकी राशि (चन्द्र राशि)',
    horoscopeNote: 'इस राशि के सभी लोगों के लिए सामान्य दैनिक मार्गदर्शन — यह व्यक्तिगत कुंडली नहीं है।',
    panchangNote: 'तिथि, नक्षत्र और मुहूर्त सटीक इंजन से गणना होते हैं — इस डेमो में अनुमान नहीं लगाया जाता।',
    topAstrologers: 'ऑनलाइन शीर्ष ज्योतिषी', seeAll: 'सभी देखें',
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
    noResults: 'आपके फ़िल्टर से कोई ज्योतिषी मेल नहीं खाता।'
  },
  ml: {
    tagline: 'ഇന്ത്യയിലെ വിശ്വസ്ത ജ്യോതിഷികളോട് സംസാരിക്കൂ', skip: 'ഒഴിവാക്കുക', next: 'അടുത്തത്',
    getStarted: 'തുടങ്ങാം', demoMode: 'ഡെമോ മോഡ്',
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
    demoOtpLabel: 'നിങ്ങളുടെ ഡെമോ OTP', tapAutofill: 'ഓട്ടോഫില്ലിന് ടാപ്പ് ചെയ്യുക',
    verify: 'സ്ഥിരീകരിച്ച് തുടരുക', resend: 'OTP വീണ്ടും അയയ്ക്കുക (ഡെമോ)',
    resendIn: '{s} സെക്കൻഡിൽ OTP വീണ്ടും അയയ്ക്കുക', changeNumber: 'നമ്പർ മാറ്റുക',
    logout: 'ലോഗൗട്ട്',
    invalidPhone: 'സാധുവായ 10 അക്ക ഇന്ത്യൻ മൊബൈൽ നമ്പർ നൽകുക.',
    invalidOtp: 'തെറ്റായ OTP. ഡെമോ OTP 123456 ആണ്.',
    plansTitle: 'ഒരു പ്ലാൻ. എല്ലാ ഉത്തരങ്ങളും.',
    plansSub: 'എല്ലാ മാസവും ചാറ്റ് & കോൾ മിനിറ്റുകൾ ഉൾപ്പെടുന്നു — മിനിറ്റ് മീറ്റർ ഇല്ല.',
    freeFirst: 'ആദ്യ ചാറ്റ്/കോൾ സൗജന്യം', freeFirstSub: 'ഏത് ജ്യോതിഷിയോടും 5 മിനിറ്റ് സൗജന്യം · കാർഡ് വേണ്ട',
    talkNow: 'ഇപ്പോൾ സംസാരിക്കൂ', viewPlans: 'പ്ലാനുകൾ കാണുക', comparePlans: 'പ്ലാൻ താരതമ്യം',
    plans: 'മിത്ര പ്ലാനുകൾ', plansShort: 'പ്ലാനുകൾ', astrologers: 'ജ്യോതിഷികൾ',
    online: 'ഓൺലൈൻ', offline: 'ഓഫ്‌ലൈൻ', languages: 'ഭാഷകൾ', language: 'ഭാഷ',
    moreLangs: '+ 7 ഇന്ത്യൻ ഭാഷകൾ കൂടി',
    featured: 'പ്രമുഖ ജ്യോതിഷി', featuredSub: 'ഏറ്റവും പ്രിയപ്പെട്ട വഴികാട്ടി, ഇപ്പോൾ ലൈവ്',
    yearsExp: 'വർഷ പരിചയം', orders: 'ഓർഡറുകൾ', chat: 'ചാറ്റ്', call: 'കോൾ',
    inPlansFrom: 'പ്ലാനുകളിൽ', perMonth: '/മാസം', perMin: '/മിനിറ്റ്',
    priorityVaishnav: 'വൈഷ്ണവ് പണിക്കർക്ക് മുൻഗണന',
    demoAstroNote: 'ഡെമോ പ്രൊഫൈൽ — ഇവിടത്തെ ചാറ്റ് ഡെമോയാണ്, യഥാർത്ഥ ജ്യോതിഷി ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല.',
    trustPromise: 'ആപ്പ് സ്കാനിംഗ് ഇല്ല. മറഞ്ഞ ചാർജുകൾ ഇല്ല.',
    trustPromiseSub: 'നിങ്ങളുടെ ഫോണിൽ ഏത് ആപ്പുകളുണ്ടെന്ന് ഞങ്ങൾ ഒരിക്കലും നോക്കില്ല; എല്ലാ വിലയും അടയ്ക്കുന്നതിന് മുമ്പ് കാണാം.',
    anonymousMode: 'അജ്ഞാത മോഡ്', inclGst: 'വിലയിൽ GST ഉൾപ്പെടുന്നു', deleteData: 'എന്റെ ഡാറ്റ ഇല്ലാതാക്കുക',
    privacyTitle: 'സ്വകാര്യതാ വാഗ്ദാനം',
    privacyBody: 'ആപ്പ് സ്കാനിംഗ് ഇല്ല · മറഞ്ഞ ചാർജുകളില്ല · അജ്ഞാത ചാറ്റ് · പണം നൽകും മുമ്പ് വില വ്യക്തം',
    searchAstro: 'ജ്യോതിഷികളെയും വിഷയങ്ങളെയും തിരയുക…',
    services: 'സൗജന്യ സേവനങ്ങൾ', freeKundli: 'സൗജന്യ കുണ്ഡലി', kundli: 'കുണ്ഡലി',
    kundliMatching: 'ജാതക പൊരുത്തം', matching: 'പൊരുത്തം',
    dailyHoroscope: 'ദൈനംദിന രാശിഫലം', panchang: 'പഞ്ചാംഗം',
    tarot: 'ടാരോ', numerology: 'സംഖ്യാശാസ്ത്രം', open: 'തുറക്കുക',
    live: 'ലൈവ്', liveNow: 'ഇപ്പോൾ ലൈവ്',
    rashiLabel: 'നിങ്ങളുടെ രാശി (ചന്ദ്ര രാശി)',
    horoscopeNote: 'ഈ രാശിയിലുള്ള എല്ലാവർക്കുമുള്ള പൊതുവായ ദൈനംദിന മാർഗ്ഗനിർദ്ദേശം — വ്യക്തിഗത കുണ്ഡലി അല്ല.',
    panchangNote: 'തിഥി, നക്ഷത്രം, മുഹൂർത്തം എന്നിവ കൃത്യമായ എഞ്ചിൻ കണക്കാക്കുന്നു — ഈ ഡെമോയിൽ ഊഹിക്കുന്നില്ല.',
    topAstrologers: 'ഓൺലൈൻ ടോപ്പ് ജ്യോതിഷികൾ', seeAll: 'എല്ലാം കാണുക',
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
  if ($('profile-lang')) $('profile-lang').textContent = LANG_NAMES[lang];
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
['lang-select', 'lang-select-login', 'lang-select-profile'].forEach(function (id) {
  if ($(id)) $(id).addEventListener('change', function () { setLang(this.value); });
});

/* ---------- screens / flow state ---------- */
var SCREENS = ['splash', 'onboarding', 'login', 'otp', 'home'];
var currentScreen = 'splash';
var forceOnboarding = false;

function show(name) {
  currentScreen = name;
  SCREENS.forEach(function (s) { $('screen-' + s).hidden = s !== name; });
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
(function handleParams() {
  var q = new URLSearchParams(location.search);
  if (q.get('reset') === '1') { store(SESSION_KEY, null); store(ONBOARDED_KEY, null); }
  else if (q.get('logout') === '1') { store(SESSION_KEY, null); }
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
  if (!updateSettled && Date.now() - splashStarted < 3000) {
    setTimeout(tryLeaveSplash, 150);
    return;
  }
  afterSplash();
}
setTimeout(function () { splashReady = true; tryLeaveSplash(); }, 1200);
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
  $('send-otp').disabled = true;
  setTimeout(function () { $('send-otp').disabled = false; }, 600);
  clearOtp();
  updateOtpSub();
  startResendTimer();
  show('otp');
});
$('guest-btn').addEventListener('click', function () {
  store(SESSION_KEY, JSON.stringify({ type: 'guest', ts: Date.now() }));
  goHome();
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
    if (digits.length > 1) {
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
  $('verify-otp').disabled = true;
  setTimeout(function () {
    $('verify-otp').disabled = false;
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

/* ---------- home app data (mirrors the original app catalog) ---------- */
var LANG_NATIVE = { en: 'English', hi: 'हिन्दी', ml: 'മലയാളം', ta: 'தமிழ்', te: 'తెలుగు',
  kn: 'ಕನ್ನಡ', bn: 'বাংলা', mr: 'मराठी', gu: 'ગુજરાતી', pa: 'ਪੰਜਾਬੀ' };
var TOPICS = ['Career', 'Love', 'Marriage', 'Finance', 'Health', 'Education', 'Property'];
var ASTROLOGERS = [
  { name: 'Vaishnav Panicker', initials: 'VP', color: '#8a6a1c', expertise: ['Vedic', 'KP Astrology'], topics: ['Career', 'Marriage', 'Finance'], langs: ['ml', 'hi', 'en'], exp: 18, rating: 4.98, orders: 78420, price: 32, online: true, wait: 0, city: 'Palakkad, Kerala' },
  { name: 'Dr. Meera Nair', initials: 'MN', color: '#DB2777', expertise: ['Vedic', 'Nadi'], topics: ['Love', 'Marriage', 'Health'], langs: ['ml', 'en', 'ta'], exp: 15, rating: 4.95, orders: 61430, price: 41, online: true, wait: 2, city: 'Kochi' },
  { name: 'Tarot Ananya', initials: 'TA', color: '#9333EA', expertise: ['Tarot', 'Psychic'], topics: ['Love', 'Career'], langs: ['en', 'hi', 'bn'], exp: 9, rating: 4.88, orders: 38920, price: 27, online: true, wait: 0, city: 'Kolkata' },
  { name: 'Pandit Suresh Joshi', initials: 'SJ', color: '#EA580C', expertise: ['Vedic', 'Lal Kitab'], topics: ['Finance', 'Career', 'Property'], langs: ['mr', 'hi', 'en'], exp: 22, rating: 4.92, orders: 52140, price: 45, online: true, wait: 4, city: 'Pune' },
  { name: 'Jyotishi Karthik Iyer', initials: 'KI', color: '#0F766E', expertise: ['Vedic', 'Prashna'], topics: ['Marriage', 'Career', 'Education'], langs: ['ta', 'en', 'te'], exp: 14, rating: 4.90, orders: 29870, price: 36, online: true, wait: 1, city: 'Chennai' },
  { name: 'Astro Priya Sharma', initials: 'PS', color: '#E11D48', expertise: ['Vedic', 'Numerology'], topics: ['Love', 'Marriage', 'Health'], langs: ['hi', 'pa', 'en'], exp: 11, rating: 4.86, orders: 41260, price: 24, online: true, wait: 0, city: 'Delhi' },
  { name: 'Guru Venkatesh Rao', initials: 'VR', color: '#B45309', expertise: ['Vedic', 'Vastu'], topics: ['Property', 'Finance', 'Career'], langs: ['te', 'kn', 'en'], exp: 20, rating: 4.93, orders: 33780, price: 48, online: false, wait: 18, city: 'Hyderabad' },
  { name: 'Smt. Lakshmi Devi', initials: 'LD', color: '#7C2D12', expertise: ['Vedic', 'Palmistry'], topics: ['Health', 'Marriage', 'Finance'], langs: ['kn', 'ta', 'en'], exp: 25, rating: 4.97, orders: 72050, price: 52, online: true, wait: 6, city: 'Mysuru' },
  { name: 'Numerologist Arjun Mehta', initials: 'AM', color: '#1D4ED8', expertise: ['Numerology', 'Western'], topics: ['Career', 'Finance', 'Love'], langs: ['gu', 'hi', 'en'], exp: 10, rating: 4.84, orders: 21430, price: 29, online: true, wait: 0, city: 'Ahmedabad' },
  { name: 'Acharya Debabrata Sen', initials: 'DS', color: '#065F46', expertise: ['Vedic', 'KP Astrology'], topics: ['Education', 'Career', 'Health'], langs: ['bn', 'en', 'hi'], exp: 16, rating: 4.91, orders: 27640, price: 34, online: true, wait: 3, city: 'Siliguri' },
  { name: 'Tarot Simran Kaur', initials: 'SK', color: '#BE185D', expertise: ['Tarot', 'Psychic'], topics: ['Love', 'Marriage'], langs: ['pa', 'hi', 'en'], exp: 8, rating: 4.89, orders: 19870, price: 22, online: true, wait: 0, city: 'Ludhiana' },
  { name: 'Pandit Narayan Bhatt', initials: 'NB', color: '#854D0E', expertise: ['Vedic', 'Nadi'], topics: ['Career', 'Finance', 'Property'], langs: ['kn', 'ml', 'en'], exp: 19, rating: 4.90, orders: 31020, price: 39, online: false, wait: 25, city: 'Udupi' },
  { name: 'Astro Kavitha Reddy', initials: 'KR', color: '#9D174D', expertise: ['Vedic', 'Western'], topics: ['Love', 'Career', 'Health'], langs: ['te', 'en', 'hi'], exp: 12, rating: 4.87, orders: 25410, price: 31, online: true, wait: 1, city: 'Vijayawada' },
  { name: 'Acharya Vikram Singh', initials: 'VS', color: '#3730A3', expertise: ['Vedic', 'Lal Kitab'], topics: ['Finance', 'Career'], langs: ['hi', 'en'], exp: 13, rating: 4.85, orders: 44190, price: 26, online: true, wait: 0, city: 'Jaipur' },
  { name: 'Jyotishacharya Sunita Patil', initials: 'SP', color: '#C2410C', expertise: ['Vedic', 'Vastu'], topics: ['Marriage', 'Property', 'Health'], langs: ['mr', 'hi', 'en'], exp: 17, rating: 4.94, orders: 36540, price: 38, online: true, wait: 5, city: 'Nashik' },
  { name: 'Dr. Rajan Pillai', initials: 'RP', color: '#155E75', expertise: ['Nadi', 'Vedic'], topics: ['Health', 'Career', 'Education'], langs: ['ml', 'ta', 'en'], exp: 21, rating: 4.96, orders: 29810, price: 55, online: true, wait: 8, city: 'Thiruvananthapuram' },
  { name: 'Astro Hetal Shah', initials: 'HS', color: '#A21CAF', expertise: ['Numerology', 'Tarot'], topics: ['Love', 'Finance'], langs: ['gu', 'en', 'hi'], exp: 7, rating: 4.82, orders: 15230, price: 21, online: true, wait: 0, city: 'Surat' },
  { name: 'Pandit Harpreet Gill', initials: 'HG', color: '#166534', expertise: ['Vedic', 'Palmistry'], topics: ['Career', 'Property', 'Marriage'], langs: ['pa', 'hi', 'en'], exp: 15, rating: 4.90, orders: 22960, price: 33, online: false, wait: 30, city: 'Amritsar' }
];
var PLANS = [
  { id: 'jyoti', name: 'Mitra Jyoti', price: 299, minutes: 30, icon: 'sparkle', dark: false,
    features: ['featHoroscope', 'featKundli', 'featQueueStd', 'featProfiles1'] },
  { id: 'nakshatra', name: 'Mitra Nakshatra', price: 699, minutes: 120, icon: 'moon', dark: true, popular: true,
    features: ['featEverythingJyoti', 'featQueuePri', 'featMonthly', 'featPanchangAlerts', 'featProfiles3', 'featStore10'] },
  { id: 'rajayoga', name: 'Mitra Rajayoga', price: 1299, minutes: 300, icon: 'crown', dark: false,
    features: ['featEverythingNakshatra', 'priorityVaishnav', 'featDedicated', 'featProfilesUnlimited', 'featStore20', 'featRemedies'] }
];
var TEASERS = [
  'A steady day to finish one pending task before starting anything new. Keep conversations simple and kind.',
  'Money matters favour patience today — review before you commit, and avoid lending on impulse.',
  'Family time brings clarity. A short walk or quiet prayer can settle a restless mind.',
  'Work rewards preparation: list your top three priorities and protect time for the first one.',
  'A good day for learning something small and useful. Listen more than you speak in group settings.',
  'Health routines matter more than intensity today — regular meals, water and sleep go a long way.',
  'An old contact may resurface with useful news. Verify details before acting on them.'
];

var astroFilter = 'all';
var topicFilter = 'all';
var astroQuery = '';
function favourites() {
  try { return JSON.parse(read(FAV_KEY) || '[]'); } catch (e) { return []; }
}
function fmtOrders(n) {
  return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
}
function dayOfYear(d) {
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}
function locale() { return lang === 'hi' ? 'hi-IN' : lang === 'ml' ? 'ml-IN' : 'en-IN'; }

function renderHoroscope() {
  var sel = $('rashi-select');
  if (!sel.options.length) {
    SIGNS.forEach(function (s, i) {
      var o = document.createElement('option');
      o.value = i; o.textContent = s.vedic + ' (' + s.en + ')';
      sel.appendChild(o);
    });
    sel.value = read(RASHI_KEY) || '0';
  }
  var now = new Date();
  var dateStr = now.toLocaleDateString(locale(),
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('horoscope-date').textContent = dateStr;
  $('panchang-date').textContent = dateStr;
  var idx = parseInt(sel.value, 10) || 0;
  $('sign-grid').innerHTML = SIGNS.map(function (s, i) {
    return '<button type="button" class="sign-btn' + (i === idx ? ' active' : '') +
      '" data-sign="' + i + '" aria-label="' + esc(t('dailyHoroscope') + ' ' + s.vedic) +
      '" aria-pressed="' + (i === idx) + '"><span class="sign-sym" aria-hidden="true">' +
      s.symbol + '︎</span><span class="sign-name">' + s.vedic + '</span></button>';
  }).join('');
  var tIdx = (dayOfYear(now) + idx) % TEASERS.length;
  $('horoscope-text').textContent = SIGNS[idx].vedic + ' (' + SIGNS[idx].en + ') — ' + TEASERS[tIdx];
}
$('rashi-select').addEventListener('change', function () {
  store(RASHI_KEY, this.value); renderHoroscope();
});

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
    '" aria-label="Favourite ' + esc(a.name) + '" aria-pressed="' + fav + '">' + icon('heart') + '</button></div>' +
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
    '<span>' + esc(t('includedMinutes')) + ' · ₹' + a.price + esc(t('perMin')) + '</span></div>' +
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
  var q = astroQuery.trim().toLowerCase();
  var list = ASTROLOGERS.filter(function (a) {
    if (astroFilter !== 'all' && a.langs.indexOf(astroFilter) === -1) return false;
    if (topicFilter !== 'all' && a.topics.indexOf(topicFilter) === -1) return false;
    if (q) {
      var hay = (a.name + ' ' + a.city + ' ' + a.expertise.join(' ') + ' ' +
        a.topics.join(' ') + ' ' + a.langs.map(function (l) { return LANG_NATIVE[l]; }).join(' ')).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
  $('astro-list').innerHTML = list.length
    ? list.map(astroCard).join('')
    : '<div class="empty-state">' + icon('search') +
      '<p class="t-body">' + esc(t('noResults')) + '</p>' +
      '<button type="button" class="btn btn-secondary" id="clear-filters">' +
      esc(t('clearFilters')) + '</button></div>';
  var clearBtn = $('clear-filters');
  if (clearBtn) clearBtn.addEventListener('click', function () {
    astroFilter = 'all'; topicFilter = 'all'; astroQuery = '';
    $('astro-search').value = '';
    renderAstrologers();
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
      a.rating.toFixed(1) + '</span><span class="online-text">' + esc(t('liveNow')) +
      '</span></span></span>' + icon('chevron', 'muted') + '</button>';
  }).join('');
}
$('astro-search').addEventListener('input', function () {
  astroQuery = this.value; renderAstrologers();
});
$('home-search-btn').addEventListener('click', function () {
  switchView('astrologers');
  setTimeout(function () { $('astro-search').focus(); }, 250);
});

function planCard(p) {
  return '<article class="card plan-card' + (p.popular ? ' popular' : '') + '">' +
    (p.popular ? '<span class="featured-tag">' + esc(t('popular')) + '</span>' : '') +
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
    ' btn-block" data-plan="' + esc(p.name) + '|' + p.price + '|' + p.minutes + '">' +
    esc(t('subscribe')) + '</button></article>';
}
function renderPlans() {
  $('plans-stack').innerHTML = PLANS.map(planCard).join('');
}
function getPlan() {
  try { return JSON.parse(read(PLAN_KEY) || 'null'); } catch (e) { return null; }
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
    : t('greetSub');
  if (plan) $('free-pill').hidden = true;
  renderHoroscope();
  renderAstrologers();
  renderPlans();
  renderProfile();
}
var homeSkeletonShown = false;
function goHome() {
  renderHome();
  show('home');
  switchView('home');
  if (!homeSkeletonShown) {
    homeSkeletonShown = true;
    $('home-skeleton').hidden = false;
    $('home-content').hidden = true;
    setTimeout(function () {
      $('home-skeleton').hidden = true;
      $('home-content').hidden = false;
    }, 450);
  }
}
var VIEW_TITLES = { home: 'navHome', astrologers: 'astrologers', plans: 'plans', profile: 'profile' };
function switchView(view) {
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
  btn.addEventListener('click', function () { switchView(btn.getAttribute('data-view')); });
});

/* ----- demo sheet (checkout / tools / call / privacy) ----- */
function openSheet(title, bodyHtml, eyebrow) {
  $('sheet-title').textContent = title;
  $('sheet-eyebrow').textContent = eyebrow || 'AstroMitra';
  $('sheet-body').innerHTML = bodyHtml;
  $('sheet-overlay').hidden = false;
  setTimeout(function () { $('sheet-close').focus(); }, 60);
}
function closeSheet() { $('sheet-overlay').hidden = true; }
$('sheet-close').addEventListener('click', closeSheet);
$('sheet-overlay').addEventListener('click', function (e) {
  if (e.target === this) closeSheet();
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  if (!$('sheet-overlay').hidden) closeSheet();
  else if (!$('chat-overlay').hidden) $('chat-overlay').hidden = true;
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

var ENGINE_NOTE = 'The full Lahiri-sidereal engine is coming to this PWA. ' +
  'Until then AstroMitra will not fake a calculation — no chart, dasha or ' +
  'panchang value is invented here. Your details stay on this device only.';
function openTool(tool) {
  var titles = { kundli: t('freeKundli'), panchang: t('panchang'),
    matching: t('kundliMatching'), horoscope: t('dailyHoroscope'),
    tarot: t('tarot'), numerology: t('numerology') };
  var fields = '';
  if (tool === 'kundli') {
    fields = '<label class="field-label" for="tool-dob">Date of birth</label><input class="input" type="date" id="tool-dob">' +
      '<label class="field-label" for="tool-dob">Time of birth</label><input class="input" type="time" id="tool-tob">' +
      '<label class="field-label" for="tool-dob">Place of birth</label><input class="input" type="text" id="tool-place" placeholder="City, State" autocomplete="address-level2">';
  } else if (tool === 'panchang' || tool === 'horoscope') {
    fields = '<label class="field-label" for="tool-dob">Date</label><input class="input" type="date" id="tool-dob">';
  } else if (tool === 'matching') {
    fields = '<label class="field-label" for="tool-dob">Partner 1 — date of birth</label><input class="input" type="date" id="tool-dob">' +
      '<label class="field-label" for="tool-dob">Partner 2 — date of birth</label><input class="input" type="date" id="tool-dob2">';
  } else if (tool === 'numerology') {
    fields = '<label class="field-label" for="tool-dob">Date of birth</label><input class="input" type="date" id="tool-dob">';
  }
  openSheet(titles[tool] || tool,
    '<p>' + ENGINE_NOTE + '</p>' + fields +
    '<button class="btn btn-primary btn-block" type="button" id="tool-go">Continue (demo)</button>' +
    '<p class="t-caption muted" id="tool-out"></p>', t('services'));
  $('tool-go').addEventListener('click', function () {
    var d = $('tool-dob') && $('tool-dob').value;
    var extra = '';
    if ((tool === 'panchang' || tool === 'horoscope') && d) {
      extra = ' Selected date: ' + new Date(d + 'T00:00:00').toLocaleDateString('en-IN',
        { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) +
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
    '<p class="note">' + icon('lock') + '<span>Demo checkout: no real payment is taken and no card/UPI details are asked for. Razorpay will be connected before launch.</span></p>' +
    '<div class="row-line"><span>' + esc(name) + ' (1 month)</span><strong>₹' + Number(price).toLocaleString('en-IN') + '</strong></div>' +
    '<div class="row-line"><span>' + esc(t('includedMinutes')) + '</span><strong>' + esc(minutes) + ' min</strong></div>' +
    '<div class="row-line"><span>Hidden charges</span><strong>₹0 — none</strong></div>' +
    '<div class="row-line row-line-last"><span>Total today (demo)</span><strong>₹0</strong></div>' +
    '<button class="btn btn-primary btn-block" type="button" id="checkout-confirm">Confirm demo subscription</button>',
    t('plans'));
  $('checkout-confirm').addEventListener('click', function () {
    this.disabled = true;
    setTimeout(function () {
    store(PLAN_KEY, JSON.stringify({ name: name, minutes: minutes, ts: Date.now() }));
    renderHome();
    toast(t('planActivated').replace('{plan}', name));
    openSheet(name + ' active (demo)',
      '<p>Your demo ' + esc(name) + ' plan with ' + esc(minutes) +
      ' included minutes is active on this device. No real payment was taken.</p>' +
      '<button class="btn btn-primary btn-block" type="button" id="sheet-done">Done</button>', t('plans'));
    $('sheet-done').addEventListener('click', closeSheet);
    }, 600);
  });
}
function openCall(name) {
  openSheet(t('call') + ' — ' + name,
    '<p class="note">' + icon('lock') + '<span>Demo: voice calling is not connected yet, so no real call is placed and nothing is charged.</span></p>' +
    '<p>When calling launches, the per-minute price will be shown before the call starts — no hidden charges, ever.</p>' +
    '<button class="btn btn-primary btn-block" type="button" id="call-to-chat">Start demo chat instead</button>');
  $('call-to-chat').addEventListener('click', function () { closeSheet(); openChat(name); });
}
function openPrivacy() {
  openSheet(t('privacyTitle'),
    '<p><strong>' + esc(t('trustPromise')) + '</strong></p>' +
    '<p>' + esc(t('trustPromiseSub')) + '</p>' +
    '<div class="row-line"><span>' + esc(t('anonymousMode')) + '</span><strong>✓</strong></div>' +
    '<div class="row-line"><span>' + esc(t('inclGst')) + '</span><strong>✓</strong></div>' +
    '<div class="row-line row-line-last"><span>' + esc(t('deleteData')) + '</span><strong>✓</strong></div>' +
    '<p class="t-caption muted">Demo: your session, language and demo plan are stored only on this device (localStorage). No app-scanning, no hidden charges, and prices are shown before you pay.</p>' +
    '<button class="btn btn-primary btn-block" type="button" id="sheet-done">Done</button>', t('privacyTitle'));
  $('sheet-done').addEventListener('click', closeSheet);
}
['privacy-btn', 'privacy-card-2', 'privacy-card-3'].forEach(function (id) {
  if ($(id)) $(id).addEventListener('click', openPrivacy);
});

/* ----- demo chat (general replies only, clearly labelled) ----- */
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
  chatTurn = 0;
  $('chat-title').textContent = name;
  var astro = ASTROLOGERS.filter(function (a) { return a.name === name; })[0];
  $('chat-avatar').textContent = astro ? astro.initials : name.charAt(0);
  if (astro) $('chat-avatar').style.background = astro.color;
  $('chat-messages').innerHTML = '';
  $('chat-overlay').hidden = false;
  addBubble('Namaste, I am ' + name + '. ' + CHAT_REPLIES[0], 'them');
  chatTurn = 1;
  setTimeout(function () { $('chat-input').focus(); }, 250);
}
$('chat-back').addEventListener('click', function () { $('chat-overlay').hidden = true; });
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
    if (dx > 70) el.hidden = true;
  }, { passive: true });
})();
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

/* delegated clicks: nav shortcuts, chat/call/plans/tools/filters/favourites/signs */
document.addEventListener('click', function (e) {
  var el = e.target.closest
    ? e.target.closest('[data-goto],[data-chat],[data-call],[data-plan],[data-tool],[data-filter],[data-topic],[data-fav],[data-sign]')
    : null;
  if (!el) return;
  if (el.hasAttribute('data-goto')) switchView(el.getAttribute('data-goto'));
  else if (el.hasAttribute('data-sign')) {
    $('rashi-select').value = el.getAttribute('data-sign');
    store(RASHI_KEY, el.getAttribute('data-sign'));
    renderHoroscope();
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
  } else if (el.hasAttribute('data-chat')) { if (!el.disabled) openChat(el.getAttribute('data-chat')); }
  else if (el.hasAttribute('data-call')) { if (!el.disabled) openCall(el.getAttribute('data-call')); }
  else if (el.hasAttribute('data-plan')) openCheckout(el.getAttribute('data-plan'));
  else if (el.hasAttribute('data-tool')) openTool(el.getAttribute('data-tool'));
  else if (el.hasAttribute('data-filter')) { astroFilter = el.getAttribute('data-filter'); renderAstrologers(); }
  else if (el.hasAttribute('data-topic')) {
    topicFilter = el.getAttribute('data-topic');
    renderAstrologers();
  }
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
      if ($('profile-version')) $('profile-version').textContent = info.version;
      var seen = read(SEEN_KEY);
      if (!seen) { store(SEEN_KEY, info.version); return; }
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
  tryLeaveSplash();
});

/* ---------- install prompt ---------- */
var deferredInstall = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredInstall = e;
  $('install-btn').hidden = false;
  if ($('profile-install')) $('profile-install').hidden = false;
});
function promptInstall() {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  deferredInstall.userChoice.then(function () {
    deferredInstall = null;
    $('install-btn').hidden = true;
    if ($('profile-install')) $('profile-install').hidden = true;
  });
}
$('install-btn').addEventListener('click', promptInstall);
if ($('profile-install')) $('profile-install').addEventListener('click', promptInstall);
window.addEventListener('appinstalled', function () {
  $('install-btn').hidden = true;
  if ($('profile-install')) $('profile-install').hidden = true;
});
var isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
                   window.navigator.standalone === true;
var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
if (isIOS && !isStandalone) $('ios-hint').hidden = false;

/* ---------- offline hint ---------- */
function reflectOnline() {
  $('offline-hint').hidden = navigator.onLine;
  $('offline-banner').hidden = navigator.onLine;
}
window.addEventListener('online', function () { reflectOnline(); toast(t('backOnline')); checkForUpdate(); });
window.addEventListener('offline', reflectOnline);
$('offline-retry').addEventListener('click', function () { reflectOnline(); checkForUpdate(); });
reflectOnline();

applyLang();
checkForUpdate();
