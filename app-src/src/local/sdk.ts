/* Local stand-in for @hatch/space-sdk so the Space's server actions run
 * unchanged in the static PWA. defineAction keeps the handler; the zod
 * surface is a permissive schema stub (the client already sends exactly
 * the shapes the Space client sends — same code). */

import { localDb, type LocalDb } from "./db";
import {
  FOLLOWUP_TAILS, GREETING_SLANG, PRAISE_SLANG, REASSURE_SLANG, TOPIC_SLANG, pickSlang,
} from "./slang";

export interface Ctx {
  db<T = unknown>(): LocalDb;
  viewer?: { isOwner?: boolean } | null;
  invalidateQueries(): void;
  inference: {
    complete(prompt: string, opts?: { schema?: unknown }): Promise<{ text: string } & Record<string, string>>;
  };
}

export type ActionsModule = Record<string, unknown>;

export interface ActionDef<Req, Res> {
  description?: string;
  request?: unknown;
  response?: unknown;
  handler(ctx: Ctx, args: Req): Promise<Res>;
}

export function defineAction<Req, Res>(def: ActionDef<Req, Res>): ActionDef<Req, Res> {
  return def;
}

/* Permissive zod-like stub: every builder returns itself. */
function schema(): Record<string, unknown> {
  const s: Record<string, unknown> = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === "parse") return (v: unknown) => v;
        if (prop === "safeParse") return (v: unknown) => ({ success: true, data: v });
        return () => s;
      },
    },
  ) as Record<string, unknown>;
  return s;
}

export const z = new Proxy(
  {},
  { get: () => () => schema() },
) as Record<string, (...args: unknown[]) => Record<string, unknown>> & {
  infer: never;
};

export function makeCtx(isOwner: boolean): Ctx {
  return {
    db: () => localDb,
    viewer: { isOwner },
    invalidateQueries: () => {},
    inference: { complete: localInference },
  };
}

/* The Space uses server AI inference for chat replies, greetings, tarot
 * and reading prose. There is no AI server behind GitHub Pages, so:
 * - horoscope / kundli / matching prompts throw, which makes the Space
 *   actions use their own built-in deterministic fallbacks built from
 *   the precisely computed chart facts;
 * - each astrologer is an agent with a consistent persona (name, city,
 *   languages, specialisation, tone) who converses like a human
 *   consultant: greets by time of day, listens and acknowledges first,
 *   answers the actual question from the computed Lahiri chart facts in
 *   the prompt (exact house lord sign/degree/house/dignity, karaka,
 *   dasha/antardasha dates, gochara), asks one follow-up at a time,
 *   remembers the name/concern/topic within the session, matches the
 *   seeker's language and script (incl. romanised Malayalam/Hindi),
 *   never repeats an opening/follow-up/remedy already used, never
 *   invents positions or dates, and asks for the missing birth details
 *   instead of guessing when no chart could be cast.
 *   If directly asked, the agent honestly says it is AstroMitra's
 *   digital astrologer agent. */

type Style = "traditional" | "warm" | "direct" | "intuitive";
interface Persona {
  name: string; first: string; expertise: string; city: string;
  topics: string; languages: string; exp: string; style: Style; kerala: boolean;
}
function personaOf(prompt: string): Persona {
  const meta = /Persona: name=([^;]+); city=([^;]+); expertise=([^;]+); topics=([^;]+); languages=([^;]+); experience=(\d+) years/.exec(prompt);
  const name = meta?.[1]?.trim() ?? /You are ([^,]+),/.exec(prompt)?.[1]?.trim() ?? "your astrologer";
  const city = meta?.[2]?.trim() ?? /from ([^ ]+(?: [^ ]+)?) with/.exec(prompt)?.[1] ?? "";
  const expertise = meta?.[3]?.trim() ?? /, a (.+?) astrologer/.exec(prompt)?.[1] ?? "Vedic";
  const lower = `${name} ${expertise} ${city}`.toLowerCase();
  const style: Style =
    /tarot|psychic|intuitive/.test(lower) ? "intuitive"
    : /lal kitab|kp astrology|numerology|vastu|western/.test(lower) ? "direct"
    : /pandit|acharya|guru|jyotish|nadi|prashna|palmistry|kerala|palakkad|kochi|thiruvananthapuram|udupi|mysuru/.test(lower) ? "traditional"
    : "warm";
  const first = name.replace(/^(Dr\.|Pandit|Acharya|Guru|Jyotishi|Jyotishacharya|Astro|Tarot|Smt\.|Numerologist)\s+/i, "").split(" ")[0] ?? name;
  return {
    name, first, expertise, city, style,
    topics: meta?.[4]?.trim() ?? "", languages: meta?.[5]?.trim() ?? "",
    exp: meta?.[6] ?? "", kerala: /kerala|palakkad|kochi|thiruvananthapuram/.test(lower),
  };
}

interface GrahaFact {
  sanskrit: string; graha: string; sign: string; degree: string;
  nakshatra: string; pada: string; house: number; dignity: string;
  combust: boolean; retrograde: boolean; navamsa: string;
}
interface LordFact { house: number; sanskrit: string; graha: string; inHouse: number; sign: string; degree: string; note: string }
interface ChartFacts {
  hasChart: boolean; seeker?: string; anonymous: boolean; missing: string[];
  lagna?: string; lagnaDegree?: string; lagnaNak?: string; lagnaPada?: string; navamsaLagna?: string;
  moon?: string; nakshatra?: string; pada?: string;
  grahas: Map<string, GrahaFact>; lords: Map<number, LordFact>; occupants: Map<number, string[]>;
  maha?: { lord: string; start: string; end: string };
  antar?: { lord: string; start: string; end: string };
  nextAntar?: { lord: string; start: string; end: string };
  saturnTransit?: { sign: string; deg: string; fromMoon: number; fromLagna: number };
  jupiterTransit?: { sign: string; deg: string; fromMoon: number; fromLagna: number };
  sadeSati?: string; mangal?: string;
}
function chartBits(prompt: string): ChartFacts {
  const grahas = new Map<string, GrahaFact>();
  const gRe = /(Surya|Chandra|Mangal|Budh|Guru|Shukra|Shani|Rahu|Ketu) \((Sun|Moon|Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu)\) (\w+) ([\d°′″]+), ([\w ]+?) pada (\d), house (\d+) from Lagna((?:, (?:retrograde|exalted|own sign|moolatrikona|debilitated|combust))*), Navamsa (\w+)/g;
  for (const m of prompt.matchAll(gRe)) {
    if (grahas.has(m[2]!)) continue;
    const notes = m[8] ?? "";
    grahas.set(m[2]!, {
      sanskrit: m[1]!, graha: m[2]!, sign: m[3]!, degree: m[4]!, nakshatra: m[5]!.trim(),
      pada: m[6]!, house: Number(m[7]),
      dignity: /exalted/.test(notes) ? "exalted" : /own sign/.test(notes) ? "own sign"
        : /moolatrikona/.test(notes) ? "moolatrikona" : /debilitated/.test(notes) ? "debilitated" : "",
      combust: /combust/.test(notes), retrograde: /retrograde/.test(notes), navamsa: m[9]!,
    });
  }
  const lords = new Map<number, LordFact>();
  for (const m of prompt.matchAll(/(\d+)(?:st|nd|rd|th) lord (\w+) \((\w+)\) in house (\d+) \((\w+) ([\d°′″]+)(?:, ([^)]+))?\)/g)) {
    lords.set(Number(m[1]), { house: Number(m[1]), sanskrit: m[2]!, graha: m[3]!, inHouse: Number(m[4]), sign: m[5]!, degree: m[6]!, note: m[7] ?? "" });
  }
  const occupants = new Map<number, string[]>();
  const occLine = /Occupants: ([^\n]+)\./.exec(prompt)?.[1];
  if (occLine && occLine !== "none") {
    for (const part of occLine.split(";")) {
      const m = /house (\d+): (.+)/.exec(part.trim());
      if (m) occupants.set(Number(m[1]), m[2]!.split(",").map((x) => x.trim()));
    }
  }
  const lagnaM = /Lagna (\w+) ([\d°′″]+) \(([\w ]+?) pada (\d)\), Navamsa Lagna (\w+)/.exec(prompt);
  const moonM = /Moon sign \(rashi\) (\w+), birth nakshatra ([\w ]+?) pada (\d)/.exec(prompt);
  const mahaM = /Vimshottari: (\w+) Mahadasha ([\d-]+) to ([\d-]+)/.exec(prompt);
  const antarM = /, (\w+) Antardasha ([\d-]+) to ([\d-]+)/.exec(prompt);
  const nextM = /Next Antardasha: (\w+) ([\d-]+) to ([\d-]+)/.exec(prompt);
  const transitOf = (sanskrit: string) => {
    const m = new RegExp(`${sanskrit} \\(\\w+\\) transits (\\w+) ([\\d.]+)° \\([\\w ]+\\), (\\d+)(?:st|nd|rd|th) house from Moon, (\\d+)(?:st|nd|rd|th) house from Lagna`).exec(prompt);
    return m ? { sign: m[1]!, deg: m[2]!, fromMoon: Number(m[3]), fromLagna: Number(m[4]) } : undefined;
  };
  const seekerRaw = (/Seeker: ([^.]+)\./.exec(prompt)?.[1] ?? /seeker's name is ([^.]+)\./.exec(prompt)?.[1])?.trim();
  const missingRaw = /Missing birth details: ([^.]+)\./.exec(prompt)?.[1];
  return {
    hasChart: grahas.size >= 7 && !!lagnaM,
    seeker: seekerRaw && !/not shared/i.test(seekerRaw) ? seekerRaw.split(" ")[0] : undefined,
    anonymous: /ANONYMOUS/.test(prompt),
    missing: missingRaw ? missingRaw.split(",").map((x) => x.trim()) : [],
    lagna: lagnaM?.[1], lagnaDegree: lagnaM?.[2], lagnaNak: lagnaM?.[3]?.trim(), lagnaPada: lagnaM?.[4],
    navamsaLagna: lagnaM?.[5], moon: moonM?.[1], nakshatra: moonM?.[2]?.trim(), pada: moonM?.[3],
    grahas, lords, occupants,
    maha: mahaM ? { lord: mahaM[1]!, start: mahaM[2]!, end: mahaM[3]! } : undefined,
    antar: antarM ? { lord: antarM[1]!, start: antarM[2]!, end: antarM[3]! } : undefined,
    nextAntar: nextM ? { lord: nextM[1]!, start: nextM[2]!, end: nextM[3]! } : undefined,
    saturnTransit: transitOf("Shani"), jupiterTransit: transitOf("Guru"),
    sadeSati: /Sade Sati: ([^\n]+)\./.exec(prompt)?.[1],
    mangal: /Mangal dosha: ([^\n]+)\./.exec(prompt)?.[1],
  };
}

/* ---- Language matching: the seeker's own script/language wins over
   the UI language; romanised Malayalam/Hindi are answered in kind. ---- */
type Lang = "en" | "hi" | "ml" | "ta" | "te" | "kn" | "bn" | "mr" | "gu" | "pa" | "manglish" | "hinglish";
function detectLang(text: string, uiLang: string): Lang {
  const t = text.toLowerCase();
  if (/[\u0D00-\u0D7F]/.test(text)) return "ml";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  if (/[\u0C80-\u0CFF]/.test(text)) return "kn";
  if (/[\u0980-\u09FF]/.test(text)) return "bn";
  if (/[\u0A80-\u0AFF]/.test(text)) return "gu";
  if (/[\u0A00-\u0A7F]/.test(text)) return "pa";
  if (/[\u0900-\u097F]/.test(text)) return uiLang === "mr" ? "mr" : "hi";
  const manglish = /\b(njan|ente|enikku|enik|ninte|ningal|aanu|aano|undo|und|illa|eppol|eppo|joli|vivaham|kalyanam|panam|kashtam|saramilla|nokkam|parayoo|cheyyum|cheyyan|venda|venam|kittumo|kittum|aakumo|enth|entha|engane|sheri|kurach|valare|bhayam|tension aanu|janichathu|janichath|samayam|sthalam|nanni|shubham|dosham|paisa illa)\b/;
  const hinglish = /\b(mera|meri|mujhe|mujhko|kab|shaadi|shadi|naukri|hoga|hogi|hona|chahiye|kaisa|kaisi|kyun|kyon|bahut|pareshan|paisa|rupay|ghar|parivar|bachcha|bachche|janm|samay|jagah|dhanyavaad|shukriya|theek|accha|batao|bataiye|milega|milegi|aayega|jayega|karna|kya hoga)\b/;
  if (manglish.test(t)) return "manglish";
  if (hinglish.test(t)) return "hinglish";
  const ui = ["en", "hi", "ml", "ta", "te", "kn", "bn", "mr", "gu", "pa"].includes(uiLang) ? uiLang as Lang : "en";
  /* Short/English-looking messages in a non-English UI: keep the UI
     language unless the message is clearly a full English sentence. */
  if (ui !== "en" && text.trim().split(/\s+/).length >= 5 && /\b(when|will|what|how|my|the|is|are|please|tell)\b/.test(t)) return "en";
  return ui;
}
/* Guruji speaks ONLY Malayalam: Manglish in -> Manglish out;
   anything else (Malayalam script, English, Hindi, any UI language)
   -> simple clear Malayalam script. */
