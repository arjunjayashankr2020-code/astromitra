import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Check, Download, MoreVertical, RefreshCw, Share, Smartphone, Sparkles, WifiOff, X,
} from "lucide-react";
import { APP_RELEASE, type LangCode } from "../server/catalog";
import { api } from "./api";
import { logoUrl } from "./assets/logo";
const icon192 = "icons/icon-192.png";
const icon512 = "icons/icon-512.png";
const iconMaskable = "icons/icon-512-maskable.png";
const appleTouchIcon = "icons/icon-192.png";

/* Android + PWA layer, shared by every surface: the Android APK's WebView,
   the installed PWA, the browser share link and friend-review guests all
   run this same code.
   - Installable PWA: web app manifest (injected at runtime so icon URLs
     match the hashed build assets), theme/apple metas, install prompt
     (beforeinstallprompt on Android/Chrome, Share → Add to Home Screen
     guidance on iOS), offline screen. The service worker source lives in
     sw.js (app-shell caching, data/actions never cached) ready for
     production hosting/TWA; the Muse artifact bundler ships exactly one
     JS bundle, so it cannot be served as a separate root file from here —
     the app-level version check below is the update mechanism that works
     on every surface today.
   - Update popup on open: app-level version check that does NOT depend
     on service-worker events (which may never fire inside a WebView).
     On every open — and when the app returns to the foreground — the
     bundled version is compared with the server's `appRelease` version.
     If the server is newer, the luxury popup appears and "Update now"
     reloads to the latest build: updates arrive without reinstalling
     the APK or the PWA. After an update lands, a one-time "What's new"
     popup confirms the new version. */

export const APP_VERSION = APP_RELEASE.version;
const LAST_SEEN_KEY = "astromitra-last-seen-version";
const INSTALL_DISMISSED_KEY = "astromitra-install-dismissed-at";
const UPDATE_LATER_KEY = "astromitra-update-later-version";
const UPDATE_ATTEMPTED_KEY = "astromitra-update-attempted-version";
const INSTALL_NAG_DAYS = 14;

/* Captured at module load, before any action call creates the guest key:
   tells a returning user (who should see the one-time What's-new popup
   after this update) apart from a brand-new visitor. */
const hadPriorVisit = (() => {
  try {
    return Boolean(localStorage.getItem("astromitra-guest-key") || localStorage.getItem(LAST_SEEN_KEY));
  } catch { return false; }
})();

const en = {
  installTitle: "Install AstroMitra",
  installSub: "Add AstroMitra to your home screen for a full-screen app — faster opens, your kundlis always at hand.",
  installBtn: "Install app",
  notNow: "Not now",
  iosSteps: "Tap Share, then “Add to Home Screen”.",
  androidSteps: "Open the browser menu (⋮), then tap “Install app” or “Add to Home screen”.",
  installed: "AstroMitra is installed on this device.",
  androidApp: "You're using the AstroMitra Android app.",
  autoUpdateNote: "Updates arrive automatically when you open the app — no reinstall, no new APK.",
  updateTitle: "New version available",
  updatedTitle: "AstroMitra updated",
  whatsNew: "What's new",
  updateNow: "Update now",
  later: "Later",
  gotIt: "Got it",
  version: "Version",
  checkUpdates: "Check for updates",
  checking: "Checking…",
  upToDate: "You're on the latest version.",
  checkFailed: "Couldn't check right now. Check your connection and try again.",
  aboutTitle: "App & updates",
  offlineTitle: "You're offline",
  offlineSub: "Your kundlis and chats are safe. Reconnect to the internet to continue with live astrologers.",
  retry: "Retry",
  continueOffline: "Continue offline",
};
type PwaKey = keyof typeof en;
type Dict = Record<PwaKey, string>;

const hi: Dict = {
  installTitle: "AstroMitra इंस्टॉल करें",
  installSub: "फुल-स्क्रीन ऐप के लिए AstroMitra को होम स्क्रीन पर जोड़ें — तेज़ ओपन, आपकी कुंडलियाँ हमेशा पास।",
  installBtn: "ऐप इंस्टॉल करें",
  notNow: "अभी नहीं",
  iosSteps: "Share दबाएँ, फिर “Add to Home Screen” चुनें।",
  androidSteps: "ब्राउज़र मेनू (⋮) खोलें, फिर “Install app” या “Add to Home screen” दबाएँ।",
  installed: "AstroMitra इस डिवाइस पर इंस्टॉल है।",
  androidApp: "आप AstroMitra Android ऐप इस्तेमाल कर रहे हैं।",
  autoUpdateNote: "ऐप खोलते ही अपडेट अपने आप मिल जाते हैं — दोबारा इंस्टॉल या नया APK नहीं चाहिए।",
  updateTitle: "नया वर्शन उपलब्ध है",
  updatedTitle: "AstroMitra अपडेट हो गया",
  whatsNew: "क्या नया है",
  updateNow: "अभी अपडेट करें",
  later: "बाद में",
  gotIt: "समझ गया",
  version: "वर्शन",
  checkUpdates: "अपडेट जाँचें",
  checking: "जाँच रहे हैं…",
  upToDate: "आप सबसे नए वर्शन पर हैं।",
  checkFailed: "अभी जाँच नहीं हो सकी। कनेक्शन जाँचकर फिर कोशिश करें।",
  aboutTitle: "ऐप और अपडेट",
  offlineTitle: "आप ऑफ़लाइन हैं",
  offlineSub: "आपकी कुंडलियाँ और चैट सुरक्षित हैं। लाइव ज्योतिषियों से जारी रखने के लिए इंटरनेट से जुड़ें।",
  retry: "फिर कोशिश करें",
  continueOffline: "ऑफ़लाइन जारी रखें",
};

