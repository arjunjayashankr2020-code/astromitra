/* Guruji voice: Malayalam text-to-speech + Malayalam voice input.
 *
 * Delivery: a deep, authoritative, cinematic Malayalam elder — slow
 * (base rate 0.85, pitch 0.8), spoken in short bursts with real pauses
 * and per-burst prosody (see deliveryPlan): a teasing/slang line drops
 * slower and lower with a longer beat after it, a rhetorical question
 * rises, reassurance softens. Text is shaped for the ear first
 * (shapeForSpeech): ellipses/dashes become pause beats and slang tails
 * (കേട്ടോ, അല്ലേ?, മനസ്സിലായോ?) get a stress pause before them.
 * preferring a male ml-IN voice when the device offers one. This is a
 * generic elder delivery style, not an imitation of any real person;
 * the actual timbre depends on the Malayalam voice installed on the
 * user's device (Web Speech API). Fully guarded — no Malayalam voice
 * or no recognition degrades gracefully to text.
 *
 * Spoken text conversion: degrees/minutes, dates, money, percents and
 * plain numbers are read out in Malayalam words, symbols that sound
 * bad aloud are stripped, and Manglish (romanised Malayalam) replies
 * are transliterated to Malayalam script so the ml-IN voice can
 * actually pronounce them. */

export interface VoiceLike { lang: string; name: string; default?: boolean }

/* Known male Malayalam TTS voices first (e.g. Microsoft Midhun ml-IN),
 * then any voice whose name says male/deep, avoiding female voices. */
const MALE_HINTS = /midhun|male|man\b|deep|bass|baritone|പുരുഷ/i;
const FEMALE_HINTS = /sobhana|female|woman|girl|സ്ത്രീ/i;

/** Pick the best Malayalam voice: ml-IN, male/deep preferred. */
export function pickMalayalamVoice<T extends VoiceLike>(voices: T[]): T | null {
  const ml = voices.filter((v) => /^ml([-_]|$)/i.test(v.lang));
  if (!ml.length) return null;
  const score = (v: T) =>
    (/^ml[-_]IN/i.test(v.lang) ? 4 : 0) +
    (MALE_HINTS.test(v.name) ? 3 : 0) +
    (FEMALE_HINTS.test(v.name) ? -3 : 0) +
    (v.default ? 1 : 0);
  return [...ml].sort((a, b) => score(b) - score(a))[0] ?? null;
}

/* ---------------- Malayalam number words ---------------- */
const ONES = ["പൂജ്യം", "ഒന്ന്", "രണ്ട്", "മൂന്ന്", "നാല്", "അഞ്ച്", "ആറ്", "ഏഴ്", "എട്ട്", "ഒമ്പത്",
  "പത്ത്", "പതിനൊന്ന്", "പന്ത്രണ്ട്", "പതിമൂന്ന്", "പതിനാല്", "പതിനഞ്ച്", "പതിനാറ്", "പതിനേഴ്", "പതിനെട്ട്", "പത്തൊമ്പത്"];
const TENS = ["", "", "ഇരുപത്", "മുപ്പത്", "നാൽപ്പത്", "അമ്പത്", "അറുപത്", "എഴുപത്", "എൺപത്", "തൊണ്ണൂറ്"];
const TENS_JOIN = ["", "", "ഇരുപത്തി", "മുപ്പത്തി", "നാൽപ്പത്തി", "അമ്പത്തി", "അറുപത്തി", "എഴുപത്തി", "എൺപത്തി", "തൊണ്ണൂറ്റി"];
const HUNDREDS = ["", "നൂറ്", "ഇരുനൂറ്", "മുന്നൂറ്", "നാനൂറ്", "അഞ്ഞൂറ്", "അറുനൂറ്", "എഴുനൂറ്", "എണ്ണൂറ്", "തൊള്ളായിരം"];
const HUNDREDS_JOIN = ["", "നൂറ്റി", "ഇരുനൂറ്റി", "മുന്നൂറ്റി", "നാനൂറ്റി", "അഞ്ഞൂറ്റി", "അറുനൂറ്റി", "എഴുനൂറ്റി", "എണ്ണൂറ്റി", "തൊള്ളായിരത്തി"];

/* Ones as they join after a tens/hundreds stem (sandhi):
 * ഇരുപത്തിയേഴ്, മുപ്പത്തിയാറ്, തൊണ്ണൂറ്റിയൊമ്പത് … */
