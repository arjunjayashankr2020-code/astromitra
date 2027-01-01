// Marketplace catalog for AstroMitra (original brand, feature-competitive with AstroTalk).
export const LANGUAGES = [
  { code: "ml", native: "മലയാളം", english: "Malayalam" },
  { code: "en", native: "English", english: "English" },
  { code: "hi", native: "हिन्दी", english: "Hindi" },
  { code: "ta", native: "தமிழ்", english: "Tamil" },
  { code: "te", native: "తెలుగు", english: "Telugu" },
  { code: "kn", native: "ಕನ್ನಡ", english: "Kannada" },
  { code: "bn", native: "বাংলা", english: "Bengali" },
  { code: "mr", native: "मराठी", english: "Marathi" },
  { code: "gu", native: "ગુજરાતી", english: "Gujarati" },
  { code: "pa", native: "ਪੰਜਾਬੀ", english: "Punjabi" },
] as const;
export type LangCode = (typeof LANGUAGES)[number]["code"];
export const langName = (code: string) =>
  LANGUAGES.find((l) => l.code === code)?.english ?? "English";

/* App release version — the single source for the Android + PWA update
   popup. The client bundle compiles this version in; the `appRelease`
   server action reports it live. On every open (Android WebView, PWA,
   browser, friend-review guest) the client compares its bundled version
   with the server's: if the server is newer, the "New version available"
   popup appears and "Update now" reloads to the latest build — no new
   APK install ever needed. TO SHIP AN UPDATE POPUP: bump `version` here
   and rewrite `whatsNew` in the same edit that ships the change. */
export const APP_RELEASE = {
  version: "0.12.0",
  whatsNew: {
    ml: "ഗുരുജി ഇനി ചോദിച്ചതിന് തന്നെ മറുപടി പറയും — ഹായ് എന്ന് പറഞ്ഞാൽ ഹായ്, ജോലി ചോദിച്ചാൽ ജോലി. സുരക്ഷ ആദ്യം: മനസ്സ് തളർന്നാൽ Tele-MANAS 14416, 112 ബട്ടണുകൾ. കൊല്ലവർഷം, പഞ്ചാംഗം, വിഷു തീയതികൾ ശരിയാക്കി. മലയാളത്തിൽ ജനനവിവരങ്ങൾ പറയാം, രാത്രി/രാവിലെ തിരിച്ചറിയും. വ്യാജ റേറ്റിംഗ് ഒഴിവാക്കി — ഗുരുജി ഡിജിറ്റൽ ജ്യോതിഷിയാണ്.",
    en: "Guruji now answers what you actually asked — short, in spoken Malayalam. Safety first with tappable 14416/112. Kollavarsham, panchangam and Vishu dates corrected. Birth details understood in Malayalam, night/morning recognised. Fake ratings removed — Guruji is labelled a digital astrologer.",
    hi: "AstroMitra अब पूरी तरह केरल-मलयालम ऐप है: डिफ़ॉल्ट मलयालम, केरल ज्योतिष, दक्षिण भारतीय कुंडली, कोल्लवर्षम पंचांग, दशा पोरुत्तम। गुरूजी केवल मलयालम में चैट और आवाज़ में बात करते हैं।",
    ta: "AstroMitra இப்போது முழுமையான கேரள மலையாள செயலி: இயல்பாக மலையாளம், கேரள ஜோதிடம், தென்னிந்திய ஜாதகம், கொல்லவர்ஷம் பஞ்சாங்கம், தசா பொருத்தம். குருஜி மலையாளத்தில் மட்டும் அரட்டை மற்றும் குரலில் பேசுகிறார்.",
    te: "AstroMitra ఇప్పుడు పూర్తి కేరళ మలయాళం యాప్: డిఫాల్ట్ మలయాళం, కేరళ జ్యోతిషం, దక్షిణ భారత జాతకం, కొల్లవర్షం పంచాంగం, దశ పొరుత్తం. గురూజీ మలయాళంలోనే చాట్ మరియు వాయిస్‌లో మాట్లాడతారు.",
    kn: "AstroMitra ಈಗ ಸಂಪೂರ್ಣ ಕೇರಳ ಮಲಯಾಳಂ ಆ್ಯಪ್: ಪೂರ್ವನಿಯೋಜಿತ ಮಲಯಾಳಂ, ಕೇರಳ ಜ್ಯೋತಿಷ, ದಕ್ಷಿಣ ಭಾರತ ಜಾತಕ, ಕೊಲ್ಲವರ್ಷಂ ಪಂಚಾಂಗ, ದಶ ಪೊರುತಂ. ಗುರೂಜಿ ಮಲಯಾಳಂನಲ್ಲೇ ಚಾಟ್ ಮತ್ತು ಧ್ವನಿಯಲ್ಲಿ ಮಾತನಾಡುತ್ತಾರೆ.",
    bn: "AstroMitra এখন সম্পূর্ণ কেরল-মালয়ালম অ্যাপ: ডিফল্ট মালয়ালম, কেরল জ্যোতিষ, দক্ষিণ ভারতীয় কুণ্ডলী, কোল্লবর্ষম পঞ্চাঙ্গ, দশা পোরুত্তম। গুরুজি শুধু মালয়ালমে চ্যাট ও ভয়েসে কথা বলেন।",
    mr: "AstroMitra आता संपूर्ण केरळ-मल्याळम अ‍ॅप: डीफॉल्ट मल्याळम, केरळ ज्योतिष, दक्षिण भारतीय कुंडली, कोल्लवर्षम पंचांग, दशा पोरुत्तम. गुरुजी फक्त मल्याळममध्ये चॅट व आवाजात बोलतात.",
    gu: "AstroMitra હવે સંપૂર્ણ કેરળ-મલયાલમ એપ: ડિફોલ્ટ મલયાલમ, કેરળ જ્યોતિષ, દક્ષિણ ભારતીય કુંડળી, કોલ્લવર્ષમ પંચાંગ, દશા પોરુત્તમ. ગુરુજી ફક્ત મલયાલમમાં ચેટ અને અવાજમાં બોલે છે.",
    pa: "AstroMitra ਹੁਣ ਪੂਰੀ ਕੇਰਲ-ਮਲਿਆਲਮ ਐਪ: ਡਿਫਾਲਟ ਮਲਿਆਲਮ, ਕੇਰਲ ਜੋਤਿਸ਼, ਦੱਖਣੀ ਭਾਰਤੀ ਕੁੰਡਲੀ, ਕੋੱਲਵਰਸ਼ਮ ਪੰਚਾਂਗ, ਦਸ਼ਾ ਪੋਰੁੱਤਮ। ਗੁਰੂਜੀ ਸਿਰਫ਼ ਮਲਿਆਲਮ ਵਿੱਚ ਚੈਟ ਅਤੇ ਆਵਾਜ਼ ਵਿੱਚ ਬੋਲਦੇ ਹਨ।",
  } as Record<LangCode, string>,
};

