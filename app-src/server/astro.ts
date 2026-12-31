/* AstroMitra precise Vedic calculation engine.
 *
 * Method (also shown in-app on the Calculation Method screen):
 * - Planetary longitudes: Astronomy Engine (MIT, pure TypeScript; VSOP87/ELP
 *   based). Geocentric apparent ecliptic longitude of date, aberration
 *   included. Validated at build time against Swiss Ephemeris 2.10.03
 *   (swisseph-wasm, used only as a test oracle, not shipped): max difference
 *   0.35 arcminutes for Sun..Saturn over 408 samples, 1950-2050.
 *   Swiss Ephemeris itself is not bundled: its WASM assets do not survive
 *   this runtime's single-file server bundle, and it is AGPL/commercial
 *   licensed, which does not suit a commercial app.
 * - Sidereal = tropical apparent longitude - true Lahiri (Chitrapaksha)
 *   ayanamsa. Mean ayanamsa polynomial fitted to Swiss Ephemeris values
 *   (residual < 0.001 arcsec, 1850-2150); true ayanamsa adds nutation in
 *   longitude. 1 Jan 2026: mean 24.2203 deg = 24 deg 13' 13".
 * - Rahu = mean lunar node (Meeus formula + nutation), Ketu = Rahu + 180.
 * - Lagna from local sidereal time, latitude, longitude, true obliquity.
 * - Houses: whole-sign from Lagna. Navamsa D9: 3 deg 20' divisions.
 * - Vimshottari dasha: 120 years, 365.25-day year, balance from the Moon's
 *   fraction through its birth nakshatra.
 * - Panchang: sunrise/sunset upper limb with standard refraction
 *   (Astronomy Engine SearchRiseSet, within ~2 s of Swiss Ephemeris in
 *   validation); tithi/yoga/karana from Moon-Sun elongation, nakshatra from
 *   Moon sidereal longitude; end times by bisection to ~1 s.
 * - Ashtakoota: traditional tables (Muhurta Chintamani ch. 6) applied to
 *   both Moons' sign and nakshatra.
 * Nothing here is random or hash-seeded: same inputs, same outputs.
 */
import * as A from "astronomy-engine";

export const RASHI_NAMES = [
  "Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya",
  "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena",
] as const;
export const RASHI_ENGLISH = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
] as const;
export const SIGN_LORDS = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
  "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
] as const;
/** Element per sign: fire, earth, air, water repeating. */
export const SIGN_ELEMENT = [
  "fire", "earth", "air", "water", "fire", "earth",
  "air", "water", "fire", "earth", "air", "water",
] as const;

export const NAKSHATRA_NAMES = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
  "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha",
  "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
] as const;
const DASHA_ORDER = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"] as const;
const DASHA_YEARS: Record<string, number> = {
  Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17,
};
export const nakshatraLord = (idx: number): string => DASHA_ORDER[idx % 9] ?? "Ketu";

/* Gana / Yoni / Nadi per nakshatra (Muhurta Chintamani tables). */
const NAK_GANA = [
  "Deva", "Manushya", "Rakshasa", "Manushya", "Deva", "Manushya",
  "Deva", "Deva", "Rakshasa", "Rakshasa", "Manushya", "Manushya",
  "Deva", "Rakshasa", "Deva", "Rakshasa", "Deva", "Rakshasa",
  "Rakshasa", "Manushya", "Manushya", "Deva", "Rakshasa", "Rakshasa",
  "Manushya", "Manushya", "Deva",
] as const;
const NAK_YONI = [
  "Horse", "Elephant", "Sheep", "Serpent", "Serpent", "Dog",
  "Cat", "Sheep", "Cat", "Rat", "Rat", "Cow",
  "Buffalo", "Tiger", "Buffalo", "Tiger", "Deer", "Deer",
  "Dog", "Monkey", "Mongoose", "Monkey", "Lion", "Horse",
  "Lion", "Cow", "Elephant",
] as const;
const NAK_NADI = [
  "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi",
  "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi",
  "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi",
  "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi",
  "Adi", "Madhya", "Antya",
] as const;

export const GRAHAS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"] as const;
export type Graha = (typeof GRAHAS)[number];
export const GRAHA_SANSKRIT: Record<Graha, string> = {
  Sun: "Surya", Moon: "Chandra", Mars: "Mangal", Mercury: "Budh", Jupiter: "Guru",
  Venus: "Shukra", Saturn: "Shani", Rahu: "Rahu", Ketu: "Ketu",
};
export const GRAHA_SYMBOL: Record<Graha, string> = {
  Sun: "☉", Moon: "☽", Mars: "♂", Mercury: "☿", Jupiter: "♃",
  Venus: "♀", Saturn: "♄", Rahu: "☊", Ketu: "☋",
};

const BODY_OF: Partial<Record<Graha, A.Body>> = {
  Sun: A.Body.Sun, Moon: A.Body.Moon, Mars: A.Body.Mars, Mercury: A.Body.Mercury,
  Jupiter: A.Body.Jupiter, Venus: A.Body.Venus, Saturn: A.Body.Saturn,
};