const ONES_JOIN = ["", "യൊന്ന്", "രണ്ട്", "മൂന്ന്", "നാല്", "അഞ്ച്", "യാറ്", "യേഴ്", "യെട്ട്", "യൊമ്പത്"];
const ORDINALS = ["", "ഒന്നാം", "രണ്ടാം", "മൂന്നാം", "നാലാം", "അഞ്ചാം", "ആറാം", "ഏഴാം", "എട്ടാം", "ഒമ്പതാം", "പത്താം", "പതിനൊന്നാം", "പന്ത്രണ്ടാം"];
export const ordinalMalayalam = (n: number) => ORDINALS[n] ?? `${numberToMalayalam(n)}ാം`;

/** Integer 0..99999 in Malayalam words (spoken form). */
export function numberToMalayalam(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n < 20) return ONES[n]!;
  if (n < 100) {
    const t = Math.floor(n / 10), r = n % 10;
    return r === 0 ? TENS[t]! : `${TENS_JOIN[t]}${ONES_JOIN[r]}`;
  }
  if (n < 1000) {
    const h = Math.floor(n / 100), r = n % 100;
    return r === 0 ? HUNDREDS[h]! : `${HUNDREDS_JOIN[h]}${numberToMalayalam(r)}`;
  }
  if (n < 100000) {
    const th = Math.floor(n / 1000), r = n % 1000;
    const head = th === 1 ? "ആയിരം" : th === 2 ? "രണ്ടായിരം" : `${numberToMalayalam(th)} ആയിരം`;
    if (r === 0) return head;
    const headJoin = th === 1 ? "ആയിരത്തി" : th === 2 ? "രണ്ടായിരത്തി" : `${numberToMalayalam(th)} ആയിരത്തി`;
    return `${headJoin} ${numberToMalayalam(r)}`;
  }
  return String(n).split("").map((d) => ONES[Number(d)]).join(" ");
}

const MONTHS_ML = ["ജനുവരി", "ഫെബ്രുവരി", "മാർച്ച്", "ഏപ്രിൽ", "മേയ്", "ജൂൺ",
  "ജൂലൈ", "ഓഗസ്റ്റ്", "സെപ്റ്റംബർ", "ഒക്ടോബർ", "നവംബർ", "ഡിസംബർ"];
const MONTHS_EN = ["january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december"];

/* ---------------- Manglish -> Malayalam script ----------------
 * Small phonetic transliterator so an ml-IN voice can pronounce
 * romanised Malayalam replies. Approximate by design; known astrology
 * words are mapped exactly first. */