const ml: Dict = {
  installTitle: "AstroMitra ഇൻസ്റ്റാൾ ചെയ്യൂ",
  installSub: "ഫുൾ-സ്ക്രീൻ ആപ്പിനായി AstroMitra ഹോം സ്ക്രീനിൽ ചേർക്കൂ — വേഗത്തിൽ തുറക്കും, കുണ്ഡലികൾ എപ്പോഴും കൈയിൽ.",
  installBtn: "ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യൂ",
  notNow: "ഇപ്പോൾ വേണ്ട",
  iosSteps: "Share അമർത്തി “Add to Home Screen” തിരഞ്ഞെടുക്കൂ.",
  androidSteps: "ബ്രൗസർ മെനു (⋮) തുറന്ന് “Install app” അല്ലെങ്കിൽ “Add to Home screen” അമർത്തൂ.",
  installed: "AstroMitra ഈ ഉപകരണത്തിൽ ഇൻസ്റ്റാൾ ചെയ്തിട്ടുണ്ട്.",
  androidApp: "നിങ്ങൾ AstroMitra Android ആപ്പാണ് ഉപയോഗിക്കുന്നത്.",
  autoUpdateNote: "ആപ്പ് തുറക്കുമ്പോൾ തന്നെ അപ്ഡേറ്റുകൾ ലഭിക്കും — വീണ്ടും ഇൻസ്റ്റാൾ ചെയ്യുകയോ പുതിയ APK വേണ്ട.",
  updateTitle: "പുതിയ പതിപ്പ് ലഭ്യമാണ്",
  updatedTitle: "AstroMitra അപ്ഡേറ്റ് ചെയ്തു",
  whatsNew: "പുതിയതെന്ത്",
  updateNow: "ഇപ്പോൾ അപ്ഡേറ്റ് ചെയ്യൂ",
  later: "പിന്നീട്",
  gotIt: "മനസ്സിലായി",
  version: "പതിപ്പ്",
  checkUpdates: "അപ്ഡേറ്റുകൾ പരിശോധിക്കൂ",
  checking: "പരിശോധിക്കുന്നു…",
  upToDate: "നിങ്ങൾ ഏറ്റവും പുതിയ പതിപ്പിലാണ്.",
  checkFailed: "ഇപ്പോൾ പരിശോധിക്കാനായില്ല. കണക്ഷൻ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കൂ.",
  aboutTitle: "ആപ്പും അപ്ഡേറ്റുകളും",
  offlineTitle: "നിങ്ങൾ ഓഫ്‌ലൈനാണ്",
  offlineSub: "നിങ്ങളുടെ കുണ്ഡലികളും ചാറ്റുകളും സുരക്ഷിതമാണ്. ലൈവ് ജ്യോതിഷികളുമായി തുടരാൻ ഇന്റർനെറ്റിൽ വീണ്ടും ചേരൂ.",
  retry: "വീണ്ടും ശ്രമിക്കൂ",
  continueOffline: "ഓഫ്‌ലൈനായി തുടരൂ",
};

const ta: Dict = {
  installTitle: "AstroMitra-ஐ நிறுவுங்கள்",
  installSub: "முழுத்திரை ஆப்புக்காக AstroMitra-ஐ முகப்புத் திரையில் சேருங்கள் — வேகமாகத் திறக்கும், உங்கள் ஜாதகங்கள் எப்போதும் கையில்.",
  installBtn: "ஆப்பை நிறுவு",
  notNow: "இப்போது வேண்டாம்",
  iosSteps: "Share-ஐத் தட்டி, “Add to Home Screen” என்பதைத் தேர்ந்தெடுங்கள்.",
  androidSteps: "உலாவி மெனுவை (⋮) திறந்து “Install app” அல்லது “Add to Home screen” என்பதைத் தட்டுங்கள்.",
  installed: "AstroMitra இந்தச் சாதனத்தில் நிறுவப்பட்டுள்ளது.",
  androidApp: "நீங்கள் AstroMitra Android ஆப்பைப் பயன்படுத்துகிறீர்கள்.",
  autoUpdateNote: "ஆப்பைத் திறக்கும்போதே புதுப்பிப்புகள் வந்துவிடும் — மீண்டும் நிறுவவோ புதிய APK-யோ தேவையில்லை.",
  updateTitle: "புதிய பதிப்பு கிடைக்கிறது",
  updatedTitle: "AstroMitra புதுப்பிக்கப்பட்டது",
  whatsNew: "புதிதாக என்ன",
  updateNow: "இப்போதே புதுப்பி",
  later: "பிறகு",
  gotIt: "புரிந்தது",
  version: "பதிப்பு",
  checkUpdates: "புதுப்பிப்புகளைச் சரிபார்",
  checking: "சரிபார்க்கிறது…",
  upToDate: "நீங்கள் சமீபத்திய பதிப்பில் இருக்கிறீர்கள்.",
  checkFailed: "இப்போது சரிபார்க்க முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயலுங்கள்.",
  aboutTitle: "ஆப் & புதுப்பிப்புகள்",
  offlineTitle: "நீங்கள் ஆஃப்லைனில் இருக்கிறீர்கள்",
  offlineSub: "உங்கள் ஜாதகங்களும் அரட்டைகளும் பாதுகாப்பாக உள்ளன. நேரடி ஜோதிடர்களுடன் தொடர இணையத்தில் மீண்டும் இணையுங்கள்.",
  retry: "மீண்டும் முயல்",
  continueOffline: "ஆஃப்லைனில் தொடர்",
};