/* Dignity: exaltation sign + deepest degree, own signs, moolatrikona range. */
const DIGNITY: Partial<Record<Graha, {
  exaltSign: number; exaltDeg: number; own: number[];
  moolatrikona?: { sign: number; from: number; to: number };
}>> = {
  Sun: { exaltSign: 0, exaltDeg: 10, own: [4], moolatrikona: { sign: 4, from: 0, to: 20 } },
  Moon: { exaltSign: 1, exaltDeg: 3, own: [3], moolatrikona: { sign: 1, from: 4, to: 30 } },
  Mars: { exaltSign: 9, exaltDeg: 28, own: [0, 7], moolatrikona: { sign: 0, from: 0, to: 12 } },
  Mercury: { exaltSign: 5, exaltDeg: 15, own: [2, 5], moolatrikona: { sign: 5, from: 16, to: 20 } },
  Jupiter: { exaltSign: 3, exaltDeg: 5, own: [8, 11], moolatrikona: { sign: 8, from: 0, to: 10 } },
  Venus: { exaltSign: 11, exaltDeg: 27, own: [1, 6], moolatrikona: { sign: 6, from: 0, to: 15 } },
  Saturn: { exaltSign: 6, exaltDeg: 20, own: [9, 10], moolatrikona: { sign: 10, from: 0, to: 20 } },
};
/* Combustion orbs in degrees (direct / retrograde where different). */
const COMBUST_ORB: Partial<Record<Graha, { direct: number; retro?: number }>> = {
  Moon: { direct: 12 }, Mars: { direct: 17 }, Mercury: { direct: 14, retro: 12 },
  Jupiter: { direct: 11 }, Venus: { direct: 10, retro: 8 }, Saturn: { direct: 15 },
};

export const norm360 = (x: number): number => ((x % 360) + 360) % 360;
export const wrap180 = (x: number): number => ((x + 540) % 360) - 180;
export const julianDay = (d: Date): number => d.getTime() / 86400000 + 2440587.5;

/** Mean Lahiri ayanamsa in degrees (polynomial in centuries from J2000 TT). */
export function ayanamsaMean(date: Date): number {
  const T = (julianDay(date) - 2451545.0) / 36525;
  return 23.8570923282 + 1.3968879428 * T + 0.0003070894 * T * T;
}
/** True Lahiri ayanamsa: mean + nutation in longitude. */
export function ayanamsaTrue(date: Date): number {
  return ayanamsaMean(date) + A.e_tilt(A.MakeTime(date)).dpsi / 3600;
}

/** Geocentric apparent tropical ecliptic longitude of date, degrees. */
export function tropicalLongitude(graha: Graha, date: Date): number {
  if (graha === "Sun") return norm360(A.SunPosition(date).elon);
  if (graha === "Moon") return norm360(A.EclipticGeoMoon(date).lon);
  if (graha === "Rahu" || graha === "Ketu") {
    const T = (julianDay(date) - 2451545.0) / 36525;
    const meanNode = 125.04452 - 1934.136261 * T + 0.0020708 * T * T + (T * T * T) / 450000;
    const rahu = norm360(meanNode + A.e_tilt(A.MakeTime(date)).dpsi / 3600);
    return graha === "Rahu" ? rahu : norm360(rahu + 180);
  }
  const body = BODY_OF[graha];
  if (!body) throw new Error(`no body for ${graha}`);
  const vec = A.GeoVector(body, date, true); // aberration corrected, EQJ
  const ect = A.RotateVector(A.Rotation_EQJ_ECT(date), vec); // true ecliptic of date
  return norm360(A.SphereFromVector(ect).lon);
}

export function siderealLongitude(graha: Graha, date: Date): number {
  return norm360(tropicalLongitude(graha, date) - ayanamsaTrue(date));
}

/** Longitude speed in degrees/day by central difference (±30 minutes). */
export function longitudeSpeed(graha: Graha, date: Date): number {
  const h = 30 * 60 * 1000;
  const before = tropicalLongitude(graha, new Date(date.getTime() - h));
  const after = tropicalLongitude(graha, new Date(date.getTime() + h));
  return (wrap180(after - before) / (2 * h)) * 86400000;
}

/** Sidereal Lagna (ascendant) longitude for a place and instant. */
export function lagnaLongitude(date: Date, lat: number, lon: number): number {
  const ramc = norm360(A.SiderealTime(date) * 15 + lon); // right ascension of MC
  const eps = (A.e_tilt(A.MakeTime(date)).tobl * Math.PI) / 180;
  const r = (ramc * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;
  const asc = Math.atan2(Math.cos(r), -(Math.sin(r) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps)));
  return norm360((asc * 180) / Math.PI - ayanamsaTrue(date));
}

export interface GrahaPosition {
  graha: Graha;
  sanskrit: string;
  symbol: string;
  longitude: number; // sidereal 0-360
  signIndex: number;
  sign: string;
  signEnglish: string;
  degreeInSign: number;
  nakshatraIndex: number;
  nakshatra: string;
  pada: number;
  house: number; // whole-sign from lagna; 0 when no lagna context
  speed: number; // deg/day
  retrograde: boolean;
  dignity: string; // Exalted / Debilitated / Moolatrikona / Own sign / —
  combust: boolean;
  navamsaSignIndex: number;
  navamsaSign: string;
}

const NAK_SPAN = 360 / 27; // 13°20'
const PADA_SPAN = NAK_SPAN / 4; // 3°20'

export function describeLongitude(lon: number) {
  const signIndex = Math.floor(lon / 30) % 12;
  const nakshatraIndex = Math.floor(lon / NAK_SPAN) % 27;
  return {
    signIndex,
    sign: RASHI_NAMES[signIndex] ?? "Mesha",
    signEnglish: RASHI_ENGLISH[signIndex] ?? "Aries",
    degreeInSign: lon - signIndex * 30,
    nakshatraIndex,
    nakshatra: NAKSHATRA_NAMES[nakshatraIndex] ?? "Ashwini",
    pada: Math.floor((lon - nakshatraIndex * NAK_SPAN) / PADA_SPAN) + 1,
  };
}

export function navamsaSignIndex(lon: number): number {
  return Math.floor(lon / PADA_SPAN) % 12;
}