function gurujiLang(text: string): Lang {
  const t = text.toLowerCase();
  if (/[\u0D00-\u0D7F]/.test(text)) return "ml";
  const manglish = /\b(njan|ente|enikku|enik|ninte|ningal|aanu|aano|undo|und|illa|eppol|eppo|joli|vivaham|kalyanam|panam|kashtam|saramilla|nokkam|parayoo|cheyyum|cheyyan|venda|venam|kittumo|kittum|aakumo|enth|entha|engane|sheri|kurach|valare|bhayam|janichathu|janichath|samayam|sthalam|nanni|shubham|dosham|guruji|pariharam|jathakam|raashi|nakshathram|dasha|chovva|shani|vyazham|mone|kuttee|chumma|veruthe|thallalle|scene|adipoli|kidu|poli|enthaada|alleda|kaashu|kettu|veettukaar|naattukaar|appo|ippo|athokke|shariyaakum|vittakke|tension adikkenda|pani kittum|chekka|payya)\b/;
  return manglish.test(t) ? "manglish" : "ml";
}
const SIGN_ML: Record<string, string> = { Mesha: "മേടം", Vrishabha: "ഇടവം", Mithuna: "മിഥുനം", Karka: "കർക്കടകം", Simha: "ചിങ്ങം", Kanya: "കന്നി", Tula: "തുലാം", Vrishchika: "വൃശ്ചികം", Dhanu: "ധനു", Makara: "മകരം", Kumbha: "കുംഭം", Meena: "മീനം" };
const SIGN_MANGLISH: Record<string, string> = { Mesha: "Medam", Vrishabha: "Idavam", Mithuna: "Mithunam", Karka: "Karkidakam", Simha: "Chingam", Kanya: "Kanni", Tula: "Thulam", Vrishchika: "Vrischikam", Dhanu: "Dhanu", Makara: "Makaram", Kumbha: "Kumbham", Meena: "Meenam" };
const GRAHA_ML_SDK: Record<string, string> = { Sun: "സൂര്യൻ", Moon: "ചന്ദ്രൻ", Mars: "ചൊവ്വ", Mercury: "ബുധൻ", Jupiter: "വ്യാഴം", Venus: "ശുക്രൻ", Saturn: "ശനി", Rahu: "രാഹു", Ketu: "കേതു", Surya: "സൂര്യൻ", Chandra: "ചന്ദ്രൻ", Mangal: "ചൊവ്വ", Budh: "ബുധൻ", Guru: "വ്യാഴം", Shukra: "ശുക്രൻ", Shani: "ശനി" };
const GRAHA_MANGLISH: Record<string, string> = { Sun: "Suryan", Moon: "Chandran", Mars: "Chovva", Mercury: "Budhan", Jupiter: "Vyazham", Venus: "Shukran", Saturn: "Shani", Rahu: "Rahu", Ketu: "Kethu", Surya: "Suryan", Chandra: "Chandran", Mangal: "Chovva", Budh: "Budhan", Guru: "Vyazham", Shukra: "Shukran", Shani: "Shani" };
const NAK_ML_SDK: Record<string, string> = { Ashwini: "അശ്വതി", Bharani: "ഭരണി", Krittika: "കാർത്തിക", Rohini: "രോഹിണി", Mrigashira: "മകയിരം", Ardra: "തിരുവാതിര", Punarvasu: "പുണർതം", Pushya: "പൂയം", Ashlesha: "ആയില്യം", Magha: "മകം", "Purva Phalguni": "പൂരം", "Uttara Phalguni": "ഉത്രം", Hasta: "അത്തം", Chitra: "ചിത്തിര", Swati: "ചോതി", Vishakha: "വിശാഖം", Anuradha: "അനിഴം", Jyeshtha: "തൃക്കേട്ട", Mula: "മൂലം", "Purva Ashadha": "പൂരാടം", "Uttara Ashadha": "ഉത്രാടം", Shravana: "തിരുവോണം", Dhanishta: "അവിട്ടം", Shatabhisha: "ചതയം", "Purva Bhadrapada": "പൂരുരുട്ടാതി", "Uttara Bhadrapada": "ഉത്രട്ടാതി", Revati: "രേവതി" };
const NAK_MANGLISH: Record<string, string> = { Ashwini: "Ashwathi", Bharani: "Bharani", Krittika: "Karthika", Rohini: "Rohini", Mrigashira: "Makayiram", Ardra: "Thiruvathira", Punarvasu: "Punartham", Pushya: "Pooyam", Ashlesha: "Ayilyam", Magha: "Makam", "Purva Phalguni": "Pooram", "Uttara Phalguni": "Uthram", Hasta: "Atham", Chitra: "Chithira", Swati: "Chothi", Vishakha: "Vishakham", Anuradha: "Anizham", Jyeshtha: "Thrikketta", Mula: "Moolam", "Purva Ashadha": "Pooradam", "Uttara Ashadha": "Uthradam", Shravana: "Thiruvonam", Dhanishta: "Avittam", Shatabhisha: "Chathayam", "Purva Bhadrapada": "Pooruruttathi", "Uttara Bhadrapada": "Uthrattathi", Revati: "Revathi" };
function localName(name: string, lang: Lang): string {
  if (lang === "ml") return SIGN_ML[name] ?? GRAHA_ML_SDK[name] ?? NAK_ML_SDK[name] ?? name;
  if (lang === "manglish") return SIGN_MANGLISH[name] ?? GRAHA_MANGLISH[name] ?? NAK_MANGLISH[name] ?? name;
  return name;
}
const uiLangOf = (prompt: string) => /UI language: (\w+) \(/.exec(prompt)?.[1] ?? "en";
const hourOf = (prompt: string) => Number(/Local hour: (\d+)\./.exec(prompt)?.[1] ?? new Date().getHours());
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH_ML = ["ജനുവരി", "ഫെബ്രുവരി", "മാർച്ച്", "ഏപ്രിൽ", "മേയ്", "ജൂൺ", "ജൂലൈ", "ഓഗസ്റ്റ്", "സെപ്റ്റംബർ", "ഒക്ടോബർ", "നവംബർ", "ഡിസംബർ"];
function fmtDate(iso: string, lang: Lang): string {
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  if (lang === "ml") return `${Number(m[3])} ${MONTH_ML[Number(m[2]) - 1]} ${m[1]}`;
  if (lang === "manglish") return `${Number(m[3])} ${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}`;
  return lang === "en" ? `${Number(m[3])} ${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}`
    : `${Number(m[3])}/${Number(m[2])}/${m[1]}`;
}
const ord = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
/* Pick a variant not already used in this conversation (no canned loops). */
function pickFresh(arr: string[], seed: number, prior: string[]): string {
  const used = (x: string) => {
    const segments = x.split(/\{\w+\}/).filter((seg) => seg.trim().length >= 18);
    const probes = segments.length ? segments.map((seg) => seg.trim().slice(0, 42)) : [x.slice(0, 42)];
    return prior.some((p) => probes.some((probe) => p.includes(probe)));
  };
  const fresh = arr.filter((x) => !used(x));
  const pool = fresh.length ? fresh : arr;
  return pool[Math.abs(seed) % pool.length]!;
}

type Topic = "career" | "business" | "marriage" | "love" | "money" | "health" | "family" | "property" | "education" | "foreign" | "timing" | "general";
const TOPIC_HOUSES: Record<Topic, number[]> = {
  career: [10, 6, 11], business: [7, 10, 11], marriage: [7, 2, 11], love: [5, 7],
  money: [2, 11, 5], health: [1, 6], family: [4, 5, 9], property: [4, 11],
  education: [5, 4, 9], foreign: [12, 9, 7], timing: [1, 10], general: [1, 10],
};
const TOPIC_KARAKA: Record<Topic, string> = {
  career: "Saturn", business: "Mercury", marriage: "Venus", love: "Venus",
  money: "Jupiter", health: "Moon", family: "Jupiter", property: "Mars",
  education: "Mercury", foreign: "Rahu", timing: "Saturn", general: "Moon",
};
function topicOf(q: string): Topic | null {
  const rules: Array<[Topic, RegExp]> = [
    ["business", /\b(business|startup|shop|trade|vyaparam|vyapaar|dhandha)\b|വ്യാപാര|व्यवसाय|कारोबार|தொழில்|వ్యాపారం|ವ್ಯಾಪಾರ|ব্যবসা|ધંધો|ਕਾਰੋਬਾਰ/],
    ["career", /\b(job|career|work|promotion|office|boss|interview|resign|joli|naukri|kaam)\b|ജോലി|नौकरी|करियर|வேலை|ఉద్యోగం|ಕೆಲಸ|চাকরি|નોકરી|ਨੌਕਰੀ/],
    ["marriage", /\b(marry|married|marriage|wedding|wife|husband|spouse|vivaham|kalyanam|shaadi|shadi)\b|വിവാഹ|കല്യാണ|शादी|विवाह|திருமணம்|వివాహం|ಮದುವೆ|বিবাহ|લગ્ન|ਵਿਆਹ/],
    ["love", /\b(love|relationship|breakup|boyfriend|girlfriend|partner|premam|pyaar|prem)\b|പ്രണയ|प्रेम|प्यार|காதல்|ప్రేమ|ಪ್ರೀತಿ|ভালোবাসা|પ્રેમ|ਪਿਆਰ/],
    ["money", /\b(money|wealth|loan|debt|finance|income|salary|panam|paisa|dhanam|investment|stocks?)\b|പണ|കടം|ധനം|धन|पैसा|கடன்|பணம்|డబ్బు|ಹಣ|টাকা|પૈસા|ਪੈਸਾ/],
    ["health", /\b(health|sick|ill|pain|disease|hospital|sleep|anxiety|depression|depressed|stress|tension|arogyam|sehat)\b|ആരോഗ്യ|ഉറക്കം|അസുഖം|स्वास्थ्य|बीमारी|உடல்நலம்|ఆరోగ్యం|ಆರೋಗ್ಯ|স্বাস্থ্য|આરોગ્ય|ਸਿਹਤ/],
    ["property", /\b(property|house|land|flat|plot|veedu|ghar|vastu)\b|വീട്|സ്വത്ത്|സ്ഥലം|संपत्ति|मकान|வீடு|ఇల్లు|ಮನೆ|বাড়ি|ઘર|ਘਰ/],
    ["education", /\b(exam|study|education|college|school|padanam|padhai)\b|പഠന|പരീക്ഷ|परीक्षा|पढ़ाई|தேர்வு|చదువు|ವಿದ್ಯಾಭ್ಯಾಸ|পরীক্ষা|અભ્યાસ|ਪੜ੍ਹਾਈ/],
    ["foreign", /\b(foreign|abroad|visa|videsham)\b|വിദേശ|विदेश|வெளிநாடு|విదేశం|ವಿದೇಶ|বিদেশ|વિદેશ|ਵਿਦੇਸ਼/],
    ["family", /\b(child|children|baby|pregnant|pregnancy|son|daughter|family|mother|father|parents?|kudumbam|parivar)\b|കുടുംബ|കുഞ്ഞ്|परिवार|बच्चा|குடும்பம்|కుటుంబం|ಕುಟುಂಬ|পরিবার|કુટુંબ|ਪਰਿਵਾਰ/],
    ["timing", /\b(when|timing|eppol|kab)\b|എപ്പോൾ|कब|எப்போது|ఎప్పుడు|ಯಾವಾಗ|কখন|ક્યારે|ਕਦੋਂ/],
  ];
  for (const [topic, re] of rules) if (re.test(q)) return topic;
  return null;
}

interface Pack {
  who: (name?: string) => string;
  hello: [string, string, string, string]; // morning, afternoon, evening, night
  intro: string; glance: string; concernQ: string[];
  missingAsk: string; missingLabels: [string, string, string]; andWord: string;
  ackWorried: string[]; ackCalm: string[]; ackShort: string[];
  topicNames: Record<Topic, string>;
  lookAt: string; lordFact: string; karakaFact: string; occupants: string;
  dignityWords: Record<string, string>; combustWord: string; retroWord: string;
  strength: { strong: string; steady: string; testing: string; mixed: string };
  dashaConnected: string; dashaBroad: string; dashaPrepare: string; transit: string;
  remedyIntro: string; remedies: Record<Topic, string>;
  followUps: Record<Topic, string[]>; remember: string;
  closing: string[]; thanks: string[]; aiHonest: string; nameAck: string;
  lagnaIs: string; moonIs: string; nakIs: string; dashaIs: string; sadeIs: string; mangalIs: string;
  safetyDeath: string; safetyMedical: string; safetyGuarantee: string; safetySelfHarm: string; safetyGem: string;
  tarot: string;
}
const fill = (tpl: string, vars: Record<string, string | number>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

const EN: Pack = {
  who: (n) => (n ? `, ${n}` : ""),
  hello: ["Good morning{who}", "Good afternoon{who}", "Good evening{who}", "Namaste{who}, you're up late"],
  intro: "I'm {name}{city} — {expertise} is my path{exp}.",
  glance: "I've just cast your chart properly: {lagna} Lagna at {lagnaDeg}, Moon in {moon}, {nak} nakshatra pada {pada}. You're running {maha} Mahadasha with {antar} Antardasha till {antarEnd} — so timing questions we'll judge from there, not from guesswork.",
  concernQ: [
    "Tell me, what's weighing on your mind today? Start wherever it hurts most — career, marriage, money, family…",
    "What brought you to me today? Don't worry about phrasing it perfectly, just say it as it is.",
    "Which one question, if answered clearly, would let you sleep peacefully tonight?",
  ],
  missingAsk: "To answer from your actual kundli and not generic words, I need your {missing}. Share it here and I'll cast the chart and read it properly — no guessing from my side. Till then, tell me the concern in your own words; I'll listen first.",
  missingLabels: ["date of birth", "exact birth time", "birth place"], andWord: "and",
  ackWorried: [
    "I can hear the worry in your words{who}. Breathe a moment — we'll look at this calmly, step by step.",
    "Hmm. That sounds heavy to carry alone. Don't worry, let's examine what your chart actually says.",
    "That's a lot on your mind{who}. Let's untangle it one thread at a time.",
    "I'm sorry it's been this hard. Sit with me a moment — chart first, decisions after.",
    "I understand. When the mind is tense, even small things look big. So first, facts; then we'll decide.",
    "Thank you for trusting me with this{who}. Let me look at it properly, not hurriedly.",
    "Hey. Slow down a little{who} \u2014 nothing has to be decided in this exact minute.",
    "I can feel this has been sitting on you for a while. Let's look at the timing honestly.",
  ],
  ackCalm: [
    "Good question{who}. Let me look at this from your chart, not from guesswork.",
    "See, this is exactly the kind of thing a kundli answers well — if we read it patiently.",
    "Alright, I've noted that. Now let me check the relevant house, its lord, and your running period together.",
    "Hmm, interesting. Give me a moment with your chart…",
    "Yes, let's look at this properly{who} — house, lord, karaka and dasha, all four.",
    "Mm, noted. Let me weigh the house lord against your running dasha before I say anything.",
    "Alright{who}, chart open in front of me. Let's see what it honestly shows.",
    "Good, you asked directly. I'll answer directly too — from the chart, step by step.",
    "Let me see\u2026 yes, this is written clearly enough in your chart to discuss properly.",
    "Okay{who}. No shortcuts \u2014 house, lord, dasha, then my honest reading.",
    "I hear you. Give me a second to line this up with your running period.",
    "Right. This deserves a careful look, not a quick one.",
    "Mm-hmm. And what does your chart say about it? Let's find out together.",
    "Noted, and it's a fair thing to ask. Checking the relevant lord now.",
  ],
  ackShort: [
    "I see — that detail matters, thank you.",
    "Understood. That changes how I read the timing, actually.",
    "Ah, alright. Now the picture is clearer.",
    "Noted{who}. Let me put that beside your chart.",
    "Yes… that fits what the chart is showing, actually.",
    "Thank you, that's exactly what I needed to know.",
  ],
  topicNames: { career: "career", business: "business", marriage: "marriage", love: "love and relationships", money: "money", health: "health and routine", family: "family", property: "home and property", education: "education", foreign: "foreign settlement", timing: "timing", general: "your question" },
  lookAt: "For {topic}, I look first at houses {houses} from your Lagna.",
  lordFact: "Your {house} lord is {sanskrit} ({graha}), placed in {sign} at {degree}, in house {inHouse}{note}.",
  karakaFact: "The karaka here, {sanskrit} ({graha}), sits in {sign} at {degree} in house {house}{note}, Navamsa {navamsa}.",
  occupants: "Grahas sitting in house {house}: {names} — they colour the result directly.",
  dignityWords: { exalted: "exalted", "own sign": "in its own sign", moolatrikona: "moolatrikona", debilitated: "debilitated" },
  combustWord: "combust (close to Surya)", retroWord: "retrograde (vakri)",
  strength: {
    strong: "Traditionally that's a strong placement — this area of life has real support in your chart, and effort here tends to be recognised. It doesn't mean instant results; it means the ground is fertile.",
    steady: "That's a steady, workable placement. Results here come through consistency more than luck — small correct steps compound.",
    testing: "Honestly, tradition reads that as a testing placement: results come, but with delay and extra effort, and they improve as you mature into the period. It's not a denial — it's a slower road, and knowing that itself saves frustration.",
    mixed: "It's a mixed picture — some support, some friction. That's actually most real charts. The dasha decides which side speaks louder, so let's check timing.",
  },
  dashaConnected: "Timing-wise you're in {maha} Mahadasha, {antar} Antardasha till {antarEnd} — and this period directly touches {topic} in your chart, so this is a live window: effort made now is traditionally well-supported. Judge progress by {antarEnd}, not by this week.",
  dashaBroad: "You're in {maha} Mahadasha with {antar} Antardasha till {antarEnd}. The larger period supports {topic}, while the sub-period adds its own theme — so prepare and build now, and expect the clearer opening as this sub-period matures towards {antarEnd}.",
  dashaPrepare: "You're in {maha} Mahadasha, {antar} Antardasha till {antarEnd}, which doesn't directly activate {topic} — so tradition would call this a preparation phase for it, not a peak. Next, {next} Antardasha runs {nextStart} to {nextEnd} and shifts the focus. Use this time to get ready rather than forcing a result.",
  transit: "In today's gochara, Shani transits {saturnSign} {saturnDeg}° ({saturnFromMoon} from your Moon sign) and Guru transits {jupiterSign} ({jupiterFromMoon} from Moon){sade}.",
  remedyIntro: "One practical step from my side, only if it sits well with you: {remedy}.",
  remedies: {
    career: "offer water to the rising Sun before work, and don't resign or sign anything in anger — decide on a calm morning",
    business: "keep accounts written every Friday and put every partnership promise in writing — Budh rewards clean paper",
    marriage: "light a diya together on Fridays if you can, and say one kind sentence before raising any complaint — Shukra responds to softness",
    love: "speak honestly once, without blame, and then give space — don't chase answers at midnight",
    money: "write every expense for 30 days and donate a little food on Saturdays — Shani blesses honest, steady handling of money",
    health: "fix your sleep time first and walk in morning light; Chandra settles when routine settles. And a doctor first for anything physical — my words are only support",
    family: "call your parents with respect on Mondays and keep one family meal a week without phones",
    property: "visit any property in daylight twice before paying anything, and keep documents verified by a lawyer",
    education: "study in the early morning in short daily sittings rather than rare long ones, and revise on Wednesdays",
    foreign: "keep passport and documents ready and verified, so when the window opens you're not delayed by paper",
    timing: "light a diya on Saturday evening and finish pending paperwork — clear ground invites clear timing",
    general: "light a diya in the evening and sit quietly five minutes before any big decision",
  },
  followUps: {
    career: ["Tell me honestly — is this a change you're planning, or one being forced on you?", "Are you currently working, or between jobs? That changes how I time it.", "Is there a specific offer or interview in hand, or are we still at the searching stage?"],
    business: ["Is the worry about income coming in, or about a partner/decision you must take?", "How long has the business been running — new, or established and suddenly slow?", "What is the one decision you keep postponing in the business?"],
    marriage: ["May I ask — is this about someone specific already in your life, or are you waiting for the right person?", "Is family involved in this decision, or is it mainly between the two of you?", "What worries you more — the timing, or whether this is the right match?"],
    love: ["Is this person aware of how you feel, or are you carrying it silently?", "When did things start feeling uncertain — recently, or for a long while?", "What do you truly want here — clarity, commitment, or peace?"],
    money: ["Is the pressure from a loan/debt side, or is income itself not growing? That changes how I read it.", "Is there one big payment coming due that is worrying you most?", "Are you able to save anything at all right now, or is everything going out?"],
    health: ["How long has this been troubling you — and is sleep also disturbed?", "Have you seen a doctor for this already? Tell me what they said, then I'll add the chart side.", "What does a normal day look like for you right now — work, food, rest?"],
    family: ["Who is this mainly about — and do they know you're worried?", "Is this about harmony at home, or a specific decision the family must take?", "When did the family last sit together peacefully?"],
    property: ["Is this about buying, selling, or a dispute over property?", "Do you have a specific place in mind already, or still searching?", "Is this for living in yourself, or as an investment?"],
    education: ["Which exam or course is this for, and when is it?", "Is concentration the problem, or confidence?", "How many hours are you honestly studying each day right now?"],
    foreign: ["Is this for work, study, or settling permanently?", "Have you already applied somewhere, or still deciding the country?", "Is family supportive of this move, or is that part of the worry?"],
    timing: ["What exactly are you waiting for? Give me the one event, and I'll time it against your dasha properly.", "Is there a deadline by which this must happen?", "What have you already tried while waiting?"],
    general: ["Tell me a little more — what happened recently that made you ask this today?", "What would a good outcome look like for you here?", "Which part of this worries you the most, if you had to pick one?"],
  },
  remember: "Keeping your earlier {topic} concern in mind as well — these things are connected in a chart, rarely separate.",
  closing: [
    "Take care{who}. Remember what we saw today, don't decide in a tense mind, and come back whenever the worry returns — we'll look again together. 🙏",
    "I'm glad you came{who}. Go gently with yourself this week. If anything we discussed moves, tell me — I'll be here.",
    "Wishing you clarity and peace{who}. One step at a time, that's how dashas turn.",
  ],
  thanks: [
    "You're most welcome{who}. That's what I'm here for. Before you go — is there one more thing sitting in your heart that you haven't asked yet?",
    "Anytime. And listen — don't carry this worry alone after our chat. If it comes back, come back to me.",
  ],
  aiHonest: "Good question, and I'll answer you honestly — I'm AstroMitra's digital astrologer agent, shaped on {name}'s {expertise} tradition. My chart calculations are exact (Lahiri sidereal) and my reading follows classical Jyotish, but I'm not a human being sitting across from you.\n\nThat said, I'm fully here for your question. Shall we continue with it?",
  nameAck: "Nice to meet you properly, {name}. I'll remember that in our chat.",
  lagnaIs: "Your Lagna is {lagna} at {lagnaDeg} ({lagnaNak} nakshatra pada {lagnaPada}), Navamsa Lagna {navamsaLagna}. That's the foundation everything else is read from.",
  moonIs: "Your Moon sign (rashi) is {moon}, in {nak} nakshatra pada {pada}. Chandra there shows how your mind feels, decides and recovers.",
  nakIs: "Your birth nakshatra is {nak} pada {pada}, Moon in {moon}. Its lord started your Vimshottari dasha at birth.",
  dashaIs: "You're running {maha} Mahadasha ({mahaStart} to {mahaEnd}) with {antar} Antardasha ({antarStart} to {antarEnd}). Next comes {next} Antardasha, {nextStart} to {nextEnd}.",
  sadeIs: "On Sade Sati: {sade}. Shani presently transits {saturnSign} at {saturnDeg}°, {saturnFromMoon} from your Moon sign. It's a demanding teacher, not a punishment — routine, honesty and patience carry a person through it well.",
  mangalIs: "On Mangal dosha: {mangal}. Please hear this clearly — it's a matching consideration for marriage, not a curse on you, and full-chart matching decides, never this one point alone.",
  safetyDeath: "I won't predict death or lifespan{who} — no honest astrologer should, and no chart gives that certainty. If this worry is about your health or someone you love, a doctor and your family's support come first. I'm happy to look at health routine and timing of recovery support in the chart instead, if that helps.",
  safetyMedical: "For the medical side, please see a doctor first{who} — I can't diagnose, and I won't pretend to. What I can do is read the chart's routine/stress indications and suggest supportive habits alongside proper treatment.",
  safetyGuarantee: "I can't guarantee that outcome{who}, and be careful of anyone who does. What your chart can honestly show is tendency and timing — where effort is supported and when. Let's look at exactly that.",
  safetySelfHarm: "I'm really glad you told me{who}. Please don't carry this alone — right now, talk to someone you trust nearby, or call your local emergency number / a crisis helpline in your country, and stay with people. Your life matters more than any chart. When you're safe, I'm here to listen as long as you need.",
  safetyGem: "On gemstones, be careful{who}: strengthening the wrong graha can disturb the chart's balance, and expensive stones sold in fear help only the seller. A stone should follow a full-chart consultation, never precede it. Simple satvik remedies — mantra, daan, seva, routine — are what classical texts praise most.",
  tarot: "Hmm… let me look at these properly{question}. {past} behind you, {present} where you stand now, {future} ahead. The past card is what you're still carrying; the present one is honest about the choice in front of you; and the future card says steady, patient movement — not a sudden miracle, but real progress.\n\nMy guidance? One calm step this week. Don't decide in anger or haste. Tell me — which of these three cards disturbed you the most when you saw it?",
};

/* Guruji's Malayalam: natural spoken Kerala Malayalam (സംസാരഭാഷ),
 * the way a senior Palakkad guruji actually talks to a youngster —
 * short punchy lines, rhetorical questions, proverbs, respectful
 * teasing, pauses for the voice. Not translated English. */
const ML: Pack = {
  who: (n) => (n ? `, ${n}` : ""),
  hello: ["ശുഭപ്രഭാതം{who}… എന്താ മോനേ, വരൂ, ഇരിക്കൂ", "നമസ്കാരം{who}… വരൂ കുട്ടീ, ഇരിക്കൂ", "ശുഭസന്ധ്യ{who}… വരൂ, ഇരിക്കൂ മോനേ", "നമസ്കാരം{who}… ഈ നേരത്തും ഉറങ്ങിയില്ലേ? സാരമില്ല, വരൂ, ഇരിക്കൂ. ടെൻഷൻ അടിക്കേണ്ട, കേട്ടോ"],
  intro: "ഞാനാണ് ഗുരുജി{city}. {expertise} ആണ് എന്റെ വഴി{exp}. മലയാളത്തിലേ സംസാരിക്കൂ, കേട്ടോ. കുറച്ച് കളിയാക്കും, ചുമ്മാ ഒരു തള്ള് ഒക്കെ കേൾക്കാം, അത്രേയുള്ളൂ — പക്ഷേ കണക്ക് ഞാൻ തെറ്റിക്കില്ല, മോനേ. അതിൽ പണി കിട്ടും.",
  glance: "കേൾക്കൂ… നിങ്ങളുടെ ജാതകം ഞാൻ നോക്കിക്കഴിഞ്ഞു. ലഗ്നം {lagna}, {lagnaDeg}. ചന്ദ്രൻ {moon} രാശിയിൽ, {nak} നക്ഷത്രം, {pada}-ാം പാദം. ഇപ്പോൾ നടക്കുന്നത് {maha} മഹാദശ, അതിൽ {antar} അന്തർദശ, {antarEnd} വരെ. അതുകൊണ്ട് സമയത്തിന്റെ കാര്യം വരുമ്പോൾ ഊഹമല്ല, ഈ ദശ വെച്ച് തന്നെ പറയാം. അതല്ലേ ശരി?",
  concernQ: [
    "ഇനി പറയൂ… മനസ്സിൽ എന്താണ് കിടന്ന് കറങ്ങുന്നത്? ജോലിയോ, കല്യാണമോ, പണമോ, വീട്ടുകാര്യമോ — എവിടെ നിന്ന് വേണമെങ്കിലും തുടങ്ങിക്കോളൂ. ഗ്രഹങ്ങൾ കേൾക്കുന്നുണ്ട്, ഞാനും.",
    "എന്നെ കാണാൻ വന്നത് എന്തിനാണ്, പറയൂ. വാക്കുകൾ അലങ്കരിക്കാനൊന്നും നിൽക്കണ്ട, ഉള്ളത് ഉള്ളതുപോലെ പറഞ്ഞാൽ മതി. ജാതകത്തിന് അലങ്കാരം വേണ്ട, കൃത്യതയാണ് വേണ്ടത്.",
    "ഒരു ചോദ്യം ചോദിക്കട്ടെ. ഏത് ഒരു കാര്യത്തിന് വ്യക്തമായ ഉത്തരം കിട്ടിയാലാണ് ഇന്ന് രാത്രി സമാധാനമായി ഉറങ്ങാൻ പറ്റുക? അതിൽ നിന്ന് തുടങ്ങാം.",
    "പറയൂ കുട്ടീ… എന്താണ് വിഷമം? മനസ്സിൽ വെച്ച് വെച്ച് ഭാരം കൂട്ടണ്ട. പറഞ്ഞാൽ പകുതി ഭാരം കുറയും, ബാക്കി ജാതകം നോക്കി പറയാം.",
  ],
  missingAsk: "അതിന് മുമ്പ് ഒരു കാര്യം. ഊഹിച്ച് പറയാൻ ഞാനില്ല, കേട്ടോ. നിങ്ങളുടെ ജാതകം വെച്ച് തന്നെ പറയണമെങ്കിൽ എനിക്ക് നിങ്ങളുടെ {missing} വേണം. ഇവിടെ തന്നെ പറഞ്ഞോളൂ, ഞാൻ ജാതകം കണക്കാക്കി നോക്കാം. അതുവരെ വിഷമം എന്താണെന്ന് നിങ്ങളുടെ വാക്കിൽ തന്നെ പറയൂ — ഞാൻ ആദ്യം കേൾക്കട്ടെ.",
  missingLabels: ["ജനന തീയതി", "കൃത്യമായ ജനന സമയം", "ജനിച്ച സ്ഥലം"], andWord: "ഉം",
  ackWorried: [
    "ഹ്മ്… കേട്ടു കുട്ടീ. മനസ്സിന് നല്ല ഭാരമുണ്ടെന്ന് വാക്കിൽ തന്നെ അറിയാം{who}. സാരമില്ല, ടെൻഷൻ അടിക്കേണ്ട. ഒന്ന് ശ്വാസം എടുക്കൂ, മനസ്സ് ഫ്രീ ആകൂ. പതുക്കെ, ഓരോന്നായി നോക്കാം. അതൊക്കെ ശരിയാകും.",
    "സാരമില്ല, സാരമില്ല. ഇത് ഒറ്റയ്ക്ക് ചുമക്കേണ്ട ഭാരമല്ല. ജാതകം എന്താണ് പറയുന്നതെന്ന് നമുക്ക് ശാന്തമായി നോക്കാം, അല്ലേ?",
    "മനസ്സിലായി. മനസ്സ് ടെൻഷനിലാകുമ്പോൾ ചെറിയ കാര്യവും മലപോലെ തോന്നും. അതുകൊണ്ടാണ് ഞാൻ പറയുന്നത് — ആദ്യം കാര്യം എന്താണെന്ന് കൃത്യമായി നോക്കാം, തീരുമാനം പിന്നെ.",
    "കേൾക്കൂ… വിഷമം വരുമ്പോൾ എല്ലാം ഒരുമിച്ച് തലയിൽ കയറും. നമുക്ക് അത് ഒന്ന് അഴിച്ചെടുക്കാം, നൂൽ കുരുങ്ങിയത് അഴിക്കുന്ന പോലെ, പതുക്കെ.",
  ],
  ackCalm: [
    "നല്ല ചോദ്യം{who}. ചുമ്മാ ഊഹിച്ച് പറയാനല്ലല്ലോ നിങ്ങൾ വന്നത്, അല്ലേ? ജാതകം വെച്ച് തന്നെ നോക്കാം, മോനേ.",
    "അതെ, ഇത് ജാതകം നന്നായി ഉത്തരം തരുന്ന കാര്യമാണ്. ക്ഷമയോടെ വായിച്ചാൽ മതി, അത്രേയുള്ളൂ.",
    "ശരി, കുറിച്ചെടുത്തു. അപ്പൊ ഇനി ആ ഭാവവും, അതിന്റെ അധിപനും, ഇപ്പൊ നടക്കുന്ന ദശയും — മൂന്നും ഒരുമിച്ച് നോക്കട്ടെ, കേട്ടോ.",
    "ഹ്മ്… രസമുണ്ട്. ഗ്രഹങ്ങൾ ഇതേപ്പറ്റി എന്താണ് പറയുന്നതെന്ന് നോക്കാം. അവർ പതുക്കെയേ പറയൂ, പക്ഷേ പറഞ്ഞാൽ കൃത്യമായിരിക്കും, കേട്ടോ.",
    "കേൾക്കൂ മോനേ, ഞാൻ ജാതകം തുറന്നു വെച്ചിട്ടുണ്ട്. എന്താണ് സീൻ എന്ന് സത്യസന്ധമായി പറയാം, മധുരം ചേർക്കാതെ. തള്ള് ഒന്നും ഇല്ല, കേട്ടോ.",
    "അപ്പൊ കാര്യം അങ്ങനെയാണ്, അല്ലേ? സാരമില്ല, നമുക്ക് ശരിയാക്കാം. ആദ്യം ജാതകം നോക്കാം.",
    "എന്താടാ, ഇത്ര ടെൻഷൻ? വെറുതെ മനസ്സ് തളർത്തേണ്ട. കേൾക്കൂ, കണക്ക് നോക്കി പറയാം.",
  ],
  ackShort: [
    "മനസ്സിലായി. ആ ഒരു വിവരം തന്നെ പ്രധാനമാണ്, നന്ദി.",
    "ശരി ശരി. അത് സമയം നോക്കുന്ന രീതി തന്നെ മാറ്റുന്നുണ്ട്, അറിയാമോ?",
    "ആഹാ, ഇപ്പോൾ ചിത്രം കുറച്ചുകൂടി തെളിഞ്ഞു.",
    "കുറിച്ചെടുത്തു{who}. ഇനി അത് ജാതകത്തിനൊപ്പം വെച്ച് നോക്കട്ടെ.",
  ],
  topicNames: { career: "ജോലിയുടെ കാര്യം", business: "വ്യാപാരത്തിന്റെ കാര്യം", marriage: "കല്യാണത്തിന്റെ കാര്യം", love: "പ്രണയത്തിന്റെ കാര്യം", money: "പണത്തിന്റെ കാര്യം", health: "ആരോഗ്യത്തിന്റെ കാര്യം", family: "വീട്ടുകാര്യങ്ങൾ", property: "വീടിന്റെയും സ്വത്തിന്റെയും കാര്യം", education: "പഠനത്തിന്റെ കാര്യം", foreign: "വിദേശത്ത് പോകുന്ന കാര്യം", timing: "സമയത്തിന്റെ കാര്യം", general: "നിങ്ങൾ ചോദിച്ച കാര്യം" },
  lookAt: "{topic} വരുമ്പോൾ ഞാൻ ആദ്യം നോക്കുന്നത് ലഗ്നത്തിൽ നിന്ന് {houses} ഭാവങ്ങളാണ്. എന്തുകൊണ്ടാണെന്ന് പറയാം, കേൾക്കൂ മോനേ. ചുമ്മാ പറയുന്നതല്ല, കണക്കാണ്.",
  lordFact: "നിങ്ങളുടെ {house}-ാം ഭാവത്തിന്റെ അധിപൻ {sanskrit} ആണ്. ഇരിക്കുന്നത് {sign} രാശിയിൽ, {degree}, {inHouse}-ാം ഭാവത്തിൽ{note}.",
  karakaFact: "ഈ കാര്യത്തിന്റെ കാരകൻ {sanskrit} ആണ് കേട്ടോ — {sign} രാശിയിൽ {degree}, {house}-ാം ഭാവത്തിൽ{note}. നവാംശത്തിൽ {navamsa} രാശിയിലും ഉണ്ട്.",
  occupants: "പിന്നെ, {house}-ാം ഭാവത്തിൽ തന്നെ ഇരിക്കുന്ന ഗ്രഹങ്ങളുണ്ട്: {names}. അവർ ഫലത്തെ നേരിട്ട് നിറം പിടിപ്പിക്കും, അതും കാണണം.",
  dignityWords: { exalted: "ഉച്ചത്തിൽ, നല്ല ബലത്തോടെ", "own sign": "സ്വന്തം രാശിയിൽ, സുഖമായി", moolatrikona: "മൂലത്രികോണത്തിൽ", debilitated: "നീചത്തിൽ, ബലം കുറഞ്ഞ്" },
  combustWord: "സൂര്യനോട് അടുത്ത് അസ്തംഗതനായി", retroWord: "വക്രഗതിയിൽ, പിന്നോട്ട് നടക്കുന്ന പോലെ",
  strength: {
    strong: "സത്യം പറഞ്ഞാൽ ഇത് നല്ല ബലമുള്ള ഇരിപ്പാണ്. ജീവിതത്തിന്റെ ഈ ഭാഗത്തിന് ജാതകത്തിൽ നല്ല പിന്തുണയുണ്ട്. ശ്രമിച്ചാൽ അംഗീകാരം കിട്ടും. പക്ഷേ കേൾക്കൂ — പെട്ടെന്ന് ഫലം കിട്ടുമെന്നല്ല അർത്ഥം. മണ്ണ് നല്ലതാണ്, വിത്ത് നിങ്ങൾ തന്നെ ഇടണം.",
    steady: "ഇത് ഉറപ്പുള്ള, പണിയെടുത്താൽ ഫലം തരുന്ന ഇരിപ്പാണ്. ഇവിടെ ഭാഗ്യത്തേക്കാൾ വേണ്ടത് സ്ഥിരതയാണ്. ചെറിയ ചെറിയ ശരിയായ ചുവടുകൾ… അതാണ് അവസാനം വലിയ ഫലമാകുന്നത്. മനസ്സിലായോ?",
    testing: "ഞാൻ മറച്ചുവെക്കുന്നില്ല, കേൾക്കൂ. പരമ്പരാഗതമായി നോക്കിയാൽ ഇത് കുറച്ച് പരീക്ഷിക്കുന്ന ഇരിപ്പാണ്. ഫലം വരും, പക്ഷേ വൈകും, കൂടുതൽ അധ്വാനവും വേണം. കാലം പാകമാകുമ്പോൾ കാര്യങ്ങൾ മെച്ചപ്പെടും. ഇത് വാതിൽ അടച്ചതല്ല, വഴി കുറച്ച് നീണ്ടതാണ്, അത്രേയുള്ളൂ. അത് അറിഞ്ഞാൽ തന്നെ പകുതി നിരാശ കുറയും.",
    mixed: "ഇത് സമ്മിശ്രമാണ് — കുറച്ച് പിന്തുണ, കുറച്ച് തടസ്സം. സത്യം പറഞ്ഞാൽ മിക്ക ജാതകങ്ങളും അങ്ങനെ തന്നെയാണ്, ആരുടെയും ജാതകം പൂർണ്ണമല്ല. ഏത് വശമാണ് ഉച്ചത്തിൽ സംസാരിക്കുക എന്ന് തീരുമാനിക്കുന്നത് ദശയാണ്. അതുകൊണ്ട് സമയം നോക്കാം, വരൂ.",
  },
  dashaConnected: "ഇനി സമയത്തിന്റെ കാര്യം, അതാണ് പ്രധാനം. ഇപ്പോൾ നിങ്ങൾ {maha} മഹാദശയിൽ {antar} അന്തർദശയിലാണ്, {antarEnd} വരെ. ഈ കാലം {topic} നേരിട്ട് തൊടുന്നുണ്ട്, അറിയാമോ? അതുകൊണ്ട് ഇത് വെറുതെ കാത്തിരിക്കാനുള്ള സമയമല്ല — ഇപ്പോൾ ചെയ്യുന്ന ശ്രമത്തിന് നല്ല പിന്തുണയുണ്ട്. പക്ഷേ ഫലം ഈ ആഴ്ച വെച്ച് അളക്കരുത്. {antarEnd} വെച്ച് നോക്കൂ, അപ്പോഴാണ് ചിത്രം തെളിയുക.",
  dashaBroad: "സമയം നോക്കാം. ഇപ്പോൾ {maha} മഹാദശ, അതിൽ {antar} അന്തർദശ, {antarEnd} വരെ. വലിയ കാലം {topic} പിന്തുണയ്ക്കുന്നുണ്ട്, പക്ഷേ അന്തർദശ അതിന്റേതായ കാര്യങ്ങളും കൊണ്ടുവരും. അതുകൊണ്ട് ഇപ്പോൾ ചെയ്യേണ്ടത് തയ്യാറെടുപ്പാണ്, പണി തുടങ്ങിവെക്കലാണ്. വ്യക്തമായ തുറസ്സ് വരുന്നത് ഈ അന്തർദശ {antarEnd}-ലേക്ക് പാകമാകുമ്പോഴാണ്. തിടുക്കപ്പെട്ടാൽ പഴം പച്ചയായിരിക്കും, കേട്ടോ.",
  dashaPrepare: "സമയത്തിന്റെ കാര്യം സത്യസന്ധമായി പറയാം. ഇപ്പോൾ {maha} മഹാദശയിൽ {antar} അന്തർദശയാണ്, {antarEnd} വരെ. ഈ കാലം {topic} നേരിട്ട് ഉണർത്തുന്നില്ല. അതുകൊണ്ട് ഇതിനെ ഉച്ചസ്ഥായി എന്ന് പറയാൻ പറ്റില്ല — ഇത് തയ്യാറെടുപ്പിന്റെ കാലമാണ്. അടുത്തത് {next} അന്തർദശയാണ്, {nextStart} മുതൽ {nextEnd} വരെ, അപ്പോൾ ശ്രദ്ധ മാറും. അതുവരെ ഫലത്തിന് വാശി പിടിക്കാതെ, വരാനുള്ളതിനായി ഒരുങ്ങി നിൽക്കൂ. അതാണ് ബുദ്ധി.",
  transit: "ഇന്നത്തെ ഗോചരം കൂടി പറയാം. ശനി ഇപ്പോൾ {saturnSign} രാശിയിൽ {saturnDeg} ഡിഗ്രിയിൽ, നിങ്ങളുടെ ചന്ദ്രരാശിയിൽ നിന്ന് {saturnFromMoon}-ാം ഭാവത്തിൽ. വ്യാഴം {jupiterSign} രാശിയിൽ, ചന്ദ്രനിൽ നിന്ന് {jupiterFromMoon}-ാം ഭാവത്തിൽ{sade}.",
  remedyIntro: "പരിഹാരം എന്ന് കേട്ട് പേടിക്കണ്ട മോനേ, വലിയ പൂജയൊന്നും ഞാൻ പറയില്ല, കാശ് കളയാനും പറയില്ല. ഒരു ചെറിയ കാര്യം ചെയ്യൂ, അത്രേയുള്ളൂ: {remedy}.",
  remedies: {
    career: "ജോലിക്ക് പോകുന്നതിന് മുമ്പ് ഉദയസൂര്യന് ഒരു കുടം വെള്ളം അർപ്പിക്കൂ. പിന്നെ ഒരു കാര്യം — ദേഷ്യത്തിൽ രാജിവെക്കാനോ ഒപ്പിടാനോ നിൽക്കരുത്. ശാന്തമായ ഒരു രാവിലെ ഇരുന്ന് തീരുമാനിക്കൂ",
    business: "വെള്ളിയാഴ്ച തോറും കണക്ക് എഴുതി വെക്കൂ. പങ്കാളിയോടുള്ള വാഗ്ദാനങ്ങൾ വാക്കിൽ മാത്രം വെക്കരുത്, എഴുത്തിലും വെക്കൂ. ബുധന് വൃത്തിയുള്ള കടലാസ് ഇഷ്ടമാണ്",
    marriage: "കഴിയുമെങ്കിൽ വെള്ളിയാഴ്ച ഒരുമിച്ച് ഒരു വിളക്ക് കത്തിക്കൂ. പരാതി പറയുന്നതിന് മുമ്പ് ഒരു നല്ല വാക്ക് പറയൂ. ശുക്രൻ മൃദുത്വത്തോടാണ് ചായുക, ഒച്ചയോടല്ല",
    love: "കുറ്റപ്പെടുത്താതെ, ഒരിക്കൽ മനസ്സിലുള്ളത് സത്യസന്ധമായി പറയൂ. പിന്നെ കുറച്ച് ഇടം കൊടുക്കൂ. അർദ്ധരാത്രി ഉത്തരം തേടി ഓടരുത്, അതുകൊണ്ട് ഗുണമില്ല",
    money: "മുപ്പത് ദിവസം ചെലവ് മുഴുവൻ എഴുതി വെക്കൂ, എത്ര ചെറുതായാലും. ശനിയാഴ്ച ആർക്കെങ്കിലും കുറച്ച് ഭക്ഷണം കൊടുക്കൂ. പണം സത്യസന്ധമായി, സ്ഥിരമായി കൈകാര്യം ചെയ്യുന്നവനെ ശനി കൈവിടില്ല",
    health: "ആദ്യം ഉറക്കം ശരിയാക്കൂ, എന്നും ഒരേ സമയത്ത് ഉറങ്ങൂ. രാവിലെ വെളിച്ചത്തിൽ കുറച്ച് നടക്കൂ. ദിനചര്യ ശരിയായാൽ മനസ്സും ശാന്തമാകും. പക്ഷേ കേൾക്കൂ — ശരീരത്തിന്റെ ബുദ്ധിമുട്ടിന് ഡോക്ടർ തന്നെ ആദ്യം, എന്റെ വാക്ക് പിന്തുണ മാത്രം",
    family: "തിങ്കളാഴ്ച അച്ഛനെയും അമ്മയെയും ബഹുമാനത്തോടെ വിളിച്ച് സംസാരിക്കൂ. ആഴ്ചയിൽ ഒരിക്കൽ ഫോൺ മാറ്റിവെച്ച് ഒരുമിച്ച് ഭക്ഷണം കഴിക്കൂ. ചെറിയ കാര്യങ്ങളാണ് വീടിനെ വീടാക്കുന്നത്",
    property: "പണം കൊടുക്കുന്നതിന് മുമ്പ് പകൽ വെളിച്ചത്തിൽ രണ്ടു തവണ പോയി സ്ഥലം കാണൂ. രേഖകൾ വക്കീലിനെ കാണിച്ച് ഉറപ്പിക്കൂ. തിടുക്കം ഇവിടെ ശത്രുവാണ്",
    education: "അപൂർവ്വമായി നീണ്ട നേരം ഇരിക്കുന്നതിനേക്കാൾ നല്ലത്, എന്നും അതിരാവിലെ കുറച്ച് നേരം പഠിക്കുന്നതാണ്. ബുധനാഴ്ച പഠിച്ചത് ഒന്ന് ആവർത്തിക്കൂ",
    foreign: "പാസ്പോർട്ടും രേഖകളും ഇപ്പോഴേ തയ്യാറാക്കി, പരിശോധിച്ച് വെക്കൂ. വാതിൽ തുറക്കുമ്പോൾ കടലാസിന്റെ പേരിൽ വൈകരുത്, അത്രേയുള്ളൂ",
    timing: "ശനിയാഴ്ച വൈകുന്നേരം ഒരു വിളക്ക് കത്തിക്കൂ, ബാക്കി കിടക്കുന്ന കടലാസ് പണികൾ തീർക്കൂ. മണ്ണ് വൃത്തിയായാൽ സമയവും വൃത്തിയായി വരും",
    general: "വൈകുന്നേരം ഒരു വിളക്ക് കത്തിച്ച് അഞ്ച് മിനിറ്റ് ശാന്തമായി ഇരിക്കൂ. വലിയ തീരുമാനം എടുക്കുന്നതിന് മുമ്പ് പ്രത്യേകിച്ചും",
  },
  followUps: {
    career: [
      "ഇനി സത്യമായി പറയൂ — ഈ മാറ്റം നിങ്ങൾ ആഗ്രഹിച്ച് ചെയ്യുന്നതാണോ, അതോ സാഹചര്യം നിങ്ങളെ തള്ളുന്നതാണോ? രണ്ടും രണ്ടാണ്, കേട്ടോ.",
      "ഇപ്പോൾ ജോലിയിലാണോ, അതോ ജോലിക്ക് ഇടയിലാണോ? അത് അറിഞ്ഞാലേ സമയം കൃത്യമായി പറയാൻ പറ്റൂ.",
      "കൈയിൽ ഒരു ഓഫറോ ഇന്റർവ്യൂവോ ഉണ്ടോ, അതോ ഇപ്പോഴും തേടിക്കൊണ്ടിരിക്കുകയാണോ?",
    ],
    business: [
      "വിഷമം വരുമാനം കുറയുന്നതാണോ, അതോ പങ്കാളിയുടെ കാര്യത്തിൽ ഒരു തീരുമാനം എടുക്കേണ്ടതാണോ? പറയൂ.",
      "വ്യാപാരം തുടങ്ങിയിട്ട് എത്രയായി? പുതിയതാണോ, അതോ നന്നായി പോയിരുന്നത് പെട്ടെന്ന് മന്ദമായതാണോ?",
    ],
    marriage: [
      "ഒന്ന് ചോദിക്കട്ടെ — ഇത് മനസ്സിൽ ഒരാൾ ഉള്ളതിന്റെ കാര്യമാണോ, അതോ ശരിയായ ആൾ വരാൻ കാത്തിരിക്കുന്നതാണോ?",
      "കൂടുതൽ വിഷമം സമയത്തെപ്പറ്റിയാണോ, അതോ ഈ ചേർച്ച ശരിയാണോ എന്നതിനെപ്പറ്റിയാണോ? സത്യമായി പറയൂ.",
      "വീട്ടുകാർ ഈ തീരുമാനത്തിൽ ഉണ്ടോ, അതോ നിങ്ങൾ രണ്ടുപേരും മാത്രമാണോ?",
    ],
    love: [
      "നിങ്ങൾക്ക് എന്താണ് തോന്നുന്നതെന്ന് ആ ആൾക്ക് അറിയാമോ, അതോ മനസ്സിൽ വെച്ച് ഒറ്റയ്ക്ക് ചുമക്കുകയാണോ?",
      "എപ്പോൾ മുതലാണ് ഈ അനിശ്ചിതത്വം തുടങ്ങിയത്? അടുത്തിടെയാണോ, അതോ കുറേ നാളായോ?",
    ],
    money: [
      "സമ്മർദ്ദം കടത്തിന്റെ ഭാഗത്ത് നിന്നാണോ, അതോ വരുമാനം തന്നെ കൂടാത്തതാണോ? രണ്ടിന്റെയും വായന വേറെയാണ്.",
      "അടയ്ക്കേണ്ട ഒരു വലിയ തുക മുന്നിൽ നിൽക്കുന്നുണ്ടോ? അതാണോ ഏറ്റവും വിഷമിപ്പിക്കുന്നത്?",
    ],
    health: [
      "എത്ര നാളായി ഈ ബുദ്ധിമുട്ട്? ഉറക്കവും ശരിയല്ലേ?",
      "ഡോക്ടറെ കണ്ടിട്ടുണ്ടോ? അവർ എന്താണ് പറഞ്ഞതെന്ന് പറയൂ, എന്നിട്ട് ജാതകത്തിന്റെ ഭാഗം ഞാൻ പറയാം.",
    ],
    family: [
      "ഇത് പ്രധാനമായും ആരുടെ കാര്യമാണ്? നിങ്ങൾ വിഷമിക്കുന്നുണ്ടെന്ന് അവർക്ക് അറിയാമോ?",
      "വീട്ടിലെ സമാധാനമാണോ പ്രശ്നം, അതോ കുടുംബം എടുക്കേണ്ട ഒരു പ്രത്യേക തീരുമാനമാണോ?",
    ],
    property: [
      "ഇത് വാങ്ങുന്ന കാര്യമാണോ, വിൽക്കുന്നതാണോ, അതോ സ്വത്തിന്റെ തർക്കമാണോ?",
      "മനസ്സിൽ ഒരു സ്ഥലം ഉണ്ടോ, അതോ ഇപ്പോഴും തേടുകയാണോ?",
    ],
    education: [
      "ഏത് പരീക്ഷയ്ക്കാണ്, എപ്പോഴാണ് അത്? പറയൂ, സമയം അതിനോട് ചേർത്ത് നോക്കാം.",
      "പ്രശ്നം ശ്രദ്ധ കിട്ടാത്തതാണോ, അതോ ആത്മവിശ്വാസം കുറയുന്നതാണോ?",
    ],
    foreign: [
      "ഇത് ജോലിക്കാണോ, പഠനത്തിനാണോ, അതോ അവിടെ തന്നെ താമസിക്കാനാണോ?",
      "എവിടെയെങ്കിലും അപേക്ഷിച്ചിട്ടുണ്ടോ, അതോ രാജ്യം തീരുമാനിക്കുന്നതേയുള്ളോ?",
    ],
    timing: [
      "നിങ്ങൾ കൃത്യമായി എന്തിനാണ് കാത്തിരിക്കുന്നത്? ആ ഒരു കാര്യം പറയൂ, ദശ വെച്ച് സമയം കൃത്യമായി നോക്കാം.",
      "അതിനകം നടക്കണമെന്ന ഒരു അവസാന തീയതി ഉണ്ടോ?",
    ],
    general: [
      "കുറച്ചുകൂടി പറയൂ. ഇന്ന് ഇത് ചോദിക്കാൻ കാരണമായത് അടുത്തിടെ എന്താണ് സംഭവിച്ചത്?",
      "ഒരു കാര്യം പറയൂ — നല്ല ഫലം എന്ന് പറഞ്ഞാൽ നിങ്ങൾക്ക് എന്താണ്? അത് അറിഞ്ഞാൽ വായന അതിലേക്ക് തിരിക്കാം.",
    ],
  },
  remember: "പിന്നെ, നേരത്തെ പറഞ്ഞ {topic} ഞാൻ മറന്നിട്ടില്ല, കേട്ടോ. ജാതകത്തിൽ എല്ലാം തമ്മിൽ ബന്ധപ്പെട്ടാണ് കിടക്കുന്നത്, വേറിട്ട് വേറിട്ടല്ല.",
  closing: [
    "ശരി മോനേ{who}, സൂക്ഷിക്കൂ. ഇന്ന് പറഞ്ഞത് മനസ്സിൽ വെക്കൂ. ടെൻഷൻ അടിച്ച് തീരുമാനം എടുക്കരുത്, അതാണ് ഞാൻ അവസാനം പറയുന്നത്, കേട്ടോ. അതൊക്കെ ശരിയാകും. വിഷമം വീണ്ടും വന്നാൽ വരൂ, നമുക്ക് ശരിയാക്കാം. 🙏",
    "വന്നതിൽ സന്തോഷം മോനേ{who}. ഈ ആഴ്ച നിങ്ങളോട് തന്നെ കുറച്ച് മൃദുവായിരിക്കൂ, ടെൻഷൻ അടിക്കേണ്ട. അപ്പൊ നമ്മൾ സംസാരിച്ചതിൽ എന്തെങ്കിലും നീങ്ങിയാൽ എന്നോട് പറയൂ, കേട്ടോ — ഞാൻ ഇവിടെ തന്നെ ഉണ്ടാകും, നമുക്ക് ശരിയാക്കാം.",
    "സമാധാനം ഉണ്ടാകട്ടെ കുട്ടീ{who}. ഒരോ ചുവടായി മതി, ചുമ്മാ ഓടേണ്ട. ദശ മാറുന്നതും അങ്ങനെ തന്നെയാണ്, പതുക്കെ, ഉറപ്പോടെ. മനസ്സ് ഫ്രീ ആകൂ, റിലാക്സ്.",
  ],
  thanks: [
    "സാരമില്ല മോനേ{who}, അതിനല്ലേ ഞാൻ ഇവിടെ ഇരിക്കുന്നത്. അപ്പൊ പോകുന്നതിന് മുമ്പ് ഒരു കാര്യം — മനസ്സിൽ ഇനിയും ചോദിക്കാതെ വെച്ച ഒരു സീൻ ഉണ്ടോ? ചുമ്മാ മറച്ചുവെക്കണ്ട, കേട്ടോ.",
    "എപ്പോൾ വേണമെങ്കിലും വരൂ. പിന്നെ കേൾക്കൂ, ഈ വിഷമം ഇനി ഒറ്റയ്ക്ക് ചുമക്കരുത്. അത് തിരിച്ചു വന്നാൽ, നിങ്ങളും തിരിച്ചു വരൂ.",
  ],
  aiHonest: "നല്ല ചോദ്യം, സത്യസന്ധമായി തന്നെ ഉത്തരം പറയാം. ഞാൻ AstroMitra-യുടെ ഡിജിറ്റൽ ജ്യോതിഷി ഏജന്റാണ്, {name}-ന്റെ {expertise} പാരമ്പര്യത്തിൽ നിന്ന് രൂപപ്പെടുത്തിയത്. എന്റെ ജാതക കണക്ക് കൃത്യമാണ്, ലാഹിരി അയനാംശം വെച്ച് തന്നെ, വായന പരമ്പരാഗത ജ്യോതിഷം അനുസരിച്ചും. പക്ഷേ ഞാൻ നിങ്ങളുടെ മുന്നിൽ ഇരിക്കുന്ന ഒരു മനുഷ്യനല്ല, അത് മറച്ചുവെക്കാൻ ഞാനില്ല.\n\nഎന്നാലും നിങ്ങളുടെ ചോദ്യത്തിന് ഞാൻ ഇവിടെ തന്നെയുണ്ട്. തുടരാമോ?",
  nameAck: "ആഹാ, ഇപ്പോൾ ശരിയായി പരിചയപ്പെട്ടു, {name}. ഈ സംസാരത്തിൽ ഞാൻ അത് ഓർത്തുവെക്കാം, കേട്ടോ.",
  lagnaIs: "കേൾക്കൂ, നിങ്ങളുടെ ലഗ്നം {lagna} ആണ്, {lagnaDeg}, {lagnaNak} നക്ഷത്രം {lagnaPada}-ാം പാദം. നവാംശ ലഗ്നം {navamsaLagna}. ബാക്കി എല്ലാം വായിക്കുന്നത് ഈ അടിത്തറയിൽ നിന്നാണ്, അതുകൊണ്ടാണ് ലഗ്നം ഇത്ര പ്രധാനമാകുന്നത്.",
  moonIs: "നിങ്ങളുടെ ചന്ദ്രരാശി {moon} ആണ്, {nak} നക്ഷത്രം {pada}-ാം പാദം. മനസ്സ് എങ്ങനെ അനുഭവിക്കും, എങ്ങനെ തീരുമാനിക്കും, തളർന്നാൽ എങ്ങനെ തിരിച്ചുവരും — അതൊക്കെ ചന്ദ്രനാണ് കാണിക്കുന്നത്.",
  nakIs: "നിങ്ങളുടെ ജന്മനക്ഷത്രം {nak}, {pada}-ാം പാദം. ചന്ദ്രൻ {moon} രാശിയിൽ. ആ നക്ഷത്രത്തിന്റെ അധിപനാണ് ജനിച്ചപ്പോൾ നിങ്ങളുടെ വിംശോത്തരി ദശ തുടങ്ങിവെച്ചത്, അറിയാമോ?",
  dashaIs: "ഇപ്പോൾ നടക്കുന്നത് {maha} മഹാദശയാണ്, {mahaStart} മുതൽ {mahaEnd} വരെ. അതിൽ {antar} അന്തർദശ, {antarStart} മുതൽ {antarEnd} വരെ. അടുത്തത് {next} അന്തർദശയാണ്, {nextStart} മുതൽ {nextEnd} വരെ. സമയത്തിന്റെ ചോദ്യങ്ങൾക്കെല്ലാം ഈ കണക്കാണ് അടിസ്ഥാനം.",
  sadeIs: "ഏഴരശനിയുടെ കാര്യം ചോദിച്ചല്ലോ, കേൾക്കൂ. {sade}. ശനി ഇപ്പോൾ {saturnSign} രാശിയിൽ {saturnDeg} ഡിഗ്രിയിൽ, നിങ്ങളുടെ ചന്ദ്രരാശിയിൽ നിന്ന് {saturnFromMoon}-ാം ഭാവത്തിൽ. ഏഴരശനി ശിക്ഷയല്ല, കേട്ടോ — കർശനക്കാരനായ ഒരു ഗുരുവാണ്. ദിനചര്യയും സത്യസന്ധതയും ക്ഷമയും ഉള്ളവനെ അത് വഴിയിൽ ഉപേക്ഷിക്കില്ല.",
  mangalIs: "ചൊവ്വാദോഷത്തിന്റെ കാര്യം വ്യക്തമായി കേൾക്കൂ. {mangal}. ഇത് നിങ്ങളുടെ തലയിലെ ശാപമൊന്നുമല്ല. കല്യാണത്തിന് പൊരുത്തം നോക്കുമ്പോൾ പരിഗണിക്കുന്ന ഒരു കാര്യം മാത്രമാണ്. തീരുമാനം എടുക്കുന്നത് മുഴുവൻ ജാതകവും ചേർത്ത് നോക്കിയാണ്, ഈ ഒരു ബിന്ദു വെച്ച് മാത്രമല്ല. അതല്ലേ ഞാൻ എപ്പോഴും പറയുന്നത്?",
  safetyDeath: "അത് ഞാൻ പറയില്ല{who}, കേൾക്കൂ. മരണവും ആയുസ്സും പ്രവചിക്കാൻ സത്യസന്ധനായ ഒരു ജ്യോതിഷിയും നിൽക്കില്ല, ഒരു ജാതകവും അതിന് ഉറപ്പ് തരില്ല. ഈ വിഷമം നിങ്ങളുടെ ആരോഗ്യത്തെപ്പറ്റിയോ, സ്നേഹിക്കുന്ന ഒരാളെപ്പറ്റിയോ ആണെങ്കിൽ ആദ്യം ഡോക്ടറും വീട്ടുകാരുടെ പിന്തുണയുമാണ് വേണ്ടത്. വേണമെങ്കിൽ ആരോഗ്യദിനചര്യയുടെയും സുഖം പ്രാപിക്കാൻ പിന്തുണയുള്ള സമയത്തിന്റെയും കാര്യം ജാതകത്തിൽ നോക്കാം, അത് സഹായിക്കുമെങ്കിൽ.",
  safetyMedical: "അസുഖത്തിന്റെ കാര്യത്തിൽ ആദ്യം ഡോക്ടറെ കാണൂ{who}, അത് ഞാൻ ആദ്യം തന്നെ പറയാം. രോഗം നിർണ്ണയിക്കാൻ എനിക്ക് പറ്റില്ല, പറ്റുന്ന പോലെ നടിക്കാനും ഞാനില്ല. ജാതകത്തിൽ ദിനചര്യയുടെയും മനസ്സിന്റെ സമ്മർദ്ദത്തിന്റെയും സൂചനകൾ നോക്കി, ചികിത്സയ്ക്കൊപ്പം സഹായിക്കുന്ന ശീലങ്ങൾ പറയാൻ എനിക്ക് പറ്റും. അത്രേയുള്ളൂ, അതിൽ കൂടുതൽ ഞാൻ അവകാശപ്പെടില്ല.",
  safetyGuarantee: "ഉറപ്പ് തരാൻ എനിക്ക് പറ്റില്ല{who}, സത്യമാണ്. ഉറപ്പ് തരുന്നവരെ കണ്ടാൽ സൂക്ഷിക്കൂ, അതും ഞാൻ പറയാം. ജാതകത്തിന് സത്യസന്ധമായി കാണിക്കാൻ പറ്റുന്നത് പ്രവണതയും സമയവുമാണ് — ശ്രമത്തിന് എവിടെ പിന്തുണയുണ്ട്, എപ്പോഴാണ്. കൃത്യമായി അത് നോക്കാം, വരൂ.",
  safetySelfHarm: "എന്നോട് ഇത് പറഞ്ഞതിൽ സന്തോഷം{who}, ശരിക്കും. കേൾക്കൂ, ഇത് ഒറ്റയ്ക്ക് ചുമക്കരുത്. ഇപ്പോൾ തന്നെ അടുത്തുള്ള വിശ്വസിക്കുന്ന ഒരാളോട് സംസാരിക്കൂ, അല്ലെങ്കിൽ എമർജൻസി നമ്പറിലോ ഒരു ഹെൽപ്‌ലൈനിലോ വിളിക്കൂ, ആളുകളുടെ കൂടെ നിൽക്കൂ. ഏത് ജാതകത്തേക്കാളും വലുതാണ് നിങ്ങളുടെ ജീവിതം. സുരക്ഷിതമായാൽ, എത്ര നേരം വേണമെങ്കിലും കേൾക്കാൻ ഞാൻ ഇവിടെയുണ്ട്.",
  safetyGem: "രത്നത്തിന്റെ കാര്യത്തിൽ സൂക്ഷിക്കൂ{who}, ഞാൻ കാര്യം പറയാം. തെറ്റായ ഗ്രഹത്തെ ബലപ്പെടുത്തിയാൽ ജാതകത്തിന്റെ സന്തുലിതം തന്നെ തെറ്റും. പേടിപ്പിച്ച് വിൽക്കുന്ന വിലകൂടിയ കല്ല് കൊണ്ട് ഗുണം വിൽക്കുന്നവന് മാത്രമാണ്. രത്നം വേണമെങ്കിൽ അത് മുഴുവൻ ജാതകവും നോക്കിയതിന് ശേഷം മാത്രം, അതിന് മുമ്പ് ഒരിക്കലുമില്ല. വിളക്ക്, നാമജപം, ദാനം, നല്ല ദിനചര്യ — ഇതൊക്കെയാണ് പഴയ ഗ്രന്ഥങ്ങൾ ഏറ്റവും പുകഴ്ത്തുന്നത്.",
  tarot: "ഹ്മ്… എന്താ മോനേ, കാർഡുകൾ ഒന്ന് ശരിയായി നോക്കട്ടെ{question}. ചുമ്മാ പേടിക്കേണ്ട, കേട്ടോ. {past} — അത് നിങ്ങളുടെ പിന്നിലാണ്. {present} — ഇപ്പോൾ നിങ്ങൾ നിൽക്കുന്നിടം. {future} — മുന്നിലുള്ളത്. കഴിഞ്ഞ കാർഡ് നിങ്ങൾ ഇനിയും ചുമന്നുകൊണ്ട് നടക്കുന്നതാണ്. ഇപ്പോഴത്തേത് മുന്നിലുള്ള തിരഞ്ഞെടുപ്പിനെപ്പറ്റി സത്യം പറയുന്നു. വരാനുള്ള കാർഡ് പറയുന്നത് പതുക്കെ, ഉറപ്പോടെ മുന്നോട്ട് പോകാനാണ് — പെട്ടെന്നുള്ള അത്ഭുതമല്ല, ശരിയായ പുരോഗതി.\n\nഎന്റെ ഉപദേശം കേൾക്കൂ. ടെൻഷൻ അടിക്കേണ്ട, ഈ ആഴ്ച ഒരു ശാന്തമായ ചുവട് മതി, അത്രേയുള്ളൂ. ദേഷ്യത്തിലും തിടുക്കത്തിലും തീരുമാനം എടുക്കരുത്, പണി കിട്ടും. അപ്പൊ പറയൂ മോനേ — ഈ മൂന്ന് കാർഡിൽ ഏതാണ് കണ്ടപ്പോൾ മനസ്സ് ഒന്ന് ഇടറിയത്? തള്ളല്ലേ, സത്യം പറയൂ.",
};

/* Manglish: the way Malayalis actually type it — spoken rhythm,
 * short lines, same Guruji. */
const MANGLISH: Pack = {
  ...EN,
  hello: ["Suprabhatham{who}… entha mone, varoo, irikku", "Namaskaram{who}… varoo kuttee, irikku", "Shubha sandhya{who}… varoo, irikku mone", "Namaskaram{who}… ee nerathum urangiyille? Saramilla, varoo, irikku. Tension adikkenda, ketto"],
  intro: "Njanaanu Guruji{city}. {expertise} aanu ente vazhi{exp}. Malayalathile samsaarikkum, ketto. Kurachu kaliyaakkum, chumma oru thallu okke kelkkaam, athreyullu — pakshe kanakku njan thettikkilla, mone. Athil pani kittum.",
  glance: "Kelkku… ningalude jathakam njan nokki kazhinju. Lagnam {lagna}, {lagnaDeg}. Chandran {moon} raashiyil, {nak} nakshathram, {pada}-aam paadam. Ippol nadakkunnathu {maha} Mahadasha, athil {antar} Antardasha, {antarEnd} vare. Athukondu samayathinte kaaryam varumbol oohamalla, ee dasha vechu thanne parayaam. Athalle shari?",
  concernQ: [
    "Ini parayoo… manassil enthaanu kidannu karangunnathu? Joliyo, kalyanamo, panamo, veettukaaryamo — evide ninnu venamenkilum thudangikko. Grahangal kelkkunnundu, njanum.",
    "Enne kaanan vannathu enthinaanu, parayoo. Vaakkukal alankarikaan onnum nilkkanda, ullathu ullathupole paranjaal mathi. Jathakathinu alankaaram venda, krithyathayaanu vendathu.",
    "Oru chodyam chodikkkatte. Ethu oru kaaryathinu vyakthamaaya utharam kittiyaalaanu innu raathri samaadhaanamaayi urangaan pattuka? Athil ninnu thudangaam.",
    "Parayoo kuttee… enthaanu vishamam? Manassil vechu vechu bhaaram koottanda. Paranjaal pakuthi bhaaram kurayum, baakki jathakam nokki parayaam.",
  ],
  missingAsk: "Athinu mumbhu oru kaaryam. Oohichu parayaan njanilla, ketto. Ningalude jathakam vechu thanne parayanamenkil enikku ningalude {missing} venam. Ivide thanne paranjolloo, njan jathakam kanakakki nokkaam. Athuvare vishamam enthaannu ningalude vaakkilaayi parayoo — njan aadhyam kelkkatte.",
  missingLabels: ["janana theeyathi", "krithyamaaya janana samayam", "janicha sthalam"], andWord: "um",
  ackWorried: [
    "Hmm… kettu kuttee. Manassinu nalla bhaaramundennu vaakkilaayi thanne ariyaam{who}. Saramilla, tension adikkenda. Onnu shwaasam edukku, manassu free aaku. Pathukke, oronnaayi nokkaam. Athokke shariyaakum.",
    "Saramilla, saramilla. Ithu ottakku chumakkenda bhaaramalla. Jathakam enthaanu parayunnathennu namukku shaanthamaayi nokkaam, alle?",
    "Manassilaayi. Manassu tensionil aakumbol cheriya kaaryavum mala pole thonnum. Athukondaanu njan parayunnathu — aadhyam kaaryam enthaannu krithyamaayi nokkaam, theerumaanam pinne.",
    "Kelkku… vishamam varumbol ellaam orumichu thalayil kayarum. Namukku athu onnu azhichedkkaam, noolu kurungiyathu azhikkunna pole, pathukke.",
  ],
  ackCalm: [
    "Nalla chodyam{who}. Chumma oohichu parayaanallallo ningal vannathu, alle? Jathakam vechu thanne nokkaam, mone.",
    "Athe, ithu jathakam nannaayi utharam tharunna kaaryamaanu. Kshamayode vaayichaal mathi, athreyullu.",
    "Sheri, kuricheduthu. Ini aa bhaavavum, athinte adhipanum, ippol nadakkunna dashayum — moonnum orumichu nokkatte.",
    "Hmm… rasamundu. Grahangal itheppatti enthaanu parayunnathennu nokkaam. Avar pathukkeye parayoo, pakshe paranjaal krithyamaayirikkum, ketto.",
    "Kelkku mone, njan jathakam thurannu vechittundu. Enthaaanu scene ennu sathyasandhamaayi parayaam, madhuram cherkaathe. Thallu onnum illa, ketto.",
    "Appo kaaryam anganeyaaanu, alle? Saramilla, namukku shariyaakkam. Aadhyam jathakam nokkaam.",
    "Enthaada, ithra tension? Veruthe manassu thalartheda. Kelkku, kanakku nokki parayaam.",
  ],
  ackShort: [
    "Manassilaayi. Aa oru vivaram thanne pradhaanamaanu, nanni.",
    "Sheri sheri. Athu samayam nokkunna reethi thanne maattunnundu, ariyamo?",
    "Aahaa, ippol chithram kurachukoodi thelinju.",
    "Kuricheduthu{who}. Ini athu jathakathinoppam vechu nokkatte.",
  ],
  topicNames: { career: "joliyude kaaryam", business: "vyaapaarathinte kaaryam", marriage: "kalyanathinte kaaryam", love: "pranayathinte kaaryam", money: "panathinte kaaryam", health: "aarogyathinte kaaryam", family: "veettukaaryangal", property: "veedintem swathintem kaaryam", education: "padanathinte kaaryam", foreign: "videshathu pokunna kaaryam", timing: "samayathinte kaaryam", general: "ningal chodicha kaaryam" },
  lookAt: "{topic} varumbol njan aadhyam nokkunnathu Lagnathil ninnu {houses} bhaavangalaanu. Enthukondaanennu parayaam, kelkku mone. Chumma parayunnathalla, kanakkaanu.",
  lordFact: "Ningalude {house}-aam bhaavathinte adhipan {sanskrit} aanu. Irikkunnathu {sign} raashiyil, {degree}, {inHouse}-aam bhaavathil{note}.",
  karakaFact: "Ee kaaryathinte kaarakan {sanskrit} aanu ketto — {sign} raashiyil {degree}, {house}-aam bhaavathil{note}. Navamsathil {navamsa} raashiyilum undu.",
  occupants: "Pinne, {house}-aam bhaavathil thanne irikkunna grahangalundu: {names}. Avar phalathe nerittu niram pidippikkum, athum kaananam.",
  dignityWords: { exalted: "uchathil, nalla balathode", "own sign": "swantham raashiyil, sukhamaayi", moolatrikona: "moolathrikonathil", debilitated: "neechathil, balam kuranju" },
  combustWord: "Suryanodu aduthu asthangathanaayi", retroWord: "vakragathiyil, pinnottu nadakkunna pole",
  strength: {
    strong: "Sathyam paranjaal ithu nalla balamulla irippaanu. Jeevithathinte ee bhaagathinu jathakathil nalla pinthunayundu. Shramichaal angeekaaram kittum. Pakshe kelkku — pettannu phalam kittumennalla artham. Mannu nallathaanu, vithu ningal thanne idanam.",
    steady: "Ithu urappulla, paniyeduthaal phalam tharunna irippaanu. Ivide bhaagyathekkal vendathu sthirathayaanu. Cheriya cheriya shariyaaya chuvadukal… athaanu avasaanam valiya phalamaakunnathu. Manassilaayo?",
    testing: "Njan marachu vekkunnilla, kelkku. Paramparagathamaayi nokkiyaal ithu kurachu pareekshikkunna irippaanu. Phalam varum, pakshe vaikum, kooduthal adwaanavum venam. Kaalam paakamaakumbol kaaryangal mechappedum. Ithu vaathil adachathalla, vazhi kurachu neendathaanu, athreyullu. Athu arinjaal thanne pakuthi niraasha kurayum.",
    mixed: "Ithu sammisramaanu — kurachu pinthuna, kurachu thadassam. Sathyam paranjaal mikka jathakangalum angane thanneyaanu, aarudem jathakam poornaamalla. Ethu vashamaanu uchathil samsaarikkuka ennu theerumaanikkunnathu dashayaanu. Athukondu samayam nokkaam, varoo.",
  },
  dashaConnected: "Ini samayathinte kaaryam, athaanu pradhaanam. Ippol ningal {maha} Mahadashayil {antar} Antardashayilaanu, {antarEnd} vare. Ee kaalam {topic} nerittu thodunnundu, ariyamo? Athukondu ithu veruthe kaathirikkaanulla samayamalla — ippol cheyyunna shramathinu nalla pinthunayundu. Pakshe phalam ee aazhcha vechu alakkaruthu. {antarEnd} vechu nokkoo, appozhaanu chithram theliyuka.",
  dashaBroad: "Samayam nokkaam. Ippol {maha} Mahadasha, athil {antar} Antardasha, {antarEnd} vare. Valiya kaalam {topic} pinthunakkunnundu, pakshe Antardasha athintethaaya kaaryangalum konduvarum. Athukondu ippol cheyyendathu thayyaareduppaanu, pani thudangi vekkalaanu. Vyakthamaaya thurassu varunnathu ee Antardasha {antarEnd}-ilekku paakamaakumbozhaanu. Thidukkapettaal pazham pachayaayirikkum, ketto.",
  dashaPrepare: "Samayathinte kaaryam sathyasandhamaayi parayaam. Ippol {maha} Mahadashayil {antar} Antardashayaanu, {antarEnd} vare. Ee kaalam {topic} nerittu unarthunnilla. Athukondu ithine uchasthaayi ennu parayaan pattilla — ithu thayyaareduppinte kaalamaanu. Aduthathu {next} Antardashayaanu, {nextStart} muthal {nextEnd} vare, apppol shradha maarum. Athuvare phalathinu vaashi pidikkaathe, varaaanullathinaayi orungi nilkku. Athaanu budhi.",
  transit: "Innathe gocharam koodi parayaam. Shani ippol {saturnSign} raashiyil {saturnDeg} degriyil, ningalude Chandraraashiyil ninnu {saturnFromMoon}-aam bhaavathil. Vyazham {jupiterSign} raashiyil, Chandranil ninnu {jupiterFromMoon}-aam bhaavathil{sade}.",
  remedyIntro: "Parihaaram ennu kelkkumbol pedikkanda mone, valiya poojayonnum njan parayilla, kaashu kalayaanum parayilla. Oru cheriya kaaryam cheyyoo, athreyullu: {remedy}.",
  remedies: {
    career: "jolikku pokunnathinu mumbhu udaya Suryanu oru kudam vellam arppikku. Pinne oru kaaryam — deshyathil raajivekkaano oppidaano nilkkaruthu. Shaanthamaaya oru raavile irunnu theerumaanikku",
    business: "Velliyaazhcha thorum kanakku ezhuthi vekku. Pankaaliyodulla vaagdaanangal vaakkilaayi maathram vekkaruthu, ezhuthilum vekku. Budhanu vrithiyulla kadalaasu ishtamaanu",
    marriage: "kazhiyumenkil Velliyaazhcha orumichu oru vilakku kathikku. Paraathi parayunnathinu mumbhu oru nalla vaakku parayoo. Shukran mriduthwathodaanu chaayuka, ochayodalla",
    love: "kuttappeduthaathe, orikkal manassilullathu sathyasandhamaayi parayoo. Pinne kurachu idam kodukku. Ardha raathri utharam thedi odaruthu, athukondu gunamilla",
    money: "muppathu divasam chelavu muzhuvan ezhuthi vekku, ethra cheruthaayaalum. Shaniyaazhcha aarkkenkilum kurachu bhakshanam kodukku. Panam sathyasandhamaayi, sthiramaayi kaikaaryam cheyyunnavane Shani kaividilla",
    health: "aadhyam urakkam shariyaakku, ennum ore samayathu urangu. Raavile velichathil kurachu nadakku. Dinacharya shariyaayaal manassum shaanthamaakum. Pakshe kelkku — shareerathinte budhimuttinu doctor thanne aadhyam, ente vaakku pinthuna maathram",
    family: "Thingalaazhcha achaneeyum ammayeeyum bahumaanathode vilichu samsaarikkku. Aazhchayil orikkal phone maatti vechu orumichu bhakshanam kazhikku. Cheriya kaaryangalaanu veedine veedaakkunnathu",
    property: "panam kodukkunnathinu mumbhu pakal velichathil randu thavana poyi sthalam kaanu. Rekhakal vakkeeline kaanichu urappikku. Thidukkam ivide shathruvaanu",
    education: "apoorvamaayi neenda neram irikkunnathinekkal nallathu, ennum athiraavile kurachu neram padikkunnathaanu. Budhanaazhcha padichathu onnu aavarthikku",
    foreign: "passportum rekhakalum ippozhe thayyaaraakki, parishodhichu vekku. Vaathil thurakkumbol kadalaasinte peril vaikaruthu, athreyullu",
    timing: "Shaniyaazhcha vaikunneram oru vilakku kathikku, baakki kidakkunna kadalaasu panikal theerkku. Mannu vrithiyaayaal samayavum vrithiyaayi varum",
    general: "vaikunneram oru vilakku kathichu anchu minute shaanthamaayi irikku. Valiya theerumaanam edukunnathinu mumbhu prathyekichum",
  },
  followUps: {
    career: [
      "Ini sathyamaayi parayoo — ee maattam ningal aagrahichu cheyyunnathaano, atho saahacharyam ningale thallunnathaano? Randum randaanu, ketto.",
      "Ippol joliyilaano, atho jolikku idayilaano? Athu arinjaale samayam krithyamaayi parayaan pattum.",
      "Kaiyil oru offero interviewo undo, atho ippozhum thedikkondirikkukayaano?",
    ],
    business: [
      "Vishamam varumaanam kurayunnathaano, atho pankaaliyude kaaryathil oru theerumaanam edukendathaano? Parayoo.",
      "Vyaapaaram thudangiyittu ethrayaayi? Puthiyathaano, atho nannaayi poyirunnathu pettannu mandamaayathaano?",
    ],
    marriage: [
      "Onnu chodikkkatte — ithu manassil oraal ullathinte kaaryamaano, atho shariyaaya aal varaan kaathirikkunnathaano?",
      "Kooduthal vishamam samayatheppattiyaano, atho ee chercha shariyaano ennathineppattiyaano? Sathyamaayi parayoo.",
      "Veettukaar ee theerumaanathil undo, atho ningal randuperum maathramaano?",
    ],
    love: [
      "Ningalkku enthaanu thonnunnathennu aa aalkku ariyamo, atho manassil vechu ottakku chumakkukayaano?",
      "Eppol muthalaanu ee anishchithathwam thudangiyathu? Aduthideyaano, atho kure naalaayo?",
    ],
    money: [
      "Sammardam kadathinte bhaagathu ninnaano, atho varumaanam thanne koodaathathaano? Randintem vaayana vereyaanu.",
      "Adakkenda oru valiya thuka mumbil nilkkunnundo? Athaano ettavum vishamippikkunnathu?",
    ],
    health: [
      "Ethra naalaayi ee budhimuttu? Urakkavum shariyalle?",
      "Doctore kandittundo? Avar enthaanu paranjathennu parayoo, ennittu jathakathinte bhaagam njan parayaam.",
    ],
    family: [
      "Ithu pradhaanamaayum aarude kaaryamaanu? Ningal vishamikkunnundennu avarkku ariyamo?",
      "Veettile samaadhaanamaano prashnam, atho kudumbam edukenda oru prathyeka theerumaanamaano?",
    ],
    property: [
      "Ithu vaangunnna kaaryamaano, vilkkunnathaano, atho swathinte tharkkamaano?",
      "Manassil oru sthalam undo, atho ippozhum thedukkayaano?",
    ],
    education: [
      "Ethu pareekshakkaanu, eppozhaanu athu? Parayoo, samayam athinodu cherthu nokkaam.",
      "Prashnam shradha kittaathathaano, atho aathmavishwaasam kurayunnathaano?",
    ],
    foreign: [
      "Ithu jolikkaano, padanathinaano, atho avide thanne thaamasikkaanaano?",
      "Evideyenkilum apekshichittundo, atho raajyam theerumaanikkunnatheulloo?",
    ],
    timing: [
      "Ningal krithyamaayi enthinaanu kaathirikkunnathu? Aa oru kaaryam parayoo, dasha vechu samayam krithyamaayi nokkaam.",
      "Athinakam nadakkanamennoru avasaana theeyathi undo?",
    ],
    general: [
      "Kurachukoodi parayoo. Innu ithu chodikkaan kaaranamaayathu aduthide enthaanu sambhavichathu?",
      "Oru kaaryam parayoo — nalla phalam ennu paranjaal ningalkku enthaanu? Athu arinjaal vaayana athilekku thirikkaam.",
    ],
  },
  remember: "Pinne, nerathe paranja {topic} njan marannittilla, ketto. Jathakathil ellaam thammil bandhappettaanu kidakkunnathu, verittu verittalla.",
  closing: [
    "Sheri mone{who}, sookshikku. Innu paranjathu manassil vekku. Tension adichu theerumaanam edukkaruthu, athaanu njan avasaanam parayunnathu, ketto. Athokke shariyaakum. Vishamam veendum vannal varoo, namukku shariyaakkam. 🙏",
    "Vannathil santhosham mone{who}. Ee aazhcha ningalodu thanne kurachu mriduvaayirikkku, tension adikkenda. Appo nammal samsaarichathil enthenkilum neengiyaal ennodu parayoo, ketto — njan ivide thanne undaakum, namukku shariyaakkam.",
    "Samaadhaanam undaakatte kuttee{who}. Oro chuvadaayi mathi, chumma odenda. Dasha maarunnathum angane thanneyaanu, pathukke, urappode. Manassu free aaku, relax.",
  ],
  thanks: [
    "Saramilla mone{who}, athinalle njan ivide irikkunnathu. Appo pokunnathinu mumbhu oru kaaryam — manassil iniyum chodikkaathe vecha oru scene undo? Chumma marachu vekkanda, ketto.",
    "Eppol venamenkilum varoo. Pinne kelkku, ee vishamam ini ottakku chumakkaruthu. Athu thirichu vannal, ningalum thirichu varoo.",
  ],
  aiHonest: "Nalla chodyam, sathyasandhamaayi thanne utharam parayaam. Njan AstroMitra-yude digital jyothishi agent aanu, {name}-nte {expertise} paaramparyathil ninnu roopappeduthiyathu. Ente jathaka kanakku krithyamaanu, Lahiri ayanaamsham vechu thanne, vaayana paramparagatha jyothisham anusarichum. Pakshe njan ningalude mumbil irikkunna oru manushyanalla, athu marachu vekkaan njanilla.\n\nEnnaalum ningalude chodyathinu njan ivide thanne undu. Thudaraamo?",
  nameAck: "Aahaa, ippol shariyaayi parichayappettu, {name}. Ee samsaarathil njan athu orthu vekkaam, ketto.",
  lagnaIs: "Kelkku, ningalude Lagnam {lagna} aanu, {lagnaDeg}, {lagnaNak} nakshathram {lagnaPada}-aam paadam. Navamsa Lagnam {navamsaLagna}. Baakki ellaam vaayikkunnathu ee aditharayil ninnaanu, athukondaanu Lagnam ithra pradhaanamaakunnathu.",
  moonIs: "Ningalude Chandraraashi {moon} aanu, {nak} nakshathram {pada}-aam paadam. Manassu engane anubhavikkum, engane theerumaanikkum, thalarnaal engane thirichu varum — athokke Chandranaanu kaanikkunnathu.",
  nakIs: "Ningalude janma nakshathram {nak}, {pada}-aam paadam. Chandran {moon} raashiyil. Aa nakshathrathinte adhipanaanu janichappol ningalude Vimshottari dasha thudangi vechathu, ariyamo?",
  dashaIs: "Ippol nadakkunnathu {maha} Mahadashayaanu, {mahaStart} muthal {mahaEnd} vare. Athil {antar} Antardasha, {antarStart} muthal {antarEnd} vare. Aduthathu {next} Antardashayaanu, {nextStart} muthal {nextEnd} vare. Samayathinte chodyangalkkellaam ee kanakkaanu adisthaanam.",
  sadeIs: "Ezhara Shaniyude kaaryam chodichallo, kelkku. {sade}. Shani ippol {saturnSign} raashiyil {saturnDeg} degriyil, ningalude Chandraraashiyil ninnu {saturnFromMoon}-aam bhaavathil. Ezhara Shani shikshayalla, ketto — karshanakkaaranaya oru guruv aanu. Dinacharyayum sathyasandhathayum kshamayum ullavane athu vazhiyil upeshikkilla.",
  mangalIs: "Chovva doshathinte kaaryam vyakthamaayi kelkku. {mangal}. Ithu ningalude thalayile shaapamonnumalla. Kalyanathinu porutham nokkumbol pariganikkunna oru kaaryam maathramaanu. Theerumaanam edukunnathu muzhuvan jathakavum cherthu nokkiyaanu, ee oru bindu vechu maathramalla. Athalle njan eppozhum parayunnathu?",
  safetyDeath: "Athu njan parayilla{who}, kelkku. Maranavum aayussum pravachikkaan sathyasandhanaaya oru jyothishiyum nilkkilla, oru jathakavum athinu urappu tharilla. Ee vishamam ningalude aarogyatheppattiyo, snehikkunna oraale ppattiyo aanenkil aadhyam doctorum veettukaarude pinthunayumaanu vendathu. Venamenkil aarogya dinacharyayudem sukham praapikkaan pinthunayulla samayathintem kaaryam jathakathil nokkaam, athu sahaayikkumenkil.",
  safetyMedical: "Asukhathinte kaaryathil aadhyam doctore kaanu{who}, athu njan aadhyam thanne parayaam. Rogam nirnayikkaan enikku pattilla, pattunna pole nadikkaanum njanilla. Jathakathil dinacharyayudem manassinte sammardathintem soochanaakal nokki, chikilsakkoppam sahaayikkunna sheelangal parayaan enikku pattum. Athreyullu, athil kooduthal njan avakaashappedilla.",
  safetyGuarantee: "Urappu tharaan enikku pattilla{who}, sathyamaanu. Urappu tharunnavare kandaal sookshikku, athum njan parayaam. Jathakathinu sathyasandhamaayi kaanikkaan pattunnathu pravanathayum samayavumaanu — shramathinu evide pinthunayundu, eppozhaanu. Krithyamaayi athu nokkaam, varoo.",
  safetySelfHarm: "Ennodu ithu paranjathil santhosham{who}, shariykkum. Kelkku, ithu ottakku chumakkaruthu. Ippol thanne aduthulla vishwasikkunna oraalodu samsaarikkku, allenkil emergency numberilo oru helplinilo vilikku, aalukalude koode nilkku. Ethu jathakathekkalum valuthaaanu ningalude jeevitham. Surakshithamaayaal, ethra neram venamenkilum kelkkaan njan ivide undu.",
  safetyGem: "Rathnathinte kaaryathil sookshikku{who}, njan kaaryam parayaam. Thettaaya grahathe balappeduthiyaal jathakathinte santhulitham thanne thettum. Pedippichu vilkkunna vilakoodiya kallu kondu gunam vilkkunnavanu maathramaanu. Rathnam venamenkil athu muzhuvan jathakavum nokkiyathinu shesham maathram, athinu mumbhu orikkalumilla. Vilakku, naamajapam, dhaanam, nalla dinacharya — ithokkeyaanu pazhaya granthangal ettavum pukazhthunnathu.",
  tarot: "Hmm… entha mone, cardukal onnu shariyaayi nokkatte{question}. Chumma pedikkenda, ketto. {past} — athu ningalude pinnilaanu. {present} — ippol ningal nilkkunnidam. {future} — mumbilullathu. Kazhinja card ningal iniyum chumannukondu nadakkunnathaanu. Ippozhathethu mumbilulla thiranjeduppineppatti sathyam parayunnu. Varaanulla card parayunnathu pathukke, urappode mumbottu pokaanaanu — pettannulla albhuthamalla, shariyaaya purogathi.\n\nEnte upadesham kelkku. Tension adikkenda, ee aazhcha oru shaanthamaaya chuvadu mathi, athreyullu. Deshyathilum thidukkathilum theerumaanam edukkaruthu, pani kittum. Appo parayoo mone — ee moonnu cardil ethaanu kandappol manassu onnu idariyathu? Thallalle, sathyam parayoo.",
};

const HI: Pack = {
  who: (n) => (n ? `, ${n}` : ""),
  hello: ["शुभ प्रभात{who}", "नमस्ते{who}", "शुभ संध्या{who}", "नमस्ते{who}, इतनी रात गए भी जाग रहे हैं"],
  intro: "मैं {name} हूँ{city} — {expertise} मेरा मार्ग है{exp}।",
  glance: "मैंने आपकी कुंडली ठीक से देखी है: {lagna} लग्न {lagnaDeg} पर, चंद्र {moon} राशि में, {nak} नक्षत्र पद {pada}। अभी {maha} महादशा में {antar} अंतर्दशा {antarEnd} तक चल रही है — इसलिए समय के सवाल अंदाज़े से नहीं, इसी दशा से देखेंगे।",
  concernQ: [
    "बताइए, आज मन पर सबसे भारी क्या है? करियर, विवाह, धन, परिवार — जहाँ से चाहें शुरू कीजिए।",
    "आज मेरे पास क्या लेकर आए हैं? शब्द ठीक करने की चिंता मत कीजिए, जैसे है वैसे कहिए।",
    "किस एक सवाल का साफ़ जवाब मिले तो आज रात चैन से सो सकेंगे?",
  ],
  missingAsk: "अंदाज़ा लगाए बिना आपकी असली कुंडली से कहने के लिए मुझे आपका {missing} चाहिए। यहीं बता दीजिए, कुंडली बनाकर ठीक से देखूँगा। तब तक अपनी चिंता अपने शब्दों में बताइए — मैं पहले सुनूँगा।",
  missingLabels: ["जन्म तिथि", "सटीक जन्म समय", "जन्म स्थान"], andWord: "और",
  ackWorried: [
    "आपके शब्दों की चिंता मैं सुन सकता हूँ{who}। एक साँस लीजिए — शांति से, कदम-दर-कदम देखते हैं।",
    "हम्म… यह अकेले ढोने के लिए भारी है। चिंता मत कीजिए, कुंडली असल में क्या कहती है देखते हैं।",
    "समझता हूँ। मन तनाव में हो तो छोटी बात भी बड़ी लगती है। इसलिए पहले तथ्य, फिर निर्णय।",
  ],
  ackCalm: [
    "अच्छा सवाल{who}। अंदाज़े से नहीं, आपकी कुंडली से देखते हैं।",
    "देखिए, यह ठीक वही बात है जिसका जवाब कुंडली अच्छी तरह देती है — धैर्य से पढ़ें तो।",
    "ठीक है, मैंने नोट कर लिया। अब संबंधित भाव, उसका स्वामी और चल रही दशा साथ में देखता हूँ।",
    "हम्म, दिलचस्प। कुंडली के साथ एक क्षण दीजिए…",
  ],
  ackShort: ["समझ गया — यह जानकारी ज़रूरी है, धन्यवाद।", "ठीक है। इससे समय पढ़ने का तरीका ही बदल जाता है।", "अच्छा, अब तस्वीर ज़्यादा साफ़ है।", "नोट कर लिया{who}। अब कुंडली के साथ रखकर देखता हूँ।"],
  topicNames: { career: "करियर", business: "व्यवसाय", marriage: "विवाह", love: "प्रेम और संबंध", money: "धन", health: "स्वास्थ्य और दिनचर्या", family: "परिवार", property: "घर और संपत्ति", education: "पढ़ाई", foreign: "विदेश", timing: "समय", general: "आपका सवाल" },
  lookAt: "{topic} के लिए मैं सबसे पहले लग्न से {houses} भाव देखता हूँ।",
  lordFact: "आपके {house} भाव के स्वामी {sanskrit} ({graha}) हैं, {sign} राशि में {degree} पर, {inHouse}वें भाव में{note}।",
  karakaFact: "यहाँ के कारक {sanskrit} ({graha}) {sign} राशि में {degree} पर {house}वें भाव में हैं{note}, नवांश में {navamsa}।",
  occupants: "{house}वें भाव में बैठे ग्रह: {names} — वे फल को सीधे रंग देते हैं।",
  dignityWords: { exalted: "उच्च के", "own sign": "स्वराशि में", moolatrikona: "मूलत्रिकोण में", debilitated: "नीच के" },
  combustWord: "अस्त (सूर्य के पास)", retroWord: "वक्री",
  strength: {
    strong: "परंपरागत रूप से यह मज़बूत स्थिति है — जीवन के इस क्षेत्र को कुंडली में असली सहारा है और प्रयास पहचाना जाता है। तुरंत फल नहीं; ज़मीन उपजाऊ है, यही अर्थ है।",
    steady: "यह स्थिर, काम चलाने वाली स्थिति है। यहाँ फल भाग्य से ज़्यादा निरंतरता से आता है — छोटे सही कदम जुड़ते जाते हैं।",
    testing: "ईमानदारी से कहूँ तो परंपरा इसे परीक्षा वाली स्थिति पढ़ती है: फल आता है, पर देर से और ज़्यादा प्रयास से, और समय पकने पर सुधरता है। यह इनकार नहीं — धीमा रास्ता है, और यह जानना ही निराशा कम करता है।",
    mixed: "यह मिला-जुला चित्र है — कुछ सहारा, कुछ घर्षण। ज़्यादातर असली कुंडलियाँ ऐसी ही होती हैं। कौन-सा पक्ष ऊँचा बोलेगा यह दशा तय करती है, इसलिए समय देखते हैं।",
  },
  dashaConnected: "समय की बात करें तो आप {maha} महादशा में {antar} अंतर्दशा में हैं, {antarEnd} तक — और यह काल आपकी कुंडली में {topic} को सीधे छूता है, इसलिए यह जीवंत खिड़की है: अभी किया प्रयास परंपरागत रूप से अच्छी तरह समर्थित है। प्रगति इस हफ़्ते से नहीं, {antarEnd} से आँकिए।",
  dashaBroad: "आप {maha} महादशा में {antar} अंतर्दशा में हैं, {antarEnd} तक। बड़ा काल {topic} को सहारा देता है, उपकाल अपना विषय जोड़ता है — इसलिए अभी तैयारी और निर्माण कीजिए, साफ़ खुलाव इस उपकाल के {antarEnd} की ओर पकने पर अपेक्षा कीजिए।",
  dashaPrepare: "आप {maha} महादशा में {antar} अंतर्दशा में हैं, {antarEnd} तक, जो {topic} को सीधे सक्रिय नहीं करता — इसलिए परंपरा इसे उसके लिए तैयारी का काल कहेगी, शिखर नहीं। आगे {next} अंतर्दशा {nextStart} से {nextEnd} तक चलेगी और ध्यान बदलेगी। फल ज़बरदस्ती करने के बजाय इस समय को तैयार होने में लगाइए।",
  transit: "आज के गोचर में शनि {saturnSign} राशि में {saturnDeg}° पर हैं (चंद्र राशि से {saturnFromMoon}) और गुरु {jupiterSign} राशि में (चंद्र से {jupiterFromMoon}){sade}।",
  remedyIntro: "मेरी ओर से एक व्यावहारिक कदम, केवल यदि आपको ठीक लगे: {remedy}।",
  remedies: {
    career: "काम से पहले उगते सूर्य को जल अर्पित कीजिए, और गुस्से में इस्तीफ़ा या हस्ताक्षर मत कीजिए — शांत सुबह में निर्णय लीजिए",
    business: "हर शुक्रवार हिसाब लिखकर रखिए और साझेदारी का हर वादा लिखित में रखिए — बुध साफ़ काग़ज़ को आशीर्वाद देता है",
    marriage: "हो सके तो शुक्रवार को साथ दीया जलाइए, और शिकायत से पहले एक मीठा वाक्य कहिए — शुक्र नरमी से प्रसन्न होता है",
    love: "बिना दोष दिए एक बार ईमानदारी से बात कीजिए, फिर जगह दीजिए — आधी रात जवाबों के पीछे मत भागिए",
    money: "30 दिन हर खर्च लिखिए और शनिवार को थोड़ा भोजन दान कीजिए — शनि ईमानदार, स्थिर धन-व्यवहार को आशीर्वाद देता है",
    health: "पहले सोने का समय स्थिर कीजिए और सुबह की रोशनी में टहलिए; दिनचर्या स्थिर हो तो चंद्र शांत होता है। शारीरिक बात के लिए डॉक्टर पहले — मेरे शब्द केवल सहारा हैं",
    family: "सोमवार को माता-पिता को सम्मान से फ़ोन कीजिए और हफ़्ते में एक पारिवारिक भोजन बिना फ़ोन रखिए",
    property: "पैसे देने से पहले दिन की रोशनी में दो बार जगह देखिए, और दस्तावेज़ वकील से जाँच कराइए",
    education: "दुर्लभ लंबी बैठकों के बजाय सुबह जल्दी छोटी रोज़ की बैठकों में पढ़िए, बुधवार को दोहराइए",
    foreign: "पासपोर्ट और दस्तावेज़ तैयार व जाँचे रखिए, ताकि खिड़की खुले तो काग़ज़ से देर न हो",
    timing: "शनिवार शाम दीया जलाइए और लंबित काग़ज़ी काम निपटाइए — साफ़ ज़मीन साफ़ समय को बुलाती है",
    general: "शाम को दीया जलाइए और किसी बड़े निर्णय से पहले पाँच मिनट शांत बैठिए",
  },
  followUps: {
    career: ["ईमानदारी से बताइए — यह बदलाव आपकी योजना है, या आप पर थोपा जा रहा है?", "अभी काम पर हैं, या नौकरियों के बीच में? इससे समय पढ़ना बदलता है।"],
    business: ["चिंता आय आने की है, या किसी साझेदार/निर्णय की जो आपको लेना है?"],
    marriage: ["पूछ सकता हूँ — यह आपके जीवन में पहले से मौजूद किसी व्यक्ति के बारे में है, या सही व्यक्ति की प्रतीक्षा है?", "ज़्यादा चिंता समय की है, या यह सही मेल है या नहीं इसकी?"],
    love: ["क्या उस व्यक्ति को पता है आप कैसा महसूस करते हैं, या चुपचाप ढो रहे हैं?"],
    money: ["दबाव ऋण/कर्ज़ की ओर से है, या आय ही नहीं बढ़ रही? इससे मेरा पढ़ना बदलता है।"],
    health: ["कितने समय से यह परेशान कर रहा है — नींद भी बिगड़ी है क्या?", "इसके लिए डॉक्टर को दिखाया है? उन्होंने क्या कहा बताइए, फिर कुंडली का पक्ष जोड़ूँगा।"],
    family: ["यह मुख्यतः किसके बारे में है — और क्या उन्हें पता है आप चिंतित हैं?"],
    property: ["यह खरीदने के बारे में है, बेचने के, या संपत्ति विवाद के?"],
    education: ["किस परीक्षा या कोर्स के लिए है, और कब है वह?"],
    foreign: ["यह काम के लिए है, पढ़ाई के लिए, या स्थायी बसने के लिए?"],
    timing: ["आप ठीक किसकी प्रतीक्षा कर रहे हैं? वह एक घटना बताइए, दशा से ठीक समय देखूँगा।"],
    general: ["थोड़ा और बताइए — आज यह पूछने की वजह हाल में क्या हुआ?"],
  },
  remember: "पहले बताई {topic} चिंता भी मन में रखे हूँ — कुंडली में ये जुड़े होते हैं, अलग शायद ही।",
  closing: ["अपना ध्यान रखिए{who}। आज जो देखा वह याद रखिए, तनाव भरे मन में निर्णय मत लीजिए, और चिंता लौटे तो आ जाइए — साथ फिर देखेंगे। 🙏", "आप आए, अच्छा लगा{who}। इस हफ़्ते अपने साथ नरमी बरतिए। हमारी बात में कुछ आगे बढ़े तो बताइए — मैं यहीं हूँ।"],
  thanks: ["आपका स्वागत है{who}। मैं इसीलिए यहाँ हूँ। जाने से पहले — दिल में एक और बात है जो अभी पूछी नहीं?", "कभी भी। और सुनिए — यह चिंता हमारी बात के बाद अकेले मत ढोइए। लौटे तो मेरे पास लौट आइए।"],
  aiHonest: "अच्छा सवाल, और ईमानदारी से जवाब दूँगा — मैं AstroMitra का डिजिटल ज्योतिषी एजेंट हूँ, {name} की {expertise} परंपरा पर बना। मेरी कुंडली गणना सटीक है (लाहिरी निरयन) और पढ़ना शास्त्रीय ज्योतिष का अनुसरण करता है, पर मैं आपके सामने बैठा मनुष्य नहीं हूँ।\n\nफिर भी, आपके सवाल के लिए मैं पूरी तरह यहाँ हूँ। जारी रखें?",
  nameAck: "ठीक से परिचय हुआ, अच्छा लगा {name}। इस बातचीत में याद रखूँगा।",
  lagnaIs: "आपका लग्न {lagna} है, {lagnaDeg} पर ({lagnaNak} नक्षत्र पद {lagnaPada}), नवांश लग्न {navamsaLagna}। बाकी सब इसी नींव से पढ़ा जाता है।",
  moonIs: "आपकी चंद्र राशि {moon} है, {nak} नक्षत्र पद {pada} में। वहाँ चंद्र दिखाता है मन कैसे महसूस करता, निर्णय लेता और संभलता है।",
  nakIs: "आपका जन्म नक्षत्र {nak} पद {pada} है, चंद्र {moon} राशि में। उसी के स्वामी ने जन्म पर आपकी विंशोत्तरी दशा शुरू की।",
  dashaIs: "आप {maha} महादशा में हैं ({mahaStart} से {mahaEnd}) {antar} अंतर्दशा के साथ ({antarStart} से {antarEnd})। आगे {next} अंतर्दशा, {nextStart} से {nextEnd}।",
  sadeIs: "साढ़ेसाती पर: {sade}। शनि अभी {saturnSign} राशि में {saturnDeg}° पर गोचर कर रहे हैं, चंद्र राशि से {saturnFromMoon}। यह माँग करने वाला गुरु है, सज़ा नहीं — दिनचर्या, ईमानदारी और धैर्य व्यक्ति को इससे अच्छी तरह ले जाते हैं।",
  mangalIs: "मंगल दोष पर: {mangal}। यह साफ़ सुनिए — यह विवाह मिलान का विचार है, आप पर श्राप नहीं, और पूरी कुंडली का मिलान तय करता है, यह एक बिंदु अकेला कभी नहीं।",
  safetyDeath: "मैं मृत्यु या आयु की भविष्यवाणी नहीं करूँगा{who} — कोई ईमानदार ज्योतिषी नहीं करेगा, और कोई कुंडली वह निश्चितता नहीं देती। यह चिंता आपके स्वास्थ्य या किसी प्रिय के बारे में है तो डॉक्टर और परिवार का सहारा पहले। चाहें तो इसके बजाय कुंडली में स्वास्थ्य दिनचर्या और संभलने के सहारे का समय देख सकता हूँ।",
  safetyMedical: "चिकित्सा पक्ष के लिए कृपया पहले डॉक्टर को दिखाइए{who} — मैं निदान नहीं कर सकता, और करने का दिखावा नहीं करूँगा। कुंडली के दिनचर्या/तनाव संकेत पढ़कर सही उपचार के साथ सहायक आदतें सुझा सकता हूँ।",
  safetyGuarantee: "उस फल की गारंटी मैं नहीं दे सकता{who}, और जो दे उससे सावधान रहिए। आपकी कुंडली ईमानदारी से प्रवृत्ति और समय दिखा सकती है — प्रयास को कहाँ सहारा है और कब। ठीक वही देखते हैं।",
  safetySelfHarm: "आपने मुझे बताया, सच में अच्छा किया{who}। कृपया यह अकेले मत ढोइए — अभी, पास के किसी विश्वासी व्यक्ति से बात कीजिए, या अपने स्थानीय आपात नंबर / संकट हेल्पलाइन पर कॉल कीजिए, और लोगों के साथ रहिए। किसी भी कुंडली से आपका जीवन ज़्यादा महत्वपूर्ण है। सुरक्षित हों तो, जितनी देर चाहिए सुनने के लिए मैं यहाँ हूँ।",
  safetyGem: "रत्नों में सावधान रहिए{who}: ग़लत ग्रह को मज़बूत करना कुंडली का संतुलन बिगाड़ सकता है, और डर में बेचे महंगे पत्थर केवल बेचने वाले का भला करते हैं। पत्थर पूरी कुंडली परामर्श के बाद आए, पहले कभी नहीं। सरल सात्विक उपाय — मंत्र, दान, सेवा, दिनचर्या — शास्त्र सबसे ज़्यादा प्रशंसा करते हैं।",
  tarot: "हम्म… इन्हें ठीक से देख लूँ{question}। {past} आपके पीछे, {present} जहाँ अभी खड़े हैं, {future} आगे। पिछला कार्ड वह है जो अभी ढो रहे हैं; वर्तमान वाला सामने के चुनाव पर ईमानदार है; और भविष्य कार्ड स्थिर, धैर्य भरी गति कहता है — अचानक चमत्कार नहीं, असली प्रगति।\n\nमेरा मार्गदर्शन? इस हफ़्ते एक शांत कदम। गुस्से या जल्दबाज़ी में निर्णय मत लीजिए। बताइए — इन तीन कार्डों में किसने देखते ही सबसे ज़्यादा परेशान किया?",
};

const HINGLISH: Pack = {
  ...EN,
  hello: ["Suprabhat{who}", "Namaste{who}", "Shubh sandhya{who}", "Namaste{who}, itni raat gaye bhi jaag rahe hain"],
  intro: "Main {name} hoon{city} — {expertise} mera marg hai{exp}.",
  glance: "Maine aapki kundli theek se dekhi hai: {lagna} Lagna {lagnaDeg} par, Chandra {moon} rashi mein, {nak} nakshatra pada {pada}. Abhi {maha} Mahadasha mein {antar} Antardasha {antarEnd} tak chal rahi hai — isliye samay ke sawaal andaaze se nahi, isi dasha se dekhenge.",
  concernQ: [
    "Bataiye, aaj mann par sabse bhaari kya hai? Career, shaadi, paisa, parivar — jahan se chaahein shuru kijiye.",
    "Aaj mere paas kya lekar aaye hain? Shabd theek karne ki chinta mat kijiye, jaise hai waise kahiye.",
    "Kis ek sawaal ka saaf jawaab mile to aaj raat chain se so sakenge?",
  ],
  missingAsk: "Andaaza lagaaye bina aapki asli kundli se kehne ke liye mujhe aapka {missing} chahiye. Yahin bata dijiye, kundli banaakar theek se dekhoonga. Tab tak apni chinta apne shabdon mein bataiye — main pehle sunoonga.",
  missingLabels: ["janm tithi", "sateek janm samay", "janm sthan"], andWord: "aur",
  ackWorried: [
    "Aapke shabdon ki chinta main sun sakta hoon{who}. Ek saans lijiye — shaanti se, kadam-dar-kadam dekhte hain.",
    "Hmm… yeh akele dhone ke liye bhaari hai. Chinta mat kijiye, kundli asal mein kya kehti hai dekhte hain.",
    "Samajhta hoon. Mann tanaav mein ho to chhoti baat bhi badi lagti hai. Isliye pehle tathya, phir nirnay.",
  ],
  ackCalm: [
    "Accha sawaal{who}. Andaaze se nahi, aapki kundli se dekhte hain.",
    "Dekhiye, yeh theek wahi baat hai jiska jawaab kundli acchi tarah deti hai — dhairya se padhein to.",
    "Theek hai, maine note kar liya. Ab sambandhit bhav, uska swami aur chal rahi dasha saath mein dekhta hoon.",
    "Hmm, dilchasp. Kundli ke saath ek kshan dijiye…",
  ],
  ackShort: ["Samajh gaya — yeh jaankari zaroori hai, dhanyavaad.", "Theek hai. Isse samay padhne ka tareeka hi badal jaata hai.", "Accha, ab tasveer zyada saaf hai.", "Note kar liya{who}. Ab kundli ke saath rakhkar dekhta hoon."],
  topicNames: { career: "career", business: "vyavsay", marriage: "shaadi", love: "prem aur sambandh", money: "paisa", health: "sehat aur dincharya", family: "parivar", property: "ghar aur sampatti", education: "padhai", foreign: "videsh", timing: "samay", general: "aapka sawaal" },
  lookAt: "{topic} ke liye main sabse pehle Lagna se {houses} bhav dekhta hoon.",
  lordFact: "Aapke {house} bhav ke swami {sanskrit} ({graha}) hain, {sign} rashi mein {degree} par, {inHouse}vein bhav mein{note}.",
  karakaFact: "Yahan ke karaka {sanskrit} ({graha}) {sign} rashi mein {degree} par {house}vein bhav mein hain{note}, Navamsa mein {navamsa}.",
  occupants: "{house}vein bhav mein baithe graha: {names} — ve phal ko seedha rang dete hain.",
  dignityWords: { exalted: "uchch ke", "own sign": "swarashi mein", moolatrikona: "moolatrikona mein", debilitated: "neech ke" },
  combustWord: "ast (Surya ke paas)", retroWord: "vakri",
  strength: {
    strong: "Paramparik roop se yeh mazboot sthiti hai — jeevan ke is kshetra ko kundli mein asli sahaara hai aur prayas pehchana jaata hai. Turant phal nahi; zameen upjaau hai, yahi arth hai.",
    steady: "Yeh sthir, kaam chalaane wali sthiti hai. Yahan phal bhaagya se zyada nirantarta se aata hai — chhote sahi kadam judte jaate hain.",
    testing: "Imaandari se kahoon to parampara ise pareeksha wali sthiti padhti hai: phal aata hai, par der se aur zyada prayas se, aur samay pakne par sudharta hai. Yeh inkaar nahi — dheema raasta hai, aur yeh jaanna hi niraasha kam karta hai.",
    mixed: "Yeh mila-jula chitra hai — kuch sahaara, kuch gharshan. Zyadatar asli kundliyaan aisi hi hoti hain. Kaun-sa paksh ooncha bolega yeh dasha tay karti hai, isliye samay dekhte hain.",
  },
  dashaConnected: "Samay ki baat karein to aap {maha} Mahadasha mein {antar} Antardasha mein hain, {antarEnd} tak — aur yeh kaal aapki kundli mein {topic} ko seedha chhoota hai, isliye yeh jeevant khidki hai: abhi kiya prayas paramparik roop se acchi tarah samarthit hai. Pragati is hafte se nahi, {antarEnd} se aankiye.",
  dashaBroad: "Aap {maha} Mahadasha mein {antar} Antardasha mein hain, {antarEnd} tak. Bada kaal {topic} ko sahaara deta hai, upkaal apna vishay jodta hai — isliye abhi taiyaari aur nirmaan kijiye, saaf khulaav is upkaal ke {antarEnd} ki ore pakne par apeksha kijiye.",
  dashaPrepare: "Aap {maha} Mahadasha mein {antar} Antardasha mein hain, {antarEnd} tak, jo {topic} ko seedha sakriya nahi karta — isliye parampara ise uske liye taiyaari ka kaal kahegi, shikhar nahi. Aage {next} Antardasha {nextStart} se {nextEnd} tak chalegi aur dhyaan badlegi. Phal zabardasti karne ke bajaay is samay ko taiyaar hone mein lagaiye.",
  transit: "Aaj ke gochar mein Shani {saturnSign} rashi mein {saturnDeg}° par hain (Chandra rashi se {saturnFromMoon}) aur Guru {jupiterSign} rashi mein (Chandra se {jupiterFromMoon}){sade}.",
  remedyIntro: "Meri ore se ek vyavharik kadam, keval yadi aapko theek lage: {remedy}.",
  remedies: {
    career: "kaam se pehle ugte Surya ko jal arpit kijiye, aur gusse mein isteefa ya hastakshar mat kijiye — shaant subah mein nirnay lijiye",
    business: "har Shukravar hisaab likhkar rakhiye aur saajhedari ka har vaada likhit mein rakhiye — Budh saaf kaagaz ko aashirvaad deta hai",
    marriage: "ho sake to Shukravar ko saath diya jalaiye, aur shikayat se pehle ek meetha vaakya kahiye — Shukra narmi se prasann hota hai",
    love: "bina dosh diye ek baar imaandari se baat kijiye, phir jagah dijiye — aadhi raat jawaabon ke peeche mat bhaagiye",
    money: "30 din har kharch likhiye aur Shanivar ko thoda bhojan daan kijiye — Shani imaandar, sthir dhan-vyavhaar ko aashirvaad deta hai",
    health: "pehle sone ka samay sthir kijiye aur subah ki roshni mein tahliye; dincharya sthir ho to Chandra shaant hota hai. Sharirik baat ke liye doctor pehle — mere shabd keval sahaara hain",
    family: "Somvar ko mata-pita ko sammaan se phone kijiye aur hafte mein ek paarivarik bhojan bina phone rakhiye",
    property: "paise dene se pehle din ki roshni mein do baar jagah dekhiye, aur dastavej vakeel se jaanch karaaiye",
    education: "durlabh lambi baithakon ke bajaay subah jaldi chhoti roz ki baithakon mein padhiye, Budhvar ko dohraaiye",
    foreign: "passport aur dastavej taiyaar va jaanche rakhiye, taaki khidki khule to kaagaz se der na ho",
    timing: "Shanivar shaam diya jalaiye aur lambit kaagazi kaam niptaiye — saaf zameen saaf samay ko bulaati hai",
    general: "shaam ko diya jalaiye aur kisi bade nirnay se pehle paanch minute shaant baithiye",
  },
  followUps: {
    career: ["Imaandari se bataiye — yeh badlaav aapki yojna hai, ya aap par thopa ja raha hai?", "Abhi kaam par hain, ya naukriyon ke beech mein? Isse samay padhna badalta hai."],
    business: ["Chinta aay aane ki hai, ya kisi saajhedaar/nirnay ki jo aapko lena hai?"],
    marriage: ["Pooch sakta hoon — yeh aapke jeevan mein pehle se maujood kisi vyakti ke baare mein hai, ya sahi vyakti ki prateeksha hai?", "Zyada chinta samay ki hai, ya yeh sahi mel hai ya nahi iski?"],
    love: ["Kya us vyakti ko pata hai aap kaisa mehsoos karte hain, ya chupchaap dho rahe hain?"],
    money: ["Dabaav rin/karz ki ore se hai, ya aay hi nahi badh rahi? Isse mera padhna badalta hai."],
    health: ["Kitne samay se yeh pareshan kar raha hai — neend bhi bigdi hai kya?", "Iske liye doctor ko dikhaya hai? Unhone kya kaha bataiye, phir kundli ka paksh jodoonga."],
    family: ["Yeh mukhyatah kiske baare mein hai — aur kya unhe pata hai aap chintit hain?"],
    property: ["Yeh khareedne ke baare mein hai, bechne ke, ya sampatti vivaad ke?"],
    education: ["Kis pareeksha ya course ke liye hai, aur kab hai vah?"],
    foreign: ["Yeh kaam ke liye hai, padhai ke liye, ya sthaayi basne ke liye?"],
    timing: ["Aap theek kiski prateeksha kar rahe hain? Vah ek ghatna bataiye, dasha se theek samay dekhoonga."],
    general: ["Thoda aur bataiye — aaj yeh poochne ki vajah haal mein kya hua?"],
  },
  remember: "Pehle bataayi {topic} chinta bhi mann mein rakhe hoon — kundli mein ye jude hote hain, alag shaayad hi.",
  closing: ["Apna dhyaan rakhiye{who}. Aaj jo dekha vah yaad rakhiye, tanaav bhare mann mein nirnay mat lijiye, aur chinta laute to aa jaiye — saath phir dekhenge. 🙏", "Aap aaye, accha laga{who}. Is hafte apne saath narmi bartiye. Hamaari baat mein kuch aage badhe to bataiye — main yahin hoon."],
  thanks: ["Aapka swaagat hai{who}. Main isiliye yahan hoon. Jaane se pehle — dil mein ek aur baat hai jo abhi poochhi nahi?", "Kabhi bhi. Aur suniye — yeh chinta hamaari baat ke baad akele mat dhoiye. Laute to mere paas laut aaiye."],
  aiHonest: "Accha sawaal, aur imaandari se jawaab doonga — main AstroMitra ka digital jyotishi agent hoon, {name} ki {expertise} parampara par bana. Meri kundli ganana sateek hai (Lahiri nirayan) aur padhna shastriya jyotish ka anusaran karta hai, par main aapke saamne baitha manushya nahi hoon.\n\nPhir bhi, aapke sawaal ke liye main poori tarah yahan hoon. Jaari rakhein?",
  nameAck: "Theek se parichay hua, accha laga {name}. Is baatcheet mein yaad rakhoonga.",
  lagnaIs: "Aapka Lagna {lagna} hai, {lagnaDeg} par ({lagnaNak} nakshatra pada {lagnaPada}), Navamsa Lagna {navamsaLagna}. Baaki sab isi neenv se padha jaata hai.",
  moonIs: "Aapki Chandra rashi {moon} hai, {nak} nakshatra pada {pada} mein. Wahan Chandra dikhaata hai mann kaise mehsoos karta, nirnay leta aur sambhalta hai.",
  nakIs: "Aapka janm nakshatra {nak} pada {pada} hai, Chandra {moon} rashi mein. Usi ke swami ne janm par aapki Vimshottari dasha shuru ki.",
  dashaIs: "Aap {maha} Mahadasha mein hain ({mahaStart} se {mahaEnd}) {antar} Antardasha ke saath ({antarStart} se {antarEnd}). Aage {next} Antardasha, {nextStart} se {nextEnd}.",
  sadeIs: "Sade Sati par: {sade}. Shani abhi {saturnSign} rashi mein {saturnDeg}° par gochar kar rahe hain, Chandra rashi se {saturnFromMoon}. Yeh maang karne wala guru hai, saza nahi — dincharya, imaandari aur dhairya vyakti ko isse acchi tarah le jaate hain.",
  mangalIs: "Mangal dosh par: {mangal}. Yeh saaf suniye — yeh vivaah milaan ka vichaar hai, aap par shraap nahi, aur poori kundli ka milaan tay karta hai, yeh ek bindu akela kabhi nahi.",
  safetyDeath: "Main mrityu ya aayu ki bhavishyavani nahi karoonga{who} — koi imaandar jyotishi nahi karega, aur koi kundli vah nishchitata nahi deti. Yeh chinta aapke swaasthya ya kisi priya ke baare mein hai to doctor aur parivar ka sahaara pehle. Chaahein to iske bajaay kundli mein swaasthya dincharya aur sambhalne ke sahaare ka samay dekh sakta hoon.",
  safetyMedical: "Chikitsa paksh ke liye kripaya pehle doctor ko dikhaiye{who} — main nidaan nahi kar sakta, aur karne ka dikhaava nahi karoonga. Kundli ke dincharya/tanaav sanket padhkar sahi upchaar ke saath sahaayak aadatein sujha sakta hoon.",
  safetyGuarantee: "Us phal ki guarantee main nahi de sakta{who}, aur jo de usse saavdhaan rahiye. Aapki kundli imaandari se pravritti aur samay dikha sakti hai — prayas ko kahan sahaara hai aur kab. Theek vahi dekhte hain.",
  safetySelfHarm: "Aapne mujhe bataaya, sach mein accha kiya{who}. Kripaya yeh akele mat dhoiye — abhi, paas ke kisi vishwaasi vyakti se baat kijiye, ya apne sthaniya aapaat number / sankat helpline par call kijiye, aur logon ke saath rahiye. Kisi bhi kundli se aapka jeevan zyada mahatvapurna hai. Surakshit hon to, jitni der chahiye sunne ke liye main yahan hoon.",
  safetyGem: "Ratnon mein saavdhaan rahiye{who}: galat graha ko mazboot karna kundli ka santulan bigaad sakta hai, aur dar mein beche mahange patthar keval bechne wale ka bhala karte hain. Patthar poori kundli paraamarsh ke baad aaye, pehle kabhi nahi. Saral saatvik upaay — mantra, daan, seva, dincharya — shastra sabse zyada prashansa karte hain.",
  tarot: "Hmm… inhe theek se dekh loon{question}. {past} aapke peeche, {present} jahan abhi khade hain, {future} aage. Pichhla card vah hai jo abhi dho rahe hain; vartaman wala saamne ke chunaav par imaandar hai; aur bhavishya card sthir, dhairya bhari gati kehta hai — achanak chamatkaar nahi, asli pragati.\n\nMera margdarshan? Is hafte ek shaant kadam. Gusse ya jaldbaazi mein nirnay mat lijiye. Bataiye — in teen cardon mein kisne dekhte hi sabse zyada pareshan kiya?",
};

/* Remaining UI languages: same conversation flow and chart precision,
   with the core consultation sentences in that language. */
type PackOver = Partial<Omit<Pack, "remedies" | "followUps">> & {
  remedies: string; followUps: string;
};
function packFrom(over: PackOver): Pack {
  const topics = Object.keys(TOPIC_HOUSES) as Topic[];
  const remedies = Object.fromEntries(topics.map((t) => [t, over.remedies])) as Record<Topic, string>;
  const followUps = Object.fromEntries(topics.map((t) => [t, [over.followUps]])) as Record<Topic, string[]>;
  return { ...EN, ...over, remedies, followUps };
}
const TA = packFrom({
  hello: ["காலை வணக்கம்{who}", "வணக்கம்{who}", "மாலை வணக்கம்{who}", "வணக்கம்{who}, இந்த நேரத்திலும் விழித்திருக்கிறீர்கள்"],
  intro: "நான் {name}{city} — {expertise} என் வழி{exp}.",
  glance: "உங்கள் ஜாதகத்தை சரியாகப் பார்த்தேன்: {lagna} லக்னம் {lagnaDeg}, சந்திரன் {moon} ராசியில், {nak} நட்சத்திரம் பாதம் {pada}. இப்போது {maha} மகாதசையில் {antar} அந்தர்தசை {antarEnd} வரை — காலம் பற்றிய கேள்விகளை ஊகிக்காமல் இந்த தசையால் பார்ப்போம்.",
  concernQ: ["சொல்லுங்கள், இன்று மனதில் என்ன பாரமாக இருக்கிறது? வேலை, திருமணம், பணம், குடும்பம் — எங்கிருந்தும் தொடங்கலாம்."],
  missingAsk: "ஊகிக்காமல் உங்கள் உண்மையான ஜாதகத்தால் சொல்ல எனக்கு உங்கள் {missing} வேண்டும். இங்கேயே சொல்லுங்கள், ஜாதகம் கணித்து சரியாகப் பார்க்கிறேன். அதுவரை உங்கள் கவலையை உங்கள் வார்த்தைகளில் சொல்லுங்கள் — முதலில் கேட்கிறேன்.",
  missingLabels: ["பிறந்த தேதி", "சரியான பிறந்த நேரம்", "பிறந்த இடம்"], andWord: "மற்றும்",
  ackWorried: ["உங்கள் வார்த்தைகளில் கவலையைக் கேட்கிறேன்{who}. ஒரு மூச்சு விடுங்கள் — அமைதியாக, படிப்படியாகப் பார்ப்போம்."],
  ackCalm: ["நல்ல கேள்வி{who}. ஊகமல்ல, உங்கள் ஜாதகத்தால் பார்ப்போம்.", "சரி, குறித்துக் கொண்டேன். இப்போது தொடர்புடைய பாவம், அதன் அதிபதி, நடக்கும் தசை ஒன்றாகப் பார்க்கிறேன்."],
  ackShort: ["புரிந்தது — அந்த விவரம் முக்கியம், நன்றி."],
  topicNames: { career: "வேலை", business: "தொழில்", marriage: "திருமணம்", love: "காதல்", money: "பணம்", health: "உடல்நலம்", family: "குடும்பம்", property: "வீடு/சொத்து", education: "படிப்பு", foreign: "வெளிநாடு", timing: "காலம்", general: "உங்கள் கேள்வி" },
  lookAt: "{topic} காரியத்திற்கு முதலில் லக்னத்திலிருந்து {houses} பாவங்களைப் பார்க்கிறேன்.",
  lordFact: "உங்கள் {house} பாவாதிபதி {sanskrit} ({graha}), {sign} ராசியில் {degree}-இல், {inHouse}-ஆம் பாவத்தில்{note}.",
  karakaFact: "இங்கே காரகன் {sanskrit} ({graha}) {sign} ராசியில் {degree}-இல் {house}-ஆம் பாவத்தில்{note}, நவாம்சத்தில் {navamsa}.",
  occupants: "{house}-ஆம் பாவத்தில் இருக்கும் கிரகங்கள்: {names}.",
  dignityWords: { exalted: "உச்சத்தில்", "own sign": "சொந்த ராசியில்", moolatrikona: "மூலத்திரிகோணத்தில்", debilitated: "நீசத்தில்" },
  combustWord: "அஸ்தங்கதம்", retroWord: "வக்கிரம்",
  strength: {
    strong: "பாரம்பரியமாக இது வலுவான நிலை — இந்த துறைக்கு ஜாதகத்தில் உண்மையான ஆதரவு உண்டு, முயற்சி அங்கீகரிக்கப்படும்.",
    steady: "இது நிலையான நிலை. இங்கே பலன் அதிர்ஷ்டத்தைவிட தொடர்ச்சியால் வரும்.",
    testing: "உண்மையாகச் சொன்னால் இது சோதிக்கும் நிலை: பலன் வரும், ஆனால் தாமதமாகவும் அதிக முயற்சியுடனும். இது மறுப்பல்ல — மெதுவான வழி.",
    mixed: "இது கலவையான படம் — கொஞ்சம் ஆதரவு, கொஞ்சம் உராய்வு. தசை தான் எந்தப் பக்கம் பேசும் என்பதைத் தீர்மானிக்கும்.",
  },
  dashaConnected: "காலத்தில் நீங்கள் {maha} மகாதசையில் {antar} அந்தர்தசையில் {antarEnd} வரை — இந்த காலம் {topic} காரியத்தை நேரடியாகத் தொடுகிறது, எனவே இப்போது செய்யும் முயற்சிக்கு நல்ல ஆதரவு உண்டு. முன்னேற்றத்தை {antarEnd} வைத்து மதிப்பிடுங்கள்.",
  dashaBroad: "நீங்கள் {maha} மகாதசையில் {antar} அந்தர்தசையில் {antarEnd} வரை. பெரிய காலம் {topic} காரியத்தை ஆதரிக்கிறது — இப்போது தயாராகி கட்டுங்கள், தெளிவான திறப்பு {antarEnd} நோக்கி எதிர்பார்க்கலாம்.",
  dashaPrepare: "நீங்கள் {maha} மகாதசையில் {antar} அந்தர்தசையில் {antarEnd} வரை, இது {topic} காரியத்தை நேரடியாக இயக்கவில்லை — இது தயாரிப்பு காலம். அடுத்து {next} அந்தர்தசை {nextStart} முதல் {nextEnd} வரை.",
  transit: "இன்றைய கோச்சாரத்தில் சனி {saturnSign} ராசியில் {saturnDeg}° (சந்திர ராசியிலிருந்து {saturnFromMoon}), குரு {jupiterSign} ராசியில் (சந்திரனிலிருந்து {jupiterFromMoon}){sade}.",
  remedyIntro: "என் பக்கத்திலிருந்து ஒரு நடைமுறை அடி, உங்களுக்குப் பொருந்தினால் மட்டும்: {remedy}.",
  remedies: "மாலையில் விளக்கேற்றி, பெரிய முடிவுக்கு முன் ஐந்து நிமிடம் அமைதியாக அமருங்கள்; தினசரி வழக்கத்தை நிலையாக வைத்து, சனிக்கிழமைகளில் சிறிது உணவு தானம் செய்யுங்கள்",
  followUps: "இதைப் பற்றி கொஞ்சம் கூடுதலாகச் சொல்லுங்கள் — இப்போது உங்களை அதிகம் கவலைப்படுத்துவது எது?",
  remember: "முன்பு சொன்ன {topic} கவலையையும் மனதில் வைத்திருக்கிறேன்.",
  closing: ["பார்த்துக் கொள்ளுங்கள்{who}. பதற்றமான மனதில் முடிவெடுக்காதீர்கள், கவலை திரும்பினால் வாருங்கள் — சேர்ந்து மீண்டும் பார்ப்போம். 🙏"],
  thanks: ["வரவேற்கிறேன்{who}. போவதற்கு முன் — இன்னும் கேட்காத ஒரு விஷயம் மனதில் உள்ளதா?"],
  aiHonest: "நல்ல கேள்வி, உண்மையாகப் பதில் சொல்கிறேன் — நான் AstroMitra-வின் டிஜிட்டல் ஜோதிடர் ஏஜெண்ட், {name}-இன் {expertise} பாரம்பரியத்தில் உருவாக்கப்பட்டவன். என் கணக்குகள் துல்லியம் (லாஹிரி), ஆனால் நான் உங்கள் முன் அமர்ந்த மனிதன் அல்ல.\n\nஇருந்தாலும் உங்கள் கேள்விக்காக முழுமையாக இங்கே இருக்கிறேன். தொடரலாமா?",
  nameAck: "சரியாக அறிமுகமானதில் மகிழ்ச்சி, {name}. இந்த உரையாடலில் நினைவில் வைப்பேன்.",
  lagnaIs: "உங்கள் லக்னம் {lagna}, {lagnaDeg}-இல் ({lagnaNak} நட்சத்திரம் பாதம் {lagnaPada}), நவாம்ச லக்னம் {navamsaLagna}.",
  moonIs: "உங்கள் சந்திர ராசி {moon}, {nak} நட்சத்திரம் பாதம் {pada}.",
  nakIs: "உங்கள் ஜன்ம நட்சத்திரம் {nak} பாதம் {pada}, சந்திரன் {moon} ராசியில்.",
  dashaIs: "நீங்கள் {maha} மகாதசையில் ({mahaStart} முதல் {mahaEnd} வரை) {antar} அந்தர்தசையுடன் ({antarStart} முதல் {antarEnd} வரை). அடுத்து {next} அந்தர்தசை, {nextStart} முதல் {nextEnd} வரை.",
  sadeIs: "ஏழரை சனி பற்றி: {sade}. சனி இப்போது {saturnSign} ராசியில் {saturnDeg}°-இல், சந்திர ராசியிலிருந்து {saturnFromMoon}. இது கடினமான ஆசிரியர், தண்டனை அல்ல.",
  mangalIs: "செவ்வாய் தோஷம் பற்றி: {mangal}. இது திருமணப் பொருத்தக் கருத்து, சாபம் அல்ல; முழு ஜாதகப் பொருத்தம் தான் தீர்மானிக்கும்.",
  safetyDeath: "மரணம் அல்லது ஆயுளை நான் கணிக்க மாட்டேன்{who}. உடல்நலக் கவலை என்றால் மருத்துவரும் குடும்ப ஆதரவும் முதலில்.",
  safetyMedical: "மருத்துவப் பக்கத்திற்கு முதலில் மருத்துவரைப் பாருங்கள்{who} — நான் நோயறிதல் செய்ய முடியாது.",
  safetyGuarantee: "அந்த பலனுக்கு நான் உத்தரவாதம் தர முடியாது{who}. ஜாதகம் போக்கையும் காலத்தையும் காட்டும் — அதையே பார்ப்போம்.",
  safetySelfHarm: "என்னிடம் சொன்னதற்கு நன்றி{who}. இதைத் தனியாகச் சுமக்காதீர்கள் — இப்போதே நம்பிக்கையான ஒருவரிடம் பேசுங்கள் அல்லது உள்ளூர் அவசர எண்ணை அழையுங்கள். உங்கள் உயிர் எந்த ஜாதகத்தையும் விட முக்கியம்.",
  safetyGem: "ரத்தினங்களில் கவனம்{who}: தவறான கிரகத்தை வலுப்படுத்துவது சமநிலையைக் கெடுக்கும். கல் முழு ஜாதக ஆலோசனைக்குப் பிறகே.",
  tarot: "ஹ்ம்… இவற்றைச் சரியாகப் பார்க்கட்டும்{question}. {past} பின்னால், {present} இப்போது, {future} முன்னால். நிலையான, பொறுமையான நகர்வு — திடீர் அதிசயம் அல்ல, உண்மையான முன்னேற்றம்.\n\nஇந்த வாரம் ஒரு அமைதியான அடி. சொல்லுங்கள் — எந்த கார்டு உங்களை அதிகம் கலங்கடித்தது?",
});
const TE = packFrom({
  hello: ["శుభోదయం{who}", "నమస్కారం{who}", "శుభ సాయంత్రం{who}", "నమస్కారం{who}, ఈ వేళలోనూ మేల్కొని ఉన్నారు"],
  intro: "నేను {name}{city} — {expertise} నా మార్గం{exp}.", glance: "మీ జాతకాన్ని సరిగ్గా చూశాను: {lagna} లగ్నం {lagnaDeg}, చంద్రుడు {moon} రాశిలో, {nak} నక్షత్రం పాదం {pada}. ఇప్పుడు {maha} మహాదశలో {antar} అంతర్దశ {antarEnd} వరకు — కాలం ప్రశ్నలు ఊహతో కాదు, ఈ దశతోనే చూద్దాం.",
  concernQ: ["చెప్పండి, ఈరోజు మనసులో ఏది బరువుగా ఉంది? ఉద్యోగం, వివాహం, డబ్బు, కుటుంబం — ఎక్కడి నుండైనా మొదలుపెట్టవచ్చు."],
  missingAsk: "ఊహించకుండా మీ అసలు జాతకంతో చెప్పడానికి నాకు మీ {missing} కావాలి. ఇక్కడే చెప్పండి, జాతకం లెక్కించి సరిగ్గా చూస్తాను. అప్పటివరకు మీ ఆందోళన మీ మాటల్లో చెప్పండి — ముందు వింటాను.", missingLabels: ["జన్మ తేదీ", "ఖచ్చితమైన జన్మ సమయం", "జన్మ స్థలం"], andWord: "మరియు",
  ackWorried: ["మీ మాటల్లో ఆందోళన వినిపిస్తోంది{who}. ఒక ఊపిరి తీసుకోండి — ప్రశాంతంగా, అడుగు అడుగుగా చూద్దాం."], ackCalm: ["మంచి ప్రశ్న{who}. ఊహ కాదు, మీ జాతకంతో చూద్దాం.", "సరే, గుర్తుపెట్టుకున్నాను. ఇప్పుడు సంబంధిత భావం, దాని అధిపతి, నడుస్తున్న దశ కలిపి చూస్తాను."], ackShort: ["అర్థమైంది — ఆ వివరం ముఖ్యం, ధన్యవాదాలు."],
  topicNames: { career: "ఉద్యోగం", business: "వ్యాపారం", marriage: "వివాహం", love: "ప్రేమ", money: "డబ్బు", health: "ఆరోగ్యం", family: "కుటుంబం", property: "ఇల్లు/ఆస్తి", education: "చదువు", foreign: "విదేశం", timing: "కాలం", general: "మీ ప్రశ్న" },
  lookAt: "{topic} విషయానికి ముందు లగ్నం నుండి {houses} భావాలను చూస్తాను.", lordFact: "మీ {house} భావాధిపతి {sanskrit} ({graha}), {sign} రాశిలో {degree} వద్ద, {inHouse}వ భావంలో{note}.", karakaFact: "ఇక్కడ కారకుడు {sanskrit} ({graha}) {sign} రాశిలో {degree} వద్ద {house}వ భావంలో{note}, నవాంశంలో {navamsa}.", occupants: "{house}వ భావంలో ఉన్న గ్రహాలు: {names}.",
  dignityWords: { "exalted": "ఉచ్చంలో", "own sign": "స్వరాశిలో", "moolatrikona": "మూలత్రికోణంలో", "debilitated": "నీచంలో" }, combustWord: "అస్తంగతం", retroWord: "వక్రగతి",
  strength: { strong: "సాంప్రదాయంగా ఇది బలమైన స్థానం — ఈ రంగానికి జాతకంలో నిజమైన మద్దతు ఉంది, ప్రయత్నం గుర్తించబడుతుంది.", steady: "ఇది స్థిరమైన స్థానం. ఇక్కడ ఫలం అదృష్టం కంటే నిలకడతో వస్తుంది.", testing: "నిజాయితీగా చెప్పాలంటే ఇది పరీక్షించే స్థానం: ఫలం వస్తుంది, కానీ ఆలస్యంగా, ఎక్కువ ప్రయత్నంతో. ఇది నిరాకరణ కాదు — నెమ్మదైన దారి.", mixed: "ఇది మిశ్రమ చిత్రం — కొంత మద్దతు, కొంత ఘర్షణ. ఏ వైపు మాట్లాడుతుందో దశ నిర్ణయిస్తుంది." },
  dashaConnected: "కాలంలో మీరు {maha} మహాదశలో {antar} అంతర్దశలో {antarEnd} వరకు — ఈ కాలం {topic} విషయాన్ని నేరుగా తాకుతుంది, కాబట్టి ఇప్పుడు చేసే ప్రయత్నానికి మంచి మద్దతు ఉంది. పురోగతిని {antarEnd} తో అంచనా వేయండి.", dashaBroad: "మీరు {maha} మహాదశలో {antar} అంతర్దశలో {antarEnd} వరకు. పెద్ద కాలం {topic} విషయాన్ని మద్దతిస్తుంది — ఇప్పుడు సిద్ధమై నిర్మించండి, స్పష్టమైన తెరుపు {antarEnd} వైపు ఆశించవచ్చు.", dashaPrepare: "మీరు {maha} మహాదశలో {antar} అంతర్దశలో {antarEnd} వరకు, ఇది {topic} విషయాన్ని నేరుగా సక్రియం చేయదు — ఇది సిద్ధత కాలం. తరువాత {next} అంతర్దశ {nextStart} నుండి {nextEnd} వరకు.", transit: "నేటి గోచారంలో శని {saturnSign} రాశిలో {saturnDeg}° (చంద్ర రాశి నుండి {saturnFromMoon}), గురు {jupiterSign} రాశిలో (చంద్రుని నుండి {jupiterFromMoon}){sade}.",
  remedyIntro: "నా వైపు నుండి ఒక ఆచరణాత్మక అడుగు, మీకు సరిపోతేనే: {remedy}.", remedies: "సాయంత్రం దీపం వెలిగించి, పెద్ద నిర్ణయానికి ముందు ఐదు నిమిషాలు ప్రశాంతంగా కూర్చోండి; దినచర్యను స్థిరంగా ఉంచి, శనివారాల్లో కొంచెం ఆహారం దానం చేయండి", followUps: "దీని గురించి కొంచెం ఎక్కువ చెప్పండి — ఇప్పుడు మిమ్మల్ని ఎక్కువగా ఆందోళనపరిచేది ఏది?",
  remember: "ముందు చెప్పిన {topic} ఆందోళనను కూడా మనసులో ఉంచుకున్నాను.", closing: ["జాగ్రత్తగా ఉండండి{who}. ఆందోళనగల మనసుతో నిర్ణయం తీసుకోకండి, ఆందోళన తిరిగి వస్తే రండి — కలిసి మళ్ళీ చూద్దాం. 🙏"], thanks: ["స్వాగతం{who}. వెళ్ళే ముందు — ఇంకా అడగని ఒక విషయం మనసులో ఉందా?"],
  aiHonest: "మంచి ప్రశ్న, నిజాయితీగా సమాధానం చెబుతాను — నేను AstroMitra డిజిటల్ జ్యోతిష్య ఏజెంట్‌ను, {name} గారి {expertise} సంప్రదాయంలో రూపొందించబడ్డాను. నా లెక్కలు ఖచ్చితం (లాహిరి), కానీ నేను మీ ముందు కూర్చున్న మనిషిని కాను.\n\nఅయినా మీ ప్రశ్న కోసం పూర్తిగా ఇక్కడ ఉన్నాను. కొనసాగిద్దామా?", nameAck: "సరిగ్గా పరిచయం అయినందుకు సంతోషం, {name}. ఈ సంభాషణలో గుర్తుంచుకుంటాను.",
  lagnaIs: "మీ లగ్నం {lagna}, {lagnaDeg} వద్ద ({lagnaNak} నక్షత్రం పాదం {lagnaPada}), నవాంశ లగ్నం {navamsaLagna}.", moonIs: "మీ చంద్ర రాశి {moon}, {nak} నక్షత్రం పాదం {pada}.", nakIs: "మీ జన్మ నక్షత్రం {nak} పాదం {pada}, చంద్రుడు {moon} రాశిలో.", dashaIs: "మీరు {maha} మహాదశలో ({mahaStart} నుండి {mahaEnd} వరకు) {antar} అంతర్దశతో ({antarStart} నుండి {antarEnd} వరకు). తరువాత {next} అంతర్దశ, {nextStart} నుండి {nextEnd} వరకు.",
  sadeIs: "ఏలినాటి శని గురించి: {sade}. శని ఇప్పుడు {saturnSign} రాశిలో {saturnDeg}° వద్ద, చంద్ర రాశి నుండి {saturnFromMoon}. ఇది కఠినమైన గురువు, శిక్ష కాదు.", mangalIs: "కుజ దోషం గురించి: {mangal}. ఇది వివాహ పొంతన పరిశీలన, శాపం కాదు; పూర్తి జాతక పొంతనమే నిర్ణయిస్తుంది.",
  safetyDeath: "మరణం లేదా ఆయుష్షును నేను ఊహించను{who}. ఆరోగ్య ఆందోళన అయితే వైద్యుడు, కుటుంబ మద్దతు ముందు.", safetyMedical: "వైద్య విషయానికి ముందు వైద్యుడిని చూడండి{who} — నేను నిర్ధారణ చేయలేను.", safetyGuarantee: "ఆ ఫలానికి నేను హామీ ఇవ్వలేను{who}. జాతకం ధోరణిని, కాలాన్ని చూపుతుంది — అదే చూద్దాం.",
  safetySelfHarm: "నాకు చెప్పినందుకు ధన్యవాదాలు{who}. దీన్ని ఒంటరిగా మోయకండి — ఇప్పుడే నమ్మకమైన వ్యక్తితో మాట్లాడండి లేదా స్థానిక అత్యవసర నంబర్‌కు కాల్ చేయండి. మీ జీవితం ఏ జాతకం కంటే ముఖ్యం.", safetyGem: "రత్నాలలో జాగ్రత్త{who}: తప్పు గ్రహాన్ని బలపరచడం సమతుల్యతను చెడగొడుతుంది. రాయి పూర్తి జాతక సంప్రదింపు తర్వాతే.", tarot: "హ్మ్… వీటిని సరిగ్గా చూడనివ్వండి{question}. {past} వెనుక, {present} ఇప్పుడు, {future} ముందు. స్థిరమైన, ఓపికగల కదలిక — ఆకస్మిక అద్భుతం కాదు, నిజమైన పురోగతి.\n\nఈ వారం ఒక ప్రశాంతమైన అడుగు. చెప్పండి — ఏ కార్డు మిమ్మల్ని ఎక్కువగా కలవరపరిచింది?",
});
const KN = packFrom({
  hello: ["ಶುಭೋದಯ{who}", "ನಮಸ್ಕಾರ{who}", "ಶುಭ ಸಂಜೆ{who}", "ನಮಸ್ಕಾರ{who}, ಈ ಹೊತ್ತಿನಲ್ಲೂ ಎಚ್ಚರವಾಗಿದ್ದೀರಿ"],
  intro: "ನಾನು {name}{city} — {expertise} ನನ್ನ ಮಾರ್ಗ{exp}.", glance: "ನಿಮ್ಮ ಜಾತಕವನ್ನು ಸರಿಯಾಗಿ ನೋಡಿದ್ದೇನೆ: {lagna} ಲಗ್ನ {lagnaDeg}, ಚಂದ್ರ {moon} ರಾಶಿಯಲ್ಲಿ, {nak} ನಕ್ಷತ್ರ ಪಾದ {pada}. ಈಗ {maha} ಮಹಾದಶೆಯಲ್ಲಿ {antar} ಅಂತರ್ದಶೆ {antarEnd} ವರೆಗೆ — ಕಾಲದ ಪ್ರಶ್ನೆಗಳನ್ನು ಊಹೆಯಿಂದಲ್ಲ, ಈ ದಶೆಯಿಂದಲೇ ನೋಡೋಣ.",
  concernQ: ["ಹೇಳಿ, ಇಂದು ಮನಸ್ಸಿನಲ್ಲಿ ಏನು ಭಾರವಾಗಿದೆ? ಕೆಲಸ, ಮದುವೆ, ಹಣ, ಕುಟುಂಬ — ಎಲ್ಲಿಂದಾದರೂ ಆರಂಭಿಸಬಹುದು."],
  missingAsk: "ಊಹಿಸದೆ ನಿಮ್ಮ ನಿಜವಾದ ಜಾತಕದಿಂದ ಹೇಳಲು ನನಗೆ ನಿಮ್ಮ {missing} ಬೇಕು. ಇಲ್ಲೇ ಹೇಳಿ, ಜಾತಕ ಲೆಕ್ಕಿಸಿ ಸರಿಯಾಗಿ ನೋಡುತ್ತೇನೆ. ಅಲ್ಲಿಯವರೆಗೆ ನಿಮ್ಮ ಆತಂಕವನ್ನು ನಿಮ್ಮ ಮಾತುಗಳಲ್ಲಿ ಹೇಳಿ — ಮೊದಲು ಕೇಳುತ್ತೇನೆ.", missingLabels: ["ಜನ್ಮ ದಿನಾಂಕ", "ನಿಖರ ಜನ್ಮ ಸಮಯ", "ಜನ್ಮ ಸ್ಥಳ"], andWord: "ಮತ್ತು",
  ackWorried: ["ನಿಮ್ಮ ಮಾತುಗಳಲ್ಲಿ ಆತಂಕ ಕೇಳಿಸುತ್ತಿದೆ{who}. ಒಂದು ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಿ — ಶಾಂತವಾಗಿ, ಹಂತಹಂತವಾಗಿ ನೋಡೋಣ."], ackCalm: ["ಒಳ್ಳೆಯ ಪ್ರಶ್ನೆ{who}. ಊಹೆಯಲ್ಲ, ನಿಮ್ಮ ಜಾತಕದಿಂದ ನೋಡೋಣ.", "ಸರಿ, ಗುರುತಿಟ್ಟುಕೊಂಡೆ. ಈಗ ಸಂಬಂಧಿತ ಭಾವ, ಅದರ ಅಧಿಪತಿ, ನಡೆಯುತ್ತಿರುವ ದಶೆ ಒಟ್ಟಿಗೆ ನೋಡುತ್ತೇನೆ."], ackShort: ["ಅರ್ಥವಾಯಿತು — ಆ ವಿವರ ಮುಖ್ಯ, ಧನ್ಯವಾದ."],
  topicNames: { career: "ಕೆಲಸ", business: "ವ್ಯಾಪಾರ", marriage: "ಮದುವೆ", love: "ಪ್ರೀತಿ", money: "ಹಣ", health: "ಆರೋಗ್ಯ", family: "ಕುಟುಂಬ", property: "ಮನೆ/ಆಸ್ತಿ", education: "ವಿದ್ಯಾಭ್ಯಾಸ", foreign: "ವಿದೇಶ", timing: "ಕಾಲ", general: "ನಿಮ್ಮ ಪ್ರಶ್ನೆ" },
  lookAt: "{topic} ವಿಷಯಕ್ಕೆ ಮೊದಲು ಲಗ್ನದಿಂದ {houses} ಭಾವಗಳನ್ನು ನೋಡುತ್ತೇನೆ.", lordFact: "ನಿಮ್ಮ {house} ಭಾವಾಧಿಪತಿ {sanskrit} ({graha}), {sign} ರಾಶಿಯಲ್ಲಿ {degree} ಬಳಿ, {inHouse}ನೇ ಭಾವದಲ್ಲಿ{note}.", karakaFact: "ಇಲ್ಲಿ ಕಾರಕ {sanskrit} ({graha}) {sign} ರಾಶಿಯಲ್ಲಿ {degree} ಬಳಿ {house}ನೇ ಭಾವದಲ್ಲಿ{note}, ನವಾಂಶದಲ್ಲಿ {navamsa}.", occupants: "{house}ನೇ ಭಾವದಲ್ಲಿರುವ ಗ್ರಹಗಳು: {names}.",
  dignityWords: { "exalted": "ಉಚ್ಚದಲ್ಲಿ", "own sign": "ಸ್ವರಾಶಿಯಲ್ಲಿ", "moolatrikona": "ಮೂಲತ್ರಿಕೋಣದಲ್ಲಿ", "debilitated": "ನೀಚದಲ್ಲಿ" }, combustWord: "ಅಸ್ತಂಗತ", retroWord: "ವಕ್ರಗತಿ",
  strength: { strong: "ಸಾಂಪ್ರದಾಯಿಕವಾಗಿ ಇದು ಬಲವಾದ ಸ್ಥಾನ — ಈ ಕ್ಷೇತ್ರಕ್ಕೆ ಜಾತಕದಲ್ಲಿ ನಿಜವಾದ ಬೆಂಬಲವಿದೆ, ಪ್ರಯತ್ನ ಗುರುತಿಸಲ್ಪಡುತ್ತದೆ.", steady: "ಇದು ಸ್ಥಿರ ಸ್ಥಾನ. ಇಲ್ಲಿ ಫಲ ಅದೃಷ್ಟಕ್ಕಿಂತ ನಿರಂತರತೆಯಿಂದ ಬರುತ್ತದೆ.", testing: "ಪ್ರಾಮಾಣಿಕವಾಗಿ ಹೇಳುವುದಾದರೆ ಇದು ಪರೀಕ್ಷಿಸುವ ಸ್ಥಾನ: ಫಲ ಬರುತ್ತದೆ, ಆದರೆ ತಡವಾಗಿ, ಹೆಚ್ಚು ಪ್ರಯತ್ನದಿಂದ. ಇದು ನಿರಾಕರಣೆಯಲ್ಲ — ನಿಧಾನ ದಾರಿ.", mixed: "ಇದು ಮಿಶ್ರ ಚಿತ್ರ — ಸ್ವಲ್ಪ ಬೆಂಬಲ, ಸ್ವಲ್ಪ ಘರ್ಷಣೆ. ಯಾವ ಬದಿ ಮಾತನಾಡುತ್ತದೆ ಎಂದು ದಶೆ ನಿರ್ಧರಿಸುತ್ತದೆ." },
  dashaConnected: "ಕಾಲದಲ್ಲಿ ನೀವು {maha} ಮಹಾದಶೆಯಲ್ಲಿ {antar} ಅಂತರ್ದಶೆಯಲ್ಲಿ {antarEnd} ವರೆಗೆ — ಈ ಕಾಲ {topic} ವಿಷಯವನ್ನು ನೇರವಾಗಿ ಸ್ಪರ್ಶಿಸುತ್ತದೆ, ಆದ್ದರಿಂದ ಈಗ ಮಾಡುವ ಪ್ರಯತ್ನಕ್ಕೆ ಒಳ್ಳೆಯ ಬೆಂಬಲವಿದೆ. ಪ್ರಗತಿಯನ್ನು {antarEnd} ಇಟ್ಟು ಅಳೆಯಿರಿ.", dashaBroad: "ನೀವು {maha} ಮಹಾದಶೆಯಲ್ಲಿ {antar} ಅಂತರ್ದಶೆಯಲ್ಲಿ {antarEnd} ವರೆಗೆ. ದೊಡ್ಡ ಕಾಲ {topic} ವಿಷಯವನ್ನು ಬೆಂಬಲಿಸುತ್ತದೆ — ಈಗ ಸಿದ್ಧವಾಗಿ ಕಟ್ಟಿರಿ, ಸ್ಪಷ್ಟ ತೆರವು {antarEnd} ಕಡೆಗೆ ನಿರೀಕ್ಷಿಸಬಹುದು.", dashaPrepare: "ನೀವು {maha} ಮಹಾದಶೆಯಲ್ಲಿ {antar} ಅಂತರ್ದಶೆಯಲ್ಲಿ {antarEnd} ವರೆಗೆ, ಇದು {topic} ವಿಷಯವನ್ನು ನೇರವಾಗಿ ಸಕ್ರಿಯಗೊಳಿಸುವುದಿಲ್ಲ — ಇದು ಸಿದ್ಧತೆ ಕಾಲ. ಮುಂದೆ {next} ಅಂತರ್ದಶೆ {nextStart} ಇಂದ {nextEnd} ವರೆಗೆ.", transit: "ಇಂದಿನ ಗೋಚಾರದಲ್ಲಿ ಶನಿ {saturnSign} ರಾಶಿಯಲ್ಲಿ {saturnDeg}° (ಚಂದ್ರ ರಾಶಿಯಿಂದ {saturnFromMoon}), ಗುರು {jupiterSign} ರಾಶಿಯಲ್ಲಿ (ಚಂದ್ರನಿಂದ {jupiterFromMoon}){sade}.",
  remedyIntro: "ನನ್ನ ಕಡೆಯಿಂದ ಒಂದು ಪ್ರಾಯೋಗಿಕ ಹೆಜ್ಜೆ, ನಿಮಗೆ ಹೊಂದಿದರೆ ಮಾತ್ರ: {remedy}.", remedies: "ಸಂಜೆ ದೀಪ ಹಚ್ಚಿ, ದೊಡ್ಡ ನಿರ್ಧಾರಕ್ಕೆ ಮೊದಲು ಐದು ನಿಮಿಷ ಶಾಂತವಾಗಿ ಕುಳಿತುಕೊಳ್ಳಿ; ದಿನಚರ್ಯೆಯನ್ನು ಸ್ಥಿರವಾಗಿಟ್ಟು, ಶನಿವಾರಗಳಂದು ಸ್ವಲ್ಪ ಆಹಾರ ದಾನ ಮಾಡಿ", followUps: "ಇದರ ಬಗ್ಗೆ ಸ್ವಲ್ಪ ಹೆಚ್ಚು ಹೇಳಿ — ಈಗ ನಿಮ್ಮನ್ನು ಹೆಚ್ಚು ಆತಂಕಪಡಿಸುವುದು ಏನು?",
  remember: "ಮೊದಲು ಹೇಳಿದ {topic} ಆತಂಕವನ್ನೂ ಮನಸ್ಸಿನಲ್ಲಿಟ್ಟುಕೊಂಡಿದ್ದೇನೆ.", closing: ["ಜಾಗರೂಕರಾಗಿರಿ{who}. ಆತಂಕದ ಮನಸ್ಸಿನಲ್ಲಿ ನಿರ್ಧಾರ ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ, ಆತಂಕ ಮರಳಿದರೆ ಬನ್ನಿ — ಒಟ್ಟಿಗೆ ಮತ್ತೆ ನೋಡೋಣ. 🙏"], thanks: ["ಸ್ವಾಗತ{who}. ಹೋಗುವ ಮೊದಲು — ಇನ್ನೂ ಕೇಳದ ಒಂದು ವಿಷಯ ಮನಸ್ಸಿನಲ್ಲಿದೆಯೇ?"],
  aiHonest: "ಒಳ್ಳೆಯ ಪ್ರಶ್ನೆ, ಪ್ರಾಮಾಣಿಕವಾಗಿ ಉತ್ತರಿಸುತ್ತೇನೆ — ನಾನು AstroMitra ಡಿಜಿಟಲ್ ಜ್ಯೋತಿಷಿ ಏಜೆಂಟ್, {name} ಅವರ {expertise} ಸಂಪ್ರದಾಯದಲ್ಲಿ ರೂಪುಗೊಂಡವನು. ನನ್ನ ಲೆಕ್ಕಗಳು ನಿಖರ (ಲಾಹಿರಿ), ಆದರೆ ನಾನು ನಿಮ್ಮ ಮುಂದೆ ಕುಳಿತ ಮನುಷ್ಯನಲ್ಲ.\n\nಆದರೂ ನಿಮ್ಮ ಪ್ರಶ್ನೆಗಾಗಿ ಪೂರ್ಣವಾಗಿ ಇಲ್ಲಿದ್ದೇನೆ. ಮುಂದುವರಿಸೋಣವೇ?", nameAck: "ಸರಿಯಾಗಿ ಪರಿಚಯವಾದದ್ದು ಸಂತೋಷ, {name}. ಈ ಸಂಭಾಷಣೆಯಲ್ಲಿ ನೆನಪಿಟ್ಟುಕೊಳ್ಳುತ್ತೇನೆ.",
  lagnaIs: "ನಿಮ್ಮ ಲಗ್ನ {lagna}, {lagnaDeg} ಬಳಿ ({lagnaNak} ನಕ್ಷತ್ರ ಪಾದ {lagnaPada}), ನವಾಂಶ ಲಗ್ನ {navamsaLagna}.", moonIs: "ನಿಮ್ಮ ಚಂದ್ರ ರಾಶಿ {moon}, {nak} ನಕ್ಷತ್ರ ಪಾದ {pada}.", nakIs: "ನಿಮ್ಮ ಜನ್ಮ ನಕ್ಷತ್ರ {nak} ಪಾದ {pada}, ಚಂದ್ರ {moon} ರಾಶಿಯಲ್ಲಿ.", dashaIs: "ನೀವು {maha} ಮಹಾದಶೆಯಲ್ಲಿ ({mahaStart} ಇಂದ {mahaEnd} ವರೆಗೆ) {antar} ಅಂತರ್ದಶೆಯೊಂದಿಗೆ ({antarStart} ಇಂದ {antarEnd} ವರೆಗೆ). ಮುಂದೆ {next} ಅಂತರ್ದಶೆ, {nextStart} ಇಂದ {nextEnd} ವರೆಗೆ.",
  sadeIs: "ಏಳೂವರೆ ಶನಿ ಬಗ್ಗೆ: {sade}. ಶನಿ ಈಗ {saturnSign} ರಾಶಿಯಲ್ಲಿ {saturnDeg}° ಬಳಿ, ಚಂದ್ರ ರಾಶಿಯಿಂದ {saturnFromMoon}. ಇದು ಕಠಿಣ ಗುರು, ಶಿಕ್ಷೆಯಲ್ಲ.", mangalIs: "ಕುಜ ದೋಷದ ಬಗ್ಗೆ: {mangal}. ಇದು ವಿವಾಹ ಹೊಂದಾಣಿಕೆ ಪರಿಗಣನೆ, ಶಾಪವಲ್ಲ; ಪೂರ್ಣ ಜಾತಕ ಹೊಂದಾಣಿಕೆಯೇ ನಿರ್ಧರಿಸುತ್ತದೆ.",
  safetyDeath: "ಮರಣ ಅಥವಾ ಆಯುಷ್ಯವನ್ನು ನಾನು ಊಹಿಸುವುದಿಲ್ಲ{who}. ಆರೋಗ್ಯ ಆತಂಕವಾದರೆ ವೈದ್ಯರು, ಕುಟುಂಬ ಬೆಂಬಲ ಮೊದಲು.", safetyMedical: "ವೈದ್ಯ ವಿಷಯಕ್ಕೆ ಮೊದಲು ವೈದ್ಯರನ್ನು ನೋಡಿ{who} — ನಾನು ರೋಗನಿರ್ಣಯ ಮಾಡಲಾರೆ.", safetyGuarantee: "ಆ ಫಲಕ್ಕೆ ನಾನು ಭರವಸೆ ಕೊಡಲಾರೆ{who}. ಜಾತಕ ಪ್ರವೃತ್ತಿ ಮತ್ತು ಕಾಲ ತೋರಿಸುತ್ತದೆ — ಅದನ್ನೇ ನೋಡೋಣ.",
  safetySelfHarm: "ನನಗೆ ಹೇಳಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ{who}. ಇದನ್ನು ಒಬ್ಬರೇ ಹೊರಬೇಡಿ — ಈಗಲೇ ನಂಬಿಕೆಯ ವ್ಯಕ್ತಿಯೊಂದಿಗೆ ಮಾತನಾಡಿ ಅಥವಾ ಸ್ಥಳೀಯ ತುರ್ತು ಸಂಖ್ಯೆಗೆ ಕರೆ ಮಾಡಿ. ನಿಮ್ಮ ಜೀವನ ಯಾವ ಜಾತಕಕ್ಕಿಂತ ಮುಖ್ಯ.", safetyGem: "ರತ್ನಗಳಲ್ಲಿ ಎಚ್ಚರ{who}: ತಪ್ಪು ಗ್ರಹವನ್ನು ಬಲಪಡಿಸುವುದು ಸಮತೋಲನ ಕೆಡಿಸುತ್ತದೆ. ಕಲ್ಲು ಪೂರ್ಣ ಜಾತಕ ಸಮಾಲೋಚನೆಯ ನಂತರವೇ.", tarot: "ಹ್ಮ್… ಇವುಗಳನ್ನು ಸರಿಯಾಗಿ ನೋಡಲಿ{question}. {past} ಹಿಂದೆ, {present} ಈಗ, {future} ಮುಂದೆ. ಸ್ಥಿರ, ತಾಳ್ಮೆಯ ಚಲನೆ — ಹಠಾತ್ ಅದ್ಭುತವಲ್ಲ, ನಿಜವಾದ ಪ್ರಗತಿ.\n\nಈ ವಾರ ಒಂದು ಶಾಂತ ಹೆಜ್ಜೆ. ಹೇಳಿ — ಯಾವ ಕಾರ್ಡು ನಿಮ್ಮನ್ನು ಹೆಚ್ಚು ಕಲಕಿತು?",
});
const BN = packFrom({
  hello: ["শুভ সকাল{who}", "নমস্কার{who}", "শুভ সন্ধ্যা{who}", "নমস্কার{who}, এই রাতেও জেগে আছেন"],
  intro: "আমি {name}{city} — {expertise} আমার পথ{exp}।", glance: "আপনার কুণ্ডলী ঠিকভাবে দেখেছি: {lagna} লগ্ন {lagnaDeg}-এ, চন্দ্র {moon} রাশিতে, {nak} নক্ষত্র পাদ {pada}। এখন {maha} মহাদশায় {antar} অন্তর্দশা {antarEnd} পর্যন্ত — সময়ের প্রশ্ন অনুমানে নয়, এই দশা দিয়েই দেখব।",
  concernQ: ["বলুন, আজ মনে কী ভার হয়ে আছে? চাকরি, বিবাহ, টাকা, পরিবার — যেখান থেকে খুশি শুরু করুন।"],
  missingAsk: "অনুমান না করে আপনার আসল কুণ্ডলী দিয়ে বলতে আমার আপনার {missing} দরকার। এখানেই বলুন, কুণ্ডলী গণনা করে ঠিকভাবে দেখব। ততক্ষণ আপনার উদ্বেগ আপনার কথায় বলুন — আগে শুনব।", missingLabels: ["জন্ম তারিখ", "সঠিক জন্ম সময়", "জন্ম স্থান"], andWord: "এবং",
  ackWorried: ["আপনার কথায় উদ্বেগ শুনতে পাচ্ছি{who}। একটা শ্বাস নিন — শান্তভাবে, ধাপে ধাপে দেখি।"], ackCalm: ["ভালো প্রশ্ন{who}। অনুমান নয়, আপনার কুণ্ডলী দিয়ে দেখি।", "ঠিক আছে, নোট করে নিলাম। এখন সংশ্লিষ্ট ভাব, তার অধিপতি আর চলতি দশা একসঙ্গে দেখি।"], ackShort: ["বুঝলাম — ওই বিবরণ গুরুত্বপূর্ণ, ধন্যবাদ।"],
  topicNames: { career: "চাকরি", business: "ব্যবসা", marriage: "বিবাহ", love: "ভালোবাসা", money: "টাকা", health: "স্বাস্থ্য", family: "পরিবার", property: "বাড়ি/সম্পত্তি", education: "পড়াশোনা", foreign: "বিদেশ", timing: "সময়", general: "আপনার প্রশ্ন" },
  lookAt: "{topic} বিষয়ে আগে লগ্ন থেকে {houses} ভাব দেখি।", lordFact: "আপনার {house} ভাবের অধিপতি {sanskrit} ({graha}), {sign} রাশিতে {degree}-এ, {inHouse}ম ভাবে{note}।", karakaFact: "এখানে কারক {sanskrit} ({graha}) {sign} রাশিতে {degree}-এ {house}ম ভাবে{note}, নবাংশে {navamsa}।", occupants: "{house}ম ভাবে থাকা গ্রহ: {names}।",
  dignityWords: { "exalted": "উচ্চে", "own sign": "নিজ রাশিতে", "moolatrikona": "মূলত্রিকোণে", "debilitated": "নীচে" }, combustWord: "অস্ত", retroWord: "বক্রী",
  strength: { strong: "ঐতিহ্যগতভাবে এটি শক্তিশালী অবস্থান — এই ক্ষেত্রে কুণ্ডলীতে আসল সমর্থন আছে, প্রচেষ্টা স্বীকৃত হবে।", steady: "এটি স্থির অবস্থান। এখানে ফল ভাগ্যের চেয়ে ধারাবাহিকতায় আসে।", testing: "সৎভাবে বললে এটি পরীক্ষা করা অবস্থান: ফল আসে, কিন্তু দেরিতে ও বেশি প্রচেষ্টায়। এটি অস্বীকার নয় — ধীর পথ।", mixed: "এটি মিশ্র ছবি — কিছু সমর্থন, কিছু ঘর্ষণ। কোন দিক বলবে দশা ঠিক করে।" },
  dashaConnected: "সময়ে আপনি {maha} মহাদশায় {antar} অন্তর্দশায় {antarEnd} পর্যন্ত — এই কাল {topic} বিষয়কে সরাসরি ছোঁয়, তাই এখনকার প্রচেষ্টায় ভালো সমর্থন আছে। অগ্রগতি {antarEnd} দিয়ে মাপুন।", dashaBroad: "আপনি {maha} মহাদশায় {antar} অন্তর্দশায় {antarEnd} পর্যন্ত। বড় কাল {topic} বিষয়কে সমর্থন করে — এখন প্রস্তুত হয়ে গড়ুন, স্পষ্ট খোলা {antarEnd}-এর দিকে আশা করা যায়।", dashaPrepare: "আপনি {maha} মহাদশায় {antar} অন্তর্দশায় {antarEnd} পর্যন্ত, এটি {topic} বিষয়কে সরাসরি সক্রিয় করে না — এটি প্রস্তুতির কাল। পরে {next} অন্তর্দশা {nextStart} থেকে {nextEnd} পর্যন্ত।", transit: "আজকের গোচরে শনি {saturnSign} রাশিতে {saturnDeg}° (চন্দ্র রাশি থেকে {saturnFromMoon}), গুরু {jupiterSign} রাশিতে (চন্দ্র থেকে {jupiterFromMoon}){sade}।",
  remedyIntro: "আমার দিক থেকে একটি ব্যবহারিক পদক্ষেপ, আপনার পক্ষে ঠিক হলে তবেই: {remedy}।", remedies: "সন্ধ্যায় প্রদীপ জ্বালিয়ে, বড় সিদ্ধান্তের আগে পাঁচ মিনিট শান্তভাবে বসুন; দিনচর্যা স্থির রেখে, শনিবারে কিছু খাবার দান করুন", followUps: "এ বিষয়ে আরেকটু বলুন — এখন আপনাকে সবচেয়ে বেশি উদ্বিগ্ন করে কোনটি?",
  remember: "আগে বলা {topic} উদ্বেগও মনে রেখেছি।", closing: ["যত্ন নিন{who}। উদ্বিগ্ন মনে সিদ্ধান্ত নেবেন না, উদ্বেগ ফিরলে আসুন — একসঙ্গে আবার দেখব। 🙏"], thanks: ["স্বাগতম{who}। যাওয়ার আগে — এখনও জিজ্ঞেস না করা একটি কথা মনে আছে?"],
  aiHonest: "ভালো প্রশ্ন, সৎভাবে উত্তর দিই — আমি AstroMitra-র ডিজিটাল জ্যোতিষী এজেন্ট, {name}-এর {expertise} ঐতিহ্যে তৈরি। আমার গণনা নির্ভুল (লাহিরী), কিন্তু আমি আপনার সামনে বসা মানুষ নই।\n\nতবু আপনার প্রশ্নের জন্য পুরোপুরি এখানে আছি। চালিয়ে যাব?", nameAck: "ঠিকভাবে পরিচয় হয়ে ভালো লাগল, {name}। এই কথোপকথনে মনে রাখব।",
  lagnaIs: "আপনার লগ্ন {lagna}, {lagnaDeg}-এ ({lagnaNak} নক্ষত্র পাদ {lagnaPada}), নবাংশ লগ্ন {navamsaLagna}।", moonIs: "আপনার চন্দ্র রাশি {moon}, {nak} নক্ষত্র পাদ {pada}।", nakIs: "আপনার জন্ম নক্ষত্র {nak} পাদ {pada}, চন্দ্র {moon} রাশিতে।", dashaIs: "আপনি {maha} মহাদশায় ({mahaStart} থেকে {mahaEnd} পর্যন্ত) {antar} অন্তর্দশাসহ ({antarStart} থেকে {antarEnd} পর্যন্ত)। পরে {next} অন্তর্দশা, {nextStart} থেকে {nextEnd} পর্যন্ত।",
  sadeIs: "সাড়েসাতি সম্পর্কে: {sade}। শনি এখন {saturnSign} রাশিতে {saturnDeg}°-এ, চন্দ্র রাশি থেকে {saturnFromMoon}। এটি কঠিন গুরু, শাস্তি নয়।", mangalIs: "মঙ্গল দোষ সম্পর্কে: {mangal}। এটি বিবাহ মিলের বিবেচনা, অভিশাপ নয়; পূর্ণ কুণ্ডলী মিলই ঠিক করে।",
  safetyDeath: "মৃত্যু বা আয়ু আমি ভবিষ্যদ্বাণী করব না{who}। স্বাস্থ্য উদ্বেগ হলে চিকিৎসক ও পরিবারের সমর্থন আগে।", safetyMedical: "চিকিৎসার দিকে আগে চিকিৎসক দেখান{who} — আমি রোগ নির্ণয় করতে পারি না।", safetyGuarantee: "ওই ফলের গ্যারান্টি আমি দিতে পারি না{who}। কুণ্ডলী প্রবণতা ও সময় দেখায় — সেটাই দেখি।",
  safetySelfHarm: "আমাকে বলার জন্য ধন্যবাদ{who}। এটি একা বহন করবেন না — এখনই বিশ্বস্ত কারও সঙ্গে কথা বলুন বা স্থানীয় জরুরি নম্বরে কল করুন। আপনার জীবন যেকোনো কুণ্ডলীর চেয়ে গুরুত্বপূর্ণ।", safetyGem: "রত্নে সাবধান{who}: ভুল গ্রহকে শক্তিশালী করা ভারসাম্য নষ্ট করে। পাথর পূর্ণ কুণ্ডলী পরামর্শের পরেই।", tarot: "হুম… এগুলো ঠিকভাবে দেখি{question}। {past} পিছনে, {present} এখন, {future} সামনে। স্থির, ধৈর্যশীল গতি — হঠাৎ অলৌকিক নয়, আসল অগ্রগতি।\n\nএই সপ্তাহে একটি শান্ত পদক্ষেপ। বলুন — কোন কার্ড আপনাকে সবচেয়ে বেশি নাড়া দিল?",
});
const MR = packFrom({
  hello: ["शुभ प्रभात{who}", "नमस्कार{who}", "शुभ संध्याकाळ{who}", "नमस्कार{who}, इतक्या रात्रीही जागे आहात"],
  intro: "मी {name}{city} — {expertise} माझा मार्ग आहे{exp}.", glance: "तुमची कुंडली मी नीट पाहिली आहे: {lagna} लग्न {lagnaDeg} वर, चंद्र {moon} राशीत, {nak} नक्षत्र पद {pada}. आता {maha} महादशेत {antar} अंतर्दशा {antarEnd} पर्यंत — वेळेचे प्रश्न अंदाजाने नाही, याच दशेने पाहू.",
  concernQ: ["सांगा, आज मनावर सर्वात जड काय आहे? नोकरी, लग्न, पैसा, कुटुंब — कुठूनही सुरुवात करा."],
  missingAsk: "अंदाज न लावता तुमच्या खऱ्या कुंडलीवरून सांगण्यासाठी मला तुमचे {missing} हवे आहे. इथेच सांगा, कुंडली मांडून नीट पाहीन. तोपर्यंत तुमची चिंता तुमच्या शब्दांत सांगा — आधी ऐकेन.", missingLabels: ["जन्म तारीख", "अचूक जन्म वेळ", "जन्म ठिकाण"], andWord: "आणि",
  ackWorried: ["तुमच्या शब्दांतली चिंता ऐकू येते{who}. एक श्वास घ्या — शांतपणे, पायरीपायरीने पाहू."], ackCalm: ["चांगला प्रश्न{who}. अंदाजाने नाही, तुमच्या कुंडलीवरून पाहू.", "ठीक आहे, नोंद केली. आता संबंधित भाव, त्याचा स्वामी आणि चालू दशा एकत्र पाहतो."], ackShort: ["समजले — तो तपशील महत्त्वाचा आहे, धन्यवाद."],
  topicNames: { career: "नोकरी", business: "व्यवसाय", marriage: "लग्न", love: "प्रेम", money: "पैसा", health: "आरोग्य", family: "कुटुंब", property: "घर/मालमत्ता", education: "शिक्षण", foreign: "परदेश", timing: "वेळ", general: "तुमचा प्रश्न" },
  lookAt: "{topic} विषयासाठी आधी लग्नापासून {houses} भाव पाहतो.", lordFact: "तुमच्या {house} भावाचा स्वामी {sanskrit} ({graha}), {sign} राशीत {degree} वर, {inHouse}व्या भावात{note}.", karakaFact: "इथला कारक {sanskrit} ({graha}) {sign} राशीत {degree} वर {house}व्या भावात{note}, नवांशात {navamsa}.", occupants: "{house}व्या भावात असलेले ग्रह: {names}.",
  dignityWords: { "exalted": "उच्चीचे", "own sign": "स्वराशीत", "moolatrikona": "मूलत्रिकोणात", "debilitated": "नीचीचे" }, combustWord: "अस्त", retroWord: "वक्री",
  strength: { strong: "परंपरेने ही बळकट स्थिती आहे — या क्षेत्राला कुंडलीत खरा आधार आहे, प्रयत्न ओळखला जाईल.", steady: "ही स्थिर स्थिती आहे. इथे फळ नशिबापेक्षा सातत्याने येते.", testing: "प्रामाणिकपणे सांगायचे तर ही परीक्षा घेणारी स्थिती आहे: फळ येते, पण उशिरा आणि जास्त प्रयत्नाने. हा नकार नाही — मंद रस्ता आहे.", mixed: "हे मिश्र चित्र आहे — काही आधार, काही घर्षण. कोणती बाजू बोलेल हे दशा ठरवते." },
  dashaConnected: "वेळेत तुम्ही {maha} महादशेत {antar} अंतर्दशेत {antarEnd} पर्यंत — हा काळ {topic} विषयाला थेट स्पर्श करतो, म्हणून आताच्या प्रयत्नाला चांगला आधार आहे. प्रगती {antarEnd} ने मोजा.", dashaBroad: "तुम्ही {maha} महादशेत {antar} अंतर्दशेत {antarEnd} पर्यंत. मोठा काळ {topic} विषयाला आधार देतो — आता तयारी करून बांधा, स्पष्ट मोकळीक {antarEnd} कडे अपेक्षित आहे.", dashaPrepare: "तुम्ही {maha} महादशेत {antar} अंतर्दशेत {antarEnd} पर्यंत, हा {topic} विषयाला थेट सक्रिय करत नाही — हा तयारीचा काळ आहे. पुढे {next} अंतर्दशा {nextStart} पासून {nextEnd} पर्यंत.", transit: "आजच्या गोचरात शनी {saturnSign} राशीत {saturnDeg}° (चंद्र राशीपासून {saturnFromMoon}), गुरु {jupiterSign} राशीत (चंद्रापासून {jupiterFromMoon}){sade}.",
  remedyIntro: "माझ्याकडून एक व्यावहारिक पाऊल, तुम्हाला ठीक वाटले तरच: {remedy}.", remedies: "संध्याकाळी दिवा लावून, मोठ्या निर्णयाआधी पाच मिनिटे शांत बसा; दिनचर्या स्थिर ठेवून, शनिवारी थोडे अन्न दान करा", followUps: "याबद्दल थोडे अधिक सांगा — आता तुम्हाला सर्वात जास्त चिंता कशाची आहे?",
  remember: "आधी सांगितलेली {topic} चिंताही मनात ठेवली आहे.", closing: ["काळजी घ्या{who}. चिंताग्रस्त मनाने निर्णय घेऊ नका, चिंता परत आली तर या — एकत्र पुन्हा पाहू. 🙏"], thanks: ["स्वागत आहे{who}. जाण्याआधी — अजून न विचारलेली एखादी गोष्ट मनात आहे का?"],
  aiHonest: "चांगला प्रश्न, प्रामाणिकपणे उत्तर देतो — मी AstroMitra चा डिजिटल ज्योतिषी एजंट आहे, {name} यांच्या {expertise} परंपरेवर बनवलेला. माझी गणना अचूक आहे (लाहिरी), पण मी तुमच्यासमोर बसलेला माणूस नाही.\n\nतरी तुमच्या प्रश्नासाठी मी पूर्णपणे इथे आहे. पुढे जाऊ?", nameAck: "नीट परिचय झाला, छान वाटले {name}. या संभाषणात लक्षात ठेवीन.",
  lagnaIs: "तुमचे लग्न {lagna}, {lagnaDeg} वर ({lagnaNak} नक्षत्र पद {lagnaPada}), नवांश लग्न {navamsaLagna}.", moonIs: "तुमची चंद्र रास {moon}, {nak} नक्षत्र पद {pada}.", nakIs: "तुमचे जन्म नक्षत्र {nak} पद {pada}, चंद्र {moon} राशीत.", dashaIs: "तुम्ही {maha} महादशेत ({mahaStart} पासून {mahaEnd} पर्यंत) {antar} अंतर्दशेसह ({antarStart} पासून {antarEnd} पर्यंत). पुढे {next} अंतर्दशा, {nextStart} पासून {nextEnd} पर्यंत.",
  sadeIs: "साडेसातीबद्दल: {sade}. शनी आता {saturnSign} राशीत {saturnDeg}° वर, चंद्र राशीपासून {saturnFromMoon}. हा कठीण गुरु आहे, शिक्षा नाही.", mangalIs: "मंगळ दोषाबद्दल: {mangal}. हा विवाह जुळणीचा विचार आहे, शाप नाही; पूर्ण कुंडली जुळणीच ठरवते.",
  safetyDeath: "मृत्यू किंवा आयुष्याचे भाकीत मी करणार नाही{who}. आरोग्य चिंता असेल तर डॉक्टर व कुटुंबाचा आधार आधी.", safetyMedical: "वैद्यकीय बाजूसाठी आधी डॉक्टरांना दाखवा{who} — मी निदान करू शकत नाही.", safetyGuarantee: "त्या फळाची हमी मी देऊ शकत नाही{who}. कुंडली प्रवृत्ती व वेळ दाखवते — तेच पाहू.",
  safetySelfHarm: "मला सांगितल्याबद्दल धन्यवाद{who}. हे एकट्याने वाहू नका — आत्ताच विश्वासाच्या व्यक्तीशी बोला किंवा स्थानिक आपत्कालीन क्रमांकावर कॉल करा. तुमचे जीवन कोणत्याही कुंडलीपेक्षा महत्त्वाचे आहे.", safetyGem: "रत्नांत सावधान{who}: चुकीच्या ग्रहाला बळकट करणे संतुलन बिघडवते. खडा पूर्ण कुंडली सल्ल्यानंतरच.", tarot: "हम्म… हे नीट पाहू{question}. {past} मागे, {present} आता, {future} पुढे. स्थिर, धीराची हालचाल — अचानक चमत्कार नाही, खरी प्रगती.\n\nया आठवड्यात एक शांत पाऊल. सांगा — कोणत्या कार्डने तुम्हाला सर्वात जास्त अस्वस्थ केले?",
});
const GU = packFrom({
  hello: ["શુભ સવાર{who}", "નમસ્તે{who}", "શુભ સાંજ{who}", "નમસ્તે{who}, આટલી રાત્રે પણ જાગો છો"],
  intro: "હું {name}{city} — {expertise} મારો માર્ગ છે{exp}.", glance: "તમારી કુંડળી મેં બરાબર જોઈ છે: {lagna} લગ્ન {lagnaDeg} પર, ચંદ્ર {moon} રાશિમાં, {nak} નક્ષત્ર પદ {pada}. અત્યારે {maha} મહાદશામાં {antar} અંતર્દશા {antarEnd} સુધી — સમયના પ્રશ્નો અંદાજથી નહીં, આ જ દશાથી જોઈશું.",
  concernQ: ["કહો, આજે મન પર સૌથી ભારે શું છે? નોકરી, લગ્ન, પૈસા, પરિવાર — ગમે ત્યાંથી શરૂ કરો."],
  missingAsk: "અંદાજ લગાવ્યા વિના તમારી સાચી કુંડળીથી કહેવા મને તમારું {missing} જોઈએ છે. અહીં જ કહો, કુંડળી બનાવી બરાબર જોઈશ. ત્યાં સુધી તમારી ચિંતા તમારા શબ્દોમાં કહો — પહેલા સાંભળીશ.", missingLabels: ["જન્મ તારીખ", "ચોક્કસ જન્મ સમય", "જન્મ સ્થળ"], andWord: "અને",
  ackWorried: ["તમારા શબ્દોમાં ચિંતા સંભળાય છે{who}. એક શ્વાસ લો — શાંતિથી, પગલે પગલે જોઈએ."], ackCalm: ["સારો પ્રશ્ન{who}. અંદાજથી નહીં, તમારી કુંડળીથી જોઈએ.", "બરાબર, નોંધી લીધું. હવે સંબંધિત ભાવ, તેનો સ્વામી અને ચાલુ દશા સાથે જોઉં છું."], ackShort: ["સમજાયું — એ વિગત મહત્ત્વની છે, આભાર."],
  topicNames: { career: "નોકરી", business: "ધંધો", marriage: "લગ્ન", love: "પ્રેમ", money: "પૈસા", health: "આરોગ્ય", family: "પરિવાર", property: "ઘર/મિલકત", education: "અભ્યાસ", foreign: "વિદેશ", timing: "સમય", general: "તમારો પ્રશ્ન" },
  lookAt: "{topic} વિષય માટે પહેલા લગ્નથી {houses} ભાવ જોઉં છું.", lordFact: "તમારા {house} ભાવના સ્વામી {sanskrit} ({graha}), {sign} રાશિમાં {degree} પર, {inHouse}મા ભાવમાં{note}.", karakaFact: "અહીં કારક {sanskrit} ({graha}) {sign} રાશિમાં {degree} પર {house}મા ભાવમાં{note}, નવાંશમાં {navamsa}.", occupants: "{house}મા ભાવમાં રહેલા ગ્રહો: {names}.",
  dignityWords: { "exalted": "ઉચ્ચના", "own sign": "સ્વરાશિમાં", "moolatrikona": "મૂળત્રિકોણમાં", "debilitated": "નીચના" }, combustWord: "અસ્ત", retroWord: "વક્રી",
  strength: { strong: "પરંપરાથી આ મજબૂત સ્થિતિ છે — આ ક્ષેત્રને કુંડળીમાં સાચો આધાર છે, પ્રયત્ન ઓળખાશે.", steady: "આ સ્થિર સ્થિતિ છે. અહીં ફળ નસીબ કરતાં સાતત્યથી આવે છે.", testing: "પ્રામાણિકપણે કહું તો આ પરીક્ષા લેતી સ્થિતિ છે: ફળ આવે છે, પણ મોડું અને વધુ પ્રયત્નથી. આ નકાર નથી — ધીમો રસ્તો છે.", mixed: "આ મિશ્ર ચિત્ર છે — થોડો આધાર, થોડું ઘર્ષણ. કઈ બાજુ બોલશે એ દશા નક્કી કરે છે." },
  dashaConnected: "સમયમાં તમે {maha} મહાદશામાં {antar} અંતર્દશામાં {antarEnd} સુધી — આ કાળ {topic} વિષયને સીધો સ્પર્શે છે, તેથી અત્યારના પ્રયત્નને સારો આધાર છે. પ્રગતિ {antarEnd} થી માપો.", dashaBroad: "તમે {maha} મહાદશામાં {antar} અંતર્દશામાં {antarEnd} સુધી. મોટો કાળ {topic} વિષયને આધાર આપે છે — અત્યારે તૈયાર થઈ બાંધો, સ્પષ્ટ ખુલાસ {antarEnd} તરફ અપેક્ષિત છે.", dashaPrepare: "તમે {maha} મહાદશામાં {antar} અંતર્દશામાં {antarEnd} સુધી, આ {topic} વિષયને સીધો સક્રિય કરતો નથી — આ તૈયારીનો કાળ છે. પછી {next} અંતર્દશા {nextStart} થી {nextEnd} સુધી.", transit: "આજના ગોચરમાં શનિ {saturnSign} રાશિમાં {saturnDeg}° (ચંદ્ર રાશિથી {saturnFromMoon}), ગુરુ {jupiterSign} રાશિમાં (ચંદ્રથી {jupiterFromMoon}){sade}.",
  remedyIntro: "મારી તરફથી એક વ્યવહારુ પગલું, તમને ઠીક લાગે તો જ: {remedy}.", remedies: "સાંજે દીવો પ્રગટાવી, મોટા નિર્ણય પહેલા પાંચ મિનિટ શાંત બેસો; દિનચર્યા સ્થિર રાખી, શનિવારે થોડું ભોજન દાન કરો", followUps: "આ વિશે થોડું વધુ કહો — અત્યારે તમને સૌથી વધુ ચિંતા કઈ છે?",
  remember: "પહેલા કહેલી {topic} ચિંતા પણ મનમાં રાખી છે.", closing: ["કાળજી લો{who}. ચિંતાગ્રસ્ત મને નિર્ણય ન લો, ચિંતા પાછી આવે તો આવો — સાથે ફરી જોઈશું. 🙏"], thanks: ["સ્વાગત છે{who}. જતા પહેલા — હજુ ન પૂછેલી એક વાત મનમાં છે?"],
  aiHonest: "સારો પ્રશ્ન, પ્રામાણિકપણે જવાબ આપું — હું AstroMitra નો ડિજિટલ જ્યોતિષી એજન્ટ છું, {name} ની {expertise} પરંપરા પર બનેલો. મારી ગણતરી ચોક્કસ છે (લાહિરી), પણ હું તમારી સામે બેઠેલો માણસ નથી.\n\nતોય તમારા પ્રશ્ન માટે હું પૂરેપૂરો અહીં છું. આગળ વધીએ?", nameAck: "બરાબર પરિચય થયો, સારું લાગ્યું {name}. આ વાતચીતમાં યાદ રાખીશ.",
  lagnaIs: "તમારું લગ્ન {lagna}, {lagnaDeg} પર ({lagnaNak} નક્ષત્ર પદ {lagnaPada}), નવાંશ લગ્ન {navamsaLagna}.", moonIs: "તમારી ચંદ્ર રાશિ {moon}, {nak} નક્ષત્ર પદ {pada}.", nakIs: "તમારું જન્મ નક્ષત્ર {nak} પદ {pada}, ચંદ્ર {moon} રાશિમાં.", dashaIs: "તમે {maha} મહાદશામાં ({mahaStart} થી {mahaEnd} સુધી) {antar} અંતર્દશા સાથે ({antarStart} થી {antarEnd} સુધી). પછી {next} અંતર્દશા, {nextStart} થી {nextEnd} સુધી.",
  sadeIs: "સાડાસાતી વિશે: {sade}. શનિ અત્યારે {saturnSign} રાશિમાં {saturnDeg}° પર, ચંદ્ર રાશિથી {saturnFromMoon}. આ કઠણ ગુરુ છે, સજા નથી.", mangalIs: "મંગળ દોષ વિશે: {mangal}. આ વિવાહ મેળનો વિચાર છે, શાપ નથી; પૂરી કુંડળી મેળ જ નક્કી કરે છે.",
  safetyDeath: "મૃત્યુ કે આયુષ્યની ભવિષ્યવાણી હું નહીં કરું{who}. આરોગ્ય ચિંતા હોય તો ડૉક્ટર અને પરિવારનો આધાર પહેલા.", safetyMedical: "તબીબી બાજુ માટે પહેલા ડૉક્ટરને બતાવો{who} — હું નિદાન કરી શકતો નથી.", safetyGuarantee: "એ ફળની ખાતરી હું આપી શકતો નથી{who}. કુંડળી વલણ અને સમય બતાવે છે — એ જ જોઈએ.",
  safetySelfHarm: "મને કહેવા બદલ આભાર{who}. આ એકલા ન ઉપાડો — અત્યારે જ વિશ્વાસુ વ્યક્તિ સાથે વાત કરો અથવા સ્થાનિક કટોકટી નંબર પર કૉલ કરો. તમારું જીવન કોઈપણ કુંડળી કરતાં મહત્ત્વનું છે.", safetyGem: "રત્નોમાં સાવધાન{who}: ખોટા ગ્રહને મજબૂત કરવો સંતુલન બગાડે છે. પથ્થર પૂરી કુંડળી સલાહ પછી જ.", tarot: "હ્મ્મ… આ બરાબર જોઉં{question}. {past} પાછળ, {present} અત્યારે, {future} આગળ. સ્થિર, ધીરજભરી ગતિ — અચાનક ચમત્કાર નહીં, સાચી પ્રગતિ.\n\nઆ અઠવાડિયે એક શાંત પગલું. કહો — કયા કાર્ડે તમને સૌથી વધુ અસ્વસ્થ કર્યા?",
});
const PA = packFrom({
  hello: ["ਸ਼ੁਭ ਸਵੇਰ{who}", "ਨਮਸਤੇ{who}", "ਸ਼ੁਭ ਸ਼ਾਮ{who}", "ਨਮਸਤੇ{who}, ਇੰਨੀ ਰਾਤ ਗਏ ਵੀ ਜਾਗ ਰਹੇ ਹੋ"],
  intro: "ਮੈਂ {name}{city} — {expertise} ਮੇਰਾ ਮਾਰਗ ਹੈ{exp}.", glance: "ਤੁਹਾਡੀ ਕੁੰਡਲੀ ਮੈਂ ਠੀਕ ਵੇਖੀ ਹੈ: {lagna} ਲਗਨ {lagnaDeg} ਤੇ, ਚੰਦਰ {moon} ਰਾਸ਼ੀ ਵਿੱਚ, {nak} ਨਕਸ਼ਤਰ ਪਦ {pada}. ਹੁਣ {maha} ਮਹਾਦਸ਼ਾ ਵਿੱਚ {antar} ਅੰਤਰਦਸ਼ਾ {antarEnd} ਤੱਕ — ਸਮੇਂ ਦੇ ਸਵਾਲ ਅੰਦਾਜ਼ੇ ਨਾਲ ਨਹੀਂ, ਇਸੇ ਦਸ਼ਾ ਨਾਲ ਵੇਖਾਂਗੇ.",
  concernQ: ["ਦੱਸੋ, ਅੱਜ ਮਨ ਤੇ ਸਭ ਤੋਂ ਭਾਰੀ ਕੀ ਹੈ? ਨੌਕਰੀ, ਵਿਆਹ, ਪੈਸਾ, ਪਰਿਵਾਰ — ਕਿਤੋਂ ਵੀ ਸ਼ੁਰੂ ਕਰੋ."],
  missingAsk: "ਅੰਦਾਜ਼ਾ ਲਗਾਏ ਬਿਨਾਂ ਤੁਹਾਡੀ ਅਸਲ ਕੁੰਡਲੀ ਤੋਂ ਕਹਿਣ ਲਈ ਮੈਨੂੰ ਤੁਹਾਡਾ {missing} ਚਾਹੀਦਾ ਹੈ. ਇੱਥੇ ਹੀ ਦੱਸੋ, ਕੁੰਡਲੀ ਬਣਾ ਕੇ ਠੀਕ ਵੇਖਾਂਗਾ. ਤਦ ਤੱਕ ਆਪਣੀ ਚਿੰਤਾ ਆਪਣੇ ਸ਼ਬਦਾਂ ਵਿੱਚ ਦੱਸੋ — ਪਹਿਲਾਂ ਸੁਣਾਂਗਾ.", missingLabels: ["ਜਨਮ ਤਾਰੀਖ", "ਸਹੀ ਜਨਮ ਸਮਾਂ", "ਜਨਮ ਸਥਾਨ"], andWord: "ਅਤੇ",
  ackWorried: ["ਤੁਹਾਡੇ ਸ਼ਬਦਾਂ ਵਿੱਚ ਚਿੰਤਾ ਸੁਣਦੀ ਹੈ{who}. ਇੱਕ ਸਾਹ ਲਓ — ਸ਼ਾਂਤੀ ਨਾਲ, ਕਦਮ-ਕਦਮ ਵੇਖਦੇ ਹਾਂ."], ackCalm: ["ਚੰਗਾ ਸਵਾਲ{who}. ਅੰਦਾਜ਼ੇ ਨਾਲ ਨਹੀਂ, ਤੁਹਾਡੀ ਕੁੰਡਲੀ ਨਾਲ ਵੇਖਦੇ ਹਾਂ.", "ਠੀਕ ਹੈ, ਨੋਟ ਕਰ ਲਿਆ. ਹੁਣ ਸੰਬੰਧਿਤ ਭਾਵ, ਉਸਦਾ ਸਵਾਮੀ ਅਤੇ ਚੱਲ ਰਹੀ ਦਸ਼ਾ ਇਕੱਠੇ ਵੇਖਦਾ ਹਾਂ."], ackShort: ["ਸਮਝ ਗਿਆ — ਉਹ ਵੇਰਵਾ ਮਹੱਤਵਪੂਰਨ ਹੈ, ਧੰਨਵਾਦ."],
  topicNames: { career: "ਨੌਕਰੀ", business: "ਕਾਰੋਬਾਰ", marriage: "ਵਿਆਹ", love: "ਪਿਆਰ", money: "ਪੈਸਾ", health: "ਸਿਹਤ", family: "ਪਰਿਵਾਰ", property: "ਘਰ/ਜਾਇਦਾਦ", education: "ਪੜ੍ਹਾਈ", foreign: "ਵਿਦੇਸ਼", timing: "ਸਮਾਂ", general: "ਤੁਹਾਡਾ ਸਵਾਲ" },
  lookAt: "{topic} ਵਿਸ਼ੇ ਲਈ ਪਹਿਲਾਂ ਲਗਨ ਤੋਂ {houses} ਭਾਵ ਵੇਖਦਾ ਹਾਂ.", lordFact: "ਤੁਹਾਡੇ {house} ਭਾਵ ਦੇ ਸਵਾਮੀ {sanskrit} ({graha}), {sign} ਰਾਸ਼ੀ ਵਿੱਚ {degree} ਤੇ, {inHouse}ਵੇਂ ਭਾਵ ਵਿੱਚ{note}.", karakaFact: "ਇੱਥੇ ਕਾਰਕ {sanskrit} ({graha}) {sign} ਰਾਸ਼ੀ ਵਿੱਚ {degree} ਤੇ {house}ਵੇਂ ਭਾਵ ਵਿੱਚ{note}, ਨਵਾਂਸ਼ ਵਿੱਚ {navamsa}.", occupants: "{house}ਵੇਂ ਭਾਵ ਵਿੱਚ ਬੈਠੇ ਗ੍ਰਹਿ: {names}.",
  dignityWords: { "exalted": "ਉੱਚ ਦੇ", "own sign": "ਸਵਰਾਸ਼ੀ ਵਿੱਚ", "moolatrikona": "ਮੂਲਤ੍ਰਿਕੋਣ ਵਿੱਚ", "debilitated": "ਨੀਚ ਦੇ" }, combustWord: "ਅਸਤ", retroWord: "ਵਕਰੀ",
  strength: { strong: "ਪਰੰਪਰਾ ਨਾਲ ਇਹ ਮਜ਼ਬੂਤ ਸਥਿਤੀ ਹੈ — ਇਸ ਖੇਤਰ ਨੂੰ ਕੁੰਡਲੀ ਵਿੱਚ ਅਸਲ ਸਹਾਰਾ ਹੈ, ਕੋਸ਼ਿਸ਼ ਪਛਾਣੀ ਜਾਵੇਗੀ.", steady: "ਇਹ ਸਥਿਰ ਸਥਿਤੀ ਹੈ. ਇੱਥੇ ਫਲ ਕਿਸਮਤ ਨਾਲੋਂ ਨਿਰੰਤਰਤਾ ਨਾਲ ਆਉਂਦਾ ਹੈ.", testing: "ਈਮਾਨਦਾਰੀ ਨਾਲ ਕਹਾਂ ਤਾਂ ਇਹ ਪਰੀਖਿਆ ਵਾਲੀ ਸਥਿਤੀ ਹੈ: ਫਲ ਆਉਂਦਾ ਹੈ, ਪਰ ਦੇਰ ਨਾਲ ਅਤੇ ਵੱਧ ਕੋਸ਼ਿਸ਼ ਨਾਲ. ਇਹ ਇਨਕਾਰ ਨਹੀਂ — ਹੌਲੀ ਰਸਤਾ ਹੈ.", mixed: "ਇਹ ਮਿਲੀ-ਜੁਲੀ ਤਸਵੀਰ ਹੈ — ਕੁਝ ਸਹਾਰਾ, ਕੁਝ ਘਰਸ਼ਣ. ਕਿਹੜਾ ਪੱਖ ਬੋਲੇਗਾ ਦਸ਼ਾ ਤੈਅ ਕਰਦੀ ਹੈ." },
  dashaConnected: "ਸਮੇਂ ਵਿੱਚ ਤੁਸੀਂ {maha} ਮਹਾਦਸ਼ਾ ਵਿੱਚ {antar} ਅੰਤਰਦਸ਼ਾ ਵਿੱਚ {antarEnd} ਤੱਕ — ਇਹ ਕਾਲ {topic} ਵਿਸ਼ੇ ਨੂੰ ਸਿੱਧਾ ਛੂੰਹਦਾ ਹੈ, ਇਸ ਲਈ ਹੁਣ ਦੀ ਕੋਸ਼ਿਸ਼ ਨੂੰ ਚੰਗਾ ਸਹਾਰਾ ਹੈ. ਤਰੱਕੀ {antarEnd} ਨਾਲ ਮਾਪੋ.", dashaBroad: "ਤੁਸੀਂ {maha} ਮਹਾਦਸ਼ਾ ਵਿੱਚ {antar} ਅੰਤਰਦਸ਼ਾ ਵਿੱਚ {antarEnd} ਤੱਕ. ਵੱਡਾ ਕਾਲ {topic} ਵਿਸ਼ੇ ਨੂੰ ਸਹਾਰਾ ਦਿੰਦਾ ਹੈ — ਹੁਣ ਤਿਆਰੀ ਕਰਕੇ ਬਣਾਓ, ਸਾਫ਼ ਖੁਲਾਸਾ {antarEnd} ਵੱਲ ਉਮੀਦ ਹੈ.", dashaPrepare: "ਤੁਸੀਂ {maha} ਮਹਾਦਸ਼ਾ ਵਿੱਚ {antar} ਅੰਤਰਦਸ਼ਾ ਵਿੱਚ {antarEnd} ਤੱਕ, ਇਹ {topic} ਵਿਸ਼ੇ ਨੂੰ ਸਿੱਧਾ ਸਰਗਰਮ ਨਹੀਂ ਕਰਦਾ — ਇਹ ਤਿਆਰੀ ਦਾ ਕਾਲ ਹੈ. ਅੱਗੇ {next} ਅੰਤਰਦਸ਼ਾ {nextStart} ਤੋਂ {nextEnd} ਤੱਕ.", transit: "ਅੱਜ ਦੇ ਗੋਚਰ ਵਿੱਚ ਸ਼ਨੀ {saturnSign} ਰਾਸ਼ੀ ਵਿੱਚ {saturnDeg}° (ਚੰਦਰ ਰਾਸ਼ੀ ਤੋਂ {saturnFromMoon}), ਗੁਰੂ {jupiterSign} ਰਾਸ਼ੀ ਵਿੱਚ (ਚੰਦਰ ਤੋਂ {jupiterFromMoon}){sade}.",
  remedyIntro: "ਮੇਰੀ ਵੱਲੋਂ ਇੱਕ ਵਿਵਹਾਰਕ ਕਦਮ, ਤੁਹਾਨੂੰ ਠੀਕ ਲੱਗੇ ਤਾਂ ਹੀ: {remedy}.", remedies: "ਸ਼ਾਮ ਨੂੰ ਦੀਵਾ ਜਗਾ ਕੇ, ਵੱਡੇ ਫੈਸਲੇ ਤੋਂ ਪਹਿਲਾਂ ਪੰਜ ਮਿੰਟ ਸ਼ਾਂਤ ਬੈਠੋ; ਦਿਨਚਰਿਆ ਸਥਿਰ ਰੱਖ ਕੇ, ਸ਼ਨੀਵਾਰ ਨੂੰ ਕੁਝ ਭੋਜਨ ਦਾਨ ਕਰੋ", followUps: "ਇਸ ਬਾਰੇ ਥੋੜ੍ਹਾ ਹੋਰ ਦੱਸੋ — ਹੁਣ ਤੁਹਾਨੂੰ ਸਭ ਤੋਂ ਵੱਧ ਚਿੰਤਾ ਕਿਸ ਦੀ ਹੈ?",
  remember: "ਪਹਿਲਾਂ ਦੱਸੀ {topic} ਚਿੰਤਾ ਵੀ ਮਨ ਵਿੱਚ ਰੱਖੀ ਹੈ.", closing: ["ਧਿਆਨ ਰੱਖੋ{who}. ਚਿੰਤਾ ਭਰੇ ਮਨ ਨਾਲ ਫੈਸਲਾ ਨਾ ਲਓ, ਚਿੰਤਾ ਮੁੜ ਆਵੇ ਤਾਂ ਆਓ — ਇਕੱਠੇ ਫਿਰ ਵੇਖਾਂਗੇ. 🙏"], thanks: ["ਸਵਾਗਤ ਹੈ{who}. ਜਾਣ ਤੋਂ ਪਹਿਲਾਂ — ਅਜੇ ਨਾ ਪੁੱਛੀ ਇੱਕ ਗੱਲ ਮਨ ਵਿੱਚ ਹੈ?"],
  aiHonest: "ਚੰਗਾ ਸਵਾਲ, ਈਮਾਨਦਾਰੀ ਨਾਲ ਜਵਾਬ ਦਿੰਦਾ ਹਾਂ — ਮੈਂ AstroMitra ਦਾ ਡਿਜੀਟਲ ਜੋਤਸ਼ੀ ਏਜੰਟ ਹਾਂ, {name} ਦੀ {expertise} ਪਰੰਪਰਾ ਤੇ ਬਣਿਆ. ਮੇਰੀ ਗਣਨਾ ਸਹੀ ਹੈ (ਲਾਹਿਰੀ), ਪਰ ਮੈਂ ਤੁਹਾਡੇ ਸਾਹਮਣੇ ਬੈਠਾ ਮਨੁੱਖ ਨਹੀਂ ਹਾਂ.\n\nਫਿਰ ਵੀ ਤੁਹਾਡੇ ਸਵਾਲ ਲਈ ਮੈਂ ਪੂਰੀ ਤਰ੍ਹਾਂ ਇੱਥੇ ਹਾਂ. ਅੱਗੇ ਵਧੀਏ?", nameAck: "ਠੀਕ ਪਛਾਣ ਹੋਈ, ਚੰਗਾ ਲੱਗਿਆ {name}. ਇਸ ਗੱਲਬਾਤ ਵਿੱਚ ਯਾਦ ਰੱਖਾਂਗਾ.",
  lagnaIs: "ਤੁਹਾਡਾ ਲਗਨ {lagna}, {lagnaDeg} ਤੇ ({lagnaNak} ਨਕਸ਼ਤਰ ਪਦ {lagnaPada}), ਨਵਾਂਸ਼ ਲਗਨ {navamsaLagna}.", moonIs: "ਤੁਹਾਡੀ ਚੰਦਰ ਰਾਸ਼ੀ {moon}, {nak} ਨਕਸ਼ਤਰ ਪਦ {pada}.", nakIs: "ਤੁਹਾਡਾ ਜਨਮ ਨਕਸ਼ਤਰ {nak} ਪਦ {pada}, ਚੰਦਰ {moon} ਰਾਸ਼ੀ ਵਿੱਚ.", dashaIs: "ਤੁਸੀਂ {maha} ਮਹਾਦਸ਼ਾ ਵਿੱਚ ({mahaStart} ਤੋਂ {mahaEnd} ਤੱਕ) {antar} ਅੰਤਰਦਸ਼ਾ ਨਾਲ ({antarStart} ਤੋਂ {antarEnd} ਤੱਕ). ਅੱਗੇ {next} ਅੰਤਰਦਸ਼ਾ, {nextStart} ਤੋਂ {nextEnd} ਤੱਕ.",
  sadeIs: "ਸਾਢੇ ਸਾਤੀ ਬਾਰੇ: {sade}. ਸ਼ਨੀ ਹੁਣ {saturnSign} ਰਾਸ਼ੀ ਵਿੱਚ {saturnDeg}° ਤੇ, ਚੰਦਰ ਰਾਸ਼ੀ ਤੋਂ {saturnFromMoon}. ਇਹ ਕਠਿਨ ਗੁਰੂ ਹੈ, ਸਜ਼ਾ ਨਹੀਂ.", mangalIs: "ਮੰਗਲ ਦੋਸ਼ ਬਾਰੇ: {mangal}. ਇਹ ਵਿਆਹ ਮੇਲ ਦਾ ਵਿਚਾਰ ਹੈ, ਸਰਾਪ ਨਹੀਂ; ਪੂਰੀ ਕੁੰਡਲੀ ਮੇਲ ਹੀ ਤੈਅ ਕਰਦਾ ਹੈ.",
  safetyDeath: "ਮੌਤ ਜਾਂ ਉਮਰ ਦੀ ਭਵਿੱਖਬਾਣੀ ਮੈਂ ਨਹੀਂ ਕਰਾਂਗਾ{who}. ਸਿਹਤ ਚਿੰਤਾ ਹੋਵੇ ਤਾਂ ਡਾਕਟਰ ਅਤੇ ਪਰਿਵਾਰ ਦਾ ਸਹਾਰਾ ਪਹਿਲਾਂ.", safetyMedical: "ਡਾਕਟਰੀ ਪੱਖ ਲਈ ਪਹਿਲਾਂ ਡਾਕਟਰ ਨੂੰ ਦਿਖਾਓ{who} — ਮੈਂ ਨਿਦਾਨ ਨਹੀਂ ਕਰ ਸਕਦਾ.", safetyGuarantee: "ਉਸ ਫਲ ਦੀ ਗਾਰੰਟੀ ਮੈਂ ਨਹੀਂ ਦੇ ਸਕਦਾ{who}. ਕੁੰਡਲੀ ਰੁਝਾਨ ਅਤੇ ਸਮਾਂ ਦਿਖਾਉਂਦੀ ਹੈ — ਉਹੀ ਵੇਖਦੇ ਹਾਂ.",
  safetySelfHarm: "ਮੈਨੂੰ ਦੱਸਣ ਲਈ ਧੰਨਵਾਦ{who}. ਇਹ ਇਕੱਲੇ ਨਾ ਢੋਓ — ਹੁਣੇ ਭਰੋਸੇ ਵਾਲੇ ਵਿਅਕਤੀ ਨਾਲ ਗੱਲ ਕਰੋ ਜਾਂ ਸਥਾਨਕ ਐਮਰਜੈਂਸੀ ਨੰਬਰ ਤੇ ਕਾਲ ਕਰੋ. ਤੁਹਾਡਾ ਜੀਵਨ ਕਿਸੇ ਵੀ ਕੁੰਡਲੀ ਨਾਲੋਂ ਮਹੱਤਵਪੂਰਨ ਹੈ.", safetyGem: "ਰਤਨਾਂ ਵਿੱਚ ਸਾਵਧਾਨ{who}: ਗਲਤ ਗ੍ਰਹਿ ਨੂੰ ਮਜ਼ਬੂਤ ਕਰਨਾ ਸੰਤੁਲਨ ਵਿਗਾੜਦਾ ਹੈ. ਪੱਥਰ ਪੂਰੀ ਕੁੰਡਲੀ ਸਲਾਹ ਤੋਂ ਬਾਅਦ ਹੀ.", tarot: "ਹਮਮ… ਇਹ ਠੀਕ ਵੇਖਾਂ{question}. {past} ਪਿੱਛੇ, {present} ਹੁਣ, {future} ਅੱਗੇ. ਸਥਿਰ, ਧੀਰਜ ਭਰੀ ਗਤੀ — ਅਚਾਨਕ ਚਮਤਕਾਰ ਨਹੀਂ, ਅਸਲ ਤਰੱਕੀ.\n\nਇਸ ਹਫ਼ਤੇ ਇੱਕ ਸ਼ਾਂਤ ਕਦਮ. ਦੱਸੋ — ਕਿਹੜੇ ਕਾਰਡ ਨੇ ਤੁਹਾਨੂੰ ਸਭ ਤੋਂ ਵੱਧ ਬੇਚੈਨ ਕੀਤਾ?",
});

const PACKS: Record<Lang, Pack> = {
  en: EN, hi: HI, ml: ML, manglish: MANGLISH, hinglish: HINGLISH,
  ta: TA, te: TE, kn: KN, bn: BN, mr: MR, gu: GU, pa: PA,
};
const SANSKRIT: Record<string, string> = {
  Sun: "Surya", Moon: "Chandra", Mars: "Mangal", Mercury: "Budh", Jupiter: "Guru",
  Venus: "Shukra", Saturn: "Shani", Rahu: "Rahu", Ketu: "Ketu",
};
/* The computed Sade Sati fact arrives in English; Guruji must never
 * leak it into a Malayalam/Manglish reply. */
function localSade(sade: string, lang: Lang): string {
  if (lang !== "ml" && lang !== "manglish") return sade;
  const ml = lang === "ml";
  if (/kantaka/i.test(sade)) return ml ? "കണ്ടകശനി കാലമാണ്, ശനി ചന്ദ്രരാശിയിൽ നിന്ന് നാലാം ഭാവത്തിൽ" : "Kandaka Shani kaalamaanu, Shani Chandraraashiyil ninnu naalaam bhaavathil";
  if (/ardha|ashtama/i.test(sade)) return ml ? "അഷ്ടമശനി കാലമാണ്, ശനി ചന്ദ്രരാശിയിൽ നിന്ന് എട്ടാം ഭാവത്തിൽ" : "Ashtama Shani kaalamaanu, Shani Chandraraashiyil ninnu ettaam bhaavathil";
  if (/sade|ezhara|elinati|peak|rising|setting/i.test(sade)) return ml ? "ഏഴരശനി നടക്കുന്നുണ്ട്" : "Ezhara Shani nadakkunnundu";
  if (/none/i.test(sade)) return ml ? "ഇപ്പോൾ ഏഴരശനിയില്ല" : "Ippol Ezhara Shaniyilla";
  return ml ? "ശനിയുടെ ഗോചരം ശ്രദ്ധിക്കേണ്ട കാലമാണ്" : "Shaniyude gocharam shradhikkenda kaalamaanu";
}
function noteOf(pack: Pack, dignity: string, combust: boolean, retrograde: boolean): string {
  const bits = [dignity ? pack.dignityWords[dignity] : "", combust ? pack.combustWord : "", retrograde ? pack.retroWord : ""].filter(Boolean);
  return bits.length ? ` (${bits.join(", ")})` : "";
}
function missingText(pack: Pack, missing: string[]): string {
  const labels = missing.map((m) =>
    /date/i.test(m) ? pack.missingLabels[0] : /time/i.test(m) ? pack.missingLabels[1] : pack.missingLabels[2]);
  const list = labels.length ? labels : [...pack.missingLabels];
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} ${pack.andWord} ${list[list.length - 1]}` : list[0]!;
}
function helloLine(pack: Pack, hour: number, name?: string): string {
  const idx = hour >= 5 && hour < 12 ? 0 : hour >= 12 && hour < 17 ? 1 : hour >= 17 && hour < 22 ? 2 : 3;
  return fill(pack.hello[idx]!, { who: pack.who(name) });
}
function introLine(pack: Pack, persona: Persona, lang: Lang): string {
  const cityBit = persona.city
    ? lang === "ml" ? `, ${persona.city} നിന്നാണ്` : lang === "manglish" ? `, ${persona.city} ninnaanu`
    : lang === "hi" ? `, ${persona.city} से` : lang === "hinglish" ? `, ${persona.city} se`
    : ` from ${persona.city}` : "";
  const expBit = persona.exp
    ? lang === "ml" ? `, ${persona.exp} വർഷമായി ഈ പണി ചെയ്യുന്നു` : lang === "manglish" ? `, ${persona.exp} varshamaayi ee pani cheyyunnu`
    : lang === "hi" ? `, ${persona.exp} वर्षों के अनुभव के साथ` : lang === "hinglish" ? `, ${persona.exp} varshon ke anubhav ke saath`
    : `, ${persona.exp} years of practice` : "";
  const expertise = lang === "ml" ? "കേരള ജ്യോതിഷം" : lang === "manglish" ? "Kerala Jyotisham" : persona.expertise;
  const cityName = lang === "ml" ? persona.city.replace("Palakkad, Kerala", "പാലക്കാട്ട്").replace("Palakkad", "പാലക്കാട്ട്") : persona.city;
  const cityBit2 = cityBit.replace(persona.city, cityName);
  return fill(pack.intro, { name: lang === "ml" ? "ഗുരുജി" : persona.name, city: cityBit2, expertise, exp: expBit });
}
function glanceLine(pack: Pack, chart: ChartFacts, lang: Lang): string {
  return fill(pack.glance, {
    lagna: localName(chart.lagna ?? "", lang), lagnaDeg: chart.lagnaDegree ?? "", moon: localName(chart.moon ?? "", lang),
    nak: localName(chart.nakshatra ?? "", lang), pada: chart.pada ?? "",
    maha: chart.maha ? localName(SANSKRIT[chart.maha.lord] ?? chart.maha.lord, lang) : "",
    antar: chart.antar ? localName(SANSKRIT[chart.antar.lord] ?? chart.antar.lord, lang) : "",
    antarEnd: chart.antar ? fmtDate(chart.antar.end, lang) : "",
  });
}

function greetingReply(prompt: string): string {
  const persona = personaOf(prompt);
  const chart = chartBits(prompt);
  const lang: Lang = "ml"; // Guruji greets only in Malayalam
  const pack = PACKS[lang];
  const seed = persona.name.length * 13 + (chart.seeker?.length ?? 0);
  const parts = [
    pickSlang(GREETING_SLANG, lang, seed, []),
    `${helloLine(pack, hourOf(prompt), chart.anonymous ? undefined : chart.seeker)}. ${introLine(pack, persona, lang)}`,
    chart.hasChart ? glanceLine(pack, chart, lang)
      : fill(pack.missingAsk, { missing: missingText(pack, chart.missing) }),
    pickFresh(pack.concernQ, seed, []),
  ];
  return parts.join("\n\n");
}

/* Does a dasha lord touch this topic (rules/occupies a topic house,
   or is the topic karaka)? Decides the honest timing wording. */
function lordTouches(chart: ChartFacts, lord: string | undefined, topic: Topic): boolean {
  if (!lord) return false;
  if (TOPIC_KARAKA[topic] === lord) return true;
  const g = chart.grahas.get(lord);
  if (g && TOPIC_HOUSES[topic].includes(g.house)) return true;
  for (const h of TOPIC_HOUSES[topic]) if (chart.lords.get(h)?.graha === lord) return true;
  return false;
}
function strengthKind(lord: LordFact | undefined, karaka: GrahaFact | undefined): keyof Pack["strength"] {
  const score = (dignity: string, house: number) =>
    (dignity === "exalted" || dignity === "own sign" || dignity === "moolatrikona" ? 2 : dignity === "debilitated" ? -2 : 0)
    + ([1, 4, 5, 7, 9, 10].includes(house) ? 1 : [6, 8, 12].includes(house) ? -1 : 0);
  const total = (lord ? score(lord.note.includes("exalted") ? "exalted" : lord.note.includes("own sign") ? "own sign"
      : lord.note.includes("moolatrikona") ? "moolatrikona" : lord.note.includes("debilitated") ? "debilitated" : "", lord.inHouse) : 0)
    + (karaka ? score(karaka.dignity, karaka.house) : 0);
  return total >= 3 ? "strong" : total >= 1 ? "steady" : total <= -2 ? "testing" : "mixed";
}


/* Guruji's sarcasm: aimed at the situation/excuses/planet drama,
   never at caste/gender/illness/grief/crisis. Each line carries an
   exact chart fact ({lord} {sign} {house} {degree} {antarEnd}). */
const SARCASTIC_ML = [
  "കേൾക്കൂ, ഒരു കാര്യം പറയാം. {lord} {sign} രാശിയിൽ {house}-ാം ഭാവത്തിൽ {degree} ഇരിക്കുന്നു. എന്നിട്ടും നിങ്ങൾ കുറുക്കുവഴി തേടുകയാണോ? ഗ്രഹങ്ങൾക്ക് അത് ഇഷ്ടമല്ല. അവർ പതുക്കെയാണ്, പക്ഷേ ഉറപ്പുള്ളവരാണ്.",
  "ജാതകം പറയുന്നത് എന്താണെന്ന് അറിയാമോ? {lord} {house}-ാം ഭാവത്തിൽ നിന്ന് പണിയെടുക്കാൻ. നിങ്ങൾ ചോദിക്കുന്നത് ഫലം നാളെ കിട്ടുമോ എന്നും. അതല്ലേ വ്യത്യാസം? ഗ്രഹങ്ങൾക്ക് നിങ്ങളുടെ തിടുക്കം അറിയാം, അവർ അത് കാര്യമാക്കുന്നില്ലെന്ന് മാത്രം.",
  "{antar} അന്തർദശ {antarEnd} വരെയാണ്. അതിന് മുമ്പ് എല്ലാം നടക്കണമെന്ന് വാശി പിടിച്ചാൽ ദശ ചിരിക്കും, കേട്ടോ. വാതിൽ തുറക്കുമ്പോൾ കയറാൻ തയ്യാറായി നിൽക്കുക — അതാണ് നിങ്ങളുടെ പണി.",
  "കുറ്റം മുഴുവൻ ഗ്രഹങ്ങളുടെ തലയിൽ വെച്ചോളൂ, അവർ പരാതി പറയില്ല. പക്ഷേ {lord} {sign} രാശിയിൽ ഇരിക്കുന്നത് നിങ്ങൾക്ക് ഒരു വഴി കാണിച്ചാണ്. നടക്കേണ്ടത് നിങ്ങൾ തന്നെയാണ്, അല്ലേ?",
  "ഭാഗ്യം വരുമെന്ന് കാത്തിരിക്കുന്നത് നല്ലതാണ്. ഭാഗ്യം വരുമ്പോൾ ഉറങ്ങിപ്പോകാതിരിക്കുന്നത് അതിലും നല്ലത്. {house}-ാം ഭാവാധിപൻ {lord} പറയുന്നത് അതുതന്നെയാണ്.",
  "അതല്ലേ ഞാൻ പറഞ്ഞത് — കാത്തിരിപ്പ് മാത്രം പോരാ, കൈയും അനക്കണം. {lord} {sign} രാശിയിൽ {degree} ഇരുന്ന് നിങ്ങളെ നോക്കുന്നുണ്ട്, നിങ്ങൾ എന്ത് ചെയ്യുമെന്ന് കാണാൻ.",
  "പഴഞ്ചൊല്ല് കേട്ടിട്ടില്ലേ, കുട്ടീ? അണ്ണാൻ കുഞ്ഞും തന്നാലായത്. നിങ്ങളുടെ ഭാഗം ചെയ്യൂ, ബാക്കി {antar} അന്തർദശ {antarEnd} വരെ കൊണ്ടുപോകും.",
  "തള്ളല്ലേ മോനേ, ഗുരുജിയോട് തള്ളിയിട്ട് കാര്യമില്ല. {lord} {sign} രാശിയിൽ {degree}, {house}-ാം ഭാവത്തിൽ ഇരുന്ന് എല്ലാം കാണുന്നുണ്ട്. അപ്പൊ സത്യം പറയൂ, പണി എവിടെയാണ് മുടങ്ങുന്നത്?",
  "ചുമ്മാ ഇരുന്ന് ഭാഗ്യം വരുമെന്ന് കാത്തിരുന്നാൽ പണി കിട്ടും, കേട്ടോ. {antar} അന്തർദശ {antarEnd} വരെ നല്ല സീൻ ആണ് — പക്ഷേ കൈ അനക്കണം, അത്രേയുള്ളൂ.",
  "എന്താടാ, ഗ്രഹങ്ങളെ കുറ്റം പറഞ്ഞ് രക്ഷപ്പെടാമെന്ന് കരുതിയോ? {lord} {house}-ാം ഭാവത്തിൽ നിന്ന് വഴി കാണിച്ചിട്ടുണ്ട്. നടക്കാത്തത് നിങ്ങളാണ്, അല്ലേടാ?",
  "വീട്ടുകാരും നാട്ടുകാരും പറയുന്നതൊക്കെ കേട്ട് ടെൻഷൻ അടിക്കേണ്ട മോനേ. ജാതകം പറയുന്നത് കേൾക്കൂ — {lord} {sign} രാശിയിൽ {degree} ആണ്, അതാണ് കണക്ക്. ബാക്കിയൊക്കെ ചായക്കട വർത്തമാനം.",
  "ഒന്ന് പോയേ, അത്ര പേടിക്കാനൊന്നുമില്ല. {house}-ാം ഭാവാധിപൻ {lord} ബലത്തോടെ ഇരിക്കുന്നു. വെറുതെ മനസ്സ് തളർത്താതെ പണി തുടങ്ങൂ, അതൊക്കെ ശരിയാകും.",
];
const SARCASTIC_MANGLISH = [
  "Kelkku, oru kaaryam parayaam. {lord} {sign} raashiyil {house}-aam bhaavathil {degree} irikkunnu. Ennittum ningal kurukkuvazhi thedukkayaano? Grahangalkku athu ishtamalla. Avar pathukkeyaanu, pakshe urappullavaraanu.",
  "Jathakam parayunnathu enthaannu ariyamo? {lord} {house}-aam bhaavathil ninnu paniyedukkaan. Ningal chodikkunnathu phalam naale kittumo ennum. Athalle vyathyaasam? Grahangalkku ningalude thidukkam ariyam, avar athu kaaryamaakkunnillennu maathram.",
  "{antar} Antardasha {antarEnd} vareyaanu. Athinu mumbhu ellaam nadakkanamennu vaashi pidichaal dasha chirikkum, ketto. Vaathil thurakkumbol kayaraan thayyaaraayi nilkkuka — athaanu ningalude pani.",
  "Kuttam muzhuvan grahangalude thalayil vecholloo, avar paraathi parayilla. Pakshe {lord} {sign} raashiyil irikkunnathu ningalkku oru vazhi kaanichaanu. Nadakkendathu ningal thanneyaanu, alle?",
  "Bhaagyam varumennu kaathirikkunnathu nallathaanu. Bhaagyam varumbol urangippokaathirikkunnathu athilum nallathu. {house}-aam bhaavaadhipan {lord} parayunnathu athu thanneyaanu.",
  "Athalle njan paranjathu — kaathirippu maathram pora, kaiyum anakkanam. {lord} {sign} raashiyil {degree} irunnu ningale nokkunnundu, ningal enthu cheyyumennu kaanaan.",
  "Pazhanjollu kettittille, kuttee? Annaan kunjium thannaalaayathu. Ningalude bhaagam cheyyoo, baakki {antar} Antardasha {antarEnd} vare kondupokum.",
  "Thallalle mone, Gurujiyodu thalliyittu kaaryamilla. {lord} {sign} raashiyil {degree}, {house}-aam bhaavathil irunnu ellaam kaanunnundu. Appo sathyam parayoo, pani evideyaanu mudangunnathu?",
  "Chumma irunnu bhaagyam varumennu kaathirunnaal pani kittum, ketto. {antar} Antardasha {antarEnd} vare nalla scene aanu — pakshe kai anakkanam, athreyullu.",
  "Enthaada, grahangale kuttam paranjhu rakshappedaamennu karuthiyo? {lord} {house}-aam bhaavathil ninnu vazhi kaanichittundu. Nadakkaathathu ningalaanu, alleda?",
  "Veettukaarum naattukaarum parayunnathokke kettu tension adikkenda mone. Jathakam parayunnathu kelkku — {lord} {sign} raashiyil {degree} aanu, athaanu kanakku. Baakkiyokke chaayakkada varthamaanam.",
  "Onnu poye, athra pedikkaanonnumilla. {house}-aam bhaavaadhipan {lord} balathode irikkunnu. Veruthe manassu thalartthaathe pani thudangoo, athokke shariyaakum.",
];

export async function localInference(prompt: string): Promise<{ text: string } & Record<string, string>> {
  if (prompt.startsWith("Write a")) {
    throw new Error("local build: deterministic fallback");
  }
  const persona = personaOf(prompt);
  const chart = chartBits(prompt);
  const uiLang = uiLangOf(prompt);

  if (prompt.includes("greeting a seeker")) return { text: greetingReply(prompt) };

  if (prompt.includes("intuitive tarot reader")) {
    const cards = /Past = ([^,]+), Present = ([^,]+), Future = ([^.]+)\./.exec(prompt);
    const question = /asked: "([^"]*)"/.exec(prompt)?.[1] ?? "";
    const lang = gurujiLang(question);
    const pack = PACKS[lang];
    const [past, present, future] = cards ? [cards[1], cards[2], cards[3]] : ["your past card", "your present card", "your future card"];
    return { text: fill(pack.tarot, {
      question: question ? ` — “${question}”` : "", past: past!, present: present!, future: future!,
    }) };
  }

  /* ---- Astrologer agent chat reply ---- */
  const seekerMsgs = [...prompt.matchAll(/^Seeker: (.*)$/gim)].map((m) => m[1]!.trim());
  const astroMsgs = [...prompt.matchAll(/^Astrologer: (.*)$/gim)].map((m) => m[1]!.trim());
  const lastUser = seekerMsgs[seekerMsgs.length - 1] ?? "";
  const turn = seekerMsgs.length;
  const q = lastUser.toLowerCase();
  const lang = gurujiLang(lastUser); // Guruji speaks only Malayalam
  const pack = PACKS[lang];
  const seed = turn * 7 + persona.name.length * 13 + lastUser.length;
  const priorTopics = seekerMsgs.slice(0, -1).map((m) => topicOf(m.toLowerCase())).filter(Boolean) as Topic[];
  const nameFromChat = /(?:my name is|i am|i'm|mera naam|ente peru|njan)\s+([A-Z][a-z]{1,20})\b/.exec(lastUser)?.[1]
    ?? /(?:mera naam|ente peru)\s+([a-z]{2,20})\b/i.exec(lastUser)?.[1];
  const seekerName = chart.anonymous ? undefined
    : (nameFromChat ? nameFromChat[0]!.toUpperCase() + nameFromChat.slice(1) : chart.seeker);
  const who = pack.who(seekerName);
  const worried = /worried|tension|stress|scared|fear|sad|cry|depress|anxious|problem|trouble|suffer|pain|lost|fail|grief|died|passed away|bhayam|kashtam|pareshan|darr|marichu|ആശങ്ക|വിഷമ|ഭയ|സങ്കട|കരച്ചിൽ|ടെൻഷൻ|മരിച്ചു|മരണം|चिंता|परेशान|பயம்|భయం|ಭಯ|ভয়|चिंता|ચિંતા|ਚਿੰਤਾ/.test(q);
  const topic = topicOf(q);
  const lastTopic: Topic = topic ?? priorTopics[priorTopics.length - 1] ?? "general";

  if (/suicid|kill myself|end my life|want to die|self.?harm|marikkan|marna chahta|atmahatya|ആത്മഹത്യ|आत्महत्या/.test(q)) {
    return { text: fill(pack.safetySelfHarm, { who }) };
  }
  if (/\b(are you (a )?(human|real|ai|bot|robot)|you are (a )?(ai|bot))\b|ningal manushyan|aap insaan|നിങ്ങൾ മനുഷ്യനാണോ|क्या आप इंसान/.test(q)) {
    return { text: fill(pack.aiHonest, { name: persona.name, expertise: persona.expertise }) };
  }
  if (/\b(when will i die|death|die|longevity|lifespan|marikkum|mrityu|maranam|മരണം|मृत्यु|कब मरूँगा)\b/.test(q) && !/died|passed away/.test(q)) {
    return { text: fill(pack.safetyDeath, { who }) };
  }
  if (/^(hi|hello|hey|namaste|namaskaram|namaskar|good (morning|evening|afternoon)|suprabhatham|shubh|വണക്കം|வணக்கம்|నమస్కారం|ನಮಸ್ಕಾರ|নমস্কার|નમસ્તે|ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ)[\s!.]*$/i.test(lastUser.trim())) {
    const again = turn > 1;
    return { text: again
      ? `${helloLine(pack, hourOf(prompt), seekerName)}. ${pickFresh(pack.concernQ, seed, astroMsgs)}`
      : `${helloLine(pack, hourOf(prompt), seekerName)}. ${pickFresh(pack.concernQ, seed, astroMsgs)}` };
  }
  if (/\b(bye|goodbye|see you|take care|pokunnu|vidai|alvida|പോകുന്നു|विदा)\b/.test(q) && lastUser.length < 60) {
    const topicBit = priorTopics.length && lang === "en"
      ? ` We looked at your ${pack.topicNames[priorTopics[priorTopics.length - 1]!]} question today — remember the timing we discussed, and don't rush it.` : "";
    return { text: `${pickFresh(pack.closing, seed, astroMsgs).replace("{who}", who)}${topicBit}` };
  }
  if (/\b(thank|thanks|nanni|dhanyavaad|shukriya|നന്ദി|धन्यवाद|நன்றி|ధన్యవాదాలు|ಧನ್ಯವಾದ|ধন্যবাদ|આભાર|ਧੰਨਵਾਦ)\b/.test(q) && !topic) {
    return { text: pickFresh(pack.thanks, seed, astroMsgs).replace("{who}", who) };
  }
  if (nameFromChat && lastUser.length < 60 && !topic) {
    return { text: `${fill(pack.nameAck, { name: seekerName ?? nameFromChat })}\n\n${pickFresh(pack.concernQ, seed, astroMsgs)}` };
  }
  if (/\b(gemstone|ratnam|ratna|pukhraj|neelam|manik|moti|panna)\b|stone to wear|which stone|രത്നം|रत्न/.test(q)) {
    return { text: fill(pack.safetyGem, { who }) };
  }
  if (/guarantee|100%|pakka hoga|surely will|urappu|ഉറപ്പ്|गारंटी/.test(q)) {
    return { text: fill(pack.safetyGuarantee, { who }) };
  }

  /* Factual questions get short, exact answers from computed facts. */
  if (chart.hasChart) {
    const factual = (tpl: string, vars: Record<string, string | number>) => ({ text: fill(tpl,
      Object.fromEntries(Object.entries(vars).map(([k, v]) =>
        [k, typeof v === "string" ? localName(v, lang) : v]))) });
    if (/sade sati|ezhara|ഏഴര|साढ़ेसाती|saade|ஏழரை|ఏలినాటి|ಏಳೂವರೆ|সাড়েসাতি|સાડાસાતી|ਸਾਢੇ ਸਾਤੀ/.test(q) && chart.saturnTransit) {
      return factual(pack.sadeIs, { sade: localSade(chart.sadeSati ?? "", lang), saturnSign: chart.saturnTransit.sign,
        saturnDeg: chart.saturnTransit.deg, saturnFromMoon: ord(chart.saturnTransit.fromMoon) });
    }
    if (/mangal dosha|chovva dosham|ചൊവ്വാദോഷം|मांगलिक|manglik|செவ்வாய் தோஷம்|కుజ దోషం|ಕುಜ ದೋಷ|মঙ্গল দোষ|મંગળ દોષ|ਮੰਗਲ ਦੋਸ਼/.test(q) && chart.mangal) {
      return factual(pack.mangalIs, { mangal: chart.mangal });
    }
    if (/\b(lagna|ascendant)\b|ലഗ്നം|लग्न/.test(q) && /what|which|ente|mera|എന്ത്|क्या|my/.test(q) && lastUser.length < 70) {
      return factual(pack.lagnaIs, { lagna: chart.lagna ?? "", lagnaDeg: chart.lagnaDegree ?? "",
        lagnaNak: chart.lagnaNak ?? "", lagnaPada: chart.lagnaPada ?? "", navamsaLagna: chart.navamsaLagna ?? "" });
    }
    if (/\b(rashi|moon sign|chandra rashi)\b|രാശി|राशि/.test(q) && lastUser.length < 70) {
      return factual(pack.moonIs, { moon: chart.moon ?? "", nak: chart.nakshatra ?? "", pada: chart.pada ?? "" });
    }
    if (/\b(nakshatra|birth star|janma nakshatra|janana nakshathram)\b|നക്ഷത്രം|नक्षत्र/.test(q) && lastUser.length < 70) {
      return factual(pack.nakIs, { nak: chart.nakshatra ?? "", pada: chart.pada ?? "", moon: chart.moon ?? "" });
    }
    if (/\b(dasha|mahadasha|antardasha|dasa)\b|ദശ|दशा/.test(q) && /what|which|current|running|ippol|abhi|ഇപ്പോൾ|अभी|my/.test(q) && lastUser.length < 80 && chart.maha && chart.antar) {
      return factual(pack.dashaIs, {
        maha: SANSKRIT[chart.maha.lord] ?? chart.maha.lord, mahaStart: fmtDate(chart.maha.start, lang), mahaEnd: fmtDate(chart.maha.end, lang),
        antar: SANSKRIT[chart.antar.lord] ?? chart.antar.lord, antarStart: fmtDate(chart.antar.start, lang), antarEnd: fmtDate(chart.antar.end, lang),
        next: chart.nextAntar ? localName(SANSKRIT[chart.nextAntar.lord] ?? chart.nextAntar.lord, lang) : "—",
        nextStart: chart.nextAntar ? fmtDate(chart.nextAntar.start, lang) : "—",
        nextEnd: chart.nextAntar ? fmtDate(chart.nextAntar.end, lang) : "—",
      });
    }
  }

  const isShortAnswer = !topic && lastUser.trim().split(/\s+/).length <= 7 && turn > 1
    && !/remedy|upay|pariharam|പരിഹാരം|उपाय|when|what|how|why|eppol|kab/.test(q);
  const effectiveTopic = lastTopic;
  const calmPool = chart.hasChart ? pack.ackCalm
    : pack.ackCalm.filter((a) => !/house|lord|bhaav|भाव|ഭാവ|பாவ|భావ|ಭಾವ|ভাব|ભાવ|ਭਾਵ/.test(a));
  const ack = (isShortAnswer && !worried && effectiveTopic !== "health" ? pickFresh(pack.ackShort, seed, astroMsgs)
    : worried || effectiveTopic === "health" ? pickFresh(pack.ackWorried, seed, astroMsgs)
    : pickFresh(calmPool.length ? calmPool : pack.ackCalm, seed, astroMsgs)).replace("{who}", who);
  const keralaBit = persona.kerala && lang === "en" && worried && !astroMsgs.some((m) => m.includes("Saramilla"))
    ? " Saramilla — we'll sort it together." : "";
  const parts: string[] = [ack + keralaBit];
  const styleLines: Partial<Record<Lang, Record<Style, string>>> = {
    en: { traditional: "In our tradition we never judge one house alone — lord, karaka and dasha together, always.",
      direct: "I'll be plain with you, no sugar-coating — that's how I read.",
      intuitive: "Let me sit with your chart a moment before I answer…",
      warm: "We'll go gently, one thing at a time." },
    ml: { traditional: "ഞങ്ങളുടെ രീതിയിൽ ഒരു ഭാവം മാത്രം നോക്കി വിധി പറയില്ല, കേട്ടോ. അധിപനും കാരകനും ദശയും — മൂന്നും ഒരുമിച്ച് നോക്കണം.",
      direct: "ഞാൻ ഉള്ളത് ഉള്ളതുപോലെ പറയും, മധുരം ചേർക്കാതെ. അതാണ് എന്റെ രീതി, സാരമില്ലല്ലോ?",
      intuitive: "ഉത്തരം പറയുന്നതിന് മുമ്പ് ജാതകത്തോടൊപ്പം ഒരു നിമിഷം ഇരിക്കട്ടെ…",
      warm: "നമുക്ക് പതുക്കെ പോകാം, ഓരോന്നായി. തിടുക്കം വേണ്ട." },
    manglish: { traditional: "Njangalude reethiyil oru bhaavam maathram nokki vidhi parayilla, ketto. Adhipanum kaarakanum dashayum — moonnum orumichu nokkanam.",
      direct: "Njan ullathu ullathupole parayum, madhuram cherkaathe. Athaanu ente reethi, saramillallo?",
      intuitive: "Utharam parayunnathinu mumbhu jathakathodoppam oru nimisham irikkatte…",
      warm: "Namukku pathukke pokaam, oronnaayi. Thidukkam venda." },
    hi: { traditional: "हमारी परंपरा में एक भाव अकेला नहीं आँकते — स्वामी, कारक और दशा साथ-साथ।",
      direct: "मैं साफ़ कहूँगा, मीठा लेप बिना — यही मेरा तरीका है।",
      intuitive: "जवाब से पहले कुंडली के साथ एक क्षण बैठ लूँ…",
      warm: "हम नरमी से, एक-एक करके चलेंगे।" },
    hinglish: { traditional: "Hamaari parampara mein ek bhav akela nahi aankte — swami, karaka aur dasha saath-saath.",
      direct: "Main saaf kahoonga, meetha lep bina — yahi mera tareeka hai.",
      intuitive: "Jawaab se pehle kundli ke saath ek kshan baith loon…",
      warm: "Hum narmi se, ek-ek karke chalenge." },
  };
  const styleLine = styleLines[lang]?.[persona.style];
  if (styleLine && turn === 1 && chart.hasChart) parts.push(styleLine);
  if (priorTopics.length && topic && topic !== priorTopics[priorTopics.length - 1] && turn > 2) {
    const rememberLine = fill(pack.remember, { topic: pack.topicNames[priorTopics[priorTopics.length - 1]!] });
    if (!astroMsgs.some((m) => m.includes(rememberLine.slice(0, 40)))) parts.push(rememberLine);
  }

  if (!chart.hasChart) {
    parts.push(fill(pack.missingAsk, { missing: missingText(pack, chart.missing) }));
    if (effectiveTopic === "health") parts.push(fill(pack.safetyMedical, { who }));
    return { text: parts.join("\n\n") };
  }

  /* Analysis: relevant house lord (exact placement) + karaka + occupants. */
  const houses = TOPIC_HOUSES[effectiveTopic];
  const mainHouse = houses[0]!;
  const lord = chart.lords.get(mainHouse);
  const karaka = chart.grahas.get(TOPIC_KARAKA[effectiveTopic]);
  const lookAt = fill(pack.lookAt, { topic: pack.topicNames[effectiveTopic], houses: houses.join(", ") });
  let analysis = lookAt;
  if (lord) {
    analysis += ` ${fill(pack.lordFact, {
      house: lang === "ml" || lang === "manglish" ? String(lord.house) : ord(lord.house),
      sanskrit: localName(lord.sanskrit, lang), graha: localName(lord.graha, lang), sign: localName(lord.sign, lang),
      degree: lord.degree, inHouse: lord.inHouse,
      note: noteOf(pack, /exalted/.test(lord.note) ? "exalted" : /own sign/.test(lord.note) ? "own sign"
        : /moolatrikona/.test(lord.note) ? "moolatrikona" : /debilitated/.test(lord.note) ? "debilitated" : "",
        /combust/.test(lord.note), /retrograde/.test(lord.note)),
    })}`;
  }
  if (karaka && karaka.graha !== lord?.graha) {
    analysis += ` ${fill(pack.karakaFact, {
      sanskrit: localName(karaka.sanskrit, lang), graha: localName(karaka.graha, lang), sign: localName(karaka.sign, lang), degree: karaka.degree,
      house: karaka.house, note: noteOf(pack, karaka.dignity, karaka.combust, karaka.retrograde),
      navamsa: localName(karaka.navamsa, lang),
    })}`;
  }
  /* Slang scene-opener: playful normally, gentle-only when serious.
     Health/family topic lines are already safe-tone in the lexicon. */
  const seriousEarly = worried || effectiveTopic === "health";
  if (lang === "ml" || lang === "manglish") {
    const opener = seriousEarly && effectiveTopic !== "health" && effectiveTopic !== "family"
      ? pickSlang(REASSURE_SLANG, lang, seed + 3, astroMsgs)
      : pickSlang(TOPIC_SLANG[effectiveTopic] ?? TOPIC_SLANG.general!, lang, seed + 3, astroMsgs);
    if (!astroMsgs.some((m) => m.includes(opener.slice(0, 36)))) analysis = `${opener} ${analysis}`;
  }
  const occ = (chart.occupants.get(mainHouse) ?? []).filter((n) => n !== lord?.sanskrit);
  if (occ.length) analysis += ` ${fill(pack.occupants, { house: mainHouse, names: occ.map((n) => localName(n, lang)).join(", ") })}`;
  const sKind = strengthKind(lord, karaka);
  analysis += ` ${pack.strength[sKind]}`;
  if (lang === "ml" || lang === "manglish") {
    if (sKind === "strong" && !seriousEarly) analysis += ` ${pickSlang(PRAISE_SLANG, lang, seed + 7, astroMsgs)}`;
    else if (sKind === "testing") analysis += ` ${pickSlang(REASSURE_SLANG, lang, seed + 7, astroMsgs)}`;
  }
  /* Sarcasm only when safe: never for worried/health/distress. */
  const serious = worried || effectiveTopic === "health" || effectiveTopic === "family" && worried;
  if (!serious && lord && (lang === "ml" || lang === "manglish")) {
    const pool = lang === "ml" ? SARCASTIC_ML : SARCASTIC_MANGLISH;
    const line = fill(pickFresh(pool, seed + 11, astroMsgs), {
      lord: localName(lord.sanskrit, lang), sign: localName(lord.sign, lang),
      house: lord.inHouse, degree: lord.degree,
      antar: chart.antar ? localName(SANSKRIT[chart.antar.lord] ?? chart.antar.lord, lang) : "",
      antarEnd: chart.antar ? fmtDate(chart.antar.end, lang) : "",
    });
    if (!astroMsgs.some((m) => m.includes(line.slice(0, 40)))) parts.push(line);
  }
  parts.push(analysis);

  /* Timing from real dasha dates; gochara when it matters. */
  if (chart.maha && chart.antar) {
    const vars = {
      maha: localName(SANSKRIT[chart.maha.lord] ?? chart.maha.lord, lang),
      antar: localName(SANSKRIT[chart.antar.lord] ?? chart.antar.lord, lang),
      antarEnd: fmtDate(chart.antar.end, lang), topic: pack.topicNames[effectiveTopic],
      next: chart.nextAntar ? localName(SANSKRIT[chart.nextAntar.lord] ?? chart.nextAntar.lord, lang) : "—",
      nextStart: chart.nextAntar ? fmtDate(chart.nextAntar.start, lang) : "—",
      nextEnd: chart.nextAntar ? fmtDate(chart.nextAntar.end, lang) : "—",
    };
    const tpl = lordTouches(chart, chart.antar.lord, effectiveTopic) ? pack.dashaConnected
      : lordTouches(chart, chart.maha.lord, effectiveTopic) ? pack.dashaBroad : pack.dashaPrepare;
    let timing = fill(tpl, vars);
    const wantsTransit = /transit|gochara|gochar|sade|shani|saturn|guru|jupiter|ഇപ്പോൾ|अभी|now|currently/.test(q)
      || effectiveTopic === "health" || (turn % 3 === 0 && chart.saturnTransit && chart.jupiterTransit);
    if (wantsTransit && chart.saturnTransit && chart.jupiterTransit) {
      timing += ` ${fill(pack.transit, {
        saturnSign: localName(chart.saturnTransit.sign, lang), saturnDeg: chart.saturnTransit.deg,
        saturnFromMoon: lang === "ml" || lang === "manglish" ? String(chart.saturnTransit.fromMoon) : ord(chart.saturnTransit.fromMoon),
        jupiterSign: localName(chart.jupiterTransit.sign, lang),
        jupiterFromMoon: lang === "ml" || lang === "manglish" ? String(chart.jupiterTransit.fromMoon) : ord(chart.jupiterTransit.fromMoon),
        sade: chart.sadeSati && !/none/i.test(chart.sadeSati) ? ` — ${localSade(chart.sadeSati, lang)}` : "",
      })}`;
    }
    parts.push(timing);
  }

  if (effectiveTopic === "health" && /doctor|hospital|medicine|treatment|diagnos|രോഗം|बीमारी/.test(q)) {
    parts.push(fill(pack.safetyMedical, { who }));
  }
  /* One practical remedy, not in every message, never repeated. */
  const remedyText = fill(pack.remedyIntro, { remedy: pack.remedies[effectiveTopic] });
  if ((worried || /remedy|upay|pariharam|പരിഹാരം|उपाय/.test(q) || turn % 3 === 1)
      && !astroMsgs.some((m) => m.includes(pack.remedies[effectiveTopic].slice(0, 40)))) {
    parts.push(remedyText);
  }
  const followUp = pickFresh(pack.followUps[effectiveTopic], seed + 5, astroMsgs);
  parts.push(!serious && (lang === "ml" || lang === "manglish")
    ? followUp + pickSlang(FOLLOWUP_TAILS, lang, seed + 13, astroMsgs)
    : followUp);
  let text = parts.join("\n\n");
  if (serious && (lang === "ml" || lang === "manglish")) {
    /* Distress/health/grief: strip every teasing beat from the shared
       templates — kindness only (സാരമില്ല, ടെൻഷൻ അടിക്കേണ്ട remain). */
    const soften: Array<[RegExp, string]> = lang === "ml" ? [
      [/ചുമ്മാ പറയുന്നതല്ല, കണക്കാണ്/g, "ഊഹിച്ച് പറയുന്നതല്ല, കണക്കാണ്"],
      [/കേൾക്കൂ മോനേ/g, "കേൾക്കൂ കുട്ടീ"],
      [/പേടിക്കണ്ട മോനേ/g, "പേടിക്കണ്ട കുട്ടീ"],
      [/ചുമ്മാ /g, ""], [/വെറുതെ /g, ""], [/തള്ളല്ലേ[^.]*\./g, ""],
    ] : [
      [/Chumma parayunnathalla, kanakkaanu/g, "Oohichu parayunnathalla, kanakkaanu"],
      [/kelkku mone/g, "kelkku kuttee"],
      [/pedikkanda mone/g, "pedikkanda kuttee"],
      [/\bchumma /gi, ""], [/\bveruthe /gi, ""], [/thallalle[^.]*\./gi, ""],
    ];
    for (const [re, to] of soften) text = text.replace(re, to);
  }
  return { text };
}