const te: Dict = {
  installTitle: "AstroMitra ఇన్‌స్టాల్ చేయండి",
  installSub: "ఫుల్-స్క్రీన్ యాప్ కోసం AstroMitraను హోమ్ స్క్రీన్‌కు జోడించండి — వేగంగా తెరుచుకుంటుంది, మీ కుండలులు ఎప్పుడూ చేతిలో.",
  installBtn: "యాప్ ఇన్‌స్టాల్ చేయండి",
  notNow: "ఇప్పుడు వద్దు",
  iosSteps: "Share నొక్కి, “Add to Home Screen” ఎంచుకోండి.",
  androidSteps: "బ్రౌజర్ మెనూ (⋮) తెరిచి “Install app” లేదా “Add to Home screen” నొక్కండి.",
  installed: "AstroMitra ఈ పరికరంలో ఇన్‌స్టాల్ అయింది.",
  androidApp: "మీరు AstroMitra Android యాప్ వాడుతున్నారు.",
  autoUpdateNote: "యాప్ తెరిచినప్పుడే అప్‌డేట్లు వస్తాయి — మళ్లీ ఇన్‌స్టాల్ చేయడం లేదా కొత్త APK అవసరం లేదు.",
  updateTitle: "కొత్త వెర్షన్ అందుబాటులో ఉంది",
  updatedTitle: "AstroMitra అప్‌డేట్ అయింది",
  whatsNew: "కొత్తది ఏమిటి",
  updateNow: "ఇప్పుడే అప్‌డేట్ చేయండి",
  later: "తర్వాత",
  gotIt: "అర్థమైంది",
  version: "వెర్షన్",
  checkUpdates: "అప్‌డేట్ల కోసం చూడండి",
  checking: "చూస్తోంది…",
  upToDate: "మీరు తాజా వెర్షన్‌లో ఉన్నారు.",
  checkFailed: "ఇప్పుడు చూడలేకపోయాం. కనెక్షన్ చూసి మళ్లీ ప్రయత్నించండి.",
  aboutTitle: "యాప్ & అప్‌డేట్లు",
  offlineTitle: "మీరు ఆఫ్‌లైన్‌లో ఉన్నారు",
  offlineSub: "మీ కుండలులు, చాట్‌లు సురక్షితం. లైవ్ జ్యోతిష్కులతో కొనసాగడానికి ఇంటర్నెట్‌కు మళ్లీ కనెక్ట్ అవ్వండి.",
  retry: "మళ్లీ ప్రయత్నించండి",
  continueOffline: "ఆఫ్‌లైన్‌లో కొనసాగించండి",
};

const kn: Dict = {
  installTitle: "AstroMitra ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ",
  installSub: "ಫುಲ್-ಸ್ಕ್ರೀನ್ ಆಪ್‌ಗಾಗಿ AstroMitra ಅನ್ನು ಹೋಮ್ ಸ್ಕ್ರೀನ್‌ಗೆ ಸೇರಿಸಿ — ವೇಗವಾಗಿ ತೆರೆಯುತ್ತದೆ, ನಿಮ್ಮ ಕುಂಡಲಿಗಳು ಯಾವಾಗಲೂ ಕೈಯಲ್ಲಿ.",
  installBtn: "ಆಪ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ",
  notNow: "ಈಗ ಬೇಡ",
  iosSteps: "Share ಒತ್ತಿ, “Add to Home Screen” ಆಯ್ಕೆಮಾಡಿ.",
  androidSteps: "ಬ್ರೌಸರ್ ಮೆನು (⋮) ತೆರೆದು “Install app” ಅಥವಾ “Add to Home screen” ಒತ್ತಿ.",
  installed: "AstroMitra ಈ ಸಾಧನದಲ್ಲಿ ಇನ್‌ಸ್ಟಾಲ್ ಆಗಿದೆ.",
  androidApp: "ನೀವು AstroMitra Android ಆಪ್ ಬಳಸುತ್ತಿದ್ದೀರಿ.",
  autoUpdateNote: "ಆಪ್ ತೆರೆದಾಗಲೇ ಅಪ್‌ಡೇಟ್‌ಗಳು ಬರುತ್ತವೆ — ಮತ್ತೆ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡುವುದು ಅಥವಾ ಹೊಸ APK ಬೇಕಾಗಿಲ್ಲ.",
  updateTitle: "ಹೊಸ ಆವೃತ್ತಿ ಲಭ್ಯವಿದೆ",
  updatedTitle: "AstroMitra ಅಪ್‌ಡೇಟ್ ಆಗಿದೆ",
  whatsNew: "ಹೊಸದೇನು",
  updateNow: "ಈಗಲೇ ಅಪ್‌ಡೇಟ್ ಮಾಡಿ",
  later: "ನಂತರ",
  gotIt: "ಅರ್ಥವಾಯಿತು",
  version: "ಆವೃತ್ತಿ",
  checkUpdates: "ಅಪ್‌ಡೇಟ್‌ಗಳನ್ನು ಪರಿಶೀಲಿಸಿ",
  checking: "ಪರಿಶೀಲಿಸುತ್ತಿದೆ…",
  upToDate: "ನೀವು ಇತ್ತೀಚಿನ ಆವೃತ್ತಿಯಲ್ಲಿದ್ದೀರಿ.",
  checkFailed: "ಈಗ ಪರಿಶೀಲಿಸಲಾಗಲಿಲ್ಲ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  aboutTitle: "ಆಪ್ & ಅಪ್‌ಡೇಟ್‌ಗಳು",
  offlineTitle: "ನೀವು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದ್ದೀರಿ",
  offlineSub: "ನಿಮ್ಮ ಕುಂಡಲಿಗಳು ಮತ್ತು ಚಾಟ್‌ಗಳು ಸುರಕ್ಷಿತ. ಲೈವ್ ಜ್ಯೋತಿಷಿಗಳೊಂದಿಗೆ ಮುಂದುವರಿಯಲು ಇಂಟರ್ನೆಟ್‌ಗೆ ಮತ್ತೆ ಸಂಪರ್ಕಿಸಿ.",
  retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
  continueOffline: "ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಮುಂದುವರಿಯಿರಿ",
};