function dignityOf(graha: Graha, signIndex: number, degreeInSign: number): string {
  const d = DIGNITY[graha];
  if (!d) return "—";
  if (signIndex === d.exaltSign) return "Exalted";
  if (signIndex === (d.exaltSign + 6) % 12) return "Debilitated";
  if (d.moolatrikona && signIndex === d.moolatrikona.sign &&
      degreeInSign >= d.moolatrikona.from && degreeInSign <= d.moolatrikona.to) return "Moolatrikona";
  if (d.own.includes(signIndex)) return "Own sign";
  return "—";
}

export function grahaPositions(date: Date, lagnaSignIndex: number | null): GrahaPosition[] {
  const sunLon = siderealLongitude("Sun", date);
  return GRAHAS.map((graha) => {
    const longitude = siderealLongitude(graha, date);
    const speed = longitudeSpeed(graha, date);
    const retrograde = speed < 0;
    const desc = describeLongitude(longitude);
    const orb = COMBUST_ORB[graha];
    const combust = orb
      ? Math.abs(wrap180(longitude - sunLon)) <= (retrograde && orb.retro ? orb.retro : orb.direct)
      : false;
    const navIdx = navamsaSignIndex(longitude);
    return {
      graha,
      sanskrit: GRAHA_SANSKRIT[graha],
      symbol: GRAHA_SYMBOL[graha],
      longitude,
      ...desc,
      house: lagnaSignIndex === null ? 0 : ((desc.signIndex - lagnaSignIndex + 12) % 12) + 1,
      speed,
      retrograde,
      dignity: dignityOf(graha, desc.signIndex, desc.degreeInSign),
      combust,
      navamsaSignIndex: navIdx,
      navamsaSign: RASHI_NAMES[navIdx] ?? "Mesha",
    };
  });
}

/* ---------------- Vimshottari dasha ---------------- */

export interface DashaPeriod { lord: string; start: string; end: string; years: number }
export interface DashaInfo {
  birthNakshatra: string;
  birthLord: string;
  balanceYearsAtBirth: number;
  mahadashas: DashaPeriod[];
  currentMaha: DashaPeriod | null;
  currentAntar: DashaPeriod | null;
  antardashasOfCurrent: DashaPeriod[];
}

const YEAR_MS = 365.25 * 86400000;
const isoDate = (d: Date): string => d.toISOString().slice(0, 10);

export function vimshottari(moonLongitude: number, birthUtc: Date, now: Date): DashaInfo {
  const nakIdx = Math.floor(moonLongitude / NAK_SPAN) % 27;
  const lord = nakshatraLord(nakIdx);
  const fractionElapsed = (moonLongitude - nakIdx * NAK_SPAN) / NAK_SPAN;
  const lordYears = DASHA_YEARS[lord] ?? 7;
  const balance = lordYears * (1 - fractionElapsed);
  // First mahadasha began before birth by the elapsed portion.
  let cursor = birthUtc.getTime() - lordYears * fractionElapsed * YEAR_MS;
  const startIdx = DASHA_ORDER.indexOf(lord as (typeof DASHA_ORDER)[number]);
  const mahadashas: DashaPeriod[] = [];
  for (let i = 0; i < 9; i++) {
    const l = DASHA_ORDER[(startIdx + i) % 9] ?? "Ketu";
    const years = DASHA_YEARS[l] ?? 7;
    const start = cursor;
    const end = cursor + years * YEAR_MS;
    mahadashas.push({ lord: l, start: isoDate(new Date(start)), end: isoDate(new Date(end)), years });
    cursor = end;
  }
  const antardashasOf = (maha: DashaPeriod): DashaPeriod[] => {
    const mStart = Date.parse(`${maha.start}T00:00:00Z`);
    // Recompute exact start from birth to avoid date-only rounding drift:
    const idx = mahadashas.indexOf(maha);
    let exact = birthUtc.getTime() - lordYears * fractionElapsed * YEAR_MS;
    for (let i = 0; i < idx; i++) exact += (mahadashas[i]?.years ?? 0) * YEAR_MS;
    void mStart;
    const subStartIdx = DASHA_ORDER.indexOf(maha.lord as (typeof DASHA_ORDER)[number]);
    const out: DashaPeriod[] = [];
    let c = exact;
    for (let i = 0; i < 9; i++) {
      const l = DASHA_ORDER[(subStartIdx + i) % 9] ?? "Ketu";
      const years = (maha.years * (DASHA_YEARS[l] ?? 7)) / 120;
      out.push({ lord: l, start: isoDate(new Date(c)), end: isoDate(new Date(c + years * YEAR_MS)), years });
      c += years * YEAR_MS;
    }
    return out;
  };
  const nowMs = now.getTime();
  const currentMaha = mahadashas.find(
    (m) => nowMs >= Date.parse(`${m.start}T00:00:00Z`) && nowMs < Date.parse(`${m.end}T00:00:00Z`),
  ) ?? null;
  const antardashasOfCurrent = currentMaha ? antardashasOf(currentMaha) : [];
  const currentAntar = antardashasOfCurrent.find(
    (m) => nowMs >= Date.parse(`${m.start}T00:00:00Z`) && nowMs < Date.parse(`${m.end}T00:00:00Z`),
  ) ?? null;
  return {
    birthNakshatra: NAKSHATRA_NAMES[nakIdx] ?? "Ashwini",
    birthLord: lord,
    balanceYearsAtBirth: balance,
    mahadashas,
    currentMaha,
    currentAntar,
    antardashasOfCurrent,
  };
}

/* ---------------- Chart ---------------- */

export interface Chart {
  utcIso: string;
  julianDay: number;
  ayanamsa: number; // true Lahiri, degrees
  lagnaLongitude: number;
  lagna: ReturnType<typeof describeLongitude>;
  lagnaNavamsaSign: string;
  grahas: GrahaPosition[];
  moon: GrahaPosition;
  housesD1: Array<{ house: number; sign: string; planets: string[] }>;
  housesD9: Array<{ house: number; sign: string; planets: string[] }>;
  dasha: DashaInfo;
}