export interface Astrologer {
  id: string;
  name: string;
  initials: string;
  color: string;
  expertise: string[];
  topics: string[];
  languages: LangCode[];
  exp: number;
  rating: number;
  orders: number;
  price: number;
  oldPrice: number;
  online: boolean;
  wait: number;
  city: string;
  about: string;
}

/* Kerala Malayalam edition: Guruji (Palakkad, Kerala) is the ONLY
   astrologer/agent who speaks to customers — chat and voice, only in
   Malayalam (Manglish when the customer writes Manglish). Demo profile. */
export const ASTROLOGERS: Astrologer[] = [
  { id: "a1", name: "Guruji", initials: "G", color: "#8a6a1c", expertise: ["Kerala Jyotisham", "Vedic"], topics: ["Career", "Marriage", "Finance", "Love", "Health", "Property", "Education"], languages: ["ml"], exp: 0, rating: 0, orders: 0, price: 32, oldPrice: 64, online: true, wait: 0, city: "Palakkad, Kerala", about: "പാലക്കാട്ട് നിന്നുള്ള ഗുരുജി — കേരള ജ്യോതിഷ പാരമ്പര്യത്തിൽ നിന്ന്. ജാതകം കൃത്യമായി കണക്കാക്കി, ദശയും ഗോചരവും വെച്ച്, മലയാളത്തിൽ മാത്രം സംസാരിക്കും; കുറച്ച് കളിയാക്കും, കണക്ക് കൃത്യമായി നോക്കി പറയാം. ഡിജിറ്റൽ ജ്യോതിഷി. Guruji from Palakkad, Kerala, rooted in Kerala Jyotisham. Speaks only Malayalam, in chat and voice — witty, a little sarcastic. Digital astrologer." },
];

