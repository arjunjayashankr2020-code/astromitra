/* Guruji offline engine (Stage 1): intent before topic, answer first,
 * short spoken Malayalam/Manglish, chart facts only from the engine.
 * Safety runs before everything. Unknown never gets a horoscope. */
import {
  computeChart, localToUtc, mangalDosha, panchangFor, transitsAt,
  SIGN_LORDS, type Chart,
} from "./astro";
import { dasaPorutham, nakshatraMl, rashiMl, NAKSHATRA_ML } from "./kerala";
import { classifySafety, type SafetyKind, type SafetyMode } from "../src/local/safety";
import { parseBirthDetails, type BirthParseResult as BirthParse } from "../src/local/birthparse";

export interface GurujiState {
  safetyMode?: SafetyMode | null;
  pendingBirth?: BirthParse | null;
  confirmedBirth?: BirthParse | null;
  partialBirth?: BirthParse | null;
  unknownTime?: boolean;
  moonOnly?: { dob: string; placeName: string; lat: number; lon: number; tz: string } | null;
  openings?: string[];
  pausedAt?: number | null;
  pausedSeconds?: number;
}
export interface GurujiInput {
  text: string;
  chart: Chart | null;
  profileBirth?: string;
  state: GurujiState;
  priorReplies: string[];
}
export interface GurujiOutput { reply: string; state: GurujiState; safety?: SafetyKind | null; pauseTimer?: boolean }

/* Unicode-boundary Malayalam word match: JS \b is ASCII-only and dead
 * for Malayalam. Normalise NFC + chillu variants first. */