export function computeChart(birthUtc: Date, lat: number, lon: number, now = new Date()): Chart {
  const lagnaLon = lagnaLongitude(birthUtc, lat, lon);
  const lagna = describeLongitude(lagnaLon);
  const grahas = grahaPositions(birthUtc, lagna.signIndex);
  const moon = grahas.find((g) => g.graha === "Moon") ?? grahas[1]!;
  const buildHouses = (signOf: (g: GrahaPosition) => number, lagnaSign: number) =>
    Array.from({ length: 12 }, (_, i) => {
      const signIndex = (lagnaSign + i) % 12;
      return {
        house: i + 1,
        sign: RASHI_NAMES[signIndex] ?? "Mesha",
        planets: grahas.filter((g) => signOf(g) === signIndex)
          .map((g) => `${g.symbol} ${g.sanskrit.slice(0, 5)}${g.retrograde && g.graha !== "Rahu" && g.graha !== "Ketu" ? " ℞" : ""}`),
      };
    });
  const lagnaNavIdx = navamsaSignIndex(lagnaLon);
  return {
    utcIso: birthUtc.toISOString(),
    julianDay: julianDay(birthUtc),
    ayanamsa: ayanamsaTrue(birthUtc),
    lagnaLongitude: lagnaLon,
    lagna,
    lagnaNavamsaSign: RASHI_NAMES[lagnaNavIdx] ?? "Mesha",
    grahas,
    moon,
    housesD1: buildHouses((g) => g.signIndex, lagna.signIndex),
    housesD9: buildHouses((g) => g.navamsaSignIndex, lagnaNavIdx),
    dasha: vimshottari(moon.longitude, birthUtc, now),
  };
}

/** Mars in houses 1,4,7,8,12 from Lagna (and from Moon, reported separately). */
export function mangalDosha(chart: Chart): {
  fromLagna: boolean; marsHouseFromLagna: number;
  fromMoon: boolean; marsHouseFromMoon: number; cancelled: string | null;
} {
  const mars = chart.grahas.find((g) => g.graha === "Mars");
  const jupiter = chart.grahas.find((g) => g.graha === "Jupiter");
  const houseFromLagna = mars?.house ?? 0;
  const houseFromMoon = mars ? ((mars.signIndex - chart.moon.signIndex + 12) % 12) + 1 : 0;
  const doshaHouses = [1, 4, 7, 8, 12];
  let cancelled: string | null = null;
  if (mars && (mars.dignity === "Own sign" || mars.dignity === "Exalted" || mars.dignity === "Moolatrikona")) {
    cancelled = `Mars is in ${mars.sign} (${mars.dignity.toLowerCase()}), a classical cancellation (parihara)`;
  } else if (mars && jupiter) {
    const fromJupiter = ((mars.signIndex - jupiter.signIndex + 12) % 12) + 1;
    if (fromJupiter === 1 || fromJupiter === 5 || fromJupiter === 7 || fromJupiter === 9) {
      cancelled = "Jupiter aspects/conjoins Mars (5th/7th/9th from Jupiter), a classical cancellation (parihara)";
    }
  }
  return {
    fromLagna: doshaHouses.includes(houseFromLagna),
    marsHouseFromLagna: houseFromLagna,
    fromMoon: doshaHouses.includes(houseFromMoon),
    marsHouseFromMoon: houseFromMoon,
    cancelled,
  };
}

/* ---------------- Timezone conversion (IANA, historical offsets) ---------------- */

function tzOffsetMs(timeZone: string, utcDate: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(utcDate);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcDate.getTime() / 1000) * 1000;
}

/** Convert a local wall-clock date+time in an IANA zone to a UTC instant. */
export function localToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [y = 2000, mo = 1, d = 1] = dateStr.split("-").map(Number);
  const [hh = 0, mm = 0, ss = 0] = timeStr.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, hh, mm, ss);
  let utc = guess - tzOffsetMs(timeZone, new Date(guess));
  // Second pass settles DST-boundary cases.
  utc = guess - tzOffsetMs(timeZone, new Date(utc));
  return new Date(utc);
}

export function utcOffsetLabel(dateStr: string, timeStr: string, timeZone: string): string {
  const utc = localToUtc(dateStr, timeStr, timeZone);
  const [y = 2000, mo = 1, d = 1] = dateStr.split("-").map(Number);
  const [hh = 0, mm = 0, ss = 0] = timeStr.split(":").map(Number);
  const offsetMin = Math.round((Date.UTC(y, mo - 1, d, hh, mm, ss) - utc.getTime()) / 60000);
  const sign = offsetMin >= 0 ? "+" : "−";
  const abs = Math.abs(offsetMin);
  return `UTC${sign}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, "0")}`;
}

/** Format a UTC instant as local time HH:MM in the given zone. */
export function formatLocalTime(utc: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(utc);
}
export function formatLocalDateTime(utc: Date, timeZone: string): string {
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone, day: "numeric", month: "short",
  }).format(utc);
  return `${date}, ${formatLocalTime(utc, timeZone)}`;
}

/* ---------------- Panchang ---------------- */