const bn: Dict = {
  installTitle: "AstroMitra ইনস্টল করুন",
  installSub: "ফুল-স্ক্রিন অ্যাপের জন্য AstroMitra হোম স্ক্রিনে যোগ করুন — দ্রুত খুলবে, আপনার কুণ্ডলী সবসময় হাতে।",
  installBtn: "অ্যাপ ইনস্টল করুন",
  notNow: "এখন নয়",
  iosSteps: "Share চাপুন, তারপর “Add to Home Screen” বেছে নিন।",
  androidSteps: "ব্রাউজার মেনু (⋮) খুলে “Install app” বা “Add to Home screen” চাপুন।",
  installed: "AstroMitra এই ডিভাইসে ইনস্টল করা আছে।",
  androidApp: "আপনি AstroMitra Android অ্যাপ ব্যবহার করছেন।",
  autoUpdateNote: "অ্যাপ খুললেই আপডেট চলে আসে — আবার ইনস্টল বা নতুন APK লাগবে না।",
  updateTitle: "নতুন সংস্করণ পাওয়া যাচ্ছে",
  updatedTitle: "AstroMitra আপডেট হয়েছে",
  whatsNew: "নতুন কী",
  updateNow: "এখনই আপডেট করুন",
  later: "পরে",
  gotIt: "বুঝেছি",
  version: "সংস্করণ",
  checkUpdates: "আপডেট দেখুন",
  checking: "দেখা হচ্ছে…",
  upToDate: "আপনি সর্বশেষ সংস্করণে আছেন।",
  checkFailed: "এখন দেখা যাচ্ছে না। সংযোগ দেখে আবার চেষ্টা করুন।",
  aboutTitle: "অ্যাপ ও আপডেট",
  offlineTitle: "আপনি অফলাইন",
  offlineSub: "আপনার কুণ্ডলী ও চ্যাট নিরাপদ। লাইভ জ্যোতিষীদের সঙ্গে চালিয়ে যেতে ইন্টারনেটে আবার যুক্ত হোন।",
  retry: "আবার চেষ্টা করুন",
  continueOffline: "অফলাইনে চালিয়ে যান",
};

const mr: Dict = {
  installTitle: "AstroMitra इन्स्टॉल करा",
  installSub: "फुल-स्क्रीन अॅपसाठी AstroMitra होम स्क्रीनवर जोडा — जलद उघडेल, तुमच्या कुंडल्या नेहमी हातात.",
  installBtn: "अॅप इन्स्टॉल करा",
  notNow: "आता नको",
  iosSteps: "Share दाबा, मग “Add to Home Screen” निवडा.",
  androidSteps: "ब्राउझर मेनू (⋮) उघडा आणि “Install app” किंवा “Add to Home screen” दाबा.",
  installed: "AstroMitra या डिव्हाइसवर इन्स्टॉल आहे.",
  androidApp: "तुम्ही AstroMitra Android अॅप वापरत आहात.",
  autoUpdateNote: "अॅप उघडताच अपडेट्स येतात — पुन्हा इन्स्टॉल किंवा नवीन APK लागत नाही.",
  updateTitle: "नवीन आवृत्ती उपलब्ध आहे",
  updatedTitle: "AstroMitra अपडेट झाले",
  whatsNew: "नवीन काय",
  updateNow: "आताच अपडेट करा",
  later: "नंतर",
  gotIt: "समजले",
  version: "आवृत्ती",
  checkUpdates: "अपडेट तपासा",
  checking: "तपासत आहे…",
  upToDate: "तुम्ही सर्वात नवीन आवृत्तीवर आहात.",
  checkFailed: "आता तपासता आले नाही. कनेक्शन तपासून पुन्हा प्रयत्न करा.",
  aboutTitle: "अॅप आणि अपडेट्स",
  offlineTitle: "तुम्ही ऑफलाइन आहात",
  offlineSub: "तुमच्या कुंडल्या आणि चॅट सुरक्षित आहेत. लाइव्ह ज्योतिषांसोबत पुढे जाण्यासाठी इंटरनेटशी पुन्हा जोडा.",
  retry: "पुन्हा प्रयत्न करा",
  continueOffline: "ऑफलाइन सुरू ठेवा",
};

