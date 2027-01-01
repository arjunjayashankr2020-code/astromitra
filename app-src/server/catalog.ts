// Marketplace catalog for AstroMitra (original brand, feature-competitive with AstroTalk).
export const LANGUAGES = [
  { code: "en", native: "English", english: "English" },
  { code: "hi", native: "हिन्दी", english: "Hindi" },
  { code: "ml", native: "മലയാളം", english: "Malayalam" },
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
  version: "0.9.8",
  whatsNew: {
    en: "Chat is now more precise and human: every astrologer answers your actual question from your exact chart — house lord, degree, dasha dates and today's transits — remembers your concern, matches your language (including Malayalam/Hindi as you write it), and asks for birth details instead of guessing.",
    hi: "चैट अब ज़्यादा सटीक और मानवीय है: हर ज्योतिषी आपके असली सवाल का जवाब आपकी सटीक कुंडली से देता है — भाव स्वामी, अंश, दशा तिथियाँ और आज का गोचर — आपकी चिंता याद रखता है, आपकी भाषा में बोलता है, और अनुमान के बजाय जन्म विवरण पूछता है।",
    ml: "ചാറ്റ് ഇപ്പോൾ കൂടുതൽ കൃത്യവും മാനുഷികവുമാണ്: ഓരോ ജ്യോതിഷിയും നിങ്ങളുടെ യഥാർത്ഥ ചോദ്യത്തിന് കൃത്യമായ ജാതകത്തിൽ നിന്ന് ഉത്തരം നൽകുന്നു — ഭാവാധിപൻ, ഡിഗ്രി, ദശ തീയതികൾ, ഇന്നത്തെ ഗോചരം — നിങ്ങളുടെ ആശങ്ക ഓർക്കുന്നു, നിങ്ങളുടെ ഭാഷയിൽ സംസാരിക്കുന്നു, ഊഹിക്കുന്നതിന് പകരം ജനന വിവരങ്ങൾ ചോദിക്കുന്നു.",
    ta: "அரட்டை இப்போது மிகவும் துல்லியமாகவும் மனிதாபிமானமாகவும் உள்ளது: ஒவ்வொரு ஜோதிடரும் உங்கள் உண்மையான கேள்விக்கு துல்லியமான ஜாதகத்திலிருந்து பதிலளிக்கிறார் — பாவாதிபதி, டிகிரி, தசை தேதிகள், இன்றைய கோச்சாரம் — உங்கள் கவலையை நினைவில் வைத்து, உங்கள் மொழியில் பேசி, ஊகிக்காமல் பிறப்பு விவரங்களைக் கேட்கிறார்.",
    te: "చాట్ ఇప్పుడు మరింత ఖచ్చితంగా, మానవీయంగా ఉంది: ప్రతి జ్యోతిష్యుడు మీ అసలు ప్రశ్నకు ఖచ్చితమైన జాతకం నుండి సమాధానం ఇస్తాడు — భావాధిపతి, డిగ్రీ, దశ తేదీలు, నేటి గోచారం — మీ ఆందోళనను గుర్తుంచుకుని, మీ భాషలో మాట్లాడి, ఊహించకుండా జన్మ వివరాలు అడుగుతాడు.",
    kn: "ಚಾಟ್ ಈಗ ಹೆಚ್ಚು ನಿಖರ ಮತ್ತು ಮಾನವೀಯವಾಗಿದೆ: ಪ್ರತಿ ಜ್ಯೋತಿಷಿ ನಿಮ್ಮ ನಿಜವಾದ ಪ್ರಶ್ನೆಗೆ ನಿಖರ ಜಾತಕದಿಂದ ಉತ್ತರಿಸುತ್ತಾರೆ — ಭಾವಾಧಿಪತಿ, ಡಿಗ್ರಿ, ದಶೆ ದಿನಾಂಕಗಳು, ಇಂದಿನ ಗೋಚಾರ — ನಿಮ್ಮ ಆತಂಕ ನೆನಪಿಟ್ಟು, ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಿ, ಊಹಿಸದೆ ಜನ್ಮ ವಿವರ ಕೇಳುತ್ತಾರೆ.",
    bn: "চ্যাট এখন আরও নির্ভুল ও মানবিক: প্রতিটি জ্যোতিষী আপনার আসল প্রশ্নের উত্তর সঠিক কুণ্ডলী থেকে দেন — ভাব অধিপতি, ডিগ্রি, দশার তারিখ ও আজকের গোচর — আপনার উদ্বেগ মনে রেখে, আপনার ভাষায় কথা বলে, অনুমান না করে জন্ম বিবরণ জিজ্ঞেস করেন।",
    mr: "चॅट आता अधिक अचूक आणि मानवी आहे: प्रत्येक ज्योतिषी तुमच्या खऱ्या प्रश्नाचे उत्तर अचूक कुंडलीवरून देतो — भाव स्वामी, अंश, दशा तारखा व आजचे गोचर — तुमची चिंता लक्षात ठेवून, तुमच्या भाषेत बोलून, अंदाजाऐवजी जन्म तपशील विचारतो.",
    gu: "ચેટ હવે વધુ ચોક્કસ અને માનવીય છે: દરેક જ્યોતિષી તમારા સાચા પ્રશ્નનો જવાબ ચોક્કસ કુંડળીથી આપે છે — ભાવ સ્વામી, ડિગ્રી, દશા તારીખો અને આજનું ગોચર — તમારી ચિંતા યાદ રાખી, તમારી ભાષામાં બોલી, અંદાજને બદલે જન્મ વિગતો પૂછે છે.",
    pa: "ਚੈਟ ਹੁਣ ਵੱਧ ਸਹੀ ਅਤੇ ਮਨੁੱਖੀ ਹੈ: ਹਰ ਜੋਤਸ਼ੀ ਤੁਹਾਡੇ ਅਸਲ ਸਵਾਲ ਦਾ ਜਵਾਬ ਸਹੀ ਕੁੰਡਲੀ ਤੋਂ ਦਿੰਦਾ ਹੈ — ਭਾਵ ਸਵਾਮੀ, ਡਿਗਰੀ, ਦਸ਼ਾ ਤਾਰੀਖਾਂ ਅਤੇ ਅੱਜ ਦਾ ਗੋਚਰ — ਤੁਹਾਡੀ ਚਿੰਤਾ ਯਾਦ ਰੱਖ ਕੇ, ਤੁਹਾਡੀ ਭਾਸ਼ਾ ਵਿੱਚ ਬੋਲ ਕੇ, ਅੰਦਾਜ਼ੇ ਦੀ ਬਜਾਏ ਜਨਮ ਵੇਰਵੇ ਪੁੱਛਦਾ ਹੈ.",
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

export const ASTROLOGERS: Astrologer[] = [
  { id: "a1", name: "Vaishnav Panicker", initials: "VP", color: "#8a6a1c", expertise: ["Vedic", "KP Astrology"], topics: ["Career", "Marriage", "Finance"], languages: ["ml", "hi", "en"], exp: 18, rating: 4.98, orders: 78420, price: 32, oldPrice: 64, online: true, wait: 0, city: "Palakkad, Kerala", about: "Featured Vedic astrologer from Palakkad, Kerala, rooted in Kerala's jyotisham tradition. Known for precise dasha-based career and marriage timing predictions, in Malayalam, Hindi and English." },
  { id: "a2", name: "Dr. Meera Nair", initials: "MN", color: "#DB2777", expertise: ["Vedic", "Nadi"], topics: ["Love", "Marriage", "Health"], languages: ["ml", "en", "ta"], exp: 15, rating: 4.95, orders: 61430, price: 41, oldPrice: 82, online: true, wait: 2, city: "Kochi", about: "Nadi and Vedic specialist from Kerala. Gentle, detailed readings on relationships and family harmony." },
  { id: "a3", name: "Tarot Ananya", initials: "TA", color: "#9333EA", expertise: ["Tarot", "Psychic"], topics: ["Love", "Career"], languages: ["en", "hi", "bn"], exp: 9, rating: 4.88, orders: 38920, price: 27, oldPrice: 54, online: true, wait: 0, city: "Kolkata", about: "Intuitive tarot reader for love, breakups and career crossroads. Direct answers, no sugar-coating." },
  { id: "a4", name: "Pandit Suresh Joshi", initials: "SJ", color: "#EA580C", expertise: ["Vedic", "Lal Kitab"], topics: ["Finance", "Career", "Property"], languages: ["mr", "hi", "en"], exp: 22, rating: 4.92, orders: 52140, price: 45, oldPrice: 90, online: true, wait: 4, city: "Pune", about: "Lal Kitab remedies expert. Simple, practical upay for money, property and business growth." },
  { id: "a5", name: "Jyotishi Karthik Iyer", initials: "KI", color: "#0F766E", expertise: ["Vedic", "Prashna"], topics: ["Marriage", "Career", "Education"], languages: ["ta", "en", "te"], exp: 14, rating: 4.9, orders: 29870, price: 36, oldPrice: 72, online: true, wait: 1, city: "Chennai", about: "Prashna (horary) specialist — ask one burning question and get a chart-based answer in minutes." },
  { id: "a6", name: "Astro Priya Sharma", initials: "PS", color: "#E11D48", expertise: ["Vedic", "Numerology"], topics: ["Love", "Marriage", "Health"], languages: ["hi", "pa", "en"], exp: 11, rating: 4.86, orders: 41260, price: 24, oldPrice: 48, online: true, wait: 0, city: "Delhi", about: "Relationship astrologer combining kundli matching with numerology for love and marriage decisions." },
  { id: "a7", name: "Guru Venkatesh Rao", initials: "VR", color: "#B45309", expertise: ["Vedic", "Vastu"], topics: ["Property", "Finance", "Career"], languages: ["te", "kn", "en"], exp: 20, rating: 4.93, orders: 33780, price: 48, oldPrice: 96, online: false, wait: 18, city: "Hyderabad", about: "Vastu + jyotish consultant for homes, offices and land purchases across the Deccan." },
  { id: "a8", name: "Smt. Lakshmi Devi", initials: "LD", color: "#7C2D12", expertise: ["Vedic", "Palmistry"], topics: ["Health", "Marriage", "Finance"], languages: ["kn", "ta", "en"], exp: 25, rating: 4.97, orders: 72050, price: 52, oldPrice: 104, online: true, wait: 6, city: "Mysuru", about: "25 years of palmistry and Vedic practice. Known for calm, accurate guidance for families." },
  { id: "a9", name: "Numerologist Arjun Mehta", initials: "AM", color: "#1D4ED8", expertise: ["Numerology", "Western"], topics: ["Career", "Finance", "Love"], languages: ["gu", "hi", "en"], exp: 10, rating: 4.84, orders: 21430, price: 29, oldPrice: 58, online: true, wait: 0, city: "Ahmedabad", about: "Name, mobile and business numerology. Lucky dates and name corrections that actually fit your life." },
  { id: "a10", name: "Acharya Debabrata Sen", initials: "DS", color: "#065F46", expertise: ["Vedic", "KP Astrology"], topics: ["Education", "Career", "Health"], languages: ["bn", "en", "hi"], exp: 16, rating: 4.91, orders: 27640, price: 34, oldPrice: 68, online: true, wait: 3, city: "Siliguri", about: "KP system expert for exam, job-change and foreign-settlement timing questions." },
  { id: "a11", name: "Tarot Simran Kaur", initials: "SK", color: "#BE185D", expertise: ["Tarot", "Psychic"], topics: ["Love", "Marriage"], languages: ["pa", "hi", "en"], exp: 8, rating: 4.89, orders: 19870, price: 22, oldPrice: 44, online: true, wait: 0, city: "Ludhiana", about: "Warm tarot readings in Punjabi and Hindi for love, patch-ups and marriage proposals." },
  { id: "a12", name: "Pandit Narayan Bhatt", initials: "NB", color: "#854D0E", expertise: ["Vedic", "Nadi"], topics: ["Career", "Finance", "Property"], languages: ["kn", "ml", "en"], exp: 19, rating: 4.9, orders: 31020, price: 39, oldPrice: 78, online: false, wait: 25, city: "Udupi", about: "Traditional coastal Karnataka jyotishi. Dasha, gochar and remedy guidance in Kannada and Malayalam." },
  { id: "a13", name: "Astro Kavitha Reddy", initials: "KR", color: "#9D174D", expertise: ["Vedic", "Western"], topics: ["Love", "Career", "Health"], languages: ["te", "en", "hi"], exp: 12, rating: 4.87, orders: 25410, price: 31, oldPrice: 62, online: true, wait: 1, city: "Vijayawada", about: "Modern, practical astrology for working women — career breaks, relationships and wellbeing." },
  { id: "a14", name: "Acharya Vikram Singh", initials: "VS", color: "#3730A3", expertise: ["Vedic", "Lal Kitab"], topics: ["Finance", "Career"], languages: ["hi", "en"], exp: 13, rating: 4.85, orders: 44190, price: 26, oldPrice: 52, online: true, wait: 0, city: "Jaipur", about: "Stock-market muhurat, business partnerships and debt-relief remedies in simple Hindi." },
  { id: "a15", name: "Jyotishacharya Sunita Patil", initials: "SP", color: "#C2410C", expertise: ["Vedic", "Vastu"], topics: ["Marriage", "Property", "Health"], languages: ["mr", "hi", "en"], exp: 17, rating: 4.94, orders: 36540, price: 38, oldPrice: 76, online: true, wait: 5, city: "Nashik", about: "Marriage compatibility and home vastu specialist, trusted by families across Maharashtra." },
  { id: "a16", name: "Dr. Rajan Pillai", initials: "RP", color: "#155E75", expertise: ["Nadi", "Vedic"], topics: ["Health", "Career", "Education"], languages: ["ml", "ta", "en"], exp: 21, rating: 4.96, orders: 29810, price: 55, oldPrice: 110, online: true, wait: 8, city: "Thiruvananthapuram", about: "Nadi jyotisham scholar. Deep, unhurried readings on health, destiny and life purpose." },
  { id: "a17", name: "Astro Hetal Shah", initials: "HS", color: "#A21CAF", expertise: ["Numerology", "Tarot"], topics: ["Love", "Finance"], languages: ["gu", "en", "hi"], exp: 7, rating: 4.82, orders: 15230, price: 21, oldPrice: 42, online: true, wait: 0, city: "Surat", about: "Quick tarot + numerology answers in Gujarati for love and money questions." },
  { id: "a18", name: "Pandit Harpreet Gill", initials: "HG", color: "#166534", expertise: ["Vedic", "Palmistry"], topics: ["Career", "Property", "Marriage"], languages: ["pa", "hi", "en"], exp: 15, rating: 4.9, orders: 22960, price: 33, oldPrice: 66, online: false, wait: 30, city: "Amritsar", about: "Palmistry and kundli guidance for career, land and family decisions in Punjabi." },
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
  { id: "aries", en: "Aries", vedic: "Mesha", symbol: "♈", dates: "Mar 21 – Apr 19" },
  { id: "taurus", en: "Taurus", vedic: "Vrishabha", symbol: "♉", dates: "Apr 20 – May 20" },
  { id: "gemini", en: "Gemini", vedic: "Mithuna", symbol: "♊", dates: "May 21 – Jun 20" },
  { id: "cancer", en: "Cancer", vedic: "Karka", symbol: "♋", dates: "Jun 21 – Jul 22" },
  { id: "leo", en: "Leo", vedic: "Simha", symbol: "♌", dates: "Jul 23 – Aug 22" },
  { id: "virgo", en: "Virgo", vedic: "Kanya", symbol: "♍", dates: "Aug 23 – Sep 22" },
  { id: "libra", en: "Libra", vedic: "Tula", symbol: "♎", dates: "Sep 23 – Oct 22" },
  { id: "scorpio", en: "Scorpio", vedic: "Vrishchika", symbol: "♏", dates: "Oct 23 – Nov 21" },
  { id: "sagittarius", en: "Sagittarius", vedic: "Dhanu", symbol: "♐", dates: "Nov 22 – Dec 21" },
  { id: "capricorn", en: "Capricorn", vedic: "Makara", symbol: "♑", dates: "Dec 22 – Jan 19" },
  { id: "aquarius", en: "Aquarius", vedic: "Kumbha", symbol: "♒", dates: "Jan 20 – Feb 18" },
  { id: "pisces", en: "Pisces", vedic: "Meena", symbol: "♓", dates: "Feb 19 – Mar 20" },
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
export interface Place { name: string; state: string; lat: number; lon: number }
export const PLACES: Place[] = [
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