const TITHI_NAMES = [
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi", "Saptami",
  "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi",
] as const;
const YOGA_NAMES = [
  "Vishkumbha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda", "Sukarma",
  "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva", "Vyaghata", "Harshana", "Vajra",
  "Siddhi", "Vyatipata", "Variyana", "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha",
  "Shukla", "Brahma", "Indra", "Vaidhriti",
] as const;
const KARANA_CYCLE = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"] as const;
const VARA = [
  { name: "Ravivara (Sunday)", lord: "Sun" }, { name: "Somavara (Monday)", lord: "Moon" },
  { name: "Mangalavara (Tuesday)", lord: "Mars" }, { name: "Budhavara (Wednesday)", lord: "Mercury" },
  { name: "Guruvara (Thursday)", lord: "Jupiter" }, { name: "Shukravara (Friday)", lord: "Venus" },
  { name: "Shanivara (Saturday)", lord: "Saturn" },
] as const;
/* Daylight eighth (1-based) by weekday Sun..Sat. */
const RAHU_SEGMENT = [8, 2, 7, 5, 6, 4, 3];
const YAMA_SEGMENT = [5, 4, 3, 2, 1, 7, 6];
const GULIKA_SEGMENT = [7, 6, 5, 4, 3, 2, 1];

export function karanaName(index: number): string {
  if (index === 0) return "Kimstughna";
  if (index === 57) return "Shakuni";
  if (index === 58) return "Chatushpada";
  if (index === 59) return "Naga";
  return KARANA_CYCLE[(index - 1) % 7] ?? "Bava";
}

/** Next instant when angleFn (degrees, any range) crosses boundaryDeg upward. */
function findCrossing(angleFn: (d: Date) => number, from: Date, boundaryDeg: number): Date {
  const g = (d: Date) => wrap180(angleFn(d) - boundaryDeg);
  let lo = from;
  let gLo = g(lo);
  const stepMs = 20 * 60 * 1000;
  for (let i = 0; i < 200; i++) {
    const hi = new Date(lo.getTime() + stepMs);
    const gHi = g(hi);
    if (gLo < 0 && gHi >= 0) {
      let a = lo.getTime();
      let b = hi.getTime();
      for (let j = 0; j < 40; j++) {
        const mid = (a + b) / 2;
        if (g(new Date(mid)) < 0) a = mid; else b = mid;
      }
      return new Date((a + b) / 2);
    }
    lo = hi;
    gLo = gHi;
  }
  return lo;
}

export interface PanchangLimb { name: string; detail: string; endsAt: string; endsAtLocal: string }
export interface Panchang {
  date: string;
  place: string;
  timeZone: string;
  vara: string;
  varaLord: string;
  sunrise: string | null;
  sunset: string | null;
  tithi: PanchangLimb;
  nakshatra: PanchangLimb & { pada: number };
  yoga: PanchangLimb;
  karana: PanchangLimb;
  moonSign: string;
  sunSign: string;
  rahuKaal: string | null;
  yamaganda: string | null;
  gulika: string | null;
  abhijit: string | null;
  ayanamsa: number;
}

export function panchangFor(dateStr: string, lat: number, lon: number, timeZone: string, place: string): Panchang {
  const localMidnightUtc = localToUtc(dateStr, "00:00", timeZone);
  const observer = new A.Observer(lat, lon, 0);
  const sunriseT = A.SearchRiseSet(A.Body.Sun, observer, +1, localMidnightUtc, 2);
  const sunrise = sunriseT ? sunriseT.date : null;
  const sunsetT = sunrise ? A.SearchRiseSet(A.Body.Sun, observer, -1, sunrise, 2) : null;
  const sunset = sunsetT ? sunsetT.date : null;
  const ref = sunrise ?? localToUtc(dateStr, "06:00", timeZone);

  const elongation = (d: Date) => norm360(tropicalLongitude("Moon", d) - tropicalLongitude("Sun", d));
  const elong = elongation(ref);
  const tithiIdx = Math.floor(elong / 12); // 0..29
  const paksha = tithiIdx < 15 ? "Shukla Paksha" : "Krishna Paksha";
  const tithiName = tithiIdx === 14 ? "Purnima" : tithiIdx === 29 ? "Amavasya" : (TITHI_NAMES[tithiIdx % 15] ?? "Pratipada");
  const tithiEnd = findCrossing(elongation, ref, norm360((tithiIdx + 1) * 12));

  const moonSid = (d: Date) => siderealLongitude("Moon", d);
  const moonLon = moonSid(ref);
  const moonDesc = describeLongitude(moonLon);
  const nakEnd = findCrossing(moonSid, ref, norm360((moonDesc.nakshatraIndex + 1) * NAK_SPAN));

  const yogaSum = (d: Date) => norm360(siderealLongitude("Sun", d) + siderealLongitude("Moon", d));
  const yogaIdx = Math.floor(yogaSum(ref) / NAK_SPAN) % 27;
  const yogaEnd = findCrossing(yogaSum, ref, norm360((yogaIdx + 1) * NAK_SPAN));

  const karanaIdx = Math.floor(elong / 6) % 60;
  const karanaEnd = findCrossing(elongation, ref, norm360((karanaIdx + 1) * 6));

  const [y = 2000, mo = 1, dd = 1] = dateStr.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, mo - 1, dd)).getUTCDay();
  const vara = VARA[weekday] ?? VARA[0]!;

  const segment = (table: number[]): string | null => {
    if (!sunrise || !sunset) return null;
    const eighth = (sunset.getTime() - sunrise.getTime()) / 8;
    const n = (table[weekday] ?? 1) - 1;
    const start = new Date(sunrise.getTime() + n * eighth);
    const end = new Date(start.getTime() + eighth);
    return `${formatLocalTime(start, timeZone)}–${formatLocalTime(end, timeZone)}`;
  };
  let abhijit: string | null = null;
  if (sunrise && sunset) {
    const muhurta = (sunset.getTime() - sunrise.getTime()) / 15;
    const start = new Date(sunrise.getTime() + 7 * muhurta);
    const end = new Date(start.getTime() + muhurta);
    abhijit = `${formatLocalTime(start, timeZone)}–${formatLocalTime(end, timeZone)}${weekday === 3 ? " (traditionally not used on Wednesdays)" : ""}`;
  }

  const limb = (name: string, detail: string, end: Date): PanchangLimb => ({
    name, detail, endsAt: end.toISOString(), endsAtLocal: formatLocalDateTime(end, timeZone),
  });
  return {
    date: dateStr,
    place,
    timeZone,
    vara: vara.name,
    varaLord: vara.lord,
    sunrise: sunrise ? formatLocalTime(sunrise, timeZone) : null,
    sunset: sunset ? formatLocalTime(sunset, timeZone) : null,
    tithi: limb(`${paksha} ${tithiName}`, `Moon–Sun elongation ${elong.toFixed(2)}°`, tithiEnd),
    nakshatra: {
      ...limb(moonDesc.nakshatra, `Moon in ${moonDesc.sign} ${moonDesc.degreeInSign.toFixed(2)}°`, nakEnd),
      pada: moonDesc.pada,
    },
    yoga: limb(YOGA_NAMES[yogaIdx] ?? "Vishkumbha", "Sun + Moon sidereal longitude", yogaEnd),
    karana: limb(karanaName(karanaIdx), "Half-tithi (6° elongation)", karanaEnd),
    moonSign: moonDesc.sign,
    sunSign: describeLongitude(siderealLongitude("Sun", ref)).sign,
    rahuKaal: segment(RAHU_SEGMENT),
    yamaganda: segment(YAMA_SEGMENT),
    gulika: segment(GULIKA_SEGMENT),
    abhijit,
    ayanamsa: ayanamsaTrue(ref),
  };
}

