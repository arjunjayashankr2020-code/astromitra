/* Guruji voice: Malayalam text-to-speech + Malayalam voice input.
 *
 * Delivery: a deep, authoritative, cinematic Malayalam elder — slow
 * (rate 0.85), low (pitch 0.8), sentence by sentence with real pauses,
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
    .replace(/\s*[—–-]\s*/g, ", ")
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

export const ttsSupported = (): boolean =>
  typeof window !== "undefined" && "speechSynthesis" in window &&
  typeof window.SpeechSynthesisUtterance === "function";

export const recognitionSupported = (): boolean =>
  typeof window !== "undefined" &&
  Boolean((window as unknown as Record<string, unknown>).SpeechRecognition ||
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition);

/* Deep elder delivery constants (generic style, device voice timbre). */
export const GURUJI_RATE = 0.85;
export const GURUJI_PITCH = 0.8;
const SENTENCE_PAUSE_MS = 260;

let speaking = false;
let generation = 0;
export const isSpeaking = () => speaking;

export function stopSpeaking(): void {
  generation += 1;
  try {
    if (ttsSupported()) window.speechSynthesis.cancel();
  } catch { /* guarded */ }
  speaking = false;
}

/** Speak Malayalam text, sentence by sentence with pauses.
 * Returns false when TTS is unavailable. */
export function speakMalayalam(
  text: string,
  opts: { onStart?: () => void; onEnd?: () => void; rate?: number; pitch?: number } = {},
): boolean {
  const sentences = splitSentences(cleanForSpeech(text));
  if (!sentences.length || !ttsSupported()) return false;
  const gen = ++generation;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    let started = false;
    const speakFrom = (idx: number) => {
      if (gen !== generation) return;
      if (idx >= sentences.length) {
        speaking = false;
        opts.onEnd?.();
        return;
      }
      const utter = new window.SpeechSynthesisUtterance(sentences[idx]);
      utter.lang = "ml-IN";
      const voice = pickMalayalamVoice(synth.getVoices());
      if (voice) utter.voice = voice;
      utter.rate = opts.rate ?? GURUJI_RATE;
      utter.pitch = opts.pitch ?? GURUJI_PITCH;
      utter.volume = 1;
      utter.onstart = () => {
        if (gen !== generation) return;
        speaking = true;
        if (!started) { started = true; opts.onStart?.(); }
      };
      const next = () => {
        if (gen !== generation) return;
        // A real pause between sentences — elder delivery, not a rush.
        window.setTimeout(() => speakFrom(idx + 1), SENTENCE_PAUSE_MS);
      };
      utter.onend = next;
      utter.onerror = next;
      synth.speak(utter);
    };
    // Voices often load asynchronously; if none are ready yet, wait
    // briefly for voiceschanged so the male ml-IN voice can be picked.
    if (!synth.getVoices().length && "onvoiceschanged" in synth) {
      let fired = false;
      const begin = () => { if (!fired && gen === generation) { fired = true; speakFrom(0); } };
      synth.onvoiceschanged = begin;
      window.setTimeout(begin, 600);
    } else {
      speakFrom(0);
    }
    return true;
  } catch {
    speaking = false;
    return false;
  }
}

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