export interface Product {
  id: string;
  name: string;
  hindi: string;
  price: number;
  oldPrice: number;
  rating: number;
  emoji: string;
  tag: string;
  desc: string;
  sponsored?: boolean;
}

export const PRODUCTS: Product[] = [
  { id: "k1", name: "Nilavilakku Brass Lamp (Kerala)", hindi: "നിലവിളക്ക്", price: 1299, oldPrice: 2199, rating: 4.9, emoji: "🪔", tag: "Kerala", desc: "Traditional Kerala nilavilakku for evening deepam at home." },
  { id: "k2", name: "Kerala Jyotisham Panchangam (Malayalam)", hindi: "പഞ്ചാംഗം", price: 299, oldPrice: 499, rating: 4.8, emoji: "📅", tag: "Malayalam", desc: "Kollavarsham calendar with Malayalam panchangam, njattuvela and muhurat." },
  { id: "p1", name: "5 Mukhi Rudraksha Mala (108 beads)", hindi: "रुद्राक्ष माला", price: 499, oldPrice: 999, rating: 4.8, emoji: "📿", tag: "Bestseller", desc: "Lab-certified, energised for peace and focus." },
  { id: "p2", name: "Natural Yellow Sapphire (Pukhraj) 3.25 ct", hindi: "पुखराज", price: 4999, oldPrice: 8999, rating: 4.9, emoji: "💛", tag: "Certified", desc: "For Jupiter strength — career, wisdom, marriage.", sponsored: true },
  { id: "p3", name: "7 Chakra Healing Bracelet", hindi: "चक्र ब्रेसलेट", price: 399, oldPrice: 799, rating: 4.7, emoji: "🌈", tag: "Trending", desc: "Amethyst, lapis, turquoise and more, hand-knotted." },
  { id: "p4", name: "Evil Eye Protection Bracelet", hindi: "नज़र सुरक्षा", price: 299, oldPrice: 599, rating: 4.6, emoji: "🧿", tag: "New", desc: "Ward off buri nazar, adjustable cord." },
  { id: "p5", name: "Shree Yantra (Brass, Energised)", hindi: "श्री यंत्र", price: 899, oldPrice: 1799, rating: 4.9, emoji: "🔺", tag: "Energised", desc: "For prosperity and Lakshmi blessings at home." },
  { id: "p6", name: "Natural Amethyst (Jamunia) 5 ct", hindi: "जामुनिया", price: 1499, oldPrice: 2999, rating: 4.8, emoji: "💜", tag: "Certified", desc: "Saturn remedy for Sade Sati and delays." },
  { id: "p7", name: "Pyrite Wealth Bracelet", hindi: "धन ब्रेसलेट", price: 599, oldPrice: 1199, rating: 4.7, emoji: "✨", tag: "Trending", desc: "Money-magnet stone for abundance mindset.", sponsored: true },
  { id: "p8", name: "Navagraha Shanti Kit", hindi: "नवग्रह शांति किट", price: 1299, oldPrice: 2499, rating: 4.8, emoji: "🪐", tag: "Complete kit", desc: "Nine-planet puja essentials with vidhi booklet." },
];

export const SIGNS = [
  { id: "aries", en: "Aries", vedic: "Mesha", symbol: "♈", ml: "മേടം", dates: "Mar 21 – Apr 19" },
  { id: "taurus", en: "Taurus", vedic: "Vrishabha", symbol: "♉", ml: "ഇടവം", dates: "Apr 20 – May 20" },
  { id: "gemini", en: "Gemini", vedic: "Mithuna", symbol: "♊", ml: "മിഥുനം", dates: "May 21 – Jun 20" },
  { id: "cancer", en: "Cancer", vedic: "Karka", symbol: "♋", ml: "കർക്കടകം", dates: "Jun 21 – Jul 22" },
  { id: "leo", en: "Leo", vedic: "Simha", symbol: "♌", ml: "ചിങ്ങം", dates: "Jul 23 – Aug 22" },
  { id: "virgo", en: "Virgo", vedic: "Kanya", symbol: "♍", ml: "കന്നി", dates: "Aug 23 – Sep 22" },
  { id: "libra", en: "Libra", vedic: "Tula", symbol: "♎", ml: "തുലാം", dates: "Sep 23 – Oct 22" },
  { id: "scorpio", en: "Scorpio", vedic: "Vrishchika", symbol: "♏", ml: "വൃശ്ചികം", dates: "Oct 23 – Nov 21" },
  { id: "sagittarius", en: "Sagittarius", vedic: "Dhanu", symbol: "♐", ml: "ധനു", dates: "Nov 22 – Dec 21" },
  { id: "capricorn", en: "Capricorn", vedic: "Makara", symbol: "♑", ml: "മകരം", dates: "Dec 22 – Jan 19" },
  { id: "aquarius", en: "Aquarius", vedic: "Kumbha", symbol: "♒", ml: "കുംഭം", dates: "Jan 20 – Feb 18" },
  { id: "pisces", en: "Pisces", vedic: "Meena", symbol: "♓", ml: "മീനം", dates: "Feb 19 – Mar 20" },
];