/* ---------------- Ashtakoota matching ---------------- */

/* Vashya groups: 0 Chatushpada, 1 Manava, 2 Jalachara, 3 Vanachara, 4 Keeta.
   Sagittarius/Capricorn split at 15 degrees. */
const VASHYA_NAMES = ["Chatushpada", "Manava", "Jalachara", "Vanachara", "Keeta"] as const;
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
/* Rows: bride's group; columns: groom's group. */
const VASHYA_TABLE = [
  [2, 1, 1, 0, 1],
  [1, 2, 0.5, 0, 1],
  [1, 0.5, 2, 1, 1],
  [0, 0, 1, 2, 0],
  [1, 0, 1, 0, 2],
];
const VARNA_RANK: Record<string, number> = { water: 4, fire: 3, earth: 2, air: 1 };
const VARNA_NAME: Record<string, string> = { water: "Brahmin", fire: "Kshatriya", earth: "Vaishya", air: "Shudra" };

const YONI_ANIMALS = [
  "Horse", "Elephant", "Sheep", "Serpent", "Dog", "Cat", "Rat",
  "Cow", "Buffalo", "Tiger", "Deer", "Monkey", "Mongoose", "Lion",
] as const;
/* Standard 14x14 yoni table (same both ways), order as YONI_ANIMALS. */
const YONI_TABLE = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 1, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
  [1, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
];

/* Natural friendships (BPHS ch. 3): F friend, N neutral, E enemy. */
const FRIENDSHIP: Record<string, Record<string, "F" | "N" | "E">> = {
  Sun: { Moon: "F", Mars: "F", Mercury: "N", Jupiter: "F", Venus: "E", Saturn: "E" },
  Moon: { Sun: "F", Mars: "N", Mercury: "F", Jupiter: "N", Venus: "N", Saturn: "N" },
  Mars: { Sun: "F", Moon: "F", Mercury: "E", Jupiter: "F", Venus: "N", Saturn: "N" },
  Mercury: { Sun: "F", Moon: "E", Mars: "N", Jupiter: "N", Venus: "F", Saturn: "N" },
  Jupiter: { Sun: "F", Moon: "F", Mars: "F", Mercury: "E", Venus: "E", Saturn: "N" },
  Venus: { Sun: "E", Moon: "E", Mars: "N", Mercury: "F", Jupiter: "N", Saturn: "F" },
  Saturn: { Sun: "E", Moon: "E", Mars: "E", Mercury: "F", Jupiter: "N", Venus: "F" },
};

/* Gana points: rows groom, columns bride; order Deva, Manushya, Rakshasa. */
const GANA_TABLE = [
  [6, 6, 0],
  [5, 6, 0],
  [1, 0, 6],
];
const GANA_INDEX: Record<string, number> = { Deva: 0, Manushya: 1, Rakshasa: 2 };

export interface KootaResult { name: string; got: number; max: number; basis: string }
export interface MatchResult {
  total: number;
  max: 36;
  kootas: KootaResult[];
  doshas: string[];
  cancellations: string[];
}