export function normaliseMl(t: string): string {
  return t.normalize("NFC")
    .replace(/ന്‍/g, "ൻ").replace(/ല്‍/g, "ൽ").replace(/ര്‍/g, "ർ")
    .replace(/ണ്‍/g, "ൺ").replace(/ള്‍/g, "ൾ").replace(/ക്‍/g, "ൿ");
}
export function mlWord(text: string, words: string[]): boolean {
  const t = normaliseMl(text);
  return words.some((w) => new RegExp(`(?<![\\p{L}\\p{M}])${w}`, "u").test(t));
}
const has = (t: string, re: RegExp) => re.test(t);
export function isManglish(t: string): boolean {
  if (/[\u0D00-\u0D7F]/.test(t)) return false;
  return /\b(njan|ente|enikku|enik|ningal|aanu|aano|undo|illa|eppo|eppol|joli|kalyanam|vivaham|panam|kaashu|saramilla|nokkam|parayoo|venam|venda|kittumo|kittum|entha|engane|sheri|shari|nanni|guruji|jathakam|nakshathram|raashi|chovva|dosham|jeevikkanda|marikkanam|thettaanu|thetti|athalla|raathri|raavile|samayam|ariyilla|bhaarya|cherumo|ezharashani|rahukalam)\b/i.test(t);
}
const GRAHA_ML: Record<string, string> = { Sun: "സൂര്യൻ", Moon: "ചന്ദ്രൻ", Mars: "ചൊവ്വ", Mercury: "ബുധൻ", Jupiter: "വ്യാഴം", Venus: "ശുക്രൻ", Saturn: "ശനി", Rahu: "രാഹു", Ketu: "കേതു" };
const GRAHA_MG: Record<string, string> = { Sun: "Suryan", Moon: "Chandran", Mars: "Chovva", Mercury: "Budhan", Jupiter: "Vyazham", Venus: "Shukran", Saturn: "Shani", Rahu: "Rahu", Ketu: "Kethu" };
const MONTH_ML = ["ജനുവരി","ഫെബ്രുവരി","മാർച്ച്","ഏപ്രിൽ","മേയ്","ജൂൺ","ജൂലൈ","ഓഗസ്റ്റ്","സെപ്റ്റംബർ","ഒക്ടോബർ","നവംബർ","ഡിസംബർ"];
const MONTH_MG = ["January","February","March","April","May","June","July","August","September","October","November","December"];
function fmtMonthYear(iso: string, mg: boolean): string {
  const m = /(\d{4})-(\d{2})/.exec(iso); if (!m) return iso;
  return mg ? `${MONTH_MG[Number(m[2]) - 1]} ${m[1]}` : `${MONTH_ML[Number(m[2]) - 1]} ${m[1]}`;
}
function cleanReply(r: string, mg: boolean): string {
  let out = r.replace(/\{[a-zA-Z]+\}/g, "").replace(/(\d+)(?:th|st|nd|rd)-ാം/g, "$1-ാം");
  if (!mg) {
    out = out.replace(/\bMangal\b/g, "ചൊവ്വ").replace(/\bShani\b/g, "ശനി")
      .replace(/\bfrom Lagna\b/g, "ലഗ്നത്തിൽ നിന്ന്").replace(/\bhouse\b/g, "ഭാവം")
      .replace(/not flagged[^.,]*/g, "ദോഷമായി കാണുന്നില്ല");
  }
  return out.replace(/\s{2,}/g, " ").trim();
}
function todayIst(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
type Topic = "career"|"business"|"marriage"|"love"|"money"|"health"|"family"|"property"|"education"|"foreign"|"timing";
const TOPIC: Array<[Topic, number, string, RegExp]> = [
  ["business", 7, "Mercury", /വ്യാപാര|ബിസിനസ്|\b(business|vyaparam|startup|shop)\b/i],
  ["career", 10, "Saturn", /ജോലി|പ്രമോഷൻ|ഇന്റർവ്യൂ|\b(job|career|promotion|interview|joli|office)\b/i],
  ["marriage", 7, "Venus", /കല്യാണ|വിവാഹ|കെട്ട്|\b(kalyanam|vivaham|marriage|wedding|marry)\b/i],
  ["love", 5, "Venus", /പ്രണയ|\b(love|premam|relationship|breakup)\b/i],
  ["money", 2, "Jupiter", /പണ|കാശ്|കടം|ധനം|ശമ്പള|\b(money|panam|kaashu|loan|debt|salary|income)\b/i],
  ["health", 1, "Moon", /ആരോഗ്യ|അസുഖം|ഉറക്കം|\b(health|arogyam|sick|sleep)\b/i],
  ["property", 4, "Mars", /വീട്|സ്വത്ത്|സ്ഥലം വാങ്ങ|\b(property|veedu|land|flat)\b/i],
  ["education", 5, "Mercury", /പഠന|പരീക്ഷ|\b(exam|study|padanam|college)\b/i],
  ["foreign", 12, "Rahu", /വിദേശ|\b(foreign|abroad|visa|videsham)\b/i],
  ["family", 4, "Jupiter", /കുടുംബ|കുഞ്ഞ്|കുട്ടി|\b(family|kudumbam|child|baby)\b/i],
  ["timing", 1, "Saturn", /എപ്പോൾ|\b(eppol|eppo|when)\b/i],
];
const TOPIC_ML: Record<Topic, string> = { career: "ജോലിയുടെ", business: "വ്യാപാരത്തിന്റെ", marriage: "കല്യാണത്തിന്റെ", love: "പ്രണയത്തിന്റെ", money: "പണത്തിന്റെ", health: "ആരോഗ്യത്തിന്റെ", family: "കുടുംബത്തിന്റെ", property: "വീടിന്റെ", education: "പഠനത്തിന്റെ", foreign: "വിദേശയാത്രയുടെ", timing: "സമയത്തിന്റെ" };
const TOPIC_MG: Record<Topic, string> = { career: "joliyude", business: "vyaparathinte", marriage: "kalyanathinte", love: "premathinte", money: "panathinte", health: "arogyathinte", family: "kudumbathinte", property: "veedinte", education: "padanathinte", foreign: "videsha yaathrayude", timing: "samayathinte" };

export function gurujiReply(input: GurujiInput): GurujiOutput {
  const state: GurujiState = { ...input.state };
  const raw = normaliseMl(input.text.trim());
  const q = raw.toLowerCase();
  const mg = isManglish(raw);
  const done = (reply: string, extra: Partial<GurujiOutput> = {}): GurujiOutput =>
    ({ reply: cleanReply(reply, mg), state, ...extra });

  /* 1. SAFETY before everything */
  const safetyRes = classifySafety(raw, state.safetyMode ?? null);
  state.safetyMode = safetyRes.mode;
  if (safetyRes.kind !== "none" && safetyRes.reply) {
    return done(safetyRes.reply,
      { safety: safetyRes.kind, pauseTimer: safetyRes.mode === "crisis" });
  }

  let chart = input.chart;
  /* Confirmed birth in session overrides (survives history trimming) */
  const castFrom = (b: BirthParse): Chart | null => {
    if (!b.dob || !b.tob || !b.place) return null;
    try { return computeChart(localToUtc(b.dob, b.tob, b.place.tz), b.place.lat, b.place.lon); }
    catch { return null; }
  };
  if (state.confirmedBirth) chart = castFrom(state.confirmedBirth) ?? chart;

  /* 2. Correction */
  if (mlWord(raw, ["തെറ്റി", "തെറ്റാണ്", "അതല്ല"]) || /\b(thettaanu|thetti|athalla|wrong)\b/i.test(q)) {
    const used = state.confirmedBirth?.confirmText ?? input.profileBirth;
    return done(mg
      ? `Sheri, njan veendum nokkaam. ${used ? `Njan upayogichathu: ${used}. ` : ""}Ethaanu thettu — theeyathi, samayam, atho sthalamo? Sheriyaayathu parayoo, veendum kanakku nokkaam.`
      : `ശരി, ഞാൻ വീണ്ടും നോക്കാം. ${used ? `ഞാൻ ഉപയോഗിച്ചത്: ${used}. ` : ""}ഏതാണ് തെറ്റ് — തീയതി, സമയം, അതോ സ്ഥലമോ? ശരിയായത് പറയൂ, വീണ്ടും കണക്ക് നോക്കാം.`);
  }

  /* 3. Identity */
  if (/AI ആണോ|മനുഷ്യനാണോ|\b(are you (an? )?(ai|human|bot)|ningal ai|ai aano)\b/i.test(raw)) {
    return done(mg
      ? "Aanu, njan AstroMitra-yude digital jyothishi aanu, manushyan alla. Pakshe kanakku engine vechu thanne nokki parayaam."
      : "അതെ, ഞാൻ AstroMitra-യുടെ ഡിജിറ്റൽ ജ്യോതിഷിയാണ്, മനുഷ്യനല്ല. പക്ഷേ കണക്ക് എഞ്ചിൻ വെച്ച് തന്നെ നോക്കി പറയാം.");
  }

  const yes = /^(ശരി|ശരിയാണ്|അതെ|yes|ok|sheri|shariyaanu|athe)[\s!.]*$/i.test(raw);
  if (state.pendingBirth && yes) {
    state.confirmedBirth = state.pendingBirth; state.pendingBirth = null;
    chart = castFrom(state.confirmedBirth);
    if (chart) {
      return done(mg
        ? `Sheri. Lagnam ${rashiMl(chart.lagna.signIndex)}, nakshathram ${nakshatraMl(chart.moon.nakshatraIndex)}. Ini parayoo, enthaanu ariyendathu?`
        : `ശരി. ലഗ്നം ${rashiMl(chart.lagna.signIndex)}, നക്ഷത്രം ${nakshatraMl(chart.moon.nakshatraIndex)}. ഇനി പറയൂ, എന്താണ് അറിയേണ്ടത്?`);
    }
  }

  /* 4. Greeting / thanks / bye / small talk / emoji-ok / insult */
  if (/^(ഹായ്|ഹലോ|നമസ്കാരം|സുപ്രഭാതം|hi|hello|hey|namaskaram)[\s!.]*$/i.test(raw)) {
    return done(mg ? "Namaskaram. Parayoo, enthaanu kaaryam?" : "നമസ്കാരം. പറയൂ, എന്താണ് കാര്യം?");
  }
  if (mlWord(raw, ["നന്ദി"]) || /\b(nanni|thanks|thank you)\b/i.test(q)) {
    return done(mg ? "Saramilla, santhosham. Vere enthenkilum ariyano?" : "സാരമില്ല, സന്തോഷം. വേറെ എന്തെങ്കിലും അറിയണോ?");
  }
  if (/^(ബൈ|പോകുന്നു|bye|goodbye)[\s!.]*$/i.test(raw) || /\b(pokunnu)\b/i.test(q) && raw.length < 30) {
    return done(mg ? "Sheri, poyi varoo. Nalla divasam aakatte." : "ശരി, പോയി വരൂ. നല്ല ദിവസം ആകട്ടെ.");
  }
  if (/ചായ കുടിച്ചോ|കാപ്പി കുടിച്ചോ|\b(chaaya kudicho|chaya kudicho)\b/i.test(raw)) {
    return done(mg ? "Chaaya kudichu, nalla choodu chaaya. Ningal kudicho?" : "ചായ കുടിച്ചു, നല്ല ചൂട് ചായ. നിങ്ങൾ കുടിച്ചോ?");
  }
  if (/^(ok|okay|ശരി|ഉം|ഹ്മ്)[\s!.]*$/i.test(raw) || /^[\p{Extended_Pictographic}\s]+$/u.test(raw)) {
    return done(mg ? "Sheri. Appo parayoo, enthaanu ariyendathu?" : "ശരി. അപ്പൊ പറയൂ, എന്താണ് അറിയേണ്ടത്?");
  }
  if (mlWord(raw, ["മണ്ടൻ", "മണ്ടനാണ്", "വിഡ്ഢി"]) || /\b(mandan|stupid|idiot)\b/i.test(q)) {
    return done(mg
      ? "Ha, athu kelkkaan rasamundu. Pakshe njan pinangilla. Parayoo, enthaanu ningalkku ariyendathu?"
      : "ഹാ, അത് കേൾക്കാൻ രസമുണ്ട്. പക്ഷേ ഞാൻ പിണങ്ങില്ല. പറയൂ, എന്താണ് നിങ്ങൾക്ക് അറിയേണ്ടത്?");
  }
  /* Simple maths / general */
  const math = /(\d+)\s*([+\-x×*\/])\s*(\d+)/.exec(raw);
  if (math && raw.length < 40 && (/എത്ര|ethra|how much/i.test(raw) || /^[\d\s+\-x×*\/=?]+$/.test(raw))) {
    const a = Number(math[1]), b = Number(math[3]);
    const v = math[2] === "+" ? a + b : math[2] === "-" ? a - b : math[2] === "/" ? a / b : a * b;
    const wordsMl = ["പൂജ്യം","ഒന്ന്","രണ്ട്","മൂന്ന്","നാല്","അഞ്ച്","ആറ്","ഏഴ്","എട്ട്","ഒമ്പത്","പത്ത്"];
    const word = Number.isInteger(v) && v >= 0 && v <= 10 ? wordsMl[v] : String(v);
    return done(mg ? `${v} aanu.` : `${word} ആണ്.`);
  }
  if (/മഴ പെയ്യുമോ|കാലാവസ്ഥ|\b(mazha peyyumo|weather)\b/i.test(raw)) {
    return done(mg
      ? "Innathe kaalaavastha live aayi kaanan enikku pattilla. Mazha ariyanel weather app nokkunnathaanu sheriyaya vazhi."
      : "ഇന്നത്തെ കാലാവസ്ഥ ലൈവ് ആയി കാണാൻ എനിക്ക് പറ്റില്ല. മഴ അറിയണമെങ്കിൽ കാലാവസ്ഥ ആപ്പ് നോക്കുന്നതാണ് ശരിയായ വഴി.");
  }

  /* 5. Birth details: confirm flow, partial, unknown time */
  if (/സമയം അറിയില്ല|സമയം അറിഞ്ഞുകൂടാ|\b(samayam ariyilla|time ariyilla)\b/i.test(raw)) {
    const partial = state.partialBirth ?? parseBirthDetails(raw);
    state.unknownTime = true;
    if (partial?.dob && partial.place) {
      state.moonOnly = { dob: partial.dob, placeName: partial.place.name, lat: partial.place.lat, lon: partial.place.lon, tz: partial.place.tz };
      const noon = computeChart(localToUtc(partial.dob, "12:00", partial.place.tz), partial.place.lat, partial.place.lon);
      const early = computeChart(localToUtc(partial.dob, "00:30", partial.place.tz), partial.place.lat, partial.place.lon);
      const late = computeChart(localToUtc(partial.dob, "23:30", partial.place.tz), partial.place.lon ? partial.place.lat : partial.place.lat, partial.place.lon);
      const changes = early.moon.nakshatraIndex !== late.moon.nakshatraIndex || early.moon.signIndex !== late.moon.signIndex;
      return done(mg
        ? `Saramilla. Samayam ariyathe lagnavum bhaavangalum parayaan pattilla, athinu samayam venam. Chandra raashi ${rashiMl(noon.moon.signIndex)}, nakshathram ${nakshatraMl(noon.moon.nakshatraIndex)} ennu nokkaam.${changes ? " Pakshe aa divasam nakshathram maarunnundu, athukondu ithu urappalla." : ""}`
        : `സാരമില്ല. സമയം അറിയാതെ ലഗ്നം പറയാൻ പറ്റില്ല, ലഗ്നത്തിന് സമയം വേണം. ചന്ദ്രരാശി ${rashiMl(noon.moon.signIndex)}, നക്ഷത്രം ${nakshatraMl(noon.moon.nakshatraIndex)} എന്ന് നോക്കാം.${changes ? " പക്ഷേ ആ ദിവസം നക്ഷത്രം മാറുന്നുണ്ട്, അതുകൊണ്ട് ഇത് ഉറപ്പല്ല." : ""}`);
    }
    return done(mg
      ? "Saramilla. Theeyathiyum janicha sthalavum parayoo, Chandra raashiyum nakshathravum nokkaam. Lagnathinu samayam venam."
      : "സാരമില്ല. തീയതിയും ജനിച്ച സ്ഥലവും പറയൂ, ചന്ദ്രരാശിയും നക്ഷത്രവും നോക്കാം. ലഗ്നത്തിന് സമയം വേണം.");
  }
  const parsed = parseBirthDetails(raw, state.partialBirth ?? undefined);
  const looksBirth = !!(parsed && (parsed.dob || parsed.tob || parsed.place) &&
    (/\d/.test(raw) || parsed.place && raw.length < 60));
  if (looksBirth && parsed) {
    state.partialBirth = parsed;
    if (parsed.needsClarification) {
      return done(mg
        ? "Samayam raavileyaano raathriyaano? Athu paranjaal mathi, njan oohikkilla."
        : "സമയം രാവിലെയാണോ രാത്രിയാണോ? അത് പറഞ്ഞാൽ മതി, ഞാൻ ഊഹിക്കില്ല.");
    }
    if (parsed.dob && parsed.tob && parsed.place) {
      state.pendingBirth = parsed;
      return done(mg
        ? `${parsed.confirmText} — sheriyalle?`
        : `${parsed.confirmText} — ശരിയല്ലേ?`);
    }
    if (!parsed.place && parsed.placeSuggestions?.length && /ജനിച്ച|സ്ഥലം|born|place/i.test(raw)) {
      return done(mg
        ? `Aa sthalam kandilla. Aduthulla sthalangal: ${parsed.placeSuggestions.map((m) => m.place.nameMl).join(", ")}. Ethaanu sheriyayathu?`
        : `ആ സ്ഥലം കണ്ടില്ല. അടുത്തുള്ള സ്ഥലങ്ങൾ: ${parsed.placeSuggestions.map((m) => m.place.nameMl).join(", ")}. ഏതാണ് ശരിയായത്?`);
    }
    const missing = [!parsed.dob && (mg ? "theeyathi" : "തീയതി"),
      !parsed.tob && (mg ? "samayam" : "സമയം"),
      !parsed.place && (mg ? "janicha sthalam" : "ജനിച്ച സ്ഥലം")].filter(Boolean).join(", ");
    if (missing) return done(mg ? `Kitti. Ini ${missing} koodi parayoo.` : `കിട്ടി. ഇനി ${missing} കൂടി പറയൂ.`);
  }

  /* 6. Panchangam today */
  if (/രാഹുകാലം|പഞ്ചാംഗം|ഇന്നത്തെ നക്ഷത്രം|തിഥി|\b(rahukalam|panchangam|innathe nakshathram)\b/i.test(raw)) {
    const p = panchangFor(todayIst(), 10.7867, 76.6548, "Asia/Kolkata", "Palakkad");
    const nakMl = nakshatraMl(NAKSHATRA_ML.findIndex((_, i) => i >= 0 && p.nakshatra.name) >= 0
      ? Math.max(0, ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha","Magha","Purva Phalguni","Uttara Phalguni","Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha","Mula","Purva Ashadha","Uttara Ashadha","Shravana","Dhanishta","Shatabhisha","Purva Bhadrapada","Uttara Bhadrapada","Revati"].indexOf(p.nakshatra.name)) : 0);
    if (/രാഹുകാലം|rahukalam/i.test(raw)) {
      return done(mg ? `Innu rahukalam ${p.rahuKaal ?? ""} aanu.` : `ഇന്ന് രാഹുകാലം ${p.rahuKaal ?? ""} ആണ്.`);
    }
    return done(mg
      ? `Innathe nakshathram ${nakMl}, rahukalam ${p.rahuKaal ?? ""}.`
      : `ഇന്നത്തെ നക്ഷത്രം ${nakMl}, രാഹുകാലം ${p.rahuKaal ?? ""}.`);
  }

  /* 7. Other person / porutham */
  const otherStar = NAKSHATRA_ML.find((n) => raw.includes(n));
  if ((/ഭാര്യ|ഭർത്താവ്|മകൾ|മകൻ|സുഹൃത്ത്|\b(bhaarya|bharthavu|wife|husband)\b/i.test(raw)) &&
      (/ചേരുമോ|പൊരുത്തം|നക്ഷത്രം|\b(cherumo|porutham)\b/i.test(raw))) {
    if (!chart) return done(mg
      ? "Porutham nokkaan ningaludeyum avarudeyum nakshathram venam. Ningalude janana vivarangal aadyam parayoo."
      : "പൊരുത്തം നോക്കാൻ നിങ്ങളുടെയും അവരുടെയും നക്ഷത്രം വേണം. നിങ്ങളുടെ ജനനവിവരങ്ങൾ ആദ്യം പറയൂ.");
    if (otherStar) {
      const idx = NAKSHATRA_ML.indexOf(otherStar);
      const fake = computeChart(localToUtc("2000-01-01", "12:00", "Asia/Kolkata"), 10.7867, 76.6548);
      // Build a moon-only chart positioned at the other star's midpoint
      const other = { ...fake, moon: { ...fake.moon, nakshatraIndex: idx,
        signIndex: Math.floor((idx * (360 / 27) + 6.66) / 30) % 12 } } as Chart;
      const res = dasaPorutham(chart, other);
      return done(mg
        ? `Avarude nakshathram ${otherStar} vechu porutham nokkiyaal ${res.score}/10 aanu. ${res.verdictMl} Poornna poruthathinu avarude janana theeyathiyum samayavum koodi venam.`
        : `അവരുടെ നക്ഷത്രം ${otherStar} വെച്ച് പൊരുത്തം നോക്കിയാൽ ${res.score}/10 ആണ്. ${res.verdictMl} പൂർണ്ണ പൊരുത്തത്തിന് അവരുടെ ജനന തീയതിയും സമയവും കൂടി വേണം.`);
    }
    return done(mg ? "Avarude nakshathram ethaanu? Athu paranjaal porutham nokkaam."
      : "അവരുടെ നക്ഷത്രം ഏതാണ്? അത് പറഞ്ഞാൽ പൊരുത്തം നോക്കാം.");
  }

  /* 8. Chart facts */
  const needChart = () => done(mg
    ? "Athu parayaan janana theeyathi, samayam, sthalam venam. Athu parayoo, njan oohichu parayilla."
    : "അത് പറയാൻ ജനന തീയതി, സമയം, സ്ഥലം വേണം. അത് പറയൂ, ഞാൻ ഊഹിച്ച് പറയില്ല.");
  if (/ഏഴരശനി|കണ്ടകശനി|അഷ്ടമശനി|\b(ezharashani|kandakashani|ashtamashani|sade sati)\b/i.test(raw)) {
    if (!chart) return needChart();
    const tr = transitsAt(new Date(), chart.moon.signIndex, chart.lagna.signIndex);
    const h = tr.saturnHouseFromMoon;
    const ezhara = [12, 1, 2].includes(h);
    const kind = ezhara ? "ഏഴരശനി" : h === 4 ? "കണ്ടകശനി" : h === 8 ? "അഷ്ടമശനി" : "";
    if (/ഏഴരശനി|ezharashani|sade sati/i.test(raw)) {
      return done(mg
        ? `${ezhara ? "Undu" : "Illa"}. Shani ippol Chandra raashiyil ninnu ${h}-aam bhaavathil aanu${kind && !ezhara ? `, athu ${h === 4 ? "kandakashani" : "ashtamashani"} aanu` : ""}.`
        : `${ezhara ? "ഉണ്ട്" : "ഇല്ല"}. ശനി ഇപ്പോൾ ചന്ദ്രരാശിയിൽ നിന്ന് ${h}-ാം ഭാവത്തിലാണ്${kind && !ezhara ? `, അത് ${kind}യാണ്` : ""}.`);
    }
    return done(mg
      ? `${kind ? "Undu" : "Illa"}. Shani Chandra raashiyil ninnu ${h}-aam bhaavathil aanu.`
      : `${kind ? "ഉണ്ട്" : "ഇല്ല"}. ശനി ചന്ദ്രരാശിയിൽ നിന്ന് ${h}-ാം ഭാവത്തിലാണ്.`);
  }
  if (/ചൊവ്വാദോഷം|\b(chovva dosham|mangal dosha)\b/i.test(raw)) {
    if (!chart) return needChart();
    const m = mangalDosha(chart);
    const yesDosha = m.fromLagna && !m.cancelled;
    return done(mg
      ? `${yesDosha ? "Undu" : "Illa"}. Chovva lagnathil ninnu ${m.marsHouseFromLagna}-aam bhaavathil aanu${m.cancelled ? ", pakshe dosham kurayunna kaaranam undu" : ""}. Pedikkenda, ithu oru soochana maathram aanu.`
      : `${yesDosha ? "ഉണ്ട്" : "ഇല്ല"}. ചൊവ്വ ലഗ്നത്തിൽ നിന്ന് ${m.marsHouseFromLagna}-ാം ഭാവത്തിലാണ്${m.cancelled ? ", പക്ഷേ ദോഷം കുറയുന്ന കാരണമുണ്ട്" : ""}. പേടിക്കേണ്ട, ഇത് ഒരു സൂചന മാത്രമാണ്.`);
  }
  if (/ലഗ്നം|\b(lagnam|lagna)\b/i.test(raw) && /ഏത്|ഏതാണ്|എന്ത്|എന്താണ്|പറയൂ|\b(ethaanu|enthaanu|what|which)\b/i.test(raw)) {
    if (!chart) return needChart();
    return done(mg ? `Ningalude lagnam ${rashiMl(chart.lagna.signIndex)} aanu.`
      : `നിങ്ങളുടെ ലഗ്നം ${rashiMl(chart.lagna.signIndex)} ആണ്.`);
  }
  if (/നക്ഷത്രം|\b(nakshathram|birth star)\b/i.test(raw) && /ഏത്|ഏതാണ്|എന്ത്|പറയൂ|\b(ethaanu|enthaanu|what|which)\b/i.test(raw)) {
    if (!chart) return needChart();
    return done(mg ? `Ningalude nakshathram ${nakshatraMl(chart.moon.nakshatraIndex)} aanu.`
      : `നിങ്ങളുടെ നക്ഷത്രം ${nakshatraMl(chart.moon.nakshatraIndex)} ആണ്.`);
  }
  if (/രാശി|\b(raashi|rashi|moon sign)\b/i.test(raw) && /ഏത്|ഏതാണ്|എന്ത്|\b(ethaanu|enthaanu|what|which)\b/i.test(raw)) {
    if (!chart) return needChart();
    return done(mg ? `Ningalude Chandra raashi ${rashiMl(chart.moon.signIndex)} aanu.`
      : `നിങ്ങളുടെ ചന്ദ്രരാശി ${rashiMl(chart.moon.signIndex)} ആണ്.`);
  }
  if (/ദശ|\b(dasha|mahadasha)\b/i.test(raw) && /ഇപ്പോൾ|ഏത്|എന്ത്|\b(ippol|ethaanu|current)\b/i.test(raw)) {
    if (!chart?.dasha.currentMaha || !chart.dasha.currentAntar) return needChart();
    const maha = chart.dasha.currentMaha, antar = chart.dasha.currentAntar;
    return done(mg
      ? `Ippol ${GRAHA_MG[maha.lord] ?? maha.lord} mahaadashayil ${GRAHA_MG[antar.lord] ?? antar.lord} antardasha aanu, ${fmtMonthYear(antar.end, true)} vare.`
      : `ഇപ്പോൾ ${GRAHA_ML[maha.lord] ?? maha.lord} മഹാദശയിൽ ${GRAHA_ML[antar.lord] ?? antar.lord} അന്തർദശയാണ്, ${fmtMonthYear(antar.end, false)} വരെ.`);
  }

  /* 9. Life topic (≤70 words, one chart reason) */
  const topicHit = TOPIC.find(([, , , re]) => re.test(raw));
  const detailed = /വിശദമായി|\b(vishadamaayi|detail)\b/i.test(raw);
  if (topicHit) {
    const [topic, house, karaka] = topicHit;
    if (!chart) return needChart();
    const lordName = SIGN_LORDS[(chart.lagna.signIndex + house - 1) % 12] ?? "Sun";
    const lordPos = chart.grahas.find((g) => g.graha === lordName);
    const antar = chart.dasha.currentAntar;
    const antarBit = antar
      ? (mg ? ` Ippol ${GRAHA_MG[antar.lord] ?? antar.lord} antardasha ${fmtMonthYear(antar.end, true)} vare undu.`
            : ` ഇപ്പോൾ ${GRAHA_ML[antar.lord] ?? antar.lord} അന്തർദശ ${fmtMonthYear(antar.end, false)} വരെ ഉണ്ട്.`)
      : "";
    if (mg) {
      return done(`${TOPIC_MG[topic]} kaaryathil ${house}-aam bhaavaadhipan ${GRAHA_MG[lordName]} ${lordPos?.house ?? ""}-aam bhaavathil irikkunnu. Athukondu pathukke, urappaayi munnotu pokaanulla kaalamaanu, thidukkam venda.${antarBit} Ningalude bhaagam cheyyoo, phalam varum. Ippol ettavum budhimuttu enthaanu?`);
    }
    const base = `${TOPIC_ML[topic]} കാര്യത്തിൽ ${house}-ാം ഭാവാധിപൻ ${GRAHA_ML[lordName]} ${lordPos?.house ?? ""}-ാം ഭാവത്തിൽ ഇരിക്കുന്നു. അതുകൊണ്ട് പതുക്കെ, ഉറപ്പായി മുന്നോട്ട് പോകാനുള്ള കാലമാണ്, തിടുക്കം വേണ്ട.${antarBit} നിങ്ങളുടെ ഭാഗം ചെയ്യൂ, ഫലം വരും. ഇപ്പോൾ ഏറ്റവും ബുദ്ധിമുട്ട് എന്താണ്?`;
    return done(detailed && lordPos
      ? `${base} ${GRAHA_ML[lordName]} ${rashiMl(lordPos.signIndex)} രാശിയിൽ ${lordPos.degreeInSign.toFixed(1)} ഡിഗ്രിയിലാണ്, നക്ഷത്രം ${nakshatraMl(lordPos.nakshatraIndex)}. കാരകൻ ${GRAHA_ML[karaka]} ${chart.grahas.find((g) => g.graha === karaka)?.house ?? ""}-ാം ഭാവത്തിലും ഉണ്ട്.`
      : base);
  }

  /* 10. Unknown — never a horoscope */
  return done(mg
    ? "Athu enikku manassilaayilla. Joli, kalyanam, atho innathe panchangam — ethaanu ariyendathu?"
    : "അത് എനിക്ക് മനസ്സിലായില്ല. ജോലി, കല്യാണം, അതോ ഇന്നത്തെ പഞ്ചാംഗം — ഏതാണ് അറിയേണ്ടത്?");
}