const gu: Dict = {
  installTitle: "AstroMitra ઇન્સ્ટોલ કરો",
  installSub: "ફુલ-સ્ક્રીન એપ માટે AstroMitra હોમ સ્ક્રીન પર ઉમેરો — ઝડપથી ખુલશે, તમારી કુંડળીઓ હંમેશા હાથમાં.",
  installBtn: "એપ ઇન્સ્ટોલ કરો",
  notNow: "અત્યારે નહીં",
  iosSteps: "Share દબાવો, પછી “Add to Home Screen” પસંદ કરો.",
  androidSteps: "બ્રાઉઝર મેનૂ (⋮) ખોલો અને “Install app” અથવા “Add to Home screen” દબાવો.",
  installed: "AstroMitra આ ડિવાઇસ પર ઇન્સ્ટોલ છે.",
  androidApp: "તમે AstroMitra Android એપ વાપરી રહ્યા છો.",
  autoUpdateNote: "એપ ખોલતાં જ અપડેટ મળી જાય છે — ફરી ઇન્સ્ટોલ કે નવી APK ની જરૂર નથી.",
  updateTitle: "નવું વર્ઝન ઉપલબ્ધ છે",
  updatedTitle: "AstroMitra અપડેટ થયું",
  whatsNew: "નવું શું છે",
  updateNow: "અત્યારે અપડેટ કરો",
  later: "પછી",
  gotIt: "સમજાઈ ગયું",
  version: "વર્ઝન",
  checkUpdates: "અપડેટ તપાસો",
  checking: "તપાસી રહ્યા છીએ…",
  upToDate: "તમે સૌથી નવા વર્ઝન પર છો.",
  checkFailed: "અત્યારે તપાસી શકાયું નહીં. કનેક્શન તપાસી ફરી પ્રયાસ કરો.",
  aboutTitle: "એપ અને અપડેટ્સ",
  offlineTitle: "તમે ઑફલાઇન છો",
  offlineSub: "તમારી કુંડળીઓ અને ચેટ સુરક્ષિત છે. લાઇવ જ્યોતિષીઓ સાથે આગળ વધવા ઇન્ટરનેટ સાથે ફરી જોડાઓ.",
  retry: "ફરી પ્રયાસ કરો",
  continueOffline: "ઑફલાઇન ચાલુ રાખો",
};

const pa: Dict = {
  installTitle: "AstroMitra ਇੰਸਟਾਲ ਕਰੋ",
  installSub: "ਫੁੱਲ-ਸਕਰੀਨ ਐਪ ਲਈ AstroMitra ਹੋਮ ਸਕਰੀਨ 'ਤੇ ਜੋੜੋ — ਤੇਜ਼ ਖੁੱਲ੍ਹੇਗੀ, ਤੁਹਾਡੀਆਂ ਕੁੰਡਲੀਆਂ ਹਮੇਸ਼ਾ ਹੱਥ ਵਿੱਚ।",
  installBtn: "ਐਪ ਇੰਸਟਾਲ ਕਰੋ",
  notNow: "ਹੁਣ ਨਹੀਂ",
  iosSteps: "Share ਦਬਾਓ, ਫਿਰ “Add to Home Screen” ਚੁਣੋ।",
  androidSteps: "ਬ੍ਰਾਊਜ਼ਰ ਮੀਨੂ (⋮) ਖੋਲ੍ਹੋ ਅਤੇ “Install app” ਜਾਂ “Add to Home screen” ਦਬਾਓ।",
  installed: "AstroMitra ਇਸ ਡਿਵਾਈਸ 'ਤੇ ਇੰਸਟਾਲ ਹੈ।",
  androidApp: "ਤੁਸੀਂ AstroMitra Android ਐਪ ਵਰਤ ਰਹੇ ਹੋ।",
  autoUpdateNote: "ਐਪ ਖੋਲ੍ਹਦੇ ਹੀ ਅਪਡੇਟ ਮਿਲ ਜਾਂਦੇ ਹਨ — ਮੁੜ ਇੰਸਟਾਲ ਜਾਂ ਨਵੀਂ APK ਨਹੀਂ ਚਾਹੀਦੀ।",
  updateTitle: "ਨਵਾਂ ਵਰਜ਼ਨ ਉਪਲਬਧ ਹੈ",
  updatedTitle: "AstroMitra ਅਪਡੇਟ ਹੋ ਗਿਆ",
  whatsNew: "ਨਵਾਂ ਕੀ ਹੈ",
  updateNow: "ਹੁਣੇ ਅਪਡੇਟ ਕਰੋ",
  later: "ਬਾਅਦ ਵਿੱਚ",
  gotIt: "ਸਮਝ ਗਿਆ",
  version: "ਵਰਜ਼ਨ",
  checkUpdates: "ਅਪਡੇਟ ਜਾਂਚੋ",
  checking: "ਜਾਂਚ ਰਹੇ ਹਾਂ…",
  upToDate: "ਤੁਸੀਂ ਸਭ ਤੋਂ ਨਵੇਂ ਵਰਜ਼ਨ 'ਤੇ ਹੋ।",
  checkFailed: "ਹੁਣ ਜਾਂਚ ਨਹੀਂ ਹੋ ਸਕੀ। ਕਨੈਕਸ਼ਨ ਜਾਂਚ ਕੇ ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
  aboutTitle: "ਐਪ ਅਤੇ ਅਪਡੇਟ",
  offlineTitle: "ਤੁਸੀਂ ਆਫ਼ਲਾਈਨ ਹੋ",
  offlineSub: "ਤੁਹਾਡੀਆਂ ਕੁੰਡਲੀਆਂ ਅਤੇ ਚੈਟ ਸੁਰੱਖਿਅਤ ਹਨ। ਲਾਈਵ ਜੋਤਸ਼ੀਆਂ ਨਾਲ ਜਾਰੀ ਰੱਖਣ ਲਈ ਇੰਟਰਨੈੱਟ ਨਾਲ ਮੁੜ ਜੁੜੋ।",
  retry: "ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ",
  continueOffline: "ਆਫ਼ਲਾਈਨ ਜਾਰੀ ਰੱਖੋ",
};

const STRINGS: Record<LangCode, Dict> = { en, hi, ml, ta, te, kn, bn, mr, gu, pa };
export const pwaT = (lang: LangCode, key: PwaKey): string => STRINGS[lang]?.[key] ?? en[key];