export function ashtakoota(boyMoonLon: number, girlMoonLon: number): MatchResult {
  const boy = describeLongitude(boyMoonLon);
  const girl = describeLongitude(girlMoonLon);
  const kootas: KootaResult[] = [];
  const doshas: string[] = [];
  const cancellations: string[] = [];

  // Varna (1)
  const boyElement = SIGN_ELEMENT[boy.signIndex] ?? "fire";
  const girlElement = SIGN_ELEMENT[girl.signIndex] ?? "fire";
  const varna = (VARNA_RANK[boyElement] ?? 0) >= (VARNA_RANK[girlElement] ?? 0) ? 1 : 0;
  kootas.push({
    name: "Varna", got: varna, max: 1,
    basis: `Boy ${boy.sign} (${VARNA_NAME[boyElement]}), girl ${girl.sign} (${VARNA_NAME[girlElement]})`,
  });

  // Vashya (2)
  const boyGroup = vashyaGroup(boy.signIndex, boy.degreeInSign);
  const girlGroup = vashyaGroup(girl.signIndex, girl.degreeInSign);
  const vashya = VASHYA_TABLE[girlGroup]?.[boyGroup] ?? 0;
  kootas.push({
    name: "Vashya", got: vashya, max: 2,
    basis: `Boy ${VASHYA_NAMES[boyGroup]}, girl ${VASHYA_NAMES[girlGroup]}`,
  });

  // Tara (3)
  const taraDirection = (from: number, to: number): { remainder: number; good: boolean } => {
    const count = ((to - from + 27) % 27) + 1;
    const remainder = count % 9 === 0 ? 9 : count % 9;
    return { remainder, good: ![3, 5, 7].includes(remainder) };
  };
  const taraGirlToBoy = taraDirection(girl.nakshatraIndex, boy.nakshatraIndex);
  const taraBoyToGirl = taraDirection(boy.nakshatraIndex, girl.nakshatraIndex);
  const tara = (taraGirlToBoy.good ? 1.5 : 0) + (taraBoyToGirl.good ? 1.5 : 0);
  kootas.push({
    name: "Tara", got: tara, max: 3,
    basis: `Girl→boy remainder ${taraGirlToBoy.remainder}, boy→girl remainder ${taraBoyToGirl.remainder} (3/5/7 unfavourable)`,
  });

  // Yoni (4)
  const boyYoni = NAK_YONI[boy.nakshatraIndex] ?? "Horse";
  const girlYoni = NAK_YONI[girl.nakshatraIndex] ?? "Horse";
  const yoni = YONI_TABLE[YONI_ANIMALS.indexOf(boyYoni as (typeof YONI_ANIMALS)[number])]
    ?.[YONI_ANIMALS.indexOf(girlYoni as (typeof YONI_ANIMALS)[number])] ?? 0;
  kootas.push({
    name: "Yoni", got: yoni, max: 4,
    basis: `Boy ${boy.nakshatra} (${boyYoni}), girl ${girl.nakshatra} (${girlYoni})`,
  });

  // Graha Maitri (5)
  const boyLord = SIGN_LORDS[boy.signIndex] ?? "Mars";
  const girlLord = SIGN_LORDS[girl.signIndex] ?? "Mars";
  let maitri: number;
  let maitriBasis: string;
  if (boyLord === girlLord) {
    maitri = 5;
    maitriBasis = `Both Moon signs ruled by ${boyLord}`;
  } else {
    const a = FRIENDSHIP[boyLord]?.[girlLord] ?? "N";
    const b = FRIENDSHIP[girlLord]?.[boyLord] ?? "N";
    const pair = [a, b].sort().join("");
    maitri = pair === "FF" ? 5 : pair === "FN" ? 4 : pair === "NN" ? 3 : pair === "EF" ? 1 : pair === "EN" ? 0.5 : 0;
    const word = (x: string) => (x === "F" ? "friend" : x === "N" ? "neutral" : "enemy");
    maitriBasis = `${boyLord} sees ${girlLord} as ${word(a)}; ${girlLord} sees ${boyLord} as ${word(b)}`;
  }
  kootas.push({ name: "Graha Maitri", got: maitri, max: 5, basis: maitriBasis });

  // Gana (6)
  const boyGana = NAK_GANA[boy.nakshatraIndex] ?? "Deva";
  const girlGana = NAK_GANA[girl.nakshatraIndex] ?? "Deva";
  const gana = GANA_TABLE[GANA_INDEX[boyGana] ?? 0]?.[GANA_INDEX[girlGana] ?? 0] ?? 0;
  kootas.push({
    name: "Gana", got: gana, max: 6,
    basis: `Boy ${boyGana} gana, girl ${girlGana} gana`,
  });
  if (gana <= 1) {
    doshas.push(`Gana dosha (${boyGana}–${girlGana}, ${gana}/6)`);
    if (boyLord === girlLord || (FRIENDSHIP[boyLord]?.[girlLord] === "F" && FRIENDSHIP[girlLord]?.[boyLord] === "F")) {
      cancellations.push("Gana dosha cancellation: Moon-sign lords are the same or mutual friends (Piyushadhara)");
    }
  }

  // Bhakoot (7)
  const distBoyToGirl = ((girl.signIndex - boy.signIndex + 12) % 12) + 1;
  const distGirlToBoy = ((boy.signIndex - girl.signIndex + 12) % 12) + 1;
  const bhakootBad = [2, 5, 6].includes(Math.min(distBoyToGirl, distGirlToBoy)) &&
    ((distBoyToGirl === 2 && distGirlToBoy === 12) || (distBoyToGirl === 12 && distGirlToBoy === 2) ||
     (distBoyToGirl === 5 && distGirlToBoy === 9) || (distBoyToGirl === 9 && distGirlToBoy === 5) ||
     (distBoyToGirl === 6 && distGirlToBoy === 8) || (distBoyToGirl === 8 && distGirlToBoy === 6));
  const bhakoot = bhakootBad ? 0 : 7;
  kootas.push({
    name: "Bhakoot", got: bhakoot, max: 7,
    basis: `Moon signs ${distBoyToGirl}/${distGirlToBoy} apart (${boy.sign}–${girl.sign})`,
  });
  if (bhakootBad) {
    doshas.push(`Bhakoot dosha (${distBoyToGirl}/${distGirlToBoy} Moon signs)`);
    if (boyLord === girlLord) {
      cancellations.push("Bhakoot cancellation: both Moon signs have the same lord (Muhurta Chintamani 6.30–31)");
    } else if (FRIENDSHIP[boyLord]?.[girlLord] === "F" && FRIENDSHIP[girlLord]?.[boyLord] === "F") {
      cancellations.push("Bhakoot cancellation: Moon-sign lords are mutual friends (Muhurta Chintamani 6.30–31)");
    }
  }

  // Nadi (8)
  const boyNadi = NAK_NADI[boy.nakshatraIndex] ?? "Adi";
  const girlNadi = NAK_NADI[girl.nakshatraIndex] ?? "Adi";
  const nadi = boyNadi === girlNadi ? 0 : 8;
  kootas.push({
    name: "Nadi", got: nadi, max: 8,
    basis: `Boy ${boyNadi} nadi, girl ${girlNadi} nadi`,
  });
  if (nadi === 0) {
    doshas.push(`Nadi dosha (both ${boyNadi} nadi)`);
    if (boy.signIndex === girl.signIndex && boy.nakshatraIndex !== girl.nakshatraIndex) {
      cancellations.push("Nadi cancellation: same Moon sign, different nakshatra (Muhurta Chintamani 6.33)");
    } else if (boy.nakshatraIndex === girl.nakshatraIndex && boy.signIndex !== girl.signIndex) {
      cancellations.push("Nadi cancellation: same nakshatra, different Moon sign (Muhurta Chintamani 6.33)");
    } else if (boy.nakshatraIndex === girl.nakshatraIndex && boy.pada !== girl.pada) {
      cancellations.push("Nadi cancellation: same nakshatra and sign, different pada (Piyushadhara)");
    }
  }

  return { total: kootas.reduce((s, k) => s + k.got, 0), max: 36, kootas, doshas, cancellations };
}