/* Subscription-first revenue model (replaces per-minute wallet-first).
   Three branded tiers; wallet is now only an optional top-up for extra
   minutes and store orders. Prices include GST. */
export type PlanId = "jyoti" | "nakshatra" | "rajayoga";
export type PlanCycle = "monthly" | "yearly";
export interface Plan {
  id: PlanId;
  name: string;
  monthly: number;
  yearly: number;
  /** Included chat/call minutes every month. */
  minutes: number;
  /** Birth profiles; 0 = unlimited. */
  profiles: number;
  storeDiscountPct: number;
  queue: "standard" | "priority" | "featured";
  popular?: boolean;
  monthlyPrediction: boolean;
  panchangAlerts: boolean;
  dedicatedConsult: boolean;
  exclusiveRemedies: boolean;
  featuredAccess: boolean;
}
export const PLANS: Plan[] = [
  {
    id: "jyoti", name: "Mitra Jyoti", monthly: 299, yearly: 2999,
    minutes: 30, profiles: 1, storeDiscountPct: 0, queue: "standard",
    monthlyPrediction: false, panchangAlerts: false,
    dedicatedConsult: false, exclusiveRemedies: false, featuredAccess: false,
  },
  {
    id: "nakshatra", name: "Mitra Nakshatra", monthly: 699, yearly: 6999,
    minutes: 120, profiles: 3, storeDiscountPct: 10, queue: "priority", popular: true,
    monthlyPrediction: true, panchangAlerts: true,
    dedicatedConsult: false, exclusiveRemedies: false, featuredAccess: false,
  },
  {
    id: "rajayoga", name: "Mitra Rajayoga", monthly: 1299, yearly: 12999,
    minutes: 300, profiles: 0, storeDiscountPct: 20, queue: "featured",
    monthlyPrediction: true, panchangAlerts: true,
    dedicatedConsult: true, exclusiveRemedies: true, featuredAccess: true,
  },
];
export const planById = (id: string): Plan | undefined => PLANS.find((p) => p.id === id);

/* ₹1,300 crore annual revenue target model.
   Assumed subscriber mix 50% Jyoti / 35% Nakshatra / 15% Rajayoga at
   monthly prices gives weighted ARPU ₹589/month, so the target needs
   ₹108.3 Cr MRR and ~18.4 lakh paying subscribers. This is a planning
   model, not a forecast: annual billing, churn, refunds, store/top-up
   revenue and GST treatment move the real number. */
export const REVENUE_TARGET = {
  annualCr: 1300,
  mix: { jyoti: 0.5, nakshatra: 0.35, rajayoga: 0.15 } as Record<PlanId, number>,
};
export const weightedArpu = PLANS.reduce(
  (sum, p) => sum + p.monthly * (REVENUE_TARGET.mix[p.id] ?? 0), 0,
); // ₹589/month
export const subscribersNeeded = Math.ceil(
  (REVENUE_TARGET.annualCr * 1e7) / (weightedArpu * 12),
); // 1,839,276
export const mrrNeededCr = REVENUE_TARGET.annualCr / 12; // ₹108.33 Cr/month

export const NAKSHATRAS = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha","Magha","Purva Phalguni","Uttara Phalguni","Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha","Mula","Purva Ashadha","Uttara Ashadha","Shravana","Dhanishta","Shatabhisha","Purva Bhadrapada","Uttara Bhadrapada","Revati"];
export const RASHIS = SIGNS.map((s) => s.vedic);
export const PLANETS = ["Surya ☉","Chandra ☽","Mangal ♂","Budh ☿","Guru ♃","Shukra ♀","Shani ♄","Rahu ☊","Ketu ☋"];