/* ---------- tiny shared store (manager + profile card) ---------- */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
interface UpdateInfo { kind: "available" | "updated"; version: string; whatsNew?: string }
interface PwaState {
  canInstall: boolean;
  installed: boolean;
  update: UpdateInfo | null;
  offline: boolean;
  checking: boolean;
  lastCheck: "uptodate" | "failed" | null;
}
let state: PwaState = {
  canInstall: false, installed: false, update: null,
  /* Starts online: navigator.onLine alone false-positives (captive
     portals, lockdowns). The offline screen shows on a real offline
     event, or when the version check fails while the browser also
     reports offline; any successful check clears it. */
  offline: false,
  checking: false, lastCheck: null,
};
const listeners = new Set<() => void>();
function setState(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
function usePwaState(): PwaState {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    () => state,
  );
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let lastCheckAt = 0;

export const isAndroidWebView = (): boolean =>
  typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent) && /;\s*wv\)/.test(navigator.userAgent);
const isIosSafari = (): boolean => {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))
    && !/CriOS|FxiOS|EdgiOS/i.test(ua);
};
const isStandalone = (): boolean =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function sessionLaterVersion(): string | null {
  try { return sessionStorage.getItem(UPDATE_LATER_KEY); } catch { return null; }
}

/* The reliable update check: server version vs bundled version.
   Runs on every open and on foreground return, in Android WebView,
   PWA and browser alike — no service-worker event required. */
export async function checkForUpdates(lang: LangCode, manual = false): Promise<void> {
  const now = Date.now();
  if (!manual && now - lastCheckAt < 60_000) return;
  lastCheckAt = now;
  if (manual) setState({ checking: true, lastCheck: null });
  try {
    const release = await api.appRelease({ language: lang });
    if (state.offline) setState({ offline: false });
    if (compareVersions(release.version, APP_VERSION) > 0) {
      let attempted: string | null = null;
        try { attempted = sessionStorage.getItem(UPDATE_ATTEMPTED_KEY); } catch { /* private mode */ }
        /* Anti-loop guard: if Update now was already tapped for this
           version and the running bundle is still older (version-marker
           mismatch), never trap the user behind the popup again. */
        if (manual || (sessionLaterVersion() !== release.version && attempted !== release.version)) {
        setState({ update: { kind: "available", version: release.version, whatsNew: release.whatsNew } });
      }
      if (manual) setState({ checking: false });
    } else if (manual) {
      setState({ checking: false, lastCheck: "uptodate" });
    }
  } catch {
    if (typeof navigator !== "undefined" && !navigator.onLine) setState({ offline: true });
    if (manual) setState({ checking: false, lastCheck: "failed" });
  }
}

function applyUpdate() {
  try { sessionStorage.setItem(UPDATE_ATTEMPTED_KEY, state.update?.version ?? APP_VERSION); } catch { /* private mode */ }
  if (isAndroidWebView()) {
    /* Cache-busting replace inside the APK WebView so the latest build
       loads immediately — same APK, no reinstall. Hash (share key) kept. */
    const url = new URL(window.location.href);
    url.searchParams.set("_amv", state.update?.version ?? APP_VERSION);
    window.location.replace(url.toString());
    return;
  }
  window.location.reload();
}

function dismissUpdate() {
  const update = state.update;
  if (update?.kind === "updated") {
    try { localStorage.setItem(LAST_SEEN_KEY, APP_VERSION); } catch { /* private mode */ }
  } else if (update) {
    try { sessionStorage.setItem(UPDATE_LATER_KEY, update.version); } catch { /* private mode */ }
  }
  setState({ update: null });
}

async function promptInstall() {
  if (!deferredPrompt) return;
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  setState({ canInstall: false });
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") setState({ installed: true });
  } catch { /* prompt unavailable; guidance text remains in Profile */ }
}

function dismissInstall() {
  try { localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now())); } catch { /* private mode */ }
}
function installDismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(INSTALL_DISMISSED_KEY) ?? 0);
    return at > 0 && Date.now() - at < INSTALL_NAG_DAYS * 24 * 60 * 60 * 1000;
  } catch { return false; }
}