const MANGLISH_WORDS: Record<string, string> = {
  guruji: "ഗുരുജി", jathakam: "ജാതകം", lagnam: "ലഗ്നം", raashi: "രാശി", nakshathram: "നക്ഷത്രം",
  dasha: "ദശ", mahadasha: "മഹാദശ", antardasha: "അന്തർദശ", bhaavam: "ഭാവം", bhaavathil: "ഭാവത്തിൽ",
  chandran: "ചന്ദ്രൻ", suryan: "സൂര്യൻ", shani: "ശനി", vyazham: "വ്യാഴം", chovva: "ചൊവ്വ",
  budhan: "ബുധൻ", shukran: "ശുക്രൻ", rahu: "രാഹു", kethu: "കേതു", kelkku: "കേൾക്കൂ",
  saramilla: "സാരമില്ല", alle: "അല്ലേ", ketto: "കേട്ടോ", parayoo: "പറയൂ", namaskaram: "നമസ്കാരം",
  navamsam: "നവാംശം", navamsathil: "നവാംശത്തിൽ", porutham: "പൊരുത്തം", dosham: "ദോഷം",
  parihaaram: "പരിഹാരം", kalyanam: "കല്യാണം", joli: "ജോലി", panam: "പണം", veedu: "വീട്",
  ningalude: "നിങ്ങളുടെ", ningalkku: "നിങ്ങൾക്ക്", ningal: "നിങ്ങൾ", njan: "ഞാൻ", ente: "എന്റെ",
  enikku: "എനിക്ക്", athu: "അത്", ithu: "ഇത്", enthaanu: "എന്താണ്", eppol: "എപ്പോൾ",
  engane: "എങ്ങനെ", ariyamo: "അറിയാമോ", manassil: "മനസ്സിൽ", manassu: "മനസ്സ്",
  vishamam: "വിഷമം", kaaryam: "കാര്യം", samayam: "സമയം", ippol: "ഇപ്പോൾ", pinne: "പിന്നെ",
  appol: "അപ്പോൾ", enthukondu: "എന്തുകൊണ്ട്", aano: "ആണോ", aanu: "ആണ്", undo: "ഉണ്ടോ",
  illa: "ഇല്ല", venam: "വേണം", venda: "വേണ്ട", cheyyoo: "ചെയ്യൂ", cheyyum: "ചെയ്യും",
  nokkaam: "നോക്കാം", parayaam: "പറയാം", kelkkaan: "കേൾക്കാൻ", irikku: "ഇരിക്കൂ",
  varoo: "വരൂ", thudangaam: "തുടങ്ങാം", kazhinju: "കഴിഞ്ഞു", nannaayi: "നന്നായി",
  shariyaayi: "ശരിയായി", krithyamaayi: "കൃത്യമായി", pathukke: "പതുക്കെ", urappode: "ഉറപ്പോടെ",
  adhipan: "അധിപൻ", kaarakan: "കാരകൻ", grahangal: "ഗ്രഹങ്ങൾ", chandraraashi: "ചന്ദ്രരാശി",
  raashiyil: "രാശിയിൽ", dashayil: "ദശയിൽ", antardashayil: "അന്തർദശയിൽ",
  mahadashayil: "മഹാദശയിൽ", bhaavangalaanu: "ഭാവങ്ങളാണ്", nokkunnathu: "നോക്കുന്നത്",
  irikkunnathu: "ഇരിക്കുന്നത്", nadakkunnathu: "നടക്കുന്നത്", paranjathu: "പറഞ്ഞത്",
  chodikkunnathu: "ചോദിക്കുന്നത്", aagrahikkunnathu: "ആഗ്രഹിക്കുന്നത്", thonnunnu: "തോന്നുന്നു",
  manassilaayo: "മനസ്സിലായോ", manassilaayi: "മനസ്സിലായി", kuricheduthu: "കുറിച്ചെടുത്തു",
  thayyaaraayi: "തയ്യാറായി", aavashyamundu: "ആവശ്യമുണ്ട്", sathyamaayi: "സത്യമായി",
  sathyasandhamaayi: "സത്യസന്ധമായി", shaanthamaayi: "ശാന്തമായി", mriduvaayi: "മൃദുവായി",
  paaramparyam: "പാരമ്പര്യം", paramparagathamaayi: "പരമ്പരാഗതമായി", jeevitham: "ജീവിതം",
  jeevithathinte: "ജീവിതത്തിന്റെ", kudumbam: "കുടുംബം", aarogyam: "ആരോഗ്യം",
  vyaapaaram: "വ്യാപാരം", pranayam: "പ്രണയം", padanam: "പഠനം", videsham: "വിദേശം",
  swathu: "സ്വത്ത്", kadam: "കടം", varumaanam: "വരുമാനം", chelavu: "ചെലവ്",
  // Slang (see src/local/slang.ts lexicon) — exact spoken forms for TTS.
  mone: "മോനേ", kuttee: "കുട്ടീ", chekka: "ചെക്കാ", payya: "പയ്യാ",
  alleda: "അല്ലേടാ", enthaada: "എന്താടാ", chumma: "ചുമ്മാ", veruthe: "വെറുതെ",
  thallu: "തള്ള്", thallalle: "തള്ളല്ലേ", scene: "സീൻ", pani: "പണി",
  kittum: "കിട്ടും", adipoli: "അടിപൊളി", kidu: "കിടു", poli: "പൊളി",
  thakarpan: "തകർപ്പൻ", van: "വൻ", best: "ബെസ്റ്റ്", super: "സൂപ്പർ",
  athokke: "അതൊക്കെ", shariyaakum: "ശരിയാകും", shariyaakkam: "ശരിയാക്കാം",
  vittakke: "വിട്ടേക്ക്", tension: "ടെൻഷൻ", adikkenda: "അടിക്കേണ്ട",
  relax: "റിലാക്സ്", free: "ഫ്രീ", aaku: "ആകൂ", kaashu: "കാശ്",
  kettu: "കെട്ട്", pennu: "പെണ്ണ്", cherukkan: "ചെറുക്കൻ",
  veettukaar: "വീട്ടുകാർ", naattukaar: "നാട്ടുകാർ", appo: "അപ്പൊ",
  ippo: "ഇപ്പൊ", okke: "ഒക്കെ", athreyullu: "അത്രേയുള്ളൂ",
  athalle: "അതല്ലേ", paranjaal: "പറഞ്ഞാൽ", manassilaakumo: "മനസ്സിലാകുമോ",
  karimbana: "കരിമ്പന", vayal: "വയൽ", chaayakkada: "ചായക്കട",
  chaaya: "ചായ", kudicho: "കുടിച്ചോ", poye: "പോയേ", onnu: "ഒന്ന്",
};
const CONS: Array<[string, string]> = [
  ["ksh", "ക്ഷ"], ["ng", "ങ"], ["nj", "ഞ"], ["kh", "ഖ"], ["gh", "ഘ"], ["ch", "ച"], ["jh", "ഝ"],
  ["th", "ത"], ["dh", "ധ"], ["ph", "ഫ"], ["bh", "ഭ"], ["sh", "ശ"], ["zh", "ഴ"], ["tt", "ട്ട"],
  ["nn", "ണ്ണ"], ["ll", "ള്ള"], ["k", "ക"], ["g", "ഗ"], ["c", "ച"], ["j", "ജ"], ["t", "ട"],
  ["d", "ഡ"], ["n", "ന"], ["p", "പ"], ["b", "ബ"], ["m", "മ"], ["y", "യ"], ["r", "ര"],
  ["l", "ല"], ["v", "വ"], ["w", "വ"], ["s", "സ"], ["h", "ഹ"], ["f", "ഫ"], ["z", "സ"], ["q", "ക"], ["x", "ക്സ"],
];
const VOWELS: Array<[string, string, string]> = [
  // roman, independent, sign
  ["aa", "ആ", "ാ"], ["ee", "ഈ", "ീ"], ["oo", "ഊ", "ൂ"], ["ai", "ഐ", "ൈ"], ["au", "ഔ", "ൗ"],
  ["a", "അ", ""], ["i", "ഇ", "ി"], ["u", "ഉ", "ു"], ["e", "എ", "െ"], ["o", "ഒ", "ൊ"],
];
function transliterateWord(word: string): string {
  const lower = word.toLowerCase();
  if (MANGLISH_WORDS[lower]) return MANGLISH_WORDS[lower]!;
  let out = "", i = 0, pendingCons = false;
  while (i < lower.length) {
    const rest = lower.slice(i);
    const v = VOWELS.find(([r]) => rest.startsWith(r));
    if (v && (!pendingCons || v[0] !== "a" || true)) {
      if (pendingCons) { out += v[2]; pendingCons = false; }
      else out += v[1];
      i += v[0].length;
      continue;
    }
    const c = CONS.find(([r]) => rest.startsWith(r));
    if (c) {
      if (pendingCons) out += "്";
      out += c[1]; pendingCons = true; i += c[0].length;
      continue;
    }
    i += 1;
  }
  if (pendingCons) out += "്";
  return out || word;
}
export function manglishToMalayalam(text: string): string {
  return text.replace(/[A-Za-z]+/g, (w) => transliterateWord(w));
}