/* Birth places with city-centre coordinates (WGS-84) for precise Lagna and
   Panchang calculation. All use Asia/Kolkata; the UI also allows manual
   latitude/longitude and other IANA timezones for births elsewhere. */
import { PLACES as KERALA_GULF_PLACES } from "../src/local/places";
export interface Place { name: string; nameMl?: string; state: string; lat: number; lon: number; tz?: string }
const INDIA_PLACES: Place[] = [
  { name: "Palakkad", state: "Kerala", lat: 10.7867, lon: 76.6548 },
  { name: "Thiruvananthapuram", state: "Kerala", lat: 8.5241, lon: 76.9366 },
  { name: "Kochi", state: "Kerala", lat: 9.9312, lon: 76.2673 },
  { name: "Kozhikode", state: "Kerala", lat: 11.2588, lon: 75.7804 },
  { name: "Thrissur", state: "Kerala", lat: 10.5276, lon: 76.2144 },
  { name: "Kollam", state: "Kerala", lat: 8.8932, lon: 76.6141 },
  { name: "Kannur", state: "Kerala", lat: 11.8745, lon: 75.3704 },
  { name: "Kottayam", state: "Kerala", lat: 9.5916, lon: 76.5222 },
  { name: "Alappuzha", state: "Kerala", lat: 9.4981, lon: 76.3388 },
  { name: "Malappuram", state: "Kerala", lat: 11.051, lon: 76.0711 },
  { name: "Wayanad (Kalpetta)", state: "Kerala", lat: 11.6086, lon: 76.083 },
  { name: "Pathanamthitta", state: "Kerala", lat: 9.2648, lon: 76.787 },
  { name: "Idukki (Thodupuzha)", state: "Kerala", lat: 9.8959, lon: 76.7184 },
  { name: "Kasaragod", state: "Kerala", lat: 12.4996, lon: 74.9869 },
  { name: "Ernakulam", state: "Kerala", lat: 9.9816, lon: 76.2999 },
  { name: "Guruvayur", state: "Kerala", lat: 10.5944, lon: 76.0419 },
  { name: "Kottakkal", state: "Kerala", lat: 10.9995, lon: 75.9916 },
  { name: "Ottapalam", state: "Kerala", lat: 10.7725, lon: 76.3783 },
  { name: "Delhi", state: "Delhi", lat: 28.6139, lon: 77.209 },
  { name: "Mumbai", state: "Maharashtra", lat: 19.076, lon: 72.8777 },
  { name: "Pune", state: "Maharashtra", lat: 18.5204, lon: 73.8567 },
  { name: "Nagpur", state: "Maharashtra", lat: 21.1458, lon: 79.0882 },
  { name: "Nashik", state: "Maharashtra", lat: 19.9975, lon: 73.7898 },
  { name: "Chennai", state: "Tamil Nadu", lat: 13.0827, lon: 80.2707 },
  { name: "Coimbatore", state: "Tamil Nadu", lat: 11.0168, lon: 76.9558 },
  { name: "Madurai", state: "Tamil Nadu", lat: 9.9252, lon: 78.1198 },
  { name: "Tiruchirappalli", state: "Tamil Nadu", lat: 10.7905, lon: 78.7047 },
  { name: "Salem", state: "Tamil Nadu", lat: 11.6643, lon: 78.146 },
  { name: "Bengaluru", state: "Karnataka", lat: 12.9716, lon: 77.5946 },
  { name: "Mysuru", state: "Karnataka", lat: 12.2958, lon: 76.6394 },
  { name: "Mangaluru", state: "Karnataka", lat: 12.9141, lon: 74.856 },
  { name: "Hubballi", state: "Karnataka", lat: 15.3647, lon: 75.124 },
  { name: "Udupi", state: "Karnataka", lat: 13.3409, lon: 74.7421 },
  { name: "Hyderabad", state: "Telangana", lat: 17.385, lon: 78.4867 },
  { name: "Vijayawada", state: "Andhra Pradesh", lat: 16.5062, lon: 80.648 },
  { name: "Visakhapatnam", state: "Andhra Pradesh", lat: 17.6868, lon: 83.2185 },
  { name: "Tirupati", state: "Andhra Pradesh", lat: 13.6288, lon: 79.4192 },
  { name: "Kolkata", state: "West Bengal", lat: 22.5726, lon: 88.3639 },
  { name: "Siliguri", state: "West Bengal", lat: 26.7271, lon: 88.3953 },
  { name: "Ahmedabad", state: "Gujarat", lat: 23.0225, lon: 72.5714 },
  { name: "Surat", state: "Gujarat", lat: 21.1702, lon: 72.8311 },
  { name: "Vadodara", state: "Gujarat", lat: 22.3072, lon: 73.1812 },
  { name: "Rajkot", state: "Gujarat", lat: 22.3039, lon: 70.8022 },
  { name: "Jaipur", state: "Rajasthan", lat: 26.9124, lon: 75.7873 },
  { name: "Jodhpur", state: "Rajasthan", lat: 26.2389, lon: 73.0243 },
  { name: "Udaipur", state: "Rajasthan", lat: 24.5854, lon: 73.7125 },
  { name: "Lucknow", state: "Uttar Pradesh", lat: 26.8467, lon: 80.9462 },
  { name: "Kanpur", state: "Uttar Pradesh", lat: 26.4499, lon: 80.3319 },
  { name: "Varanasi", state: "Uttar Pradesh", lat: 25.3176, lon: 82.9739 },
  { name: "Agra", state: "Uttar Pradesh", lat: 27.1767, lon: 78.0081 },
  { name: "Prayagraj", state: "Uttar Pradesh", lat: 25.4358, lon: 81.8463 },
  { name: "Patna", state: "Bihar", lat: 25.5941, lon: 85.1376 },
  { name: "Gaya", state: "Bihar", lat: 24.7914, lon: 85.0002 },
  { name: "Indore", state: "Madhya Pradesh", lat: 22.7196, lon: 75.8577 },
  { name: "Bhopal", state: "Madhya Pradesh", lat: 23.2599, lon: 77.4126 },
  { name: "Jabalpur", state: "Madhya Pradesh", lat: 23.1815, lon: 79.9864 },
  { name: "Ujjain", state: "Madhya Pradesh", lat: 23.1765, lon: 75.7885 },
  { name: "Ludhiana", state: "Punjab", lat: 30.901, lon: 75.8573 },
  { name: "Amritsar", state: "Punjab", lat: 31.634, lon: 74.8723 },
  { name: "Chandigarh", state: "Chandigarh", lat: 30.7333, lon: 76.7794 },
  { name: "Guwahati", state: "Assam", lat: 26.1445, lon: 91.7362 },
  { name: "Bhubaneswar", state: "Odisha", lat: 20.2961, lon: 85.8245 },
  { name: "Cuttack", state: "Odisha", lat: 20.4625, lon: 85.883 },
  { name: "Ranchi", state: "Jharkhand", lat: 23.3441, lon: 85.3096 },
  { name: "Raipur", state: "Chhattisgarh", lat: 21.2514, lon: 81.6296 },
  { name: "Dehradun", state: "Uttarakhand", lat: 30.3165, lon: 78.0322 },
  { name: "Haridwar", state: "Uttarakhand", lat: 29.9457, lon: 78.1642 },
  { name: "Shimla", state: "Himachal Pradesh", lat: 31.1048, lon: 77.1734 },
  { name: "Srinagar", state: "Jammu & Kashmir", lat: 34.0837, lon: 74.7973 },
  { name: "Jammu", state: "Jammu & Kashmir", lat: 32.7266, lon: 74.857 },
  { name: "Panaji", state: "Goa", lat: 15.4909, lon: 73.8278 },
  { name: "Thanjavur", state: "Tamil Nadu", lat: 10.787, lon: 79.1378 },
  { name: "Puducherry", state: "Puducherry", lat: 11.9416, lon: 79.8083 },
  { name: "Warangal", state: "Telangana", lat: 17.9689, lon: 79.5941 },
  { name: "Guntur", state: "Andhra Pradesh", lat: 16.3067, lon: 80.4365 },
  { name: "Belagavi", state: "Karnataka", lat: 15.8497, lon: 74.4977 },
  { name: "Aurangabad", state: "Maharashtra", lat: 19.8762, lon: 75.3433 },
  { name: "Kochi (Ernakulam)", state: "Kerala", lat: 9.9816, lon: 76.2999 },
];
/* Kerala districts/taluks/towns + Gulf cities (own tz) first. */
export const PLACES: Place[] = [
  ...KERALA_GULF_PLACES.map((p) => ({ name: p.name, nameMl: p.nameMl, state: p.state, lat: p.lat, lon: p.lon, tz: p.tz })),
  ...INDIA_PLACES.filter((p) => p.state !== "Kerala"),
];