/* ---------------- Transits (gochara) ---------------- */

export interface TransitGraha {
  graha: Graha;
  sanskrit: string;
  sign: string;
  degreeInSign: number;
  nakshatra: string;
  houseFromMoon: number;
  houseFromLagna: number | null;
  retrograde: boolean;
}
export interface TransitInfo {
  asOf: string;
  ayanamsa: number;
  moonSign: string;
  grahas: TransitGraha[];
  sadeSati: string | null; // phase description
  saturnHouseFromMoon: number;
  jupiterHouseFromMoon: number;
  moonToday: { sign: string; nakshatra: string; pada: number };
  facts: string[];
}

const HOUSE_THEMES: Record<number, string> = {
  1: "self, body and outlook", 2: "money, family and speech", 3: "effort, siblings and courage",
  4: "home, mother and inner peace", 5: "children, learning and romance",
  6: "work, health routines and competition", 7: "partnership and marriage",
  8: "shared resources and transformation", 9: "fortune, dharma and long journeys",
  10: "career and public standing", 11: "gains, income and friendships",
  12: "expenses, rest and spirituality",
};

export function transitsAt(date: Date, moonSignIndex: number, lagnaSignIndex: number | null): TransitInfo {
  const positions = grahaPositions(date, null);
  const grahas: TransitGraha[] = positions.map((g) => ({
    graha: g.graha,
    sanskrit: g.sanskrit,
    sign: g.sign,
    degreeInSign: g.degreeInSign,
    nakshatra: g.nakshatra,
    houseFromMoon: ((g.signIndex - moonSignIndex + 12) % 12) + 1,
    houseFromLagna: lagnaSignIndex === null ? null : ((g.signIndex - lagnaSignIndex + 12) % 12) + 1,
    retrograde: g.retrograde,
  }));
  const saturn = grahas.find((g) => g.graha === "Saturn");
  const jupiter = grahas.find((g) => g.graha === "Jupiter");
  const moonTodayPos = positions.find((g) => g.graha === "Moon");
  const saturnHouse = saturn?.houseFromMoon ?? 0;
  const sadeSati = saturnHouse === 12
    ? "Sade Sati, first phase (Saturn in the 12th from your Moon sign)"
    : saturnHouse === 1
      ? "Sade Sati, peak phase (Saturn over your Moon sign)"
      : saturnHouse === 2
        ? "Sade Sati, final phase (Saturn in the 2nd from your Moon sign)"
        : saturnHouse === 4
          ? "Kantaka Shani (Saturn in the 4th from your Moon sign)"
          : saturnHouse === 8
            ? "Ashtama Shani (Saturn in the 8th from your Moon sign)"
            : null;

  const facts: string[] = [];
  for (const g of grahas) {
    facts.push(
      `${g.sanskrit} (${g.graha}) transits ${g.sign} ${g.degreeInSign.toFixed(1)}° (${g.nakshatra}), ` +
      `${g.houseFromMoon}${ordinalSuffix(g.houseFromMoon)} house from Moon sign — ${HOUSE_THEMES[g.houseFromMoon]}` +
      `${g.retrograde && g.graha !== "Rahu" && g.graha !== "Ketu" ? ", retrograde" : ""}.`,
    );
  }
  if (sadeSati) facts.push(sadeSati + ".");
  const jupHouse = jupiter?.houseFromMoon ?? 0;
  if ([2, 5, 7, 9, 11].includes(jupHouse)) {
    facts.push(`Guru (Jupiter) in the ${jupHouse}${ordinalSuffix(jupHouse)} from Moon is traditionally counted favourable for growth and support.`);
  }
  return {
    asOf: date.toISOString(),
    ayanamsa: ayanamsaTrue(date),
    moonSign: RASHI_NAMES[moonSignIndex] ?? "Mesha",
    grahas,
    sadeSati,
    saturnHouseFromMoon: saturnHouse,
    jupiterHouseFromMoon: jupHouse,
    moonToday: {
      sign: moonTodayPos?.sign ?? "Mesha",
      nakshatra: moonTodayPos?.nakshatra ?? "Ashwini",
      pada: moonTodayPos?.pada ?? 1,
    },
    facts,
  };
}

export function ordinalSuffix(n: number): string {
  if (n === 1) return "st";
  if (n === 2) return "nd";
  if (n === 3) return "rd";
  return "th";
}

/** Format a longitude as e.g. 16°42′05″. */
export function formatDMS(deg: number): string {
  const totalSec = Math.round(deg * 3600);
  const d = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec - d * 3600) / 60);
  const s = totalSec - d * 3600 - m * 60;
  return `${d}°${String(m).padStart(2, "0")}′${String(s).padStart(2, "0")}″`;
}
