/* Malayalam / Manglish birth-detail parser for Guruji's chat
 * (Stage 1, sub-task C).
 *
 * A seeker rarely sends date + time + place in one tidy message. They
 * send "15 ജൂൺ 1995", then "രാവിലെ എട്ടര", then "ആലത്തൂർ" — or all of
 * it at once, in Malayalam script, Manglish, or English. This parser
 * extracts whatever one message carries and merges it over the partial
 * state from earlier messages:
 *
 *   let r = parseBirthDetails("15 ജൂൺ 1995");
 *   r = parseBirthDetails("രാവിലെ എട്ടര", r);
 *   r = parseBirthDetails("ആലത്തൂർ", r);
 *   r.complete === true; r.dob === "1995-06-15"; r.tob === "08:30";
 *
 * The result object itself is the partial state for the next call.
 *
 * Hard rule — never assume AM/PM. "8:30" with no time-of-day marker is
 * NOT cast as morning: tob stays null, needsClarification is true and
 * ambiguousTime carries both candidates, so Guruji asks "രാവിലെ
 * ആണോ, രാത്രി ആണോ?" and the reply ("രാത്രി") resolves it through the
 * same merge. 13:30 / 0:30 are unambiguous 24-hour times and pass.
 * "സമയം അറിയില്ല" (time unknown) is recorded as timeUnknown instead of
 * being silently filled with noon or sunrise.
 *
 * Output shape matches the rest of the app: dob "YYYY-MM-DD",
 * tob "HH:MM" (24h), pob display name, lat/lon, tz/timezone IANA —
 * ready for localToUtc(dob, tob, tz) + computeChart in server/astro.ts.
 */

import { findPlace, nearestMatches, type Place, type PlaceMatch } from "./places";

export interface DateParts { day?: number; month?: number; year?: number }
export interface AmbiguousTime {
  hour: number;              // as spoken, 1-12
  minute: number;
  candidates: [string, string]; // ["08:30", "20:30"] — AM first
}
export interface Clarification {
  field: "tob";
  reason: "ampm";
  questionMl: string;        // ready for Guruji to ask verbatim
  candidates: [string, string];
}

/** Partial state carried between messages. A BirthParseResult can be
 *  passed straight back in as the prior partial. */
export interface BirthPartial {
  dob?: string | null;
  tob?: string | null;
  pob?: string | null;
  place?: Place | null;
  lat?: number | null;
  lon?: number | null;
  tz?: string | null;
  timezone?: string | null;
  dateParts?: DateParts;
  ambiguousTime?: AmbiguousTime | null;
  timeUnknown?: boolean;
}

export interface BirthParseResult extends BirthPartial {
  dob: string | null;
  tob: string | null;
  pob: string | null;
  place: Place | null;
  lat: number | null;
  lon: number | null;
  tz: string | null;
  timezone: string | null;
  dateParts: DateParts;
  ambiguousTime: AmbiguousTime | null;
  timeUnknown: boolean;
  /** dob + place + (tob or explicitly-unknown time) all present. */
  complete: boolean;
  /** complete AND an exact tob — safe to cast a chart. */
  chartReady: boolean;
  missing: Array<"dob" | "tob" | "pob">;
  needsClarification: boolean;
  clarification: Clarification | null;
  /** "Did you mean…?" places when no place matched exactly/fuzzily. */
  placeSuggestions: PlaceMatch[];
  warnings: string[];
  /** Malayalam confirmation / follow-up line for Guruji to send. */
  confirmText: string;
}

/* ------------------------------------------------------------------ */
/* Vocabulary                                                          */
/* ------------------------------------------------------------------ */

export const MONTHS_ML = [
  "ജനുവരി", "ഫെബ്രുവരി", "മാർച്ച്", "ഏപ്രിൽ", "മെയ്", "ജൂൺ",
  "ജൂലൈ", "ഓഗസ്റ്റ്", "സെപ്റ്റംബർ", "ഒക്ടോബർ", "നവംബർ", "ഡിസംബർ",
];

/* Month name (ML / Manglish / English) -> 1-12. Locative Malayalam
 * forms included because seekers write "ജൂണിൽ ജനിച്ചു". */