/* ---------------- Spoken-text conversion ---------------- */
/** Convert display text into text an ml-IN voice reads naturally. */
export function cleanForSpeech(text: string): string {
  let t = text;
  // Dates first: 15/1/2027, 2027-01-15, "15 January 2027", "15 ജനുവരി 2027"
  t = t.replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (_, y, m, d) =>
    `${numberToMalayalam(Number(d))} ${MONTHS_ML[Number(m) - 1] ?? ""} ${numberToMalayalam(Number(y))}`);
  t = t.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (_, d, m, y) =>
    `${numberToMalayalam(Number(d))} ${MONTHS_ML[Number(m) - 1] ?? ""} ${numberToMalayalam(Number(y))}`);
  t = t.replace(/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/gi,
    (_, d, mon, y) => `${numberToMalayalam(Number(d))} ${MONTHS_ML[MONTHS_EN.indexOf(String(mon).toLowerCase())]} ${numberToMalayalam(Number(y))}`);
  t = t.replace(new RegExp(`\\b(\\d{1,2})\\s+(${MONTHS_ML.join("|")})\\s+(\\d{4})`, "g"),
    (_, d, mon, y) => `${numberToMalayalam(Number(d))} ${mon} ${numberToMalayalam(Number(y))}`);
  // Degrees: 23°13′24″ / 23°13' / 23.5° / 23°
  t = t.replace(/(\d+(?:\.\d+)?)\s*°\s*(\d+)\s*[′']\s*(\d+)\s*[″"]/g, (_, d, m, s) =>
    `${numberToMalayalam(Math.floor(Number(d)))} ഡിഗ്രി ${numberToMalayalam(Number(m))} മിനിറ്റ് ${numberToMalayalam(Number(s))} സെക്കൻഡ്`);
  t = t.replace(/(\d+(?:\.\d+)?)\s*°\s*(\d+)\s*[′']/g, (_, d, m) =>
    `${numberToMalayalam(Math.floor(Number(d)))} ഡിഗ്രി ${numberToMalayalam(Number(m))} മിനിറ്റ്`);
  t = t.replace(/(\d+)\.(\d+)\s*°/g, (_, d, f) =>
    `${numberToMalayalam(Number(d))} ദശാംശം ${String(f).split("").map((x) => numberToMalayalam(Number(x))).join(" ")} ഡിഗ്രി`);
  t = t.replace(/(\d+)\s*°/g, (_, d) => `${numberToMalayalam(Number(d))} ഡിഗ്രി`);
  // Money / percent / house ordinals like 10-ാം, 7-aam
  t = t.replace(/₹\s*([\d,]+)/g, (_, n) => `${numberToMalayalam(Number(String(n).replace(/,/g, "")))} രൂപ`);
  t = t.replace(/(\d+(?:\.\d+)?)\s*%/g, (_, n) => `${numberToMalayalam(Math.floor(Number(n)))} ശതമാനം`);
  t = t.replace(/(\d+)\s*-\s*ാം/g, (_, n) => ordinalMalayalam(Number(n)));
  t = t.replace(/(\d+)\s*-\s*aam\b/gi, (_, n) => ordinalMalayalam(Number(n)));
  // Decimals then plain integers
  t = t.replace(/\b(\d+)\.(\d+)\b/g, (_, a, b) =>
    `${numberToMalayalam(Number(a))} ദശാംശം ${String(b).split("").map((x) => numberToMalayalam(Number(x))).join(" ")}`);
  t = t.replace(/\b\d[\d,]*\b/g, (n) => numberToMalayalam(Number(n.replace(/,/g, ""))));
  // Symbols / markdown / emoji that sound bad read aloud
  t = t
    .replace(/[*_#>`~|]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/[()[\]{}]/g, ", ")
    // Dashes/ellipses are delivery beats, not punctuation noise: keep
    // them as a spoken pause (…), the way Guruji actually stops.
    .replace(/\s*[—–]\s*/g, " … ")
    .replace(/\.{3,}/g, "…")
    .replace(/\s+/g, " ")
    .replace(/,\s*,/g, ",")
    .trim();
  // Romanised Malayalam (Manglish) -> Malayalam script for the voice.
  // Only when the text is mostly Latin letters (a Manglish reply);
  // a stray English loanword in Malayalam text is left alone.
  const latin = (t.match(/[A-Za-z]/g) ?? []).length;
  const malayalam = (t.match(/[\u0D00-\u0D7F]/g) ?? []).length;
  if (latin > 12 && latin > malayalam) t = manglishToMalayalam(t);
  return t;
}

/** Split into sentences for queued, paused delivery. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?।…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/* ---------------- Exact spoken delivery ----------------
 * Guruji does not read paragraphs; he talks in short bursts, stops,
 * lets a teasing line land, then asks the question. deliveryPlan()
 * turns a reply into that queue: each burst carries its own rate,
 * pitch and the pause after it.
 *
 *  kind        rate  pitch  pause-after   why
 *  statement   0.85  0.80   300ms         elder base delivery
 *  teasing     0.78  0.72   540ms         slang/sarcasm: slower, lower,
 *                                         long beat so it lands
 *  question    0.88  0.90   460ms         rhetorical rise (അല്ലേ? കേട്ടോ?)
 *  reassure    0.80  0.76   500ms         soft, unhurried (സാരമില്ല…)
 *  praise      0.90  0.86   420ms         a little lift (അടിപൊളി!)
 * Short bursts (<4 words) get +120ms pause: the elder's full stop. */
export type BurstKind = "statement" | "teasing" | "question" | "reassure" | "praise";
export interface DeliveryBurst { text: string; kind: BurstKind; rate: number; pitch: number; pauseAfterMs: number }

const TEASE_RE = /തള്ളല്ലേ|ചുമ്മാ|വെറുതെ|പണി കിട്ടും|ഒന്ന് പോയേ|എന്താടാ|അല്ലേടാ|ചെക്കാ|പയ്യാ|സീൻ|അതല്ലേ ഞാൻ പറഞ്ഞത്|thallalle|chumma|veruthe|pani kittum|enthaada|alleda|scene/i;
const REASSURE_RE = /സാരമില്ല|ടെൻഷൻ അടിക്കേണ്ട|അതൊക്കെ ശരിയാകും|വിട്ടേക്ക്|റിലാക്സ്|ഫ്രീ ആകൂ|saramilla|tension adikkenda|athokke shariyaakum|vittakke|relax/i;
const PRAISE_RE = /അടിപൊളി|കിടു|പൊളി|തകർപ്പൻ|ബെസ്റ്റ്|സൂപ്പർ|adipoli|kidu|thakarpan/i;

export function classifyBurst(text: string): BurstKind {
  if (/[?？]\s*$/.test(text.trim())) return "question";
  if (TEASE_RE.test(text)) return "teasing";
  if (PRAISE_RE.test(text)) return "praise";
  if (REASSURE_RE.test(text)) return "reassure";
  return "statement";
}

const BURST_PROSODY: Record<BurstKind, { rate: number; pitch: number; pauseAfterMs: number }> = {
  statement: { rate: 0.85, pitch: 0.80, pauseAfterMs: 300 },
  teasing:   { rate: 0.78, pitch: 0.72, pauseAfterMs: 540 },
  question:  { rate: 0.88, pitch: 0.90, pauseAfterMs: 460 },
  reassure:  { rate: 0.80, pitch: 0.76, pauseAfterMs: 500 },
  praise:    { rate: 0.90, pitch: 0.86, pauseAfterMs: 420 },
};

/** Shape display text for the ear: stress pause before slang tails and
 * rhetorical tags, so കേട്ടോ / അല്ലേ? / മനസ്സിലായോ? land as beats. */
export function shapeForSpeech(text: string): string {
  return text
    .replace(/([^…,.!?])\s+(കേട്ടോ|അല്ലേ\?|മനസ്സിലായോ\?|അത്രേയുള്ളൂ\.?|ketto|alle\?|manassilaayo\?)/gi, "$1 … $2")
    .replace(/\s+/g, " ")
    .trim();
}

/** Full delivery queue for a reply: spoken-form bursts + prosody.
 * Long sentences are cut at clause beats (… — , ;) into short bursts
 * the way an elder actually breathes; numbers/dates/degrees are
 * already spoken-form via cleanForSpeech. */
export function deliveryPlan(text: string): DeliveryBurst[] {
  const spoken = shapeForSpeech(cleanForSpeech(text));
  const bursts: DeliveryBurst[] = [];
  for (const sentence of splitSentences(spoken)) {
    const clauses = sentence
      .split(/(?<=…)\s+|(?<=,)\s+(?=[^,]{12,})/)
      .map((c) => c.trim()).filter(Boolean);
    for (const clause of clauses.length ? clauses : [sentence]) {
      const kind = classifyBurst(clause);
      const base = BURST_PROSODY[kind];
      const words = clause.split(/\s+/).filter(Boolean).length;
      bursts.push({
        text: clause, kind, rate: base.rate, pitch: base.pitch,
        pauseAfterMs: base.pauseAfterMs + (words < 4 ? 120 : 0),
      });
    }
  }
  return bursts;
}

export const ttsSupported = (): boolean =>
  typeof window !== "undefined" && "speechSynthesis" in window &&
  typeof window.SpeechSynthesisUtterance === "function";

export const recognitionSupported = (): boolean =>
  typeof window !== "undefined" &&
  Boolean((window as unknown as Record<string, unknown>).SpeechRecognition ||
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition);

/* Deep elder delivery constants (generic style, device voice timbre).
 * Per-burst prosody lives in BURST_PROSODY above; these are the base. */
export const GURUJI_RATE = 0.85;
export const GURUJI_PITCH = 0.8;

/* ---------------- iOS/Android speech engine ----------------
 * Why Guruji was silent on iPhone (v0.11.0): the greeting was spoken
 * from a setTimeout after mount (not a user gesture — iOS Safari drops
 * speechSynthesis.speak() outside a gesture, silently), and when the
 * voice list was still empty speakMalayalam waited up to 600ms for
 * voiceschanged, guaranteeing it left the gesture. It also called
 * cancel() immediately before every speak (iOS drops the utterance
 * that follows a same-tick cancel), kept no reference to utterances
 * (GC can collect them mid-speech, so onend never fires and the queue
 * stalls), and had no timeout if onend never arrived.
 *
 * This engine fixes all of that:
 *  - unlockVoice() must be called inside a tap handler: it resumes the
 *    synth and speaks a silent utterance, which unlocks TTS for the
 *    rest of the session on iOS.
 *  - The first burst is spoken synchronously — never waits for voices.
 *  - cancel() only when a real queue is actually speaking, followed by
 *    a short beat; never when idle.
 *  - Every utterance is retained until onend/onerror/timeout.
 *  - Each burst advances on onend, on error, on a no-start timeout
 *    (iOS silent drop) or on an estimated-duration timeout (missing
 *    onend) — the queue can never stall.
 *  - synth.resume() runs periodically while speaking (Chrome pauses
 *    long speech; iOS can leave the synth paused after interruptions).
 *  - No Malayalam voice on the device: still speak, with the default
 *    voice and lang ml-IN, instead of staying silent. The UI shows a
 *    hint + help sheet (hasMalayalamVoice) so the user can install one.
 *  - A generation counter makes callbacks from a stopped/replaced
 *    queue no-ops. */

let speaking = false;
let generation = 0;
let unlocked = false;
const activeUtterances = new Set<object>();
let unlockUtterance: object | null = null;
const pendingTimers = new Set<number>();
let resumeTimer: number | null = null;
let voicesCache: VoiceLike[] = [];
let voicesPrimed = false;
const voiceSubscribers = new Set<() => void>();

export const isSpeaking = () => speaking;
export const voiceUnlocked = () => unlocked;
/** Retained-utterance count (diagnostics/tests: proves no GC drop). */
export const activeUtteranceCount = () => activeUtterances.size;

function later(fn: () => void, ms: number): number {
  const id = window.setTimeout(() => { pendingTimers.delete(id); fn(); }, ms);
  pendingTimers.add(id);
  return id;
}
function clearTimers(): void {
  for (const id of pendingTimers) window.clearTimeout(id);
  pendingTimers.clear();
  if (resumeTimer !== null) { window.clearInterval(resumeTimer); resumeTimer = null; }
}

/** Load/cache the voice list early; notify subscribers when it changes.
 * Safe to call repeatedly and outside a gesture (it speaks nothing). */
export function primeVoices(): VoiceLike[] {
  if (!ttsSupported()) return [];
  try {
    const synth = window.speechSynthesis;
    const voices = synth.getVoices() as unknown as VoiceLike[];
    if (voices.length) voicesCache = voices;
    if (!voicesPrimed) {
      voicesPrimed = true;
      const onChange = () => {
        try {
          const v = window.speechSynthesis.getVoices() as unknown as VoiceLike[];
          if (v.length) voicesCache = v;
        } catch { /* guarded */ }
        for (const cb of [...voiceSubscribers]) { try { cb(); } catch { /* guarded */ } }
      };
      if (typeof synth.addEventListener === "function") synth.addEventListener("voiceschanged", onChange);
      else synth.onvoiceschanged = onChange;
    }
  } catch { /* guarded */ }
  return voicesCache;
}

/** true = a Malayalam voice exists, false = voices loaded and none is
 * Malayalam (show the install hint), null = not loaded yet. */
export function hasMalayalamVoice(): boolean | null {
  const voices = primeVoices();
  if (!voices.length) return null;
  return voices.some((v) => /^ml([-_]|$)/i.test(v.lang));
}

export function subscribeVoices(cb: () => void): () => void {
  primeVoices();
  voiceSubscribers.add(cb);
  return () => { voiceSubscribers.delete(cb); };
}

/** Malayalam voice if present, else the device default voice, else any
 * voice — speaking with the wrong timbre beats silence. */
export function pickVoiceForSpeech<T extends VoiceLike>(voices: T[]): T | null {
  return pickMalayalamVoice(voices) ?? voices.find((v) => v.default) ?? voices[0] ?? null;
}

/** Unlock TTS. MUST be called synchronously inside a user-gesture
 * handler (tap/click) — that is what iOS Safari requires. Idempotent. */
export function unlockVoice(): boolean {
  if (!ttsSupported()) return false;
  primeVoices();
  try {
    const synth = window.speechSynthesis;
    synth.resume();
    if (unlocked) return true;
    unlocked = true;
    const utter = new window.SpeechSynthesisUtterance("നമസ്കാരം");
    utter.lang = "ml-IN";
    utter.volume = 0; // silent unlock; the real greeting follows it
    utter.rate = 1;
    utter.pitch = 1;
    const voice = pickVoiceForSpeech(synth.getVoices() as unknown as VoiceLike[]);
    if (voice) utter.voice = voice as SpeechSynthesisVoice;
    unlockUtterance = utter;
    const release = () => { if (unlockUtterance === utter) unlockUtterance = null; };
    utter.onend = release;
    utter.onerror = release;
    window.setTimeout(release, 4000);
    synth.speak(utter);
    return true;
  } catch {
    return false;
  }
}

/* Voice on/off preference: ON by default, persisted across sessions. */
export const VOICE_PREF_KEY = "astromitra-voice-on";
export function getVoiceOn(): boolean {
  try { return window.localStorage.getItem(VOICE_PREF_KEY) !== "0"; }
  catch { return true; }
}
export function setVoiceOn(on: boolean): void {
  try { window.localStorage.setItem(VOICE_PREF_KEY, on ? "1" : "0"); }
  catch { /* private mode */ }
}

export function stopSpeaking(): void {
  generation += 1;
  clearTimers();
  activeUtterances.clear();
  speaking = false;
  try {
    if (ttsSupported()) {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) synth.cancel();
    }
  } catch { /* guarded */ }
}

export interface SpeakOptions {
  onStart?: () => void;
  onEnd?: () => void;
  rate?: number;
  pitch?: number;
  /** No-onstart fallback per burst (iOS silent drop). Default 3000ms. */
  startTimeoutMs?: number;
  /** Periodic synth.resume() while speaking. Default 4000ms. */
  resumeIntervalMs?: number;
  /** Override the per-burst no-onend timeout (tests). */
  burstTimeoutMs?: number;
}

/** Speak Malayalam text, burst by burst with pauses. The first burst is
 * spoken synchronously so a call inside a tap handler stays inside the
 * gesture. Returns false when TTS is unavailable. */
export function speakMalayalam(text: string, opts: SpeakOptions = {}): boolean {
  const bursts = deliveryPlan(text);
  if (!bursts.length || !ttsSupported()) return false;
  primeVoices();
  const gen = ++generation;
  const wasSpeaking = speaking;
  clearTimers();
  activeUtterances.clear();
  speaking = true;
  let started = false;
  try {
    const synth = window.speechSynthesis;
    synth.resume();
    resumeTimer = window.setInterval(() => {
      if (gen !== generation) return;
      try { synth.resume(); } catch { /* guarded */ }
    }, opts.resumeIntervalMs ?? 4000);

    const finish = () => {
      if (gen !== generation) return;
      speaking = false;
      clearTimers();
      opts.onEnd?.();
    };
    const speakFrom = (idx: number) => {
      if (gen !== generation) return;
      if (idx >= bursts.length) { finish(); return; }
      const burst = bursts[idx]!;
      const utter = new window.SpeechSynthesisUtterance(burst.text);
      utter.lang = "ml-IN";
      const voice = pickVoiceForSpeech(
        (synth.getVoices() as unknown as VoiceLike[]).length
          ? (synth.getVoices() as unknown as VoiceLike[])
          : voicesCache,
      );
      if (voice) utter.voice = voice as SpeechSynthesisVoice;
      // Per-burst prosody, clamped to a range every device voice
      // actually renders (very low pitch can go inaudible on iOS).
      utter.rate = Math.min(1.1, Math.max(0.6,
        burst.rate * ((opts.rate ?? GURUJI_RATE) / GURUJI_RATE)));
      utter.pitch = Math.min(1.1, Math.max(0.7,
        burst.pitch * ((opts.pitch ?? GURUJI_PITCH) / GURUJI_PITCH)));
      utter.volume = 1;
      activeUtterances.add(utter); // retain until done — no GC drop
      let advanced = false;
      let burstStarted = false;
      const advance = () => {
        if (advanced) return;
        advanced = true;
        activeUtterances.delete(utter);
        if (gen !== generation) return;
        later(() => speakFrom(idx + 1), burst.pauseAfterMs);
      };
      utter.onstart = () => {
        if (gen !== generation) return;
        burstStarted = true;
        unlocked = true;
        speaking = true;
        if (!started) { started = true; opts.onStart?.(); }
      };
      utter.onend = advance;
      utter.onerror = advance;
      // Fallbacks so the queue never stalls: no onstart (iOS dropped
      // it) or no onend within a generous duration estimate.
      later(() => { if (!burstStarted) advance(); }, opts.startTimeoutMs ?? 3000);
      const estMs = opts.burstTimeoutMs ?? Math.min(45000, 4000 + (burst.text.length * 230) / utter.rate);
      later(advance, estMs);
      synth.speak(utter);
    };

    if (wasSpeaking) {
      // Replacing live speech: cancel, then a short beat before the new
      // utterance (same-tick cancel+speak is dropped by iOS). TTS is
      // already unlocked in this path, so the beat is safe.
      try { synth.cancel(); } catch { /* guarded */ }
      later(() => speakFrom(0), 80);
    } else {
      // Idle (or only the silent unlock utterance queued): speak NOW,
      // synchronously, inside the caller's gesture if there is one.
      speakFrom(0);
    }
    return true;
  } catch {
    if (gen === generation) { speaking = false; clearTimers(); }
    return false;
  }
}

/** Test-only reset of engine state between mock-synth scenarios. */
export function __resetVoiceStateForTests(): void {
  generation += 1;
  clearTimers();
  activeUtterances.clear();
  unlockUtterance = null;
  speaking = false;
  unlocked = false;
  voicesCache = [];
  voicesPrimed = false;
  voiceSubscribers.clear();
}

primeVoices();

export interface RecognitionHandle { stop: () => void }

/** Listen for Malayalam speech; interim + final transcripts via callback. */
export function listenMalayalam(opts: {
  onResult: (transcript: string, isFinal: boolean) => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
}): RecognitionHandle | null {
  if (!recognitionSupported()) return null;
  try {
    const Ctor = ((window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as
      new () => {
        lang: string; interimResults: boolean; continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
        onend: (() => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        start: () => void; stop: () => void;
      };
    const rec = new Ctor();
    rec.lang = "ml-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      let transcript = "";
      let isFinal = false;
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r?.[0]) transcript += r[0].transcript;
        if (r?.isFinal) isFinal = true;
      }
      if (transcript.trim()) opts.onResult(transcript.trim(), isFinal);
    };
    rec.onend = () => opts.onEnd?.();
    rec.onerror = (e) => { opts.onError?.(e.error ?? "recognition_error"); opts.onEnd?.(); };
    rec.start();
    return { stop: () => { try { rec.stop(); } catch { /* guarded */ } } };
  } catch {
    return null;
  }
}