/* ---------- manifest + metas ---------- */
function injectManifestAndMetas(lang: LangCode) {
  const abs = (path: string) => new URL(path, window.location.href).href;
  const base = new URL(".", window.location.href);
  const manifest = {
    id: base.href,
    name: "AstroMitra",
    short_name: "AstroMitra",
    description: "Kerala's own Malayalam jyotisham — Guruji speaks with you in Malayalam, chat and voice. Privacy-first, subscription plans.",
    lang,
    dir: "ltr",
    start_url: window.location.origin + window.location.pathname,
    scope: base.href,
    display: "standalone",
    orientation: "portrait-primary",
    theme_color: "#081226",
    background_color: "#081226",
    categories: ["lifestyle", "entertainment"],
    icons: [
      { src: abs(icon192), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: abs(icon512), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: abs(iconMaskable), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  try {
    const blobUrl = URL.createObjectURL(
      new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" }),
    );
    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) { link = document.createElement("link"); link.rel = "manifest"; document.head.appendChild(link); }
    link.href = blobUrl;
  } catch { /* static manifest.webmanifest link in index.html remains */ }

  const metas: Array<[string, string]> = [
    ["theme-color", "#081226"],
    ["mobile-web-app-capable", "yes"],
    ["apple-mobile-web-app-capable", "yes"],
    ["apple-mobile-web-app-status-bar-style", "black-translucent"],
    ["apple-mobile-web-app-title", "AstroMitra"],
  ];
  for (const [name, content] of metas) {
    let meta = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
    if (!meta) { meta = document.createElement("meta"); meta.name = name; document.head.appendChild(meta); }
    meta.content = content;
  }
  let appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (!appleIcon) {
    appleIcon = document.createElement("link");
    appleIcon.rel = "apple-touch-icon";
    document.head.appendChild(appleIcon);
  }
  appleIcon.href = abs(appleTouchIcon);
}


/* ---------- manager: popup, install banner, offline screen ---------- */
export function PwaManager({ lang }: { lang: LangCode }) {
  const pwa = usePwaState();
  const [bannerReady, setBannerReady] = useState(false);
  const [installHidden, setInstallHidden] = useState(false);
  const [offlineHidden, setOfflineHidden] = useState(false);

  useEffect(() => {
    injectManifestAndMetas(lang);
    if (isStandalone()) setState({ installed: true });

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      setState({ canInstall: true });
    };
    const onInstalled = () => { deferredPrompt = null; setState({ canInstall: false, installed: true }); };
    const onOnline = () => { setState({ offline: false }); setOfflineHidden(false); void checkForUpdates(lang); };
    const onOffline = () => setState({ offline: true });
    const onVisibility = () => {
      if (document.visibilityState === "visible") void checkForUpdates(lang);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibility);

    /* One-time What's-new popup after an update has landed (returning
       users only — brand-new visitors are not greeted with it). */
    const whatsNewTimer = window.setTimeout(() => {
      let lastSeen: string | null = null;
      try { lastSeen = localStorage.getItem(LAST_SEEN_KEY); } catch { /* private mode */ }
      if (!lastSeen && !hadPriorVisit) {
        try { localStorage.setItem(LAST_SEEN_KEY, APP_VERSION); } catch { /* private mode */ }
      } else if (!lastSeen || compareVersions(APP_VERSION, lastSeen) > 0) {
        if (!state.update) setState({ update: { kind: "updated", version: APP_VERSION } });
      }
    }, 900);

    /* Version check on every open (Android WebView + PWA + browser). */
    const checkTimer = window.setTimeout(() => { void checkForUpdates(lang); }, 600);
    const bannerTimer = window.setTimeout(() => setBannerReady(true), 2500);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearTimeout(whatsNewTimer);
      window.clearTimeout(checkTimer);
      window.clearTimeout(bannerTimer);
    };
    // Mount-once wiring; language is read fresh by the check below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Keep the popup's What's-new line in the chosen language. */
  const prevLang = useRef(lang);
  useEffect(() => {
    if (prevLang.current === lang) return;
    prevLang.current = lang;
    if (state.update?.kind === "available") void checkForUpdates(lang, true);
  }, [lang]);

  const showInstallBanner = bannerReady && !installHidden && !pwa.update && !pwa.installed
    && !isStandalone() && !isAndroidWebView() && !installDismissedRecently()
    && (pwa.canInstall || isIosSafari());

  return (
    <>
      {showInstallBanner && (
        <div className="lux-panel rise fixed inset-x-3 bottom-24 z-40 overflow-hidden rounded-[24px] p-4 text-white sm:right-6 sm:left-auto sm:w-96"
          role="region" aria-label={pwaT(lang, "installTitle")}>
          <div className="relative flex items-start gap-3">
            <img src={logoUrl} alt="" aria-hidden width={48} height={48}
              className="shrink-0 rounded-full object-cover ring-1 ring-[#c9a227]/70" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-[16px] font-extrabold">{pwaT(lang, "installTitle")}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-[#d8cff2]">
                {pwa.canInstall ? pwaT(lang, "installSub") : pwaT(lang, "iosSteps")}
              </p>
              {pwa.canInstall && (
                <button type="button" onClick={() => { void promptInstall(); }}
                  aria-label={pwaT(lang, "installBtn")}
                  className="btn-gold mt-3 flex h-10 items-center gap-2 rounded-full px-5 font-display text-sm font-extrabold">
                  <Download size={16} /> {pwaT(lang, "installBtn")}
                </button>
              )}
            </div>
            <button type="button" aria-label={pwaT(lang, "notNow")}
              onClick={() => { dismissInstall(); setInstallHidden(true); }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/12 ring-1 ring-white/25">
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {pwa.offline && !offlineHidden && !pwa.update && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-4 sm:items-center"
          role="alertdialog" aria-modal="true" aria-label={pwaT(lang, "offlineTitle")}>
          <div className="lux-panel reveal relative w-full max-w-md overflow-hidden rounded-[28px] p-6 text-center text-white">
            <div className="relative">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/10 ring-1 ring-[#c9a227]/50">
                <WifiOff size={26} className="text-[#e8c877]" />
              </span>
              <h2 className="mt-4 font-display text-[22px] font-extrabold">{pwaT(lang, "offlineTitle")}</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#d8cff2]">{pwaT(lang, "offlineSub")}</p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <button type="button" onClick={() => window.location.reload()} aria-label={pwaT(lang, "retry")}
                  className="btn-gold flex h-11 items-center justify-center gap-2 rounded-full px-7 font-display font-extrabold">
                  <RefreshCw size={16} /> {pwaT(lang, "retry")}
                </button>
                <button type="button" onClick={() => setOfflineHidden(true)} aria-label={pwaT(lang, "continueOffline")}
                  className="flex h-11 items-center justify-center rounded-full bg-white/12 px-7 font-display font-bold ring-1 ring-white/30">
                  {pwaT(lang, "continueOffline")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {pwa.update && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-4 backdrop-blur-[2px] sm:items-center"
          role="dialog" aria-modal="true"
          aria-label={pwaT(lang, pwa.update.kind === "available" ? "updateTitle" : "updatedTitle")}>
          <div className="lux-panel reveal relative w-full max-w-md overflow-hidden rounded-[28px] p-6 text-white sm:p-7">
            <div className="relative">
              <div className="flex items-center gap-3.5">
                <img src={logoUrl} alt="" aria-hidden width={56} height={56}
                  className="logo-glow shrink-0 rounded-full object-cover ring-1 ring-[#c9a227]/70" />
                <div className="min-w-0">
                  <h2 className="font-display text-[22px] leading-tight font-extrabold">
                    {pwaT(lang, pwa.update.kind === "available" ? "updateTitle" : "updatedTitle")}
                  </h2>
                  <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#c9a227]/15 px-2.5 py-0.5 text-xs font-extrabold text-[#e8c877] ring-1 ring-[#c9a227]/40">
                    <Sparkles size={12} /> {pwaT(lang, "version")} {pwa.update.version}
                  </p>
                </div>
              </div>
              <div className="gold-rule mt-5 w-24" aria-hidden />
              <p className="mt-4 text-xs font-extrabold tracking-wide text-[#e8c877] uppercase">{pwaT(lang, "whatsNew")}</p>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#e6def8]">
                {pwa.update.whatsNew ?? APP_RELEASE.whatsNew[lang]}
              </p>
              <p className="mt-3 text-[13px] leading-snug text-[#bdb0dd]">{pwaT(lang, "autoUpdateNote")}</p>
              {pwa.update.kind === "available" ? (
                <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                  <button type="button" onClick={applyUpdate} aria-label={pwaT(lang, "updateNow")}
                    className="btn-gold flex h-12 flex-1 items-center justify-center gap-2 rounded-full font-display text-[16px] font-extrabold shadow-[0_12px_28px_rgba(201,162,39,0.5)]">
                    <RefreshCw size={17} /> {pwaT(lang, "updateNow")}
                  </button>
                  <button type="button" onClick={dismissUpdate} aria-label={pwaT(lang, "later")}
                    className="flex h-12 items-center justify-center rounded-full bg-white/12 px-8 font-display font-bold ring-1 ring-white/30">
                    {pwaT(lang, "later")}
                  </button>
                </div>
              ) : (
                <button type="button" onClick={dismissUpdate} aria-label={pwaT(lang, "gotIt")}
                  className="btn-gold mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full font-display text-[16px] font-extrabold shadow-[0_12px_28px_rgba(201,162,39,0.5)]">
                  <Check size={17} /> {pwaT(lang, "gotIt")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- Profile / About card: install + version + manual check ---------- */
export function AppAboutCard({ lang }: { lang: LangCode }) {
  const pwa = usePwaState();
  const androidApp = isAndroidWebView();
  const installed = pwa.installed || isStandalone();
  return (
    <section className="card mt-6 p-5" aria-label={pwaT(lang, "aboutTitle")}>
      <h2 className="flex items-center gap-2 font-display text-[18px] font-extrabold">
        <Smartphone size={19} className="text-[var(--gold-deep)]" /> {pwaT(lang, "aboutTitle")}
      </h2>

      <div className="mt-4 flex items-start gap-3">
        <img src={logoUrl} alt="" aria-hidden width={44} height={44}
          className="shrink-0 rounded-full object-cover ring-1 ring-[#c9a227]/70" />
        <div className="min-w-0 flex-1">
          <p className="font-display font-extrabold">{pwaT(lang, "installTitle")}</p>
          <p className="mt-0.5 text-sm leading-snug text-[var(--dim)]">
            {installed
              ? pwaT(lang, "installed")
              : androidApp
                ? pwaT(lang, "androidApp")
                : pwa.canInstall
                  ? pwaT(lang, "installSub")
                  : isIosSafari()
                    ? pwaT(lang, "iosSteps")
                    : pwaT(lang, "androidSteps")}
          </p>
          {!installed && !androidApp && pwa.canInstall && (
            <button type="button" onClick={() => { void promptInstall(); }}
              aria-label={pwaT(lang, "installBtn")}
              className="btn-gold mt-3 flex h-10 items-center gap-2 rounded-full px-5 font-display text-sm font-extrabold">
              <Download size={16} /> {pwaT(lang, "installBtn")}
            </button>
          )}
          {!installed && !androidApp && !pwa.canInstall && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[var(--gold-deep)]">
              {isIosSafari() ? <Share size={14} aria-hidden /> : <MoreVertical size={14} aria-hidden />}
              AstroMitra · PWA
            </p>
          )}
        </div>
        {(installed || androidApp) && (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <Check size={17} aria-hidden />
          </span>
        )}
      </div>

      <div className="gold-rule mt-5" aria-hidden />

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-[var(--dim)]">{pwaT(lang, "version")}</p>
          <p className="font-display text-lg font-extrabold">AstroMitra {APP_VERSION}</p>
        </div>
        <button type="button" disabled={pwa.checking}
          onClick={() => { void checkForUpdates(lang, true); }}
          aria-label={pwaT(lang, "checkUpdates")}
          className="flex h-11 items-center gap-2 rounded-full bg-[var(--ink)] px-5 font-display text-sm font-extrabold text-[var(--gold-soft)] ring-1 ring-[var(--gold)]/50 disabled:opacity-60">
          <RefreshCw size={16} className={pwa.checking ? "motion-safe:animate-spin" : ""} aria-hidden />
          {pwa.checking ? pwaT(lang, "checking") : pwaT(lang, "checkUpdates")}
        </button>
      </div>
      {pwa.lastCheck === "uptodate" && (
        <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300" role="status">
          <Check size={15} aria-hidden /> {pwaT(lang, "upToDate")}
        </p>
      )}
      {pwa.lastCheck === "failed" && (
        <p className="mt-2 text-sm font-semibold text-red-600 dark:text-red-400" role="status">
          {pwaT(lang, "checkFailed")}
        </p>
      )}
      <p className="mt-3 text-[13px] leading-snug text-[var(--dim)]">{pwaT(lang, "autoUpdateNote")}</p>
    </section>
  );
}
