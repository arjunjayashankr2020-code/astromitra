/* Kerala Jyotisham layer for AstroMitra — Malayalam names, Kollavarsham
 * calendar, Malayalam panchangam, Dasa Porutham (10 porutham), papa
 * samyam, chovva dosham and thalakkuri summary.
 *
 * Everything here is deterministic and computed from the same Lahiri
 * sidereal engine as astro.ts — no random or invented values.
 * Porutham rules follow the commonly practised Kerala tradition:
 * counts run from the bride's (girl's) birth star to the groom's
 * (boy's), her own star counting as 1. Dinam: count mod 9 in
 * {2,4,6,8,0}; Mahendram at 4/7/10/13/16/19/22/25; Sthree Deergham
 * beyond 13 (8–13 middling); Rajju groups Pada/Kati/Nabhi/Kantha/Siro;
 * Vedha pairs incl. the Mrigashira–Chitra–Dhanishta triangle.
 * Traditions differ in details (Ganam/Rasi/Sthree Deergham especially);
 * the basis of every result is shown so families can judge.
 * Interpretations are traditional belief, labelled as such in the UI. */
import * as A from "astronomy-engine";
import {
  describeLongitude, localToUtc, mangalDosha, panchangFor, siderealLongitude,
  NAKSHATRA_NAMES, RASHI_NAMES, SIGN_LORDS, type Chart,
} from "./astro";

/* ---------------- Malayalam names ---------------- */
export const RASHI_ML = [
  "മേടം", "ഇടവം", "മിഥുനം", "കർക്കടകം", "ചിങ്ങം", "കന്നി",
  "തുലാം", "വൃശ്ചികം", "ധനു", "മകരം", "കുംഭം", "മീനം",
] as const;
export const RASHI_ML_EN = [
  "Medam", "Idavam", "Mithunam", "Karkidakam", "Chingam", "Kanni",
  "Thulam", "Vrischikam", "Dhanu", "Makaram", "Kumbham", "Meenam",
] as const;
export const NAKSHATRA_ML = [
  "അശ്വതി", "ഭരണി", "കാർത്തിക", "രോഹിണി", "മകയിരം", "തിരുവാതിര",
  "പുണർതം", "പൂയം", "ആയില്യം", "മകം", "പൂരം", "ഉത്രം",
  "അത്തം", "ചിത്തിര", "ചോതി", "വിശാഖം", "അനിഴം", "തൃക്കേട്ട",
  "മൂലം", "പൂരാടം", "ഉത്രാടം", "തിരുവോണം", "അവിട്ടം", "ചതയം",
  "പൂരുരുട്ടാതി", "ഉത്രട്ടാതി", "രേവതി",
] as const;
export const NAKSHATRA_ML_EN = [
  "Ashwathi", "Bharani", "Karthika", "Rohini", "Makayiram", "Thiruvathira",
  "Punartham", "Pooyam", "Ayilyam", "Makam", "Pooram", "Uthram",
  "Atham", "Chithira", "Chothi", "Vishakham", "Anizham", "Thrikketta",
  "Moolam", "Pooradam", "Uthradam", "Thiruvonam", "Avittam", "Chathayam",
  "Pooruruttathi", "Uthrattathi", "Revathi",
] as const;
export const GRAHA_ML: Record<string, string> = {
  Sun: "സൂര്യൻ", Moon: "ചന്ദ്രൻ", Mars: "ചൊവ്വ", Mercury: "ബുധൻ",
  Jupiter: "വ്യാഴം", Venus: "ശുക്രൻ", Saturn: "ശനി", Rahu: "രാഹു", Ketu: "കേതു",
};
export const GRAHA_ML_EN: Record<string, string> = {
  Sun: "Suryan", Moon: "Chandran", Mars: "Chovva", Mercury: "Budhan",
  Jupiter: "Vyazham", Venus: "Shukran", Saturn: "Shani", Rahu: "Rahu", Ketu: "Kethu",
};
/* Weekday Sun..Sat */
export const VARA_ML = ["ഞായറാഴ്ച", "തിങ്കളാഴ്ച", "ചൊവ്വാഴ്ച", "ബുധനാഴ്ച", "വ്യാഴാഴ്ച", "വെള്ളിയാഴ്ച", "ശനിയാഴ്ച"] as const;
export const VARA_ML_EN = ["Njayarazhcha", "Thingalazhcha", "Chovvazhcha", "Budhanazhcha", "Vyazhazhcha", "Velliyazhcha", "Shaniyazhcha"] as const;
const TITHI_ML: Record<string, string> = {
  Pratipada: "പ്രതിപദം", Dwitiya: "ദ്വിതീയ", Tritiya: "തൃതീയ", Chaturthi: "ചതുർത്ഥി",
  Panchami: "പഞ്ചമി", Shashthi: "ഷഷ്ഠി", Saptami: "സപ്തമി", Ashtami: "അഷ്ടമി",
  Navami: "നവമി", Dashami: "ദശമി", Ekadashi: "ഏകാദശി", Dwadashi: "ദ്വാദശി",
  Trayodashi: "ത്രയോദശി", Chaturdashi: "ചതുർദ്ദശി", Purnima: "പൗർണ്ണമി", Amavasya: "അമാവാസി",
};
export const rashiMl = (signIndex: number) => RASHI_ML[signIndex] ?? "മേടം";
export const nakshatraMl = (idx: number) => NAKSHATRA_ML[idx] ?? "അശ്വതി";
export const rashiIndexOf = (name: string) => Math.max(0, (RASHI_NAMES as readonly string[]).indexOf(name));
export const nakshatraIndexOf = (name: string) => Math.max(0, (NAKSHATRA_NAMES as readonly string[]).indexOf(name));

/* ---------------- Kollavarsham (Malayalam era) ----------------
 * Solar calendar: a month is the sidereal Sun's stay in one rashi.
 * Month-start (Kerala/Malabar rule): if the sankranti (Sun's entry
 * into the rashi) falls within the first three-fifths of the daytime
 * (sunrise -> sunset; end of madhyahna, ~13:35 IST near the
 * equinoxes in Thiruvananthapuram), that civil day is day 1 of the
 * new month; a later sankranti (afternoon/evening/night) makes the
 * NEXT day day 1. A sankranti after midnight but before sunrise is
 * before that day's three-fifths point, so that day is day 1.
 * Chingam (Sun in Simha/Leo) opens the year. The era's year 1 began
 * at Chingam 1 of 825 CE, so era year = (CE year of the Chingam 1
 * that opened the current Kollam year) - 824 — NOT -825 (that is the
 * offset only when subtracting from a Jan..Karkidakam CE year
 * directly). E.g. Chingam 1, 17 Aug 2026 opened 1202, so
 * 1 Jan 2027 is 1202 Dhanu 17.
 * Vishu is the first sunrise after the Mesha sankranti (Vishukkani
 * at dawn); it is usually Medam 1 but can be Medam 2 when the
 * sankranti falls after sunrise yet before the three-fifths point
 * (e.g. 2026: Medam 1 = 14 Apr, Vishu = 15 Apr). */
export const KOLLAVARSHAM_MONTHS = [
  { ml: "ചിങ്ങം", en: "Chingam", sign: 4 }, { ml: "കന്നി", en: "Kanni", sign: 5 },
  { ml: "തുലാം", en: "Thulam", sign: 6 }, { ml: "വൃശ്ചികം", en: "Vrischikam", sign: 7 },
  { ml: "ധനു", en: "Dhanu", sign: 8 }, { ml: "മകരം", en: "Makaram", sign: 9 },
  { ml: "കുംഭം", en: "Kumbham", sign: 10 }, { ml: "മീനം", en: "Meenam", sign: 11 },
  { ml: "മേടം", en: "Medam", sign: 0 }, { ml: "ഇടവം", en: "Idavam", sign: 1 },
  { ml: "മിഥുനം", en: "Mithunam", sign: 2 }, { ml: "കർക്കടകം", en: "Karkidakam", sign: 3 },
] as const;

/** Instant the sidereal Sun last crossed into `signIndex` at/before `from`. */
function sunSignEntry(signIndex: number, from: Date): Date {
  const target = signIndex * 30;
  const g = (d: Date) => ((siderealLongitude("Sun", d) - target + 540) % 360) - 180;
  // Walk back day by day until the Sun was still before the boundary.
  let hi = from;
  let lo = new Date(from.getTime() - 86400000);
  for (let i = 0; i < 40 && g(lo) >= 0; i++) {
    hi = lo;
    lo = new Date(lo.getTime() - 86400000);
  }
  let a = lo.getTime();
  let b = hi.getTime();
  for (let i = 0; i < 40; i++) {
    const mid = (a + b) / 2;
    if (g(new Date(mid)) < 0) a = mid; else b = mid;
  }
  return new Date((a + b) / 2);
}
const localDateStr = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const dayDiff = (a: string, b: string) =>
  Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