const MONTH_WORDS: Record<string, number> = {
  "ജനുവരി": 1, "ജനുവരിയിൽ": 1, "ജനവരി": 1,
  "ഫെബ്രുവരി": 2, "ഫെബ്രുവരിയിൽ": 2,
  "മാർച്ച്": 3, "മാർച്ചിൽ": 3,
  "ഏപ്രിൽ": 4, "ഏപ്രിലിൽ": 4,
  "മെയ്": 5, "മേയ്": 5, "മെയിൽ": 5,
  "ജൂൺ": 6, "ജൂണിൽ": 6,
  "ജൂലൈ": 7, "ജൂലൈയിൽ": 7,
  "ഓഗസ്റ്റ്": 8, "ഓഗസ്റ്റിൽ": 8, "ആഗസ്റ്റ്": 8, "ആഗസ്റ്റിൽ": 8,
  "സെപ്റ്റംബർ": 9, "സെപ്റ്റംബറിൽ": 9, "സെപ്തംബർ": 9,
  "ഒക്ടോബർ": 10, "ഒക്ടോബറിൽ": 10,
  "നവംബർ": 11, "നവംബറിൽ": 11,
  "ഡിസംബർ": 12, "ഡിസംബറിൽ": 12,
  jan: 1, january: 1, januvari: 1,
  feb: 2, february: 2, februvari: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5, meyi: 5,
  jun: 6, june: 6, joon: 6,
  jul: 7, july: 7, joolai: 7,
  aug: 8, august: 8, ogast: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

type DayPart = "dawn" | "morning" | "noon" | "afternoon" | "evening"
  | "dusk" | "night" | "midnight" | "am" | "pm";

/* Longest first so അർദ്ധരാത്രി wins over രാത്രി, ഉച്ചകഴിഞ്ഞ് over ഉച്ച. */
const DAY_PARTS: Array<[DayPart, string[]]> = [
  ["midnight", ["അർദ്ധരാത്രി", "അർധരാത്രി", "അർദ്ധരാത്രിയിൽ", "ardharathri", "ardha rathri", "midnight"]],
  ["dawn", ["പുലർച്ചെ", "പുലർച്ചയ്ക്ക്", "പുലർച്ച", "വെളുപ്പിന്", "വെളുപ്പിനു", "pularche", "pularchaykku", "veluppinu", "dawn"]],
  ["afternoon", ["ഉച്ചകഴിഞ്ഞ്", "ഉച്ചകഴിഞ്ഞു", "ഉച്ചയ്ക്ക് ശേഷം", "uchakazhinju", "afternoon"]],
  ["morning", ["രാവിലെ", "രാവിലെയാണ്", "രാവിലെയായിരുന്നു", "പ്രഭാതത്തിൽ", "പ്രഭാതം", "raavile", "ravile", "raavileyum", "morning"]],
  ["noon", ["ഉച്ചയ്ക്ക്", "ഉച്ചക്ക്", "ഉച്ചയാണ്", "ഉച്ച", "uchaykku", "uchakku", "uchakk", "uchak", "noon"]],
  ["evening", ["വൈകുന്നേരം", "വൈകുന്നേരത്ത്", "വൈകിട്ട്", "വൈകീട്ട്", "vaikunneram", "vaikunnerathu", "vaikittu", "vaikitt", "evening"]],
  ["dusk", ["സന്ധ്യയ്ക്ക്", "സന്ധ്യക്ക്", "സന്ധ്യയാണ്", "സന്ധ്യ", "sandhyakku", "sandhyakk", "sandhya", "dusk"]],
  ["night", ["രാത്രിയിൽ", "രാത്രിയാണ്", "രാത്രി", "raathri", "rathri", "ratri", "raathriyil", "night"]],
];

/* Spoken hour words. Half-past forms (എട്ടര = 8:30) are how Kerala
 * actually says the time, so they are first-class, not an afterthought. */
const HOUR_WORDS: Record<string, number> = {
  "ഒന്ന്": 1, "ഒന്നു": 1, "രണ്ട്": 2, "രണ്ടു": 2, "മൂന്ന്": 3, "മൂന്നു": 3,
  "നാല്": 4, "നാലു": 4, "അഞ്ച്": 5, "അഞ്ചു": 5, "ആറ്": 6, "ആറു": 6,
  "ഏഴ്": 7, "ഏഴു": 7, "എട്ട്": 8, "എട്ടു": 8, "ഒമ്പത്": 9, "ഒൻപത്": 9,
  "പത്ത്": 10, "പത്തു": 10, "പതിനൊന്ന്": 11, "പതിനൊന്നു": 11, "പന്ത്രണ്ട്": 12,
  onnu: 1, randu: 2, moonnu: 3, naalu: 4, anju: 5, aaru: 6, ezhu: 7,
  ettu: 8, onpathu: 9, ombathu: 9, pathu: 10, pathinnonnu: 11, panthrandu: 12,
};
const HALF_WORDS: Record<string, number> = {
  "ഒന്നര": 1, "രണ്ടര": 2, "മൂന്നര": 3, "നാലര": 4, "അഞ്ചര": 5, "ആറര": 6,
  "ഏഴര": 7, "എട്ടര": 8, "ഒമ്പതര": 9, "ഒൻപതര": 9, "പത്തര": 10,
  "പതിനൊന്നര": 11, "പന്ത്രണ്ടര": 12,
  onnara: 1, randara: 2, moonara: 3, naalara: 4, anjara: 5, aarara: 6,
  ezhara: 7, ettara: 8, onpathara: 9, ombathara: 9, pathara: 10,
  pathinonnara: 11, panthrandara: 12,
};
const QUARTER_WORDS: Record<string, [number, number]> = {};
for (const [stem, h] of [["ഒന്നേ", 1], ["രണ്ടേ", 2], ["മൂന്നേ", 3], ["നാലേ", 4],
  ["അഞ്ചേ", 5], ["ആറേ", 6], ["ഏഴേ", 7], ["എട്ടേ", 8], ["ഒമ്പതേ", 9],
  ["പത്തേ", 10], ["പതിനൊന്നേ", 11], ["പന്ത്രണ്ടേ", 12]] as Array<[string, number]>) {
  QUARTER_WORDS[`${stem}കാൽ`] = [h, 15];
  QUARTER_WORDS[`${stem}മുക്കാൽ`] = [h, 45];
}

const UNKNOWN_TIME_RE =
  /സമയം\s*(അറിയില്ല|അറിയില്ലായിരുന്നു|ഓർമ്മയില്ല|ഓർമയില്ല|അറിയില്ലല്ലോ)|സമയമറിയില്ല|ജനനസമയം\s*അറിയില്ല|\b(samayam|samayam|time)\s+(ariyilla|ariyillaayirunnu|unknown|ormayilla)\b|\btime\s+unknown\b/i;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");
const fmtTime = (h: number, m: number) => `${pad(h)}:${pad(m)}`;

/** Malayalam digits ൦-൯ -> ASCII, so one set of regexes covers both. */
function normalizeDigits(s: string): string {
  return s.replace(/[\u0D66-\u0D6F]/g, (c) => String(c.charCodeAt(0) - 0x0d66));
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Alternation of words, longest first; Latin words get boundaries. */
function wordAlt(words: string[]): string {
  return [...words].sort((a, b) => b.length - a.length).map(escapeRe).join("|");
}

function expandYear(y: number): number {
  if (y >= 100) return y;
  /* 2-digit birth year: '95 -> 1995, '05 -> 2005. Pivot at the current
   * year so a newborn's '27 (in 2027) is 2027, never 1927. */
  const now2 = new Date().getFullYear() % 100;
  return y <= now2 ? 2000 + y : 1900 + y;
}

function validDate(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > new Date().getFullYear() + 1 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/* ------------------------------------------------------------------ */
/* Date extraction                                                     */
/* ------------------------------------------------------------------ */

interface DateHit { parts: DateParts; span: [number, number]; invalid?: boolean }

function extractDate(text: string, prior: DateParts): DateHit | null {
  const monthAlt = wordAlt(Object.keys(MONTH_WORDS));
  const patterns: Array<{ re: RegExp; read: (m: RegExpExecArray) => DateParts }> = [
    { // 1995-06-15 / 1995/6/15
      re: /\b(19\d{2}|20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/,
      read: (m) => ({ year: +m[1]!, month: +m[2]!, day: +m[3]! }),
    },
    { // 15/06/1995, 15-6-95, 15.06.1995 (day first, Indian convention)
      re: /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/,
      read: (m) => ({ day: +m[1]!, month: +m[2]!, year: expandYear(+m[3]!) }),
    },
    { // 15 ജൂൺ 1995 / 15th June 1995 / 15-ാം തീയതി ജൂൺ 1995
      re: new RegExp(`(\\d{1,2})(?:st|nd|rd|th|-?ാം|ന്|ആം)?\\s*(?:തീയതി\\s*)?(${monthAlt})(?:\\s*മാസം)?[\\s,]+(\\d{4}|\\d{2})\\b`, "i"),
      read: (m) => ({ day: +m[1]!, month: MONTH_WORDS[m[2]!.toLowerCase()] ?? MONTH_WORDS[m[2]!], year: expandYear(+m[3]!) }),
    },
    { // June 15, 1995 / ജൂൺ 15 1995
      re: new RegExp(`(${monthAlt})\\s+(\\d{1,2})(?:st|nd|rd|th)?[\\s,]+(\\d{4}|\\d{2})\\b`, "i"),
      read: (m) => ({ month: MONTH_WORDS[m[1]!.toLowerCase()] ?? MONTH_WORDS[m[1]!], day: +m[2]!, year: expandYear(+m[3]!) }),
    },
    { // 15 ജൂൺ (year still to come in a later message)
      /* No \b after the month: JS \b is ASCII-only and would never
       * fire after a Malayalam letter. */
      re: new RegExp(`(\\d{1,2})(?:st|nd|rd|th|-?ാം|ന്)?\\s+(${monthAlt})(?:\\s*മാസം)?(?![\\u0D00-\\u0D7F])`, "i"),
      read: (m) => ({ day: +m[1]!, month: MONTH_WORDS[m[2]!.toLowerCase()] ?? MONTH_WORDS[m[2]!] }),
    },
    { // ജൂൺ 15
      re: new RegExp(`(${monthAlt})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "i"),
      read: (m) => ({ month: MONTH_WORDS[m[1]!.toLowerCase()] ?? MONTH_WORDS[m[1]!], day: +m[2]! }),
    },
  ];
  for (const { re, read } of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    const parts = read(m);
    if (parts.day !== undefined && (parts.day < 1 || parts.day > 31)) continue;
    const full = parts.day !== undefined && parts.month !== undefined && parts.year !== undefined;
    return {
      parts,
      span: [m.index, m.index + m[0].length],
      invalid: full && !validDate(parts.year!, parts.month!, parts.day!),
    };
  }
  /* Bare year completing an earlier "15 ജൂൺ", or stated on its own
   * ("1995ൽ ജനിച്ചു"). Only 4-digit years — a bare 2-digit number is
   * too easily a time or an age. */
  const ym = /\b(19\d{2}|20[0-2]\d)\b/.exec(text);
  if (ym && (prior.day !== undefined || /ജന|janich|born|birth/i.test(text))) {
    return { parts: { year: +ym[1]! }, span: [ym.index, ym.index + ym[0].length] };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Time extraction                                                     */
/* ------------------------------------------------------------------ */

function detectDayPart(text: string): DayPart | null {
  for (const [part, words] of DAY_PARTS) {
    for (const w of words) {
      const hit = /[\u0D00-\u0D7F]/.test(w)
        ? text.includes(w)
        : new RegExp(`\\b${escapeRe(w)}\\b`, "i").test(text);
      if (hit) return part;
    }
  }
  return null;
}

/** Resolve a spoken hour against a day-part. Returns a 24h "HH:MM",
 *  or an AmbiguousTime when AM/PM genuinely cannot be known. */
function resolveTime(hour: number, minute: number, part: DayPart | null):
  { tob: string } | { ambiguous: AmbiguousTime } | null {
  if (minute > 59 || hour > 23) return null;
  if (hour === 0 || hour >= 13) return { tob: fmtTime(hour, minute) }; // 24h, clear
  switch (part) {
    case "am": case "dawn": case "morning":
      return { tob: fmtTime(hour % 12, minute) };
    case "pm": case "afternoon": case "evening": case "dusk":
      return { tob: fmtTime(hour === 12 ? 12 : hour + 12, minute) };
    case "noon": // ഉച്ചയ്ക്ക് 12:30 = 12:30, ഉച്ചയ്ക്ക് 1 = 13:00, ഉച്ചയ്ക്ക് 11:30 = 11:30
      return { tob: fmtTime(hour === 11 || hour === 12 ? hour : hour + 12, minute) };
    case "night": // രാത്രി 8:30 = 20:30, രാത്രി 12:30 = 00:30, രാത്രി 1 = 01:00
      return { tob: fmtTime(hour === 12 ? 0 : hour <= 4 ? hour : hour + 12, minute) };
    case "midnight":
      return { tob: fmtTime(hour === 12 ? 0 : hour, minute) };
    default:
      return {
        ambiguous: {
          hour, minute,
          candidates: [fmtTime(hour % 12, minute), fmtTime((hour % 12) + 12, minute)],
        },
      };
  }
}

interface TimeHit { hour: number; minute: number; part: DayPart | null }

function extractTime(text: string): TimeHit | null {
  const part = detectDayPart(text);
  const ampm = (s?: string): DayPart | null =>
    s ? (s.toLowerCase().startsWith("a") ? "am" : "pm") : null;

  /* എട്ടര / ഏഴര / ettara ... (half past), എട്ടേകാൽ / എട്ടേമുക്കാൽ */
  for (const [words, minuteOf] of [
    [HALF_WORDS, () => 30] as const,
  ]) {
    for (const w of Object.keys(words).sort((a, b) => b.length - a.length)) {
      const hit = /[\u0D00-\u0D7F]/.test(w) ? text.includes(w)
        : new RegExp(`\\b${escapeRe(w)}\\b`, "i").test(text);
      if (hit) return { hour: words[w]!, minute: minuteOf(), part };
    }
  }
  for (const w of Object.keys(QUARTER_WORDS).sort((a, b) => b.length - a.length)) {
    if (text.includes(w)) {
      const [hour, minute] = QUARTER_WORDS[w]!;
      return { hour, minute, part };
    }
  }

  /* 8:30 / 8.30, optional am/pm. Date spans are already blanked out,
   * so a dotted date cannot be mistaken for a dotted time. */
  let m = /\b(\d{1,2})[:.](\d{2})\s*(a\.?m\.?|p\.?m\.?)?/i.exec(text);
  if (m && +m[2]! <= 59) {
    return { hour: +m[1]!, minute: +m[2]!, part: ampm(m[3]) ?? part };
  }

  /* 8 മണി 30 മിനിറ്റ് / എട്ട് മണി മുപ്പത്? (digits) / 8 mani 30 */
  const hourAlt = wordAlt(Object.keys(HOUR_WORDS));
  m = new RegExp(`(\\d{1,2}|${hourAlt})\\s*(?:മണി|mani|manikku|മണിക്ക്)\\s*(\\d{1,2})?\\s*(?:മിനിറ്റ്|minute|min)?`, "i").exec(text);
  if (m) {
    const hour = /^\d+$/.test(m[1]!) ? +m[1]! : HOUR_WORDS[m[1]!.toLowerCase()] ?? HOUR_WORDS[m[1]!];
    if (hour !== undefined && hour <= 23) {
      return { hour, minute: m[2] ? +m[2] : 0, part };
    }
  }

  /* Bare hour pinned by a day-part: "രാവിലെ 8", "രാവിലെ എട്ടിന്",
   * "8 രാത്രി". Without a day-part a bare number is not a time. */
  if (part) {
    m = new RegExp(`\\b(\\d{1,2})\\s*(?:ന്|ക്കു|ക്ക്)?\\b`).exec(text)
      ?? new RegExp(`(${hourAlt})(?:ന്|ക്കു|ക്ക്)?(?![\\u0D00-\\u0D7F])`, "i").exec(text);
    if (m) {
      const hour = /^\d+$/.test(m[1]!) ? +m[1]! : HOUR_WORDS[m[1]!.toLowerCase()] ?? HOUR_WORDS[m[1]!];
      if (hour !== undefined && hour >= 1 && hour <= 12) {
        return { hour, minute: 0, part };
      }
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Malayalam confirmation text                                         */
/* ------------------------------------------------------------------ */

export function formatDobMl(dob: string): string {
  const [y, m, d] = dob.split("-").map(Number);
  return `${d} ${MONTHS_ML[(m ?? 1) - 1]} ${y}`;
}

export function formatTobMl(tob: string): string {
  const [h, min] = tob.split(":").map(Number) as [number, number];
  const label = h === 0 ? "അർദ്ധരാത്രി" : h <= 4 ? "രാത്രി" : h <= 11 ? "രാവിലെ"
    : h === 12 ? "ഉച്ചയ്ക്ക്" : h <= 16 ? "ഉച്ചകഴിഞ്ഞ്" : h <= 18 ? "വൈകുന്നേരം" : "രാത്രി";
  return `${label} ${h % 12 === 0 ? 12 : h % 12}:${pad(min)}`;
}

function buildConfirmText(r: Omit<BirthParseResult, "confirmText">): string {
  if (r.needsClarification && r.ambiguousTime) {
    const { hour, minute } = r.ambiguousTime;
    return `ഒരു കാര്യം ഉറപ്പാക്കട്ടെ — സമയം ${hour}:${pad(minute)} എന്ന് പറഞ്ഞത് രാവിലെ ആണോ, രാത്രി ആണോ? അത് തെറ്റിയാൽ ലഗ്നം തന്നെ മാറും, അതുകൊണ്ടാണ് ചോദിക്കുന്നത്.`;
  }
  const bits: string[] = [];
  if (r.dob) bits.push(`ജനനത്തീയതി ${formatDobMl(r.dob)}`);
  else if (r.dateParts.day && r.dateParts.month) {
    bits.push(`ജനനത്തീയതി ${r.dateParts.day} ${MONTHS_ML[r.dateParts.month - 1]} (വർഷം പറഞ്ഞില്ല)`);
  }
  if (r.tob) bits.push(`സമയം ${formatTobMl(r.tob)}`);
  else if (r.timeUnknown) bits.push("ജനനസമയം അറിയില്ല");
  if (r.place) bits.push(`ജനനസ്ഥലം ${r.place.nameMl}`);

  if (r.complete && bits.length) {
    return `ശരിയാണോ എന്ന് നോക്കൂ: ${bits.join(", ")}. ഇത് ശരിയാണെങ്കിൽ പറയൂ, കണക്ക് തുടങ്ങാം.${r.timeUnknown ? " സമയം അറിയാത്തതുകൊണ്ട് ലഗ്നം ഉറപ്പിച്ചു പറയാൻ പറ്റില്ല, അത് മനസ്സിൽ വെച്ചോളൂ." : ""}`;
  }
  const ask: string[] = [];
  if (r.missing.includes("dob")) ask.push(r.dateParts.day ? "ജനിച്ച വർഷം" : "ജനനത്തീയതി");
  if (r.missing.includes("tob")) ask.push("ജനനസമയം (രാവിലെയാണോ രാത്രിയാണോ എന്നതടക്കം)");
  if (r.missing.includes("pob")) {
    ask.push(r.placeSuggestions.length
      ? `ജനനസ്ഥലം — ${r.placeSuggestions.map((s) => s.place.nameMl).join(" / ")} ആണോ ഉദ്ദേശിച്ചത്?`
      : "ജനനസ്ഥലം");
  }
  const got = bits.length ? `കിട്ടിയത്: ${bits.join(", ")}. ` : "";
  return `${got}ഇനി വേണ്ടത്: ${ask.join(", ")}. അത് കൂടി പറഞ്ഞാൽ കണക്ക് തുടങ്ങാം.`;
}

/* ------------------------------------------------------------------ */
/* Main entry                                                          */
/* ------------------------------------------------------------------ */

export function parseBirthDetails(
  text: string,
  prior?: BirthPartial | null,
): BirthParseResult {
  const raw = normalizeDigits(text ?? "");
  const warnings: string[] = [];

  /* --- carry prior state --- */
  let dateParts: DateParts = { ...(prior?.dateParts ?? {}) };
  if (prior?.dob && dateParts.day === undefined) {
    const [y, m, d] = prior.dob.split("-").map(Number);
    dateParts = { year: y, month: m, day: d };
  }
  let tob: string | null = prior?.tob ?? null;
  let ambiguousTime: AmbiguousTime | null = prior?.ambiguousTime ?? null;
  let timeUnknown = prior?.timeUnknown ?? false;
  let place: Place | null = prior?.place ?? null;

  /* --- date (blank its span so its numbers are not read as a time) --- */
  let working = raw;
  const dateHit = extractDate(raw, dateParts);
  if (dateHit) {
    if (dateHit.invalid) {
      warnings.push("തീയതി ശരിയല്ലെന്ന് തോന്നുന്നു — ദിവസവും മാസവും ഒന്ന് കൂടി നോക്കൂ.");
    } else {
      dateParts = { ...dateParts, ...dateHit.parts };
    }
    working = raw.slice(0, dateHit.span[0]) + " ".repeat(dateHit.span[1] - dateHit.span[0])
      + raw.slice(dateHit.span[1]);
  }
  let dob: string | null = null;
  if (dateParts.day && dateParts.month && dateParts.year) {
    if (validDate(dateParts.year, dateParts.month, dateParts.day)) {
      dob = `${dateParts.year}-${pad(dateParts.month)}-${pad(dateParts.day)}`;
    } else {
      warnings.push("തീയതി ശരിയല്ലെന്ന് തോന്നുന്നു — ദിവസവും മാസവും ഒന്ന് കൂടി നോക്കൂ.");
    }
  }

  /* --- time --- */
  if (UNKNOWN_TIME_RE.test(raw)) {
    timeUnknown = true;
    tob = null;
    ambiguousTime = null;
  } else {
    const hit = extractTime(working);
    if (hit) {
      const resolved = resolveTime(hit.hour, hit.minute, hit.part);
      if (resolved && "tob" in resolved) {
        tob = resolved.tob;
        ambiguousTime = null;
        timeUnknown = false;
      } else if (resolved && "ambiguous" in resolved) {
        /* Never assume AM/PM: hold the time open and ask. A previously
         * confirmed tob is replaced — the seeker just restated it. */
        tob = null;
        ambiguousTime = resolved.ambiguous;
        timeUnknown = false;
      } else {
        warnings.push("സമയം മനസ്സിലായില്ല — ഒന്ന് കൂടി പറയൂ.");
      }
    } else if (ambiguousTime) {
      /* Clarification reply: just "രാത്രി" / "രാവിലെ" / "pm". */
      const part = detectDayPart(raw)
        ?? (/\bpm\b/i.test(raw) ? "pm" : /\bam\b/i.test(raw) ? "am" : null);
      if (part) {
        const resolved = resolveTime(ambiguousTime.hour, ambiguousTime.minute, part);
        if (resolved && "tob" in resolved) {
          tob = resolved.tob;
          ambiguousTime = null;
          timeUnknown = false;
        }
      }
    }
  }

  /* --- place --- */
  const found = findPlace(raw);
  if (found) place = found;
  let placeSuggestions: PlaceMatch[] = [];
  if (!place) {
    const tokens = raw.match(/[\u0D00-\u0D7F]+|[a-zA-Z]+/g) ?? [];
    const seen = new Set<string>();
    for (const tok of tokens) {
      if (tok.length < 4) continue;
      for (const s of nearestMatches(tok, 2)) {
        if (s.score >= 0.7 && !seen.has(s.place.id)) {
          seen.add(s.place.id);
          placeSuggestions.push(s);
        }
      }
    }
    placeSuggestions = placeSuggestions.sort((a, b) => b.score - a.score).slice(0, 3);
  }

  const missing: BirthParseResult["missing"] = [];
  if (!dob) missing.push("dob");
  if (!tob && !timeUnknown) missing.push("tob");
  if (!place) missing.push("pob");

  const needsClarification = ambiguousTime !== null && !tob;
  const base: Omit<BirthParseResult, "confirmText"> = {
    dob, tob,
    pob: place?.name ?? null,
    place,
    lat: place?.lat ?? null,
    lon: place?.lon ?? null,
    tz: place?.tz ?? null,
    timezone: place?.timezone ?? null,
    dateParts, ambiguousTime, timeUnknown,
    complete: missing.length === 0,
    chartReady: !!dob && !!tob && !!place,
    missing,
    needsClarification,
    clarification: needsClarification && ambiguousTime ? {
      field: "tob", reason: "ampm",
      questionMl: `സമയം ${ambiguousTime.hour}:${pad(ambiguousTime.minute)} രാവിലെ ആണോ, രാത്രി ആണോ?`,
      candidates: ambiguousTime.candidates,
    } : null,
    placeSuggestions,
    warnings,
  };
  return { ...base, confirmText: buildConfirmText(base) };
}