const addDays = (dateStr: string, n: number) =>
  new Date(Date.parse(`${dateStr}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/* Printed Kerala calendars are reckoned for Thiruvananthapuram; it is
 * the default reference place for sunrise/sunset (month-start cutoff
 * and panchangam). Callers may pass the user's own place instead. */
export const KERALA_REFERENCE_PLACE = {
  lat: 8.5241, lon: 76.9366, place: "Thiruvananthapuram",
} as const;
export interface KeralaPlaceOptions { lat?: number; lon?: number; place?: string }
const placeOf = (opts?: KeralaPlaceOptions) => ({
  lat: opts?.lat ?? KERALA_REFERENCE_PLACE.lat,
  lon: opts?.lon ?? KERALA_REFERENCE_PLACE.lon,
  place: opts?.place ?? KERALA_REFERENCE_PLACE.place,
});

/** Sunrise/sunset instants of a civil date (upper limb + refraction,
 * same convention as panchangFor in astro.ts). */
function sunriseSunset(dateStr: string, timeZone: string, lat: number, lon: number) {
  const observer = new A.Observer(lat, lon, 0);
  const sunriseT = A.SearchRiseSet(A.Body.Sun, observer, +1, localToUtc(dateStr, "00:00", timeZone), 2);
  const sunrise = sunriseT ? sunriseT.date : null;
  const sunsetT = sunrise ? A.SearchRiseSet(A.Body.Sun, observer, -1, sunrise, 2) : null;
  return { sunrise, sunset: sunsetT ? sunsetT.date : null };
}

/** Civil date on which the month opened by a sankranti instant begins,
 * by the Kerala three-fifths-of-daytime rule. */
function monthStartForEntry(entry: Date, timeZone: string, opts?: KeralaPlaceOptions): string {
  const { lat, lon } = placeOf(opts);
  const entryDate = localDateStr(entry, timeZone);
  const { sunrise, sunset } = sunriseSunset(entryDate, timeZone, lat, lon);
  if (!sunrise || !sunset) return entryDate; // polar day/night: no cutoff defined
  const cutoff = sunrise.getTime() + (3 / 5) * (sunset.getTime() - sunrise.getTime());
  return entry.getTime() <= cutoff ? entryDate : addDays(entryDate, 1);
}

/** Month-start civil date for the sankranti into `signIndex` that
 * happened at/before `approx` (approx must be within that month). */
function monthStartOfSign(signIndex: number, approx: Date, timeZone: string, opts?: KeralaPlaceOptions) {
  const entry = sunSignEntry(signIndex, approx);
  return { entry, start: monthStartForEntry(entry, timeZone, opts) };
}

export interface Kollavarsham {
  year: number; monthMl: string; monthEn: string; day: number;
  labelMl: string; labelEn: string;
}
export function kollavarshamFor(
  dateStr: string, timeZone = "Asia/Kolkata", opts?: KeralaPlaceOptions,
): Kollavarsham {
  // The month owning this civil date is the one whose (three-fifths
  // rule) start is the latest start on/before it. Candidates: the
  // sign the Sun is in at the end of the day (its month may only
  // start tomorrow if today's sankranti was after the cutoff) and
  // the previous sign.
  const endOfDay = localToUtc(dateStr, "23:59", timeZone);
  const sunSign = describeLongitude(siderealLongitude("Sun", endOfDay)).signIndex;
  const current = monthStartOfSign(sunSign, endOfDay, timeZone, opts);
  const prevSign = (sunSign + 11) % 12;
  const previous = monthStartOfSign(
    prevSign, new Date(current.entry.getTime() - 86400000), timeZone, opts,
  );
  const chosen = current.start <= dateStr
    ? { sign: sunSign, start: current.start }
    : { sign: prevSign, start: previous.start };
  const month = KOLLAVARSHAM_MONTHS.find((m) => m.sign === chosen.sign) ?? KOLLAVARSHAM_MONTHS[0];
  const day = Math.max(1, dayDiff(dateStr, chosen.start) + 1);
  // Year increments at Chingam 1; era year = CE year of that Chingam 1
  // minus 824 (year 1 began Chingam 1, 825 CE).
  const ceYear = Number(dateStr.slice(0, 4));
  const yearStartCe = chingam1Date(ceYear, timeZone, opts) <= dateStr ? ceYear : ceYear - 1;
  const year = yearStartCe - 824;
  return {
    year, monthMl: month.ml, monthEn: month.en, day,
    labelMl: `കൊല്ലവർഷം ${year} ${month.ml} ${day}`,
    labelEn: `Kollavarsham ${year}, ${month.en} ${day}`,
  };
}
/** Civil date (in timeZone) of Medam 1 (three-fifths rule) for a CE year. */
export function medam1Date(
  ceYear: number, timeZone = "Asia/Kolkata", opts?: KeralaPlaceOptions,
): string {
  return monthStartOfSign(0, new Date(Date.UTC(ceYear, 4, 15, 12)), timeZone, opts).start;
}
/** Civil date of Vishu for a CE year: first sunrise after the Mesha
 * sankranti (Vishukkani at dawn). Usually Medam 1; Medam 2 when the
 * sankranti is after sunrise but before the three-fifths cutoff. */
export function vishuDate(
  ceYear: number, timeZone = "Asia/Kolkata", opts?: KeralaPlaceOptions,
): string {
  const { lat, lon } = placeOf(opts);
  const entry = sunSignEntry(0, new Date(Date.UTC(ceYear, 4, 15, 12)));
  const entryDate = localDateStr(entry, timeZone);
  const { sunrise } = sunriseSunset(entryDate, timeZone, lat, lon);
  if (!sunrise) return medam1Date(ceYear, timeZone, opts);
  return entry.getTime() <= sunrise.getTime() ? entryDate : addDays(entryDate, 1);
}
/** Civil date (in timeZone) of Chingam 1 (three-fifths rule) for a CE year. */
export function chingam1Date(
  ceYear: number, timeZone = "Asia/Kolkata", opts?: KeralaPlaceOptions,
): string {
  return monthStartOfSign(4, new Date(Date.UTC(ceYear, 8, 15, 12)), timeZone, opts).start;
}

/* ---------------- Malayalam panchangam ----------------
 * Single sunrise source: star (naal) and tithi, in Malayalam AND
 * English, are all derived from the one panchangFor() result for
 * this date/place (tithi/nakshatra prevailing at sunrise), so the
 * ML and EN labels can never disagree the way a noon-based ML
 * label and a sunrise-based EN label did. */
const TITHI_BASE_NAMES = [
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi",
  "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi",
  "Trayodashi", "Chaturdashi",
] as const;
/** All 30 tithis in order, as panchangFor names them. */
const TITHI_SEQUENCE: string[] = Array.from({ length: 30 }, (_, i) =>
  `${i < 15 ? "Shukla" : "Krishna"} Paksha ${
    i === 14 ? "Purnima" : i === 29 ? "Amavasya" : TITHI_BASE_NAMES[i % 15]}`);
const tithiMlOf = (tithiEn: string) => {
  const base = tithiEn.split(" ").pop() ?? tithiEn;
  const pakshaMl = tithiEn.startsWith("Krishna") ? "കൃഷ്ണപക്ഷം" : "ശുക്ലപക്ഷം";
  return `${pakshaMl} ${TITHI_ML[base] ?? base}`;
};

export interface KeralaPanchangam {
  kollavarsham: Kollavarsham;
  varaMl: string; varaEn: string;
  tithiMl: string;
  /* nakshatraEn is the English/Sanskrit star name from panchangFor
   * (e.g. "Chitra"); nakshatraMlEn keeps the Malayalam
   * transliteration (e.g. "Chithira"). */
  nakshatraMl: string; nakshatraEn: string;
  moonSignMl: string; sunSignMl: string;
  njattuvelaMl: string; njattuvelaEn: string; njattuvelaNoteMl: string; njattuvelaNoteEn: string;
  vishu: string; chingam1: string;
  festivalMl: string | null; festivalEn: string | null;
  /* Optional additions (Stage 1): sunrise-source EN tithi, the
   * Malayalam transliteration of the star, sunrise/sunset, Medam 1,
   * and — when the star/tithi changes later the same civil day —
   * the next star/tithi with its change time. Ends-at fields are
   * always set (ISO + local label from panchangFor); next* fields
   * are null when the change falls on a later civil day. */
  tithiEn?: string;
  nakshatraMlEn?: string;
  sunrise?: string | null; sunset?: string | null;
  medam1?: string;
  nakshatraEndsAt?: string; nakshatraEndsAtLocal?: string;
  nextNakshatraMl?: string | null; nextNakshatraEn?: string | null;
  nextNakshatraMlEn?: string | null;
  tithiEndsAt?: string; tithiEndsAtLocal?: string;
  nextTithiMl?: string | null; nextTithiEn?: string | null;
}
export function keralaPanchangam(
  dateStr: string, timeZone = "Asia/Kolkata", opts?: KeralaPlaceOptions,
): KeralaPanchangam {
  const { lat, lon, place } = placeOf(opts);
  const [y = 2000, mo = 1, dd = 1] = dateStr.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, mo - 1, dd)).getUTCDay();
  // THE sunrise source for star + tithi (ML and EN alike).
  const p = panchangFor(dateStr, lat, lon, timeZone, place);
  const nakIdx = nakshatraIndexOf(p.nakshatra.name);
  const nextNakIdx = (nakIdx + 1) % 27;
  const tithiIdx = Math.max(0, TITHI_SEQUENCE.indexOf(p.tithi.name));
  const nextTithiEn = TITHI_SEQUENCE[(tithiIdx + 1) % 30] ?? p.tithi.name;
  const changesToday = (endsAtIso: string) =>
    localDateStr(new Date(endsAtIso), timeZone) === dateStr;
  // Njattuvela: Sun's nakshatra at (the same) sunrise.
  const sunriseRef = p.sunrise
    ? localToUtc(dateStr, p.sunrise, timeZone)
    : localToUtc(dateStr, "06:00", timeZone);
  const sun = describeLongitude(siderealLongitude("Sun", sunriseRef));
  const vishu = vishuDate(y, timeZone, opts);
  const medam1 = medam1Date(y, timeZone, opts);
  const chingam1 = chingam1Date(y, timeZone, opts);
  const vishuMedamDay = kollavarshamFor(vishu, timeZone, opts).day;
  const njattuvelaEn = NAKSHATRA_ML_EN[sun.nakshatraIndex] ?? "Ashwathi";
  return {
    kollavarsham: kollavarshamFor(dateStr, timeZone, opts),
    varaMl: VARA_ML[weekday] ?? VARA_ML[0],
    varaEn: VARA_ML_EN[weekday] ?? VARA_ML_EN[0],
    tithiMl: tithiMlOf(p.tithi.name),
    tithiEn: p.tithi.name,
    nakshatraMl: nakshatraMl(nakIdx),
    nakshatraEn: p.nakshatra.name,
    nakshatraMlEn: NAKSHATRA_ML_EN[nakIdx] ?? "Ashwathi",
    moonSignMl: rashiMl(rashiIndexOf(p.moonSign)),
    sunSignMl: rashiMl(rashiIndexOf(p.sunSign)),
    njattuvelaMl: nakshatraMl(sun.nakshatraIndex),
    njattuvelaEn,
    njattuvelaNoteMl: "സൂര്യൻ ഇപ്പോൾ സഞ്ചരിക്കുന്ന നക്ഷത്രമാണ് ഞാറ്റുവേല — കേരളത്തിലെ കൃഷി-മഴക്കാല കണക്കുകളുടെ അടിസ്ഥാനം (ഉദാ: തിരുവാതിര ഞാറ്റുവേല).",
    njattuvelaNoteEn: "Njattuvela is the nakshatra the Sun is transiting — Kerala's traditional farming/monsoon reckoning (e.g. Thiruvathira njattuvela).",
    vishu, medam1, chingam1,
    sunrise: p.sunrise, sunset: p.sunset,
    nakshatraEndsAt: p.nakshatra.endsAt,
    nakshatraEndsAtLocal: p.nakshatra.endsAtLocal,
    nextNakshatraMl: changesToday(p.nakshatra.endsAt) ? nakshatraMl(nextNakIdx) : null,
    nextNakshatraEn: changesToday(p.nakshatra.endsAt)
      ? (NAKSHATRA_NAMES[nextNakIdx] ?? null) : null,
    nextNakshatraMlEn: changesToday(p.nakshatra.endsAt)
      ? (NAKSHATRA_ML_EN[nextNakIdx] ?? null) : null,
    tithiEndsAt: p.tithi.endsAt,
    tithiEndsAtLocal: p.tithi.endsAtLocal,
    nextTithiMl: changesToday(p.tithi.endsAt) ? tithiMlOf(nextTithiEn) : null,
    nextTithiEn: changesToday(p.tithi.endsAt) ? nextTithiEn : null,
    festivalMl: dateStr === vishu
      ? `വിഷു (മേടം ${vishuMedamDay}) — സൂര്യൻ മേടരാശിയിൽ പ്രവേശിച്ച ശേഷമുള്ള ആദ്യ സൂര്യോദയം, വിഷുക്കണി`
      : dateStr === chingam1 ? "ചിങ്ങം 1 — കൊല്ലവർഷം പുതുവർഷം" : null,
    festivalEn: dateStr === vishu
      ? `Vishu (Medam ${vishuMedamDay}) — first sunrise after the Sun enters Mesha, Vishukkani`
      : dateStr === chingam1 ? "Chingam 1 — Kollavarsham New Year" : null,
  };
}

/* ---------------- Dasa Porutham (10 porutham) ---------------- */
const NAK_GANA = [
  "Deva","Manushya","Rakshasa","Manushya","Deva","Manushya","Deva","Deva","Rakshasa",
  "Rakshasa","Manushya","Manushya","Deva","Rakshasa","Deva","Rakshasa","Deva","Rakshasa",
  "Rakshasa","Manushya","Manushya","Deva","Rakshasa","Rakshasa","Manushya","Manushya","Deva",
] as const;
const NAK_YONI = [
  "Horse","Elephant","Sheep","Serpent","Serpent","Dog","Cat","Sheep","Cat",
  "Rat","Rat","Cow","Buffalo","Tiger","Buffalo","Tiger","Deer","Deer",
  "Dog","Monkey","Mongoose","Monkey","Lion","Horse","Lion","Cow","Elephant",
] as const;
const YONI_ENEMIES: Array<[string, string]> = [
  ["Horse","Buffalo"],["Elephant","Lion"],["Sheep","Monkey"],["Serpent","Mongoose"],
  ["Dog","Deer"],["Cat","Rat"],["Cow","Tiger"],
];
/* Rajju group per nakshatra: 0 Pada, 1 Kati, 2 Nabhi, 3 Kantha, 4 Siro */
const RAJJU = [
  0,1,2,3,4,3,2,1,0, 0,1,2,3,4,3,2,1,0, 0,1,2,3,4,3,2,1,0,
] as const;
const RAJJU_NAMES = [
  { ml: "പാദ രജ്ജു", en: "Pada rajju" }, { ml: "കടി രജ്ജു", en: "Kati rajju" },
  { ml: "നാഭി രജ്ജു", en: "Nabhi rajju" }, { ml: "കണ്ഠ രജ്ജു", en: "Kantha rajju" },
  { ml: "ശിരോ രജ്ജു", en: "Siro rajju" },
];
const VEDHA_PAIRS: Array<[number, number]> = [
  [0,17],[1,16],[2,15],[3,14],[4,13],[4,22],[13,22],[5,21],[6,20],[7,19],
  [8,18],[9,26],[10,25],[11,24],[12,23],
];
const FRIENDSHIP: Record<string, Record<string, "F" | "N" | "E">> = {
  Sun: { Moon: "F", Mars: "F", Mercury: "N", Jupiter: "F", Venus: "E", Saturn: "E" },
  Moon: { Sun: "F", Mars: "N", Mercury: "F", Jupiter: "N", Venus: "N", Saturn: "N" },
  Mars: { Sun: "F", Moon: "F", Mercury: "E", Jupiter: "F", Venus: "N", Saturn: "N" },
  Mercury: { Sun: "F", Moon: "E", Mars: "N", Jupiter: "N", Venus: "F", Saturn: "N" },
  Jupiter: { Sun: "F", Moon: "F", Mars: "F", Mercury: "E", Venus: "E", Saturn: "N" },
  Venus: { Sun: "E", Moon: "E", Mars: "N", Mercury: "F", Jupiter: "N", Saturn: "F" },
  Saturn: { Sun: "E", Moon: "E", Mars: "E", Mercury: "F", Jupiter: "N", Venus: "F" },
};
/* Vashya groups: 0 Chatushpada, 1 Manava, 2 Jalachara, 3 Vanachara, 4 Keeta */
function vashyaGroup(signIndex: number, degreeInSign: number): number {
  switch (signIndex) {
    case 0: case 1: return 0;
    case 2: case 5: case 6: case 10: return 1;
    case 3: case 11: return 2;
    case 4: return 3;
    case 7: return 4;
    case 8: return degreeInSign < 15 ? 1 : 0;
    case 9: return degreeInSign < 15 ? 0 : 2;
    default: return 1;
  }
}
const VASHYA_TABLE = [
  [2,1,1,0,1],[1,2,0.5,0,1],[1,0.5,2,1,1],[0,0,1,2,0],[1,0,1,0,2],
];

export type PoruthamStatus = "good" | "medium" | "bad";
export interface PoruthamItem {
  key: string; nameMl: string; nameEn: string; status: PoruthamStatus;
  basisMl: string; basisEn: string; essential?: boolean;
}
export interface PoruthamResult {
  items: PoruthamItem[];
  score: number; // good = 1, medium = 0.5, of 10
  goodCount: number; mediumCount: number; badCount: number;
  rajjuOk: boolean; vedhaOk: boolean;
  verdictMl: string; verdictEn: string;
}

export function dasaPorutham(boyChart: Chart, girlChart: Chart): PoruthamResult {
  const boy = boyChart.moon;
  const girl = girlChart.moon;
  const count = ((boy.nakshatraIndex - girl.nakshatraIndex + 27) % 27) + 1;
  const girlStarMl = nakshatraMl(girl.nakshatraIndex);
  const boyStarMl = nakshatraMl(boy.nakshatraIndex);
  const girlStarEn = NAKSHATRA_ML_EN[girl.nakshatraIndex];
  const boyStarEn = NAKSHATRA_ML_EN[boy.nakshatraIndex];
  const items: PoruthamItem[] = [];
  const add = (key: string, nameMl: string, nameEn: string, status: PoruthamStatus,
    basisMl: string, basisEn: string, essential = false) =>
    items.push({ key, nameMl, nameEn, status, basisMl, basisEn, essential });

  // 1 Dinam
  const rem = count % 9;
  add("dinam", "ദിനപ്പൊരുത്തം", "Dinam Porutham",
    [2, 4, 6, 8, 0].includes(rem) ? "good" : "bad",
    `പെൺകുട്ടിയുടെ ${girlStarMl} നക്ഷത്രം മുതൽ ആൺകുട്ടിയുടെ ${boyStarMl} വരെ എണ്ണിയാൽ ${count}. ഒമ്പത് കൊണ്ട് ഹരിച്ചാൽ ശിഷ്ടം ${rem} — 2, 4, 6, 8, 0 എന്നിവയാണ് ശുഭം`,
    `${girlStarEn} to ${boyStarEn} counts ${count}; remainder ${rem} on dividing by 9 (2/4/6/8/0 favourable)`);
  // 2 Ganam
  const boyGana = NAK_GANA[boy.nakshatraIndex] ?? "Deva";
  const girlGana = NAK_GANA[girl.nakshatraIndex] ?? "Deva";
  const ganaMl: Record<string, string> = { Deva: "ദേവഗണം", Manushya: "മനുഷ്യഗണം", Rakshasa: "രാക്ഷസഗണം" };
  add("ganam", "ഗണപ്പൊരുത്തം", "Ganam Porutham",
    boyGana === girlGana ? "good"
      : [boyGana, girlGana].includes("Rakshasa") ? "bad" : "medium",
    `പെൺകുട്ടി ${ganaMl[girlGana]}, ആൺകുട്ടി ${ganaMl[boyGana]}. ഒരേ ഗണമാണെങ്കിൽ ഉത്തമം, ദേവനും മനുഷ്യനും തമ്മിൽ മധ്യമം, രാക്ഷസഗണത്തോട് മറ്റേത് ചേർന്നാലും പാരമ്പര്യം ശുഭമായി കാണില്ല`,
    `Girl ${girlGana} gana, boy ${boyGana} gana — same gana best, Deva–Manushya middling, Rakshasa with others does not match`);
  // 3 Mahendram
  add("mahendram", "മാഹേന്ദ്രപ്പൊരുത്തം", "Mahendram Porutham",
    [4, 7, 10, 13, 16, 19, 22, 25].includes(count) ? "good" : "bad",
    `എണ്ണം ${count}. 4, 7, 10, 13, 16, 19, 22, 25 എന്നിവയിലൊന്നായാൽ മാഹേന്ദ്രപ്പൊരുത്തമുണ്ട് — സന്താനത്തിനും കുടുംബവൃദ്ധിക്കും നല്ലതെന്നാണ് പാരമ്പര്യം`,
    `Count ${count} — Mahendram is present at 4/7/10/13/16/19/22/25 (children & family growth)`);
  // 4 Sthree Deergham
  add("sthreeDeergham", "സ്ത്രീദീർഘപ്പൊരുത്തം", "Sthree Deergham Porutham",
    count > 13 ? "good" : count >= 8 ? "medium" : "bad",
    `എണ്ണം ${count}. പതിമൂന്നിൽ കൂടുതലായാൽ ഉത്തമം, എട്ടിനും പതിമൂന്നിനും ഇടയായാൽ മധ്യമം — പെൺകുട്ടിയുടെ ക്ഷേമമാണ് ഇവിടെ നോക്കുന്നത്`,
    `Count ${count} — above 13 is ideal, 8–13 middling (bride's wellbeing)`);
  // 5 Yoni
  const boyYoni = NAK_YONI[boy.nakshatraIndex] ?? "Horse";
  const girlYoni = NAK_YONI[girl.nakshatraIndex] ?? "Horse";
  const yoniEnemy = YONI_ENEMIES.some(([a, b]) =>
    (a === boyYoni && b === girlYoni) || (a === girlYoni && b === boyYoni));
  add("yoni", "യോനിപ്പൊരുത്തം", "Yoni Porutham",
    yoniEnemy ? "bad" : boyYoni === girlYoni ? "good" : "medium",
    `പെൺകുട്ടി ${girlYoni} യോനി, ആൺകുട്ടി ${boyYoni} യോനി${yoniEnemy ? " — ശത്രുയോനി ജോടി" : boyYoni === girlYoni ? " — ഒരേ യോനി" : " — ശത്രുതയില്ല"}`,
    `Girl ${girlYoni} yoni, boy ${boyYoni} yoni${yoniEnemy ? " — enemy yoni pair" : boyYoni === girlYoni ? " — same yoni" : " — no enmity"}`);
  // 6 Rashi
  const rashiDist = ((boy.signIndex - girl.signIndex + 12) % 12) + 1;
  add("rashi", "രാശിപ്പൊരുത്തം", "Rashi Porutham",
    [1, 7, 9, 10, 11].includes(rashiDist) ? "good"
      : [3, 4].includes(rashiDist) ? "medium" : "bad",
    `പെൺകുട്ടിയുടെ ${rashiMl(girl.signIndex)} രാശിയിൽ നിന്ന് എണ്ണിയാൽ ആൺകുട്ടിയുടെ ${rashiMl(boy.signIndex)} രാശി ${rashiDist}-ാമത്തേതാണ്. 6-ഉം 8-ഉം (ഷഷ്ഠാഷ്ടകം), 2-ഉം 12-ഉം പാരമ്പര്യം ഒഴിവാക്കും`,
    `Boy's ${RASHI_ML_EN[boy.signIndex]} is ${rashiDist} from girl's ${RASHI_ML_EN[girl.signIndex]} — 6/8 and 2/12 positions are avoided`);
  // 7 Rashi Adhipathi
  const boyLord = SIGN_LORDS[boy.signIndex] ?? "Mars";
  const girlLord = SIGN_LORDS[girl.signIndex] ?? "Mars";
  const rel = boyLord === girlLord ? "F"
    : (FRIENDSHIP[boyLord]?.[girlLord] === "F" && FRIENDSHIP[girlLord]?.[boyLord] === "F") ? "F"
    : (FRIENDSHIP[boyLord]?.[girlLord] === "E" || FRIENDSHIP[girlLord]?.[boyLord] === "E") ? "E" : "N";
  add("rashiAdhipathi", "രാശ്യധിപപ്പൊരുത്തം", "Rashi Adhipathi Porutham",
    rel === "F" ? "good" : rel === "N" ? "medium" : "bad",
    `രാശ്യധിപന്മാർ: പെൺകുട്ടി ${GRAHA_ML[girlLord]}, ആൺകുട്ടി ${GRAHA_ML[boyLord]} — ${rel === "F" ? "മിത്രങ്ങൾ/ഒരേ ഗ്രഹം" : rel === "N" ? "സമന്മാർ" : "ശത്രുക്കൾ"}`,
    `Moon-sign lords: girl ${girlLord}, boy ${boyLord} — ${rel === "F" ? "friends or same lord" : rel === "N" ? "neutral" : "enemies"}`);
  // 8 Vasyam
  const vashya = VASHYA_TABLE[vashyaGroup(girl.signIndex, girl.degreeInSign)]
    ?.[vashyaGroup(boy.signIndex, boy.degreeInSign)] ?? 0;
  add("vasyam", "വശ്യപ്പൊരുത്തം", "Vasyam Porutham",
    vashya >= 1 ? "good" : vashya > 0 ? "medium" : "bad",
    `${rashiMl(girl.signIndex)} രാശിയും ${rashiMl(boy.signIndex)} രാശിയും തമ്മിൽ വശ്യബലം ${vashya}/2 — പരസ്പരമുള്ള ആകർഷണമാണ് ഇവിടെ നോക്കുന്നത്`,
    `${RASHI_ML_EN[girl.signIndex]}–${RASHI_ML_EN[boy.signIndex]} vashya strength ${vashya}/2 — mutual attraction`);
  // 9 Rajju (essential)
  const boyRajju = RAJJU[boy.nakshatraIndex] ?? 0;
  const girlRajju = RAJJU[girl.nakshatraIndex] ?? 0;
  const rajjuOk = boyRajju !== girlRajju;
  add("rajju", "രജ്ജുപ്പൊരുത്തം", "Rajju Porutham",
    rajjuOk ? "good" : "bad",
    `പെൺകുട്ടി ${RAJJU_NAMES[girlRajju]?.ml}, ആൺകുട്ടി ${RAJJU_NAMES[boyRajju]?.ml}${rajjuOk ? " — വ്യത്യസ്ത രജ്ജു" : " — ഒരേ രജ്ജു (രജ്ജുദോഷം, ഏറ്റവും പ്രധാനം)"}`,
    `Girl ${RAJJU_NAMES[girlRajju]?.en}, boy ${RAJJU_NAMES[boyRajju]?.en}${rajjuOk ? " — different rajju" : " — same rajju (Rajju dosham, treated as decisive)"}`,
    true);
  // 10 Vedham (essential)
  const vedha = VEDHA_PAIRS.some(([a, b]) =>
    (a === boy.nakshatraIndex && b === girl.nakshatraIndex) ||
    (a === girl.nakshatraIndex && b === boy.nakshatraIndex));
  add("vedham", "വേധപ്പൊരുത്തം", "Vedham Porutham",
    vedha ? "bad" : "good",
    vedha ? `${girlStarMl} നക്ഷത്രവും ${boyStarMl} നക്ഷത്രവും വേധജോടിയാണ് — ഇത് ഒഴിവാക്കണമെന്നാണ് പാരമ്പര്യം പറയുന്നത്`
      : `${girlStarMl} നക്ഷത്രവും ${boyStarMl} നക്ഷത്രവും തമ്മിൽ വേധമില്ല, അത് ശുഭമാണ്`,
    vedha ? `${girlStarEn}–${boyStarEn} is a vedha pair — tradition advises avoiding`
      : `No vedha between ${girlStarEn} and ${boyStarEn}`,
    true);

  const goodCount = items.filter((i) => i.status === "good").length;
  const mediumCount = items.filter((i) => i.status === "medium").length;
  const badCount = items.filter((i) => i.status === "bad").length;
  const score = goodCount + mediumCount * 0.5;
  const verdictEn = !rajjuOk || vedha
    ? `Score ${score}/10, but ${!rajjuOk ? "Rajju" : "Vedha"} does not match — Kerala tradition treats this as decisive and families usually consult a jyothishi about exceptions before deciding. This is a traditional screen, not a verdict on two people.`
    : score >= 7
      ? `Score ${score}/10 with Rajju and Vedha clear — traditionally a good match (7+ of 10). Full charts, papa samyam and chovva dosham below complete the picture.`
      : score >= 5
        ? `Score ${score}/10 with Rajju and Vedha clear — traditionally acceptable (5–6 average); weigh the full charts and papa samyam below.`
        : `Score ${score}/10 — below the usual 5–6 minimum though Rajju/Vedha are clear; a full-chart reading is advised before deciding.`;
  const verdictMl = !rajjuOk || vedha
    ? `പത്തിൽ ${score} പൊരുത്തമുണ്ട്, പക്ഷേ കേൾക്കൂ — ${!rajjuOk ? "രജ്ജു" : "വേധം"} ചേരുന്നില്ല. കേരള പാരമ്പര്യത്തിൽ ഇത് നിർണ്ണായകമായാണ് കാണുന്നത്. തീരുമാനം എടുക്കുന്നതിന് മുമ്പ് ഒരു ജ്യോതിഷിയോട് ഇതിന് അപവാദമുണ്ടോ എന്ന് ചോദിക്കുന്നതാണ് പതിവ്. പിന്നെ ഒരു കാര്യം — ഇത് പരമ്പരാഗതമായ ഒരു പരിശോധന മാത്രമാണ്, രണ്ട് മനുഷ്യരെക്കുറിച്ചുള്ള അവസാന വിധിയല്ല.`
    : score >= 7
      ? `പത്തിൽ ${score} പൊരുത്തം, രജ്ജുവും വേധവും ശുഭം. പാരമ്പര്യപ്രകാരം ഇത് നല്ല പൊരുത്തമാണ്, പത്തിൽ ഏഴോ അതിന് മുകളിലോ ആണല്ലോ. താഴെ പാപസാമ്യവും ചൊവ്വാദോഷവും കൂടി നോക്കിയാൽ ചിത്രം പൂർണ്ണമാകും.`
      : score >= 5
        ? `പത്തിൽ ${score} പൊരുത്തം, രജ്ജുവും വേധവും ശുഭം. പാരമ്പര്യപ്രകാരം ഇത് സ്വീകരിക്കാവുന്നതാണ് — അഞ്ചോ ആറോ ശരാശരിയാണ്. മുഴുവൻ ജാതകവും പാപസാമ്യവും കൂടി വിലയിരുത്തിയിട്ട് തീരുമാനിക്കൂ.`
        : `പത്തിൽ ${score} പൊരുത്തമേയുള്ളൂ. സാധാരണ പറയുന്ന അഞ്ചോ ആറോ എന്ന കുറഞ്ഞ അളവിലും താഴെയാണ്, രജ്ജുവും വേധവും ശുഭമാണെങ്കിലും. തീരുമാനത്തിന് മുമ്പ് മുഴുവൻ ജാതകവും പരിശോധിക്കുന്നതാണ് നല്ലത്, കേട്ടോ.`;
  return { items, score, goodCount, mediumCount, badCount, rajjuOk, vedhaOk: !vedha, verdictMl, verdictEn };
}

/* ---------------- Papa samyam + chovva dosham ----------------
 * Kerala practice: papagrahas (Sun, Mars, Saturn, Rahu, Ketu) in
 * houses 1/2/4/7/8/12 from Lagna add papa points; samyam (balance)
 * when the boy's total is equal to or greater than the girl's.
 * Weights follow a common Kerala convention; conventions vary, so
 * the per-graha breakdown is shown. */
const PAPA_HOUSES = [1, 2, 4, 7, 8, 12];
const PAPA_WEIGHT: Record<string, number> = { Mars: 1, Saturn: 0.5, Sun: 0.5, Rahu: 0.5, Ketu: 0.5 };
export interface PapaResult {
  total: number;
  detail: Array<{ graha: string; grahaMl: string; house: number; points: number }>;
}
export function papaPoints(chart: Chart): PapaResult {
  const detail: PapaResult["detail"] = [];
  let total = 0;
  for (const g of chart.grahas) {
    const w = PAPA_WEIGHT[g.graha];
    if (w && PAPA_HOUSES.includes(g.house)) {
      detail.push({ graha: g.graha, grahaMl: GRAHA_ML[g.graha] ?? g.graha, house: g.house, points: w });
      total += w;
    }
  }
  return { total, detail };
}
export interface ChovvaResult {
  present: boolean; marsHouseFromLagna: number; marsHouseFromMoon: number;
  marsHouseFromVenus: number; cancelled: string | null;
  labelMl: string; labelEn: string;
}
export function chovvaDosham(chart: Chart): ChovvaResult {
  const m = mangalDosha(chart);
  const mars = chart.grahas.find((g) => g.graha === "Mars");
  const venus = chart.grahas.find((g) => g.graha === "Venus");
  const fromVenus = mars && venus ? ((mars.signIndex - venus.signIndex + 12) % 12) + 1 : 0;
  // Kerala chovva dosham also counts the 2nd house (in m via 1/4/7/8/12;
  // add 2nd-house check here).
  const present = m.fromLagna || m.marsHouseFromLagna === 2;
  let cancelled = m.cancelled;
  if (present && !cancelled && mars) {
    if ([0, 4, 7, 9, 10].includes(mars.signIndex) && [1, 2, 4, 7, 8, 12].includes(m.marsHouseFromLagna)) {
      // Classical sign-based exceptions are tradition-specific; only
      // note own/exalted (already in m.cancelled). No extra claim.
    }
    if (mars.combust) cancelled = "Chovva (Mars) is combust (astangatham) — traditionally the dosham is greatly reduced";
  }
  return {
    present, marsHouseFromLagna: m.marsHouseFromLagna,
    marsHouseFromMoon: m.marsHouseFromMoon, marsHouseFromVenus: fromVenus,
    cancelled,
    labelMl: present
      ? `ചൊവ്വ ലഗ്നത്തിൽ നിന്ന് ${m.marsHouseFromLagna}-ാം ഭാവത്തിലാണ്. ചൊവ്വാദോഷം ${cancelled ? "ഉണ്ടെങ്കിലും അതിന് പരിഹാരമുണ്ട്, പേടിക്കണ്ട" : "ഉണ്ട്"}`
      : `ചൊവ്വ ലഗ്നത്തിൽ നിന്ന് ${m.marsHouseFromLagna}-ാം ഭാവത്തിലാണ്. ചൊവ്വാദോഷമില്ല`,
    labelEn: present
      ? `Chovva (Mars) in house ${m.marsHouseFromLagna} from Lagna — chovva dosham ${cancelled ? "present with cancellation (pariharam)" : "present"}`
      : `Chovva (Mars) in house ${m.marsHouseFromLagna} from Lagna — no chovva dosham`,
  };
}
export interface PapaSamyam {
  boy: PapaResult; girl: PapaResult; balanced: boolean;
  verdictMl: string; verdictEn: string;
  boyChovva: ChovvaResult; girlChovva: ChovvaResult;
}
export function papaSamyam(boyChart: Chart, girlChart: Chart): PapaSamyam {
  const boy = papaPoints(boyChart);
  const girl = papaPoints(girlChart);
  const balanced = boy.total >= girl.total;
  const boyChovva = chovvaDosham(boyChart);
  const girlChovva = chovvaDosham(girlChart);
  const bothChovva = boyChovva.present && girlChovva.present && !boyChovva.cancelled && !girlChovva.cancelled;
  return {
    boy, girl, balanced, boyChovva, girlChovva,
    verdictMl: `പാപബിന്ദുക്കൾ നോക്കാം — ആൺകുട്ടിക്ക് ${boy.total}, പെൺകുട്ടിക്ക് ${girl.total}. ${balanced ? "പാപസാമ്യമുണ്ട്, ആൺകുട്ടിയുടെ പാപം തുല്യമോ കൂടുതലോ ആണ്" : "പാപസാമ്യം കുറവാണ്, പെൺകുട്ടിയുടെ പാപമാണ് കൂടുതൽ. ഇത് ഒരു ജ്യോതിഷിയോട് ചർച്ച ചെയ്തിട്ട് മുന്നോട്ട് പോകൂ"}.${bothChovva ? " ഇരുവർക്കും ചൊവ്വാദോഷമുള്ളതുകൊണ്ട്, പരമ്പരാഗതമായി ദോഷങ്ങൾ പരസ്പരം ശമിക്കുമെന്നാണ് പറയുന്നത്." : ""}`,
    verdictEn: `Papa points: boy ${boy.total}, girl ${girl.total} — ${balanced ? "papa samyam is balanced (boy's papa equal or greater)" : "papa samyam is short (girl's papa greater); discuss with a jyothishi"}.${bothChovva ? " Both have chovva dosham, traditionally cancelling each other." : ""}`,
  };
}

/* ---------------- Thalakkuri summary ----------------
 * The one-page Kerala-style chart summary: lagna, moon rashi/star,
 * dasha balance + current dasha, chovva, strong/weak grahas. */
export interface Thalakkuri {
  lagnaMl: string; lagnaEn: string;
  rashiMl: string; rashiEn: string;
  nakshatraMl: string; nakshatraEn: string; pada: number;
  dashaBalanceMl: string; dashaBalanceEn: string;
  currentDashaMl: string; currentDashaEn: string;
  chovvaMl: string; chovvaEn: string;
  linesMl: string[]; linesEn: string[];
}
export function thalakkuri(chart: Chart): Thalakkuri {
  const d = chart.dasha;
  const chovva = chovvaDosham(chart);
  const strong = chart.grahas.filter((g) => ["Exalted", "Own sign", "Moolatrikona"].includes(g.dignity));
  const weak = chart.grahas.filter((g) => g.dignity === "Debilitated" || g.combust);
  const grahaListMl = (list: typeof strong) =>
    list.map((g) => `${GRAHA_ML[g.graha]} (${rashiMl(g.signIndex)}, ${g.house}-ാം ഭാവം)`).join(", ") || "—";
  const grahaListEn = (list: typeof strong) =>
    list.map((g) => `${g.sanskrit} (${g.sign}, house ${g.house})`).join(", ") || "—";
  const birthLordMl = GRAHA_ML[d.birthLord] ?? d.birthLord;
  const mahaMl = d.currentMaha ? (GRAHA_ML[d.currentMaha.lord] ?? d.currentMaha.lord) : "—";
  const antarMl = d.currentAntar ? (GRAHA_ML[d.currentAntar.lord] ?? d.currentAntar.lord) : "—";
  return {
    lagnaMl: rashiMl(chart.lagna.signIndex), lagnaEn: RASHI_ML_EN[chart.lagna.signIndex] ?? chart.lagna.sign,
    rashiMl: rashiMl(chart.moon.signIndex), rashiEn: RASHI_ML_EN[chart.moon.signIndex] ?? chart.moon.sign,
    nakshatraMl: nakshatraMl(chart.moon.nakshatraIndex),
    nakshatraEn: NAKSHATRA_ML_EN[chart.moon.nakshatraIndex] ?? chart.moon.nakshatra,
    pada: chart.moon.pada,
    dashaBalanceMl: `ജനിച്ചപ്പോൾ ${birthLordMl} ദശയായിരുന്നു, അതിൽ ബാക്കി ${d.balanceYearsAtBirth.toFixed(2)} വർഷം`,
    dashaBalanceEn: `Birth dasha: ${d.birthLord}, balance ${d.balanceYearsAtBirth.toFixed(2)} years`,
    currentDashaMl: d.currentMaha
      ? `ഇപ്പോൾ നടക്കുന്നത് ${mahaMl} മഹാദശ${d.currentAntar ? `, അതിൽ ${antarMl} അന്തർദശ (${d.currentAntar.start} മുതൽ ${d.currentAntar.end} വരെ)` : ""}`
      : "ദശയുടെ വിവരം ലഭ്യമല്ല",
    currentDashaEn: d.currentMaha
      ? `Now ${d.currentMaha.lord} Mahadasha${d.currentAntar ? `, ${d.currentAntar.lord} Antardasha (${d.currentAntar.start} → ${d.currentAntar.end})` : ""}`
      : "Dasha unavailable",
    chovvaMl: chovva.labelMl, chovvaEn: chovva.labelEn,
    linesMl: [
      `ലഗ്നം ${rashiMl(chart.lagna.signIndex)}, ${chart.lagna.degreeInSign.toFixed(2)} ഡിഗ്രി. ചന്ദ്രൻ ${rashiMl(chart.moon.signIndex)} രാശിയിൽ, ${nakshatraMl(chart.moon.nakshatraIndex)} നക്ഷത്രം ${chart.moon.pada}-ാം പാദം.`,
      `ബലമുള്ള ഗ്രഹങ്ങൾ ഇവയാണ്: ${grahaListMl(strong)}.`,
      `ശ്രദ്ധിക്കേണ്ട ഗ്രഹങ്ങൾ, നീചത്തിലോ അസ്തംഗതമായോ ഉള്ളവ: ${grahaListMl(weak)}.`,
      chovva.labelMl + (chovva.cancelled ? ` പരിഹാരം: ${chovva.cancelled}.` : ""),
    ],
    linesEn: [
      `Lagna ${RASHI_ML_EN[chart.lagna.signIndex]} (${chart.lagna.degreeInSign.toFixed(2)}°), Moon in ${RASHI_ML_EN[chart.moon.signIndex]}, ${NAKSHATRA_ML_EN[chart.moon.nakshatraIndex]} nakshatra pada ${chart.moon.pada}.`,
      `Strong grahas: ${grahaListEn(strong)}.`,
      `Grahas needing care (debilitated/combust): ${grahaListEn(weak)}.`,
      chovva.labelEn + (chovva.cancelled ? ` Cancellation: ${chovva.cancelled}.` : ""),
    ],
  };
}

/* ---------------- Devaprashnam / prashnam (honest info) ---------------- */
export const DEVAPRASHNAM_INFO = {
  titleMl: "ദേവപ്രശ്നവും പ്രശ്നജ്യോതിഷവും",
  titleEn: "Devaprashnam & Prashnam",
  bodyMl: "കേരളത്തിലെ ക്ഷേത്രപാരമ്പര്യത്തിൽ ദേവപ്രശ്നം എന്നത് ക്ഷേത്രകാര്യങ്ങളെക്കുറിച്ച് (ഉത്സവം, ജീർണ്ണോദ്ധാരണം, ദേവഹിതം) അഷ്ടമംഗലപ്രശ്നത്തിലൂടെ ജ്യോതിഷികൾ കൂട്ടമായി നിർണ്ണയിക്കുന്ന ചടങ്ങാണ്; പ്രശ്നജ്യോതിഷം ചോദ്യം ചോദിക്കുന്ന സമയത്തെ ലഗ്നം വെച്ച് ഉത്തരം നോക്കുന്ന രീതിയാണ്. ഇവ വിശ്വാസപാരമ്പര്യങ്ങളാണ്, ശാസ്ത്രീയമായി തെളിയിക്കപ്പെട്ടതല്ല. AstroMitra-യിൽ ദേവപ്രശ്നം നടത്തുന്നില്ല — വിവരം മാത്രം. ക്ഷേത്രകാര്യങ്ങൾക്ക് ക്ഷേത്രഭരണസമിതിയെയും പരിചയസമ്പന്നരായ ജ്യോതിഷികളെയും സമീപിക്കൂ. ഭയം വിൽക്കുന്ന പരിഹാരങ്ങളിൽ നിന്ന് അകലം പാലിക്കൂ.",
  bodyEn: "In Kerala temple tradition, devaprashnam is a collective rite where jyothishis read the deity's will on temple matters (festivals, renovation) through ashtamangala prashnam; prashna jyotisham answers a question from the lagna of the moment it is asked. These are belief traditions, not scientifically established. AstroMitra does not perform devaprashnam — this is information only. For temple matters, approach the temple committee and experienced jyothishis. Stay away from fear-selling remedies.",
};

/* Kerala remedies context (respectful, no fear-selling). */
export const KERALA_REMEDIES = {
  titleMl: "കേരള പരിഹാരങ്ങൾ — ശാന്തമായി",
  titleEn: "Kerala remedies — calmly",
  bodyMl: "കേരള പാരമ്പര്യത്തിലെ സാധാരണ പരിഹാരങ്ങൾ ലളിതമാണ്: ക്ഷേത്രദർശനം, വിളക്ക് വെക്കൽ, നാമജപം, ദാനം, മുതിർന്നവരെ ബഹുമാനിക്കൽ, ശനിയാഴ്ച എള്ളെണ്ണ വിളക്ക്, വ്യാഴാഴ്ച ഗുരുസ്മരണം തുടങ്ങിയവ. ഇവ മനസ്സിന് സമാധാനം തരുന്ന ആചാരങ്ങളാണ്; രോഗചികിത്സയ്ക്കോ സാമ്പത്തിക തീരുമാനങ്ങൾക്കോ പകരമല്ല. വലിയ തുക ചെലവാക്കുന്ന പൂജകൾക്ക് മുമ്പ് രണ്ടാമതൊരു അഭിപ്രായം തേടൂ — ഭയം കാണിച്ച് പണം വാങ്ങുന്നത് ജ്യോതിഷമല്ല.",
  bodyEn: "Common Kerala remedies are simple: temple visits, lighting a lamp, namajapam, charity, respecting elders, a sesame-oil lamp on Saturdays, remembering the guru on Thursdays. These are practices that bring peace of mind; they do not replace medical care or financial decisions. Before any expensive pooja, take a second opinion — taking money by showing fear is not jyotisham.",
};

export { panchangFor };

/* ---------------- Malayalam kundli reading (Guruji) ----------------
 * Deterministic, chart-grounded, Kerala consultation style with
 * Guruji's dry wit. Every number/date comes from the computed chart. */
const HOUSE_MEANS_ML = [
  "ശരീരം, വ്യക്തിത്വം, ആരോഗ്യത്തിന്റെ അടിസ്ഥാനം", "ധനം, കുടുംബം, വാക്ക്",
  "സഹോദരങ്ങൾ, ധൈര്യം, ചെറിയ യാത്രകൾ", "അമ്മ, വീട്, മനസ്സമാധാനം",
  "സന്താനം, ബുദ്ധി, പൂർവ്വപുണ്യം", "രോഗം, കടം, ശത്രുക്കൾ, ദൈനംദിന ജോലി",
  "വിവാഹം, പങ്കാളിത്തം", "ആയുസ്സ്, രഹസ്യങ്ങൾ, പെട്ടെന്നുള്ള മാറ്റങ്ങൾ",
  "ഭാഗ്യം, ധർമ്മം, ഗുരു, ദീർഘയാത്ര", "കർമ്മം, ജോലി, പദവി",
  "ലാഭം, സുഹൃത്തുക്കൾ, ആഗ്രഹസാഫല്യം", "ചെലവ്, വിദേശം, മോക്ഷം",
];
export function detailedReadingMl(name: string, chart: Chart): string {
  const byGraha = (g: string) => chart.grahas.find((x) => x.graha === g)!;
  const houseSignIdx = (house: number) => (chart.lagna.signIndex + house - 1) % 12;
  const houseLord = (house: number) => SIGN_LORDS[houseSignIdx(house)] ?? "Sun";
  const dignityMl = (d: string) =>
    d === "Exalted" ? "ഉച്ചത്തിൽ, നല്ല ബലത്തോടെ" : d === "Own sign" ? "സ്വന്തം രാശിയിൽ"
    : d === "Moolatrikona" ? "മൂലത്രികോണത്തിൽ" : d === "Debilitated" ? "നീചത്തിൽ, ബലം കുറഞ്ഞ്" : "";
  const place = (g: string) => {
    const x = byGraha(g);
    return `${GRAHA_ML[g]} ${rashiMl(x.signIndex)} രാശിയിൽ ${x.degreeInSign.toFixed(2)} ഡിഗ്രിയിൽ, ${nakshatraMl(x.nakshatraIndex)} നക്ഷത്രം ${x.pada}-ാം പാദം, ലഗ്നത്തിൽ നിന്ന് ${x.house}-ാം ഭാവത്തിൽ` +
      `${dignityMl(x.dignity) ? `, ${dignityMl(x.dignity)}` : ""}${x.combust ? ", സൂര്യനോട് അടുത്ത് അസ്തംഗതനായി" : ""}` +
      `${x.retrograde && g !== "Rahu" && g !== "Ketu" ? ", വക്രഗതിയിൽ" : ""}, നവാംശത്തിൽ ${rashiMl(x.navamsaSignIndex)}`;
  };
  const lordLine = (house: number) => {
    const lord = houseLord(house);
    const x = byGraha(lord);
    const occupants = chart.grahas.filter((g) => g.house === house)
      .map((g) => GRAHA_ML[g.graha]).join(", ");
    return `${house}-ാം ഭാവം, ${HOUSE_MEANS_ML[house - 1]}, ${rashiMl(houseSignIdx(house))} രാശിയിലാണ്. അതിന്റെ അധിപൻ ${GRAHA_ML[lord]} ഇരിക്കുന്നത് ${x.house}-ാം ഭാവത്തിൽ, ${rashiMl(x.signIndex)} രാശിയിൽ${dignityMl(x.dignity) ? `, ${dignityMl(x.dignity)}` : ""}` +
      `${occupants ? `. ഈ ഭാവത്തിൽ തന്നെ ഇരിക്കുന്ന ഗ്രഹങ്ങളുണ്ട്: ${occupants}` : ". ഈ ഭാവത്തിൽ ഗ്രഹമില്ല, അതുകൊണ്ട് ഫലം മുഴുവൻ അധിപനാണ് വഹിക്കുന്നത്"}.`;
  };
  const strong = chart.grahas.filter((g) => ["Exalted", "Own sign", "Moolatrikona"].includes(g.dignity));
  const weak = chart.grahas.filter((g) => g.dignity === "Debilitated" || g.combust);
  const d = chart.dasha;
  const chovva = chovvaDosham(chart);
  const thala = thalakkuri(chart);
  const s: string[] = [];
  s.push(`നമസ്കാരം ${name}, വരൂ ഇരിക്കൂ മോനേ. ചുമ്മാ ടെൻഷൻ അടിക്കേണ്ട, ഗുരുജി പറയാം, കേൾക്കൂ. ജാതകം ഊഹിച്ച് വായിക്കുന്നതല്ല ഞാൻ — കണക്കാക്കിയാണ്. ലാഹിരി അയനാംശം ${chart.ayanamsa.toFixed(4)} ഡിഗ്രി വെച്ച് കൃത്യമായി കണക്കാക്കിയ സ്ഥാനങ്ങളാണ് താഴെ പറയുന്നതെല്ലാം. പിന്നെ ഒരു കാര്യം ആദ്യമേ പറയാം. ജാതകം കാണിക്കുന്നത് പ്രവണതയും സമയവുമാണ്, വിധിയുടെ മുദ്രയല്ല. അവസാന വാക്ക് നിങ്ങളുടെ പ്രയത്നത്തിന്റേതാണ്. അത് മറന്ന്, എല്ലാം ഗ്രഹങ്ങൾ നോക്കിക്കോളും എന്ന് കൈകെട്ടി ഇരുന്നാൽ ഗ്രഹങ്ങൾ പോലും ചിരിക്കും, കേട്ടോ.`);
  s.push(`ആദ്യം തലക്കുറി പറയാം, അതാണ് ജാതകത്തിന്റെ ചുരുക്കം. ${thala.linesMl.join(" ")} ${thala.dashaBalanceMl}. ${thala.currentDashaMl}.`);
  s.push(`1) ലഗ്നം, അതാണ് അടിത്തറ. നിങ്ങളുടെ ലഗ്നം ${rashiMl(chart.lagna.signIndex)}, ${chart.lagna.degreeInSign.toFixed(2)} ഡിഗ്രി, ${nakshatraMl(chart.lagna.nakshatraIndex)} നക്ഷത്രം ${chart.lagna.pada}-ാം പാദം. നവാംശ ലഗ്നം ${rashiMl(rashiIndexOf(chart.lagnaNavamsaSign))}. ലഗ്നാധിപൻ എവിടെയാണെന്ന് നോക്കൂ — ${place(houseLord(1))}. പഴയ ജ്യോതിഷം പറയുന്നത് ഇതാണ്: ലഗ്നാധിപൻ ഇരിക്കുന്നിടത്തേക്കാണ് ജീവിതം വീണ്ടും വീണ്ടും നിങ്ങളുടെ ശ്രദ്ധ വലിക്കുന്നത്. ${lordLine(1)}`);
  s.push(`2) ഇനി ചന്ദ്രനും ജന്മനക്ഷത്രവും. ${place("Moon")}. ചന്ദ്രരാശി ${rashiMl(chart.moon.signIndex)}, ജന്മനക്ഷത്രം ${nakshatraMl(chart.moon.nakshatraIndex)}, ${chart.moon.pada}-ാം പാദം. ആ നക്ഷത്രത്തിന്റെ അധിപനായ ${GRAHA_ML[d.birthLord]} ദശയിലാണ് ജനനം, അതിൽ ബാക്കി ${d.balanceYearsAtBirth.toFixed(2)} വർഷം. മനസ്സ് എങ്ങനെ അനുഭവിക്കും, എങ്ങനെ തീരുമാനിക്കും, തളർന്നാൽ എങ്ങനെ തിരിച്ചുവരും — അതൊക്കെ ചന്ദ്രനാണ് കാണിക്കുന്നത്. ഉറക്കം തെറ്റിയാൽ ആദ്യം പരാതി പറയുന്നതും ചന്ദ്രൻ തന്നെ. അത് ജ്യോതിഷമല്ല, അനുഭവമാണ്, അല്ലേ?`);
  s.push(`3) ഗ്രഹങ്ങളുടെ ബലം നോക്കാം. ബലമുള്ളവ ഇവയാണ്: ${strong.length ? strong.map((g) => `${GRAHA_ML[g.graha]} (${rashiMl(g.signIndex)}, ${g.house}-ാം ഭാവം, ${dignityMl(g.dignity)})`).join(", ") : "ഉച്ചത്തിലോ സ്വന്തം രാശിയിലോ ബലമുള്ള ഗ്രഹമില്ല. സാരമില്ല, ബലം ഭാവാധിപന്മാരിലൂടെയാണ് വരുന്നത്"}. ശ്രദ്ധിക്കേണ്ടവ ഇവയാണ്: ${weak.length ? weak.map((g) => `${GRAHA_ML[g.graha]} (${rashiMl(g.signIndex)}, ${g.house}-ാം ഭാവം${g.dignity === "Debilitated" ? ", നീചത്തിൽ" : ""}${g.combust ? ", അസ്തംഗതൻ" : ""})`).join(", ") : "നീചത്തിലോ അസ്തംഗതമായോ ഒരു ഗ്രഹവുമില്ല. നല്ല കാര്യം തന്നെ, പക്ഷേ അഹങ്കരിക്കാനുള്ള ലൈസൻസല്ല, കേട്ടോ"}.`);
  s.push(`4) ജോലിയുടെ കാര്യം. ${lordLine(10)} ${lordLine(6)} ശനി എവിടെയാണെന്ന് നോക്കൂ — ${place("Saturn")}. പത്താം ഭാവാധിപൻ ഇരിക്കുന്നിടമാണ് ജോലിയുടെ ദിശ. ശനി ക്ഷമയോടെ പണിയെടുക്കുന്നവനെ കൈവിടില്ല. കുറുക്കുവഴി തേടുന്നവനെ നോക്കി മിണ്ടാതിരിക്കും, അത്രേയുള്ളൂ. അവൻ മന്ദനാണ്, പക്ഷേ ഉറപ്പുള്ളവനാണ്.`);
  s.push(`5) പണത്തിന്റെ കാര്യം. ${lordLine(2)} ${lordLine(11)} വ്യാഴം — ${place("Jupiter")}. രണ്ടാം ഭാവത്തിന്റെയും പതിനൊന്നാം ഭാവത്തിന്റെയും അധിപന്മാർ ബലമുള്ളിടത്ത് പണവരവ് സ്ഥിരമായി വരും. പക്ഷേ കേൾക്കൂ, ചെലവ് എഴുതി വെക്കാത്തവന് ഏത് യോഗവും ചോർന്ന പാത്രമാണ്. വെള്ളം നിറച്ചിട്ട് കാര്യമില്ല.`);
  s.push(`6) കല്യാണവും വീടും. ${lordLine(7)} ${lordLine(4)} ശുക്രൻ — ${place("Venus")}. ${chovva.labelMl}${chovva.cancelled ? ` പരിഹാരം: ${chovva.cancelled}.` : ""} ചൊവ്വാദോഷം ശാപമൊന്നുമല്ല, കേട്ടോ. പൊരുത്തം നോക്കുമ്പോൾ പരിഗണിക്കുന്ന ഒരു കാര്യം മാത്രം. തീരുമാനം എടുക്കുന്നത് മുഴുവൻ ജാതകവും ചേർത്ത് നോക്കിയാണ്, ഒരു ബിന്ദു വെച്ച് മാത്രമല്ല.`);
  s.push(`7) ആരോഗ്യവും ദിനചര്യയും. ${lordLine(1)} ${lordLine(6)} ഇത് വൈദ്യോപദേശമല്ല, ആദ്യം തന്നെ പറയാം. അസുഖമുണ്ടെങ്കിൽ ഡോക്ടർ ആദ്യം, ജാതകം പിന്നെ. ഉറക്കം, ഭക്ഷണം, നടത്തം — ഈ മൂന്നും ശരിയായാൽ പകുതി ദോഷങ്ങളും മിണ്ടാതാകും, നോക്കിക്കോളൂ.`);
  s.push(`8) ഇനി ഏറ്റവും പ്രധാനപ്പെട്ടത്, ഇപ്പോഴത്തെ ദശ, സമയം. ${d.currentMaha ? `നിങ്ങൾ ${GRAHA_ML[d.currentMaha.lord]} മഹാദശയിലാണ് (${d.currentMaha.start} മുതൽ ${d.currentMaha.end} വരെ)${d.currentAntar ? `, ${GRAHA_ML[d.currentAntar.lord]} അന്തർദശയോടെ (${d.currentAntar.start} മുതൽ ${d.currentAntar.end} വരെ)` : ""}.` : "ദശ വിവരം ലഭ്യമല്ല."} സമയത്തിന്റെ ചോദ്യങ്ങൾക്കെല്ലാം ഉത്തരം ഈ കാലം വെച്ചാണ് നോക്കേണ്ടത്, ആഗ്രഹം വെച്ചല്ല. ദശ മാറുമ്പോൾ ശ്രദ്ധയും മാറും. അതുവരെ ഈ കാലം ആവശ്യപ്പെടുന്ന പണി ചെയ്യൂ, അതാണ് ബുദ്ധി.`);
  s.push(`9) പരിഹാരങ്ങൾ, ലളിതമായവ മതി. ക്ഷേത്രത്തിൽ പോകുക, വൈകുന്നേരം വിളക്ക് കത്തിക്കുക, നാമജപം, ദാനം, മുതിർന്നവരെ ബഹുമാനിക്കുക — കേരള പാരമ്പര്യത്തിലെ പരിഹാരങ്ങൾ ഇത്ര ലളിതമാണ്. പേടിപ്പിച്ച് വലിയ തുക വാങ്ങുന്ന പൂജകൾ ജ്യോതിഷമല്ല, കച്ചവടമാണ്. രത്നം വേണമെങ്കിൽ മുഴുവൻ ജാതകവും നോക്കിയതിന് ശേഷം മാത്രം.`);
  s.push(`ചുരുക്കി പറഞ്ഞാൽ, ലഗ്നം ${rashiMl(chart.lagna.signIndex)}, ചന്ദ്രൻ ${rashiMl(chart.moon.signIndex)} രാശിയിൽ ${nakshatraMl(chart.moon.nakshatraIndex)} നക്ഷത്രത്തിൽ, ഇപ്പോൾ ${d.currentMaha ? `${GRAHA_ML[d.currentMaha.lord]} മഹാദശ` : "ദശ"} കാലം. ജനനസമയം കൃത്യമാണെങ്കിൽ ഈ വായനയും കൃത്യമാണ്. നാല് മിനിറ്റ് വ്യത്യാസം വന്നാൽ ലഗ്നം ഏകദേശം ഒരു ഡിഗ്രി മാറും, അതുകൊണ്ടാണ് സമയം ഇത്ര പ്രധാനമാകുന്നത്. സംശയമുണ്ടെങ്കിൽ ചാറ്റിൽ ചോദിക്കൂ, തള്ളല്ലേ, സത്യം പറഞ്ഞാൽ മതി. ഗുരുജി മലയാളത്തിൽ തന്നെ മറുപടി തരും, കുറച്ച് കളിയാക്കലോടെ, പക്ഷേ കണക്ക് കൃത്യമായി. അതൊക്കെ ശരിയാകും, കേട്ടോ.`);
  return s.join("\n\n");
}

/* Malayalam horoscope fallback from computed transit facts. */
export function horoscopeMl(args: {
  moonSignIndex: number;
  transits: Array<{ graha: string; sign: string; degreeInSign: number; houseFromMoon: number }>;
  sadeSati: string | null;
}): { summary: string; love: string; career: string; health: string; finance: string; remedy: string } {
  const line = (graha: string) => {
    const g = args.transits.find((x) => x.graha === graha);
    return g ? `${GRAHA_ML[graha]} ഇപ്പോൾ ${rashiMl(rashiIndexOf(g.sign))} രാശിയിൽ ${g.degreeInSign.toFixed(1)} ഡിഗ്രിയിൽ, നിങ്ങളുടെ ചന്ദ്രരാശിയിൽ നിന്ന് ${g.houseFromMoon}-ാം ഭാവത്തിൽ സഞ്ചരിക്കുന്നു` : "";
  };
  return {
    summary: `കേൾക്കൂ മോനേ, നിങ്ങളുടെ രാശി ${rashiMl(args.moonSignIndex)} ആണ്. ചുമ്മാ ഊഹമല്ല, കണക്കാണ്, കേട്ടോ. ${line("Saturn")}. ${line("Jupiter")}. ${line("Moon")}. ഈ ഗോചരം കണക്കാക്കിയതാണ്, ഊഹമല്ല. പക്ഷേ ഫലം വരുന്നത് നിങ്ങളുടെ പ്രവൃത്തി കൂടി ചേർന്നാണ്, അത് മറക്കരുത്.`,
    love: `${line("Venus")}. ബന്ധങ്ങളിൽ ജയിക്കുന്നത് മൃദുത്വമാണ്, ഒച്ചയല്ല. ദേഷ്യത്തിൽ അയയ്ക്കുന്ന സന്ദേശം പിറ്റേന്ന് രാവിലെ വായിച്ചാൽ നിങ്ങൾ തന്നെ ചിരിക്കും. അത് ഒഴിവാക്കൂ, കേട്ടോ.`,
    career: `${line("Saturn")}. ${line("Jupiter")}. അപ്പൊ പണിയുടെ സീൻ ഇങ്ങനെയാണ് മോനേ — ജോലിയിൽ ഇപ്പൊ ബലം സ്ഥിരതയ്ക്കാണ്. കുറുക്കുവഴി തേടിയാൽ പണി കിട്ടും, ശനി നോക്കിയിരിക്കും. അവൻ മന്ദനാണ്, പക്ഷേ ഉറപ്പുള്ളവനാണ്. അതൊക്കെ ശരിയാകും.`,
    health: `${line("Moon")}. ഉറക്കവും ഭക്ഷണവും ശരിയാക്കൂ, അതാണ് ആദ്യം. ശരീരത്തിന് ബുദ്ധിമുട്ടുണ്ടെങ്കിൽ ഡോക്ടർ ആദ്യം, രാശിഫലം പിന്നെ.`,
    finance: `${line("Jupiter")}. കാശിന്റെ കാര്യത്തിൽ ചെലവ് എഴുതി വെക്കൂ മോനേ. വരവ് കൂടുന്ന കാലത്തും ചോർച്ച അടയ്ക്കാത്തവന് പാത്രം നിറയില്ല, അല്ലേ? ടെൻഷൻ അടിക്കേണ്ട, നമുക്ക് ശരിയാക്കാം.`,
    remedy: args.sadeSati
      ? "ഏഴരശനി കാലമാണെങ്കിൽ ശനിയാഴ്ച എള്ളെണ്ണ വിളക്ക് കത്തിക്കൂ, മുതിർന്നവരെ സേവിക്കൂ, തിടുക്കത്തിൽ വായ്പ എടുക്കരുത്. ഇത്രയും മതി, പേടിക്കണ്ട."
      : "രാവിലെ ഉദയസൂര്യന് വെള്ളം അർപ്പിക്കൂ. വൈകുന്നേരം വിളക്ക് കത്തിച്ച് അഞ്ച് മിനിറ്റ് ശാന്തമായി ഇരിക്കൂ. അത്രേയുള്ളൂ.",
  };
}
