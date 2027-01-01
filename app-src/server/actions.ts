import { defineAction, z, type ActionsModule, type Ctx } from "../src/local/sdk";
import { and, asc, desc, eq, inArray } from "../src/local/db";
import type { SQLiteColumn } from "../src/local/db";
import * as schema from "./schema";
import { APP_RELEASE, PLACES, PRODUCTS, langName, planById } from "./catalog";
import { panelActions, effectiveAstrologers, getSettings, audit } from "./panels";
import {
  accountForToken, accountOut, issueOtp, maskPhone, normalizePhone,
  revokeToken, verifyOtp, writeAudit,
} from "./auth";
import {
  ashtakoota, ayanamsaMean, ayanamsaTrue, computeChart, formatDMS,
  localToUtc, mangalDosha, panchangFor, transitsAt, utcOffsetLabel,
  RASHI_NAMES, SIGN_ELEMENT, SIGN_LORDS,
  type Chart,
} from "./astro";
import {
  dasaPorutham, detailedReadingMl, horoscopeMl, keralaPanchangam, kollavarshamFor,
  nakshatraMl, papaSamyam, rashiMl, thalakkuri,
} from "./kerala";

const langEnum = z.enum(["en","hi","ml","ta","te","kn","bn","mr","gu","pa"]);

/* Friend-review mode: the verified Space owner sees the full app and his
   own data (profile id 1, guest = 0 rows). Anyone opening the shared
   link is a guest: clean demo partition only (profile id 2, guest = 1
   rows), no panels, no OTP login, sandbox-only demo checkout. Every
   action below scopes reads/writes through these helpers so guest demo
   activity can never expose or overwrite the owner's data. */
const isOwnerViewer = (ctx: Ctx) => ctx.viewer?.isOwner === true;
const guestFlag = (ctx: Ctx) => (isOwnerViewer(ctx) ? 0 : 1);
/* Each friend gets an isolated demo partition keyed by an unguessable
   per-browser key (generated client-side, stored in localStorage, sent
   with every action). One friend can never read or overwrite another
   friend's demo profile/kundlis/chats/plan. A guest call without a
   valid key gets a fresh random partition, so it can only ever see its
   own ephemeral demo state. The owner partition key is always "". */
const guestKeyField = z.string().max(64).optional();
const partitionKey = (ctx: Ctx, raw: string | undefined): string =>
  isOwnerViewer(ctx) ? "" : (raw && /^[A-Za-z0-9-]{16,64}$/.test(raw) ? raw : crypto.randomUUID());
const scoped = (guestCol: SQLiteColumn, keyCol: SQLiteColumn, ctx: Ctx, key: string) =>
  and(eq(guestCol, guestFlag(ctx)), eq(keyCol, key));

async function getProfile(ctx: Ctx, key: string) {
  const db = ctx.db<typeof schema>();
  const rows = isOwnerViewer(ctx)
    ? await db.select().from(schema.profile).where(eq(schema.profile.id, 1))
    : await db.select().from(schema.profile).where(eq(schema.profile.guestKey, key));
  if (rows[0]) return rows[0];
  const [created] = await db.insert(schema.profile)
    .values(isOwnerViewer(ctx) ? { id: 1 } : { guestKey: key }).returning();
  if (!created) throw new Error("profile create failed");
  return created;
}

/* Precise chart facts, shared by kundli readings, horoscopes and chat.
   Interpretation text may only use these computed values — positions,
   dasha dates and houses are never invented by the language model. */
function chartFacts(chart: Chart): string {
  const grahaLines = chart.grahas.map((g) =>
    `${g.sanskrit} (${g.graha}) ${g.sign} ${formatDMS(g.degreeInSign)}, ${g.nakshatra} pada ${g.pada}, ` +
    `house ${g.house} from Lagna${g.retrograde && g.graha !== "Rahu" && g.graha !== "Ketu" ? ", retrograde" : ""}` +
    `${g.dignity !== "—" ? `, ${g.dignity.toLowerCase()}` : ""}${g.combust ? ", combust" : ""}, Navamsa ${g.navamsaSign}`,
  ).join("; ");
  const dasha = chart.dasha;
  return [
    `Lagna ${chart.lagna.sign} ${formatDMS(chart.lagna.degreeInSign)} (${chart.lagna.nakshatra} pada ${chart.lagna.pada}), Navamsa Lagna ${chart.lagnaNavamsaSign}.`,
    `Moon sign (rashi) ${chart.moon.sign}, birth nakshatra ${chart.moon.nakshatra} pada ${chart.moon.pada}.`,
    `Grahas (sidereal, Lahiri ayanamsa ${formatDMS(chart.ayanamsa)}): ${grahaLines}.`,
    dasha.currentMaha
      ? `Vimshottari: ${dasha.currentMaha.lord} Mahadasha ${dasha.currentMaha.start} to ${dasha.currentMaha.end}` +
        (dasha.currentAntar ? `, ${dasha.currentAntar.lord} Antardasha ${dasha.currentAntar.start} to ${dasha.currentAntar.end}.` : ".")
      : `Vimshottari birth dasha lord ${dasha.birthLord}.`,
  ].join("\n");
}

/* Richer, still purely computed facts for chat: house lords and where
   they sit, occupants, next antardasha, today's gochara and Mangal
   dosha — so a reply can cite the exact lord/placement/dates for the
   topic asked about instead of speaking generally. */
function chatFacts(chart: Chart): string {
  const houseSignIdx = (house: number) => (chart.lagna.signIndex + house - 1) % 12;
  const byGraha = (g: string) => chart.grahas.find((x) => x.graha === g)!;
  const ord = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
  const lords = Array.from({ length: 12 }, (_, i) => i + 1).map((h) => {
    const lord = SIGN_LORDS[houseSignIdx(h)] ?? "Sun";
    const x = byGraha(lord);
    return `${ord(h)} lord ${x.sanskrit} (${lord}) in house ${x.house} (${x.sign} ${formatDMS(x.degreeInSign)}${x.dignity !== "—" ? `, ${x.dignity.toLowerCase()}` : ""}${x.combust ? ", combust" : ""}${x.retrograde && lord !== "Rahu" && lord !== "Ketu" ? ", retrograde" : ""})`;
  }).join("; ");
  const occupants = Array.from({ length: 12 }, (_, i) => i + 1)
    .map((h) => ({ h, gs: chart.grahas.filter((g) => g.house === h) }))
    .filter((x) => x.gs.length)
    .map((x) => `house ${x.h}: ${x.gs.map((g) => g.sanskrit).join(", ")}`).join("; ");
  const dasha = chart.dasha;
  const nextAntar = dasha.currentAntar
    ? dasha.antardashasOfCurrent.find((a) => a.start > dasha.currentAntar!.start) : undefined;
  const tr = transitsAt(new Date(), chart.moon.signIndex, chart.lagna.signIndex);
  const transitLine = tr.grahas.map((g) =>
    `${g.sanskrit} (${g.graha}) transits ${g.sign} ${g.degreeInSign.toFixed(1)}° (${g.nakshatra}), ` +
    `${ord(g.houseFromMoon)} house from Moon, ${ord(g.houseFromLagna ?? 0)} house from Lagna` +
    `${g.retrograde && g.graha !== "Rahu" && g.graha !== "Ketu" ? ", retrograde" : ""}`).join("; ");
  const mangal = mangalDosha(chart);
  return [
    chartFacts(chart),
    `House lords: ${lords}.`,
    `Occupants: ${occupants || "none"}.`,
    nextAntar ? `Next Antardasha: ${nextAntar.lord} ${nextAntar.start} to ${nextAntar.end}.` : "Next Antardasha: not listed.",
    `Transits today (gochara, Lahiri): ${transitLine}.`,
    tr.sadeSati ? `Sade Sati: ${tr.sadeSati}.` : `Sade Sati: none at present (Shani in ${ord(tr.saturnHouseFromMoon)} house from Moon sign).`,
    `Mangal dosha: Mangal in house ${mangal.marsHouseFromLagna} from Lagna, house ${mangal.marsHouseFromMoon} from Moon` +
      `${mangal.fromLagna ? (mangal.cancelled ? `, flagged but cancelled — ${mangal.cancelled}` : ", flagged from Lagna") : ", not flagged from Lagna"}.`,
  ].join("\n");
}

/* Birth details the seeker shares inside this chat (date + exact time +
   a known birth place) are cast on the spot — never saved to the
   profile — so the astrologer can answer precisely instead of asking
   again. Partial details report exactly what is still missing.
   Partner/other-person details are not cast as the seeker's own. */
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function parseSharedBirth(texts: string[]): { chart: Chart | null; missing: string[]; shared: boolean } {
  let dob = "", tob = "", place: (typeof PLACES)[number] | null = null;
  const otherPerson = /\b(partner|wife|husband|boyfriend|girlfriend|spouse|boy|girl|son|daughter|mother|father|friend)\b/i;
  for (const raw of texts) {
    const text = raw.trim();
    if (!dob && !otherPerson.test(text)) {
      let m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(text)
        ?? (() => { const x = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/.exec(text); return x ? [x[0], x[3], x[2], x[1]] as unknown as RegExpExecArray : null; })()
        ?? (() => { const x = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})\b/i.exec(text);
                     return x ? [x[0], x[3], String(MONTHS[x[2]!.toLowerCase()]), x[1]] as unknown as RegExpExecArray : null; })()
        ?? (() => { const x = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i.exec(text);
                     return x ? [x[0], x[3], String(MONTHS[x[1]!.toLowerCase()]), x[2]] as unknown as RegExpExecArray : null; })();
      if (m) {
        const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
        const dt = new Date(Date.UTC(y, mo - 1, d));
        if (y >= 1900 && y <= 2100 && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
          dob = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        }
      }
    }
    if (!tob) {
      const m = /\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/i.exec(text);
      if (m) {
        let h = Number(m[1]); const min = Number(m[2]); const ap = m[3]?.toLowerCase();
        if (ap === "pm" && h < 12) h += 12;
        if (ap === "am" && h === 12) h = 0;
        if (h <= 23 && min <= 59 && (ap || /born|birth|time|janam|janich|samayam|janm/i.test(text) || dob)) {
          tob = `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
        }
      }
    }
    if (!place) {
      const birthContext = /born|birth|janam|janich|janm|place|sthalam|jagah/i.test(text) || text.length <= 40 || !!dob;
      if (birthContext) {
        const sorted = [...PLACES].sort((a, b) => b.name.length - a.name.length);
        place = sorted.find((pl) => new RegExp(`\\b${pl.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) ?? null;
      }
    }
  }
  const missing = [!dob && "date of birth", !tob && "exact birth time", !place && "birth place"].filter(Boolean) as string[];
  if (dob && tob && place) {
    try {
      return { chart: computeChart(localToUtc(dob, tob, "Asia/Kolkata"), place.lat, place.lon), missing: [], shared: true };
    } catch { /* fall through to missing */ }
  }
  return { chart: null, missing, shared: missing.length < 3 };
}

const personaLine = (astro: { name: string; city: string; expertise: string[]; topics: string[]; languages: string[]; exp: number; about: string }) =>
  `Persona: name=${astro.name}; city=${astro.city}; expertise=${astro.expertise.join(" and ")}; topics=${astro.topics.join(", ")}; ` +
  `languages=${astro.languages.join(",")}; experience=${astro.exp} years; about=${astro.about}`;
/* Guruji slang instruction for the inference path — mirrors the
   documented lexicon in src/local/slang.ts (on-device engine). */
const SLANG_LINE =
  "MALAYALAM SLANG (essential): talk like a senior Palakkad guruji teasing a youngster, in authentic Kerala colloquial slang — a few natural slang beats per paragraph, varied, never clownish, never abusive. Use: മോനേ/കുട്ടീ (warm address), ചുമ്മാ, വെറുതെ, തള്ളല്ലേ, സീൻ, പണി കിട്ടും, അടിപൊളി/കിടു/പൊളി/തകർപ്പൻ (praise), ഒന്ന് പോയേ, അതൊക്കെ ശരിയാകും, കേട്ടോ, അപ്പൊ/ഇപ്പൊ/പിന്നെ/ഒക്കെ, ബെസ്റ്റ്/സൂപ്പർ, ചെറിയ പണിയല്ല, കാശ്, പണി/ജോലി, കല്യാണം/കെട്ട്, വീട്ടുകാർ/നാട്ടുകാർ, മനസ്സിലായോ?, അത്രേയുള്ളൂ, സാരമില്ല, വിട്ടേക്ക്, ടെൻഷൻ അടിക്കേണ്ട, ഫ്രീ ആകൂ, റിലാക്സ്, ശരിയാക്കാം, നോക്കാം; Palakkad touches (പാലക്കാട്ടെ കാറ്റ്, കരിമ്പന, വയൽ, ചായക്കട വർത്തമാനം). അല്ലേടാ/എന്താടാ only as rare playful rhetorical banter, never as an insult; ചെക്കാ/പയ്യാ only in playful generalisations. Manglish replies use the same slang as typed (mone, chumma, thallalle, scene, pani kittum, adipoli, kidu, ketto, appo, ippo, athokke shariyaakum, tension adikkenda). EXACT DELIVERY: write for the ear — short bursts, … and — pause beats, rhetorical questions (അല്ലേ? മനസ്സിലായോ?), slang tail stress (…, കേട്ടോ); replies are spoken burst-by-burst, teasing lines slower/lower, questions rising. Drop slang-teasing and sarcasm completely in distress/health/grief — only gentle സാരമില്ല, ടെൻഷൻ അടിക്കേണ്ട. Every reply still cites exact house lord/degree/dasha dates/transits from the computed chart.";
const clockLine = (langCode: string) =>
  `UI language: ${langCode} (${langName(langCode)}). Local hour: ${new Date().getHours()}.`;


/* Long-form Janam Kundli reading in the consultation style of India's
   leading traditional astrologers: chart foundation first, then graha
   strength, life areas house by house, dasha timing, and only then
   remedies — original wording, grounded ONLY in the computed chart.
   Used as the deterministic on-device reading (PWA) and as the fallback
   if AI inference is unavailable in the Space. */
const SIGN_TRAITS = [
  "direct, pioneering and quick to act", "steady, patient and value-driven",
  "curious, communicative and mentally agile", "intuitive, protective and home-centred",
  "dignified, expressive and leadership-oriented", "analytical, precise and service-minded",
  "diplomatic, aesthetic and partnership-oriented", "intense, private and transformative",
  "principled, philosophical and far-sighted", "disciplined, ambitious and endurance-driven",
  "humanitarian, original and network-minded", "compassionate, imaginative and spiritually inclined",
];
const GRAHA_MEANS: Record<string, string> = {
  Sun: "soul, authority, father and self-confidence",
  Moon: "mind, mother, emotions and public comfort",
  Mars: "energy, courage, land, siblings and drive",
  Mercury: "intellect, speech, business and learning",
  Jupiter: "wisdom, dharma, teachers, children and expansion",
  Venus: "love, marriage, comforts, art and vehicles",
  Saturn: "karma, discipline, labour, longevity and delay that teaches",
  Rahu: "ambition, foreign links, technology and unconventional desire",
  Ketu: "detachment, spirituality, research and past-life skill",
};
const HOUSE_MEANS = [
  "self, body and overall direction", "wealth, family, speech and food",
  "courage, siblings, skills and short journeys", "home, mother, property and inner peace",
  "children, intellect, romance and past merit (purva punya)",
  "work routine, debts, competition and health habits",
  "marriage, partnership and public dealings", "longevity, sudden change, inheritance and the hidden",
  "fortune, dharma, father, guru and long journeys", "career, status, authority and karma in the world",
  "gains, income, elder siblings and fulfilled desires",
  "expenses, foreign lands, isolation and liberation (moksha)",
];
const GRAHA_REMEDY: Record<string, string> = {
  Sun: "offer water (arghya) to the rising Sun on Sundays and respect father/elders",
  Moon: "keep a steady sleep routine, honour your mother, and donate white food items on Mondays",
  Mars: "recite Hanuman Chalisa on Tuesdays, control anger before acting, and serve younger siblings",
  Mercury: "donate green vegetables or books on Wednesdays and keep accounts/speech clean and truthful",
  Jupiter: "respect teachers, study a sacred text on Thursdays, and donate yellow food items",
  Venus: "keep your surroundings clean and beautiful, respect women, and donate white sweets on Fridays",
  Saturn: "serve elders and workers, donate food on Saturdays, and never shortcut honest labour",
  Rahu: "keep promises, avoid intoxicants and shortcuts, and donate to the needy on Saturdays",
  Ketu: "meditate daily, feed stray dogs, and give time to spiritual practice without display",
};

export function detailedKundliReading(name: string, chart: Chart): string {
  const byGraha = (g: string) => chart.grahas.find((x) => x.graha === g)!;
  const houseSignIdx = (house: number) => (chart.lagna.signIndex + house - 1) % 12;
  const houseLord = (house: number) => SIGN_LORDS[houseSignIdx(house)] ?? "Sun";
  const planetsIn = (house: number) => chart.grahas.filter((g) => g.house === house);
  const place = (g: string) => {
    const x = byGraha(g);
    return `${x.sanskrit} (${x.graha}) in ${x.sign} (${x.signEnglish}) ${formatDMS(x.degreeInSign)}, ` +
      `${x.nakshatra} pada ${x.pada}, in house ${x.house} from Lagna` +
      `${x.dignity !== "—" ? `, ${x.dignity.toLowerCase()}` : ""}` +
      `${x.combust ? ", combust (close to Surya)" : ""}` +
      `${x.retrograde && g !== "Rahu" && g !== "Ketu" ? ", retrograde (vakri)" : ""}` +
      `, Navamsa ${x.navamsaSign}`;
  };
  const lordLine = (house: number) => {
    const lord = houseLord(house);
    const x = byGraha(lord);
    const occupants = planetsIn(house).map((g) => g.sanskrit).join(", ");
    return `House ${house} (${HOUSE_MEANS[house - 1]}) falls in ${RASHI_NAMES[houseSignIdx(house)]}, ` +
      `ruled by ${x.sanskrit} (${lord}), placed in house ${x.house} in ${x.sign}` +
      `${x.dignity !== "—" ? ` (${x.dignity.toLowerCase()})` : ""}` +
      `${occupants ? `; grahas sitting in this house: ${occupants}` : "; no graha sits in this house, so its lord carries the result"}.`;
  };
  const strong = chart.grahas.filter((g) => ["Exalted", "Own sign", "Moolatrikona"].includes(g.dignity));
  const weak = chart.grahas.filter((g) => g.dignity === "Debilitated" || g.combust);
  const kendraTrikona = chart.grahas.filter((g) => [1, 4, 5, 7, 9, 10].includes(g.house));
  const mangal = mangalDosha(chart);
  const dasha = chart.dasha;
  const dashaLordHouses = dasha.currentMaha
    ? [1,2,3,4,5,6,7,8,9,10,11,12].filter((h) => houseLord(h) === dasha.currentMaha!.lord)
    : [];
  const nextAntar = dasha.currentAntar
    ? dasha.antardashasOfCurrent.find((a) => a.start > dasha.currentAntar!.start)
    : undefined;
  const remedyGraha = dasha.currentAntar?.lord ?? dasha.currentMaha?.lord ?? "Saturn";

  const sections: string[] = [];
  sections.push(
    `Namaste ${name}. This is a proper Janam Kundli reading, done the traditional way: first the foundation of the chart, ` +
    `then the strength of the grahas, then each area of life house by house, then the running dasha for timing, and remedies at the end. ` +
    `Every position below is calculated sidereally with Lahiri ayanamsa ${formatDMS(chart.ayanamsa)} — nothing is guessed. ` +
    `Remember, a kundli shows tendencies and timing, not a fixed verdict; your own effort (agami karma) always has the final word.`,
  );
  sections.push(
    `1) Lagna — the foundation. Your Lagna is ${chart.lagna.sign} (${SIGN_ELEMENT[chart.lagna.signIndex]} sign) at ${formatDMS(chart.lagna.degreeInSign)}, ` +
    `${chart.lagna.nakshatra} nakshatra pada ${chart.lagna.pada}, with Navamsa Lagna ${chart.lagnaNavamsaSign}. ` +
    `This makes your basic nature ${SIGN_TRAITS[chart.lagna.signIndex]}. ` +
    `The Lagna lord is ${place(houseLord(1))} — in classical Jyotish, where the Lagna lord sits is where life repeatedly pulls your attention, ` +
    `and its condition shows how smoothly you meet the world. ${lordLine(1)}`,
  );
  sections.push(
    `2) Chandra, rashi and birth nakshatra — the mind. ${place("Moon")}. ` +
    `Your rashi is ${chart.moon.sign} and your birth nakshatra is ${chart.moon.nakshatra} pada ${chart.moon.pada}, ` +
    `whose lord ${dasha.birthLord} started your Vimshottari dasha at birth (balance ${dasha.balanceYearsAtBirth.toFixed(2)} years). ` +
    `Chandra shows how you feel, decide and recover: placed in house ${chart.moon.house}, your emotional comfort is tied to ${HOUSE_MEANS[chart.moon.house - 1]}. ` +
    `In Kerala tradition especially, the Moon and nakshatra are read first for the person's inner nature and for matching (porutham), before any prediction is made.`,
  );
  sections.push(
    `3) Strength of the grahas. ` +
    (strong.length
      ? `Your strong grahas are ${strong.map((g) => `${g.sanskrit} in ${g.sign} (${g.dignity.toLowerCase()}, house ${g.house})`).join("; ")} — ` +
        `these are the pillars of the chart, and their dashas and transits usually give clearer, more dependable results. `
      : `No graha is exalted or in its own sign, so results depend more on house placement and dasha timing than on raw planetary strength — effort and timing matter more than luck in such a chart. `) +
    (weak.length
      ? `Grahas needing care are ${weak.map((g) => `${g.sanskrit} in ${g.sign} (house ${g.house}${g.dignity === "Debilitated" ? ", debilitated" : ""}${g.combust ? ", combust" : ""})`).join("; ")} — ` +
        `tradition reads these as areas where results come with delay, humility or extra effort, not as doom; a debilitated graha often improves greatly in its later dasha years. `
      : `No graha is debilitated or combust, which keeps the chart comparatively clean. `) +
    `Grahas in kendra/trikona houses (1, 4, 5, 7, 9, 10) — ${kendraTrikona.map((g) => `${g.sanskrit} in house ${g.house}`).join(", ") || "none"} — ` +
    `are traditionally the most result-giving, because kendras give action and trikonas give fortune. ` +
    `For reference, all nine grahas: ${chart.grahas.map((g) => place(g.graha)).join("; ")}.`,
  );
  sections.push(
    `4) Career, status and dharma. ${lordLine(10)} ${lordLine(9)} ` +
    `Surya (authority and recognition) is ${place("Sun")}, and Shani (discipline and long-term karma) is ${place("Saturn")}. ` +
    `Read together, the 10th house and its lord show the field where you can build a name, the 9th shows fortune and guidance, ` +
    `and Shani shows where patience is non-negotiable. Career rises in this chart are traditionally timed by the dasha of the 10th lord, ` +
    `the 9th lord, Surya or Shani — check the dasha section below for when those periods run.`,
  );
  sections.push(
    `5) Wealth and gains. ${lordLine(2)} ${lordLine(11)} ` +
    `Guru (expansion and savings wisdom) is ${place("Jupiter")}, and Shukra (comforts and assets) is ${place("Venus")}. ` +
    `The 2nd house shows accumulated wealth and family support, the 11th shows income and fulfilment of desires; ` +
    `when their lords connect with kendra/trikona houses, earnings grow steadily rather than by speculation. ` +
    `No kundli guarantees money — this shows where earning comes naturally and where leakage (house 12) must be watched.`,
  );
  sections.push(
    `6) Marriage, home and relationships. ${lordLine(7)} ${lordLine(4)} ` +
    `Shukra, the karaka of marriage, is ${place("Venus")}, and in Navamsa (D9, the marriage and dharma chart) your Lagna is ${chart.lagnaNavamsaSign} ` +
    `with Shukra in ${byGraha("Venus").navamsaSign}. ` +
    (mangal.fromLagna
      ? `Mangal dosha: Mangal sits in house ${mangal.marsHouseFromLagna} from Lagna (house ${mangal.marsHouseFromMoon} from Moon), which classical texts flag for marriage matching` +
        `${mangal.cancelled ? `, but note the cancellation — ${mangal.cancelled}` : ""}. This is a matching consideration, not a curse, and full-chart matching (including porutham in Kerala practice) decides. `
      : `Mangal dosha: Mangal is in house ${mangal.marsHouseFromLagna} from Lagna and house ${mangal.marsHouseFromMoon} from Moon — no Mangal dosha from Lagna in this chart. `) +
    `The 7th lord's placement shows the nature of partnership you attract, and the 4th shows home, mother and property comforts.`,
  );
  sections.push(
    `7) Health and daily routine (traditional indications only). ${lordLine(6)} ` +
    `Mangal (energy and inflammation) is ${place("Mars")}. Tradition links the Lagna lord's strength to vitality and the 6th house to routine, ` +
    `debts and competition. Keep regular sleep, food and exercise, especially during Shani/Mangal periods. ` +
    `This is not medical advice — for any health concern, a doctor comes first, always.`,
  );
  sections.push(
    dasha.currentMaha
      ? `8) Current dasha — the timing. You are running ${dasha.currentMaha.lord} Mahadasha (${dasha.currentMaha.start} to ${dasha.currentMaha.end})` +
        `${dasha.currentAntar ? ` with ${dasha.currentAntar.lord} Antardasha (${dasha.currentAntar.start} to ${dasha.currentAntar.end})` : ""}. ` +
        `${place(dasha.currentMaha.lord)}. ` +
        (dashaLordHouses.length
          ? `As lord of house${dashaLordHouses.length === 1 ? "" : "s"} ${dashaLordHouses.join(" and ")} from your Lagna, this period traditionally brings ${HOUSE_MEANS[(dashaLordHouses[0] ?? 1) - 1]} to the foreground, coloured by ${GRAHA_MEANS[dasha.currentMaha.lord]}. `
          : `${dasha.currentMaha.lord} rules no rashi in Parashari Jyotish, so its dasha gives results mainly through the house it occupies (house ${byGraha(dasha.currentMaha.lord).house}: ${HOUSE_MEANS[byGraha(dasha.currentMaha.lord).house - 1]}) and through its sign lord ${SIGN_LORDS[byGraha(dasha.currentMaha.lord).signIndex]}, coloured by ${GRAHA_MEANS[dasha.currentMaha.lord]}. `) +
        (dasha.currentAntar ? `The ${dasha.currentAntar.lord} sub-period adds themes of ${GRAHA_MEANS[dasha.currentAntar.lord]}. ` : "") +
        (nextAntar ? `Next, ${nextAntar.lord} Antardasha runs ${nextAntar.start} to ${nextAntar.end}, shifting focus towards ${GRAHA_MEANS[nextAntar.lord]}. ` : "") +
        `Good astrologers never judge a dasha alone: the dasha lord's house, dignity and the houses it rules — all given above — decide whether the period feels like growth, testing, or both.`
      : `8) Dasha timing. Your birth dasha lord is ${dasha.birthLord} from ${dasha.birthNakshatra} nakshatra; see the dasha table with this kundli for the full Vimshottari sequence and dates.`,
  );
  sections.push(
    `9) Remedies — simple and satvik, as good tradition prefers. For the running period, honour ${remedyGraha}: ${GRAHA_REMEDY[remedyGraha]}. ` +
    (weak.length
      ? `For ${weak[0]!.sanskrit}, which needs care in this chart: ${GRAHA_REMEDY[weak[0]!.graha]}. `
      : "") +
    `Avoid fear-based remedies and expensive gemstones sold in haste; a gemstone should only be worn after a full-chart consultation, ` +
    `because strengthening the wrong graha can disturb the balance. Mantra, charity (daan), service (seva) and disciplined routine are the remedies classical texts praise most.`,
  );
  sections.push(
    `Summary. ${name}, your chart's backbone is ${chart.lagna.sign} Lagna with ${chart.moon.sign} Moon in ${chart.moon.nakshatra} nakshatra` +
    `${strong.length ? `, strengthened by ${strong.map((g) => g.sanskrit).join(", ")}` : ""}. ` +
    `Lean into the strong grahas and the houses they rule, be patient with the areas marked for care, and time big decisions with the dasha periods above rather than against them. ` +
    `Positions and dates here are precisely calculated; interpretations follow traditional Jyotish (Parashari, with Kerala practice where noted) and are guidance, not guarantees. ` +
    `If your birth time is uncertain by more than a few minutes, tell your astrologer — Lagna and dasha balance can shift, and an honest reading must say so.`,
  );
  return sections.join("\n\n");
}

type ProfileRow = Awaited<ReturnType<typeof getProfile>>;

/** Computed natal chart from the saved profile, or null when birth
 *  date/time/place coordinates are incomplete. */
function profileChart(p: ProfileRow): Chart | null {
  if (!p.dob || !p.tob || p.lat === null || p.lon === null) return null;
  try {
    return computeChart(localToUtc(p.dob, p.tob, p.tz || "Asia/Kolkata"), p.lat, p.lon);
  } catch {
    return null;
  }
}

const birthPlaceFields = {
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  timezone: z.string().trim().min(1).max(60),
};

const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Current subscription (active or cancelled-but-in-period), with the
 *  monthly included-minutes allowance reset when the month rolls over. */
async function getSubscription(ctx: Ctx, key: string) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.subscriptions)
    .where(scoped(schema.subscriptions.guest, schema.subscriptions.guestKey, ctx, key))
    .orderBy(desc(schema.subscriptions.id)).limit(1);
  const sub = rows[0];
  if (!sub || sub.status === "replaced" || sub.renewsAt.getTime() <= Date.now()) return null;
  if (sub.minutesPeriod !== monthKey()) {
    await db.update(schema.subscriptions)
      .set({ minutesUsed: 0, minutesPeriod: monthKey() })
      .where(eq(schema.subscriptions.id, sub.id));
    return { ...sub, minutesUsed: 0, minutesPeriod: monthKey() };
  }
  return sub;
}

function subscriptionOut(sub: Awaited<ReturnType<typeof getSubscription>>) {
  if (!sub) return null;
  const plan = planById(sub.planId);
  if (!plan) return null;
  return {
    id: sub.id, planId: sub.planId, planName: plan.name, cycle: sub.cycle,
    status: sub.status, pricePaid: sub.pricePaid,
    minutesIncluded: plan.minutes, minutesUsed: sub.minutesUsed,
    minutesRemaining: Math.max(0, plan.minutes - sub.minutesUsed),
    storeDiscountPct: plan.storeDiscountPct,
    // Included minutes are a monthly allowance on both cycles: they reset
    // on the 1st of next month (or at renewal, whichever comes first).
    minutesResetAt: (() => {
      const next = new Date(); next.setMonth(next.getMonth() + 1, 1); next.setHours(0, 0, 0, 0);
      return (next.getTime() < sub.renewsAt.getTime() ? next : sub.renewsAt).toISOString();
    })(),
    startedAt: sub.startedAt.toISOString(), renewsAt: sub.renewsAt.toISOString(),
  };
}
const subscriptionSchema = z.object({
  id: z.number(), planId: z.string(), planName: z.string(), cycle: z.string(),
  status: z.string(), pricePaid: z.number(),
  minutesIncluded: z.number(), minutesUsed: z.number(), minutesRemaining: z.number(),
  storeDiscountPct: z.number(), minutesResetAt: z.string(), startedAt: z.string(), renewsAt: z.string(),
}).nullable();

const profileOut = z.object({
  name: z.string(), dob: z.string(), tob: z.string(), pob: z.string(),
  language: z.string(), wallet: z.number(), freeUsed: z.boolean(),
  anonymous: z.boolean(), displayName: z.string(),
  lat: z.number().nullable(), lon: z.number().nullable(), tz: z.string(),
});


/** Activates (or switches to) a Mitra plan. Shared by the legacy demo
 *  subscribe action and the sandbox payment checkout; a live Razorpay
 *  integration calls this only after webhook signature verification. */
async function activateSubscription(
  ctx: Ctx, planId: "jyoti" | "nakshatra" | "rajayoga", cycle: "monthly" | "yearly",
  accountId: number | null, paymentOrderId: number | null, noteSuffix: string, key: string,
) {
  const plan = planById(planId);
  if (!plan) return { ok: false, error: "plan_not_found", row: null };
  const current = await getSubscription(ctx, key);
  if (current && current.planId === planId && current.cycle === cycle && current.status === "active") {
    return { ok: false, error: "already_on_plan", row: current };
  }
  const db = ctx.db<typeof schema>();
  const price = cycle === "monthly" ? plan.monthly : plan.yearly;
  const now = new Date();
  const renewsAt = new Date(now);
  if (cycle === "monthly") renewsAt.setMonth(renewsAt.getMonth() + 1);
  else renewsAt.setFullYear(renewsAt.getFullYear() + 1);
  if (current) {
    await db.update(schema.subscriptions).set({ status: "replaced" })
      .where(eq(schema.subscriptions.id, current.id));
  }
  const [row] = await db.insert(schema.subscriptions).values({
    planId: plan.id, cycle, status: "active", pricePaid: price,
    // Minutes already used this month carry over on upgrade/switch.
    minutesUsed: current && current.minutesPeriod === monthKey() ? current.minutesUsed : 0,
    minutesPeriod: monthKey(), startedAt: now, renewsAt, accountId, paymentOrderId,
    guest: guestFlag(ctx), guestKey: key,
  }).returning();
  await db.insert(schema.transactions).values({
    kind: "subscription", amount: -price, guest: guestFlag(ctx), guestKey: key,
    note: `${plan.name} · ${cycle} subscription (${noteSuffix}, GST incl.)`,
  });
  await audit(ctx, "user", "subscription_start",
    `${plan.name} ${cycle} ₹${price} started${current ? ` (switched from ${planById(current.planId)?.name ?? current.planId})` : ""}.`);
  return { ok: true, error: null, row: row ?? null };
}

const paymentOrderOut = z.object({
  id: z.number(), accountId: z.number().nullable(), planId: z.string(), planName: z.string(),
  cycle: z.string(), amountPaise: z.number(), basePaise: z.number(), gstPaise: z.number(),
  status: z.string(), method: z.string(), methodDetail: z.string(), provider: z.string(),
  providerOrderId: z.string(), providerPaymentId: z.string(), invoiceNo: z.string(),
  subscriptionId: z.number().nullable(), failureReason: z.string(),
  createdAt: z.string(), paidAt: z.string().nullable(), refundedAt: z.string().nullable(),
});
type PaymentOrderRow = typeof schema.paymentOrders.$inferSelect;
function paymentOrderToOut(o: PaymentOrderRow) {
  return {
    id: o.id, accountId: o.accountId, planId: o.planId,
    planName: planById(o.planId)?.name ?? o.planId, cycle: o.cycle,
    amountPaise: o.amountPaise, basePaise: o.basePaise, gstPaise: o.gstPaise,
    status: o.status, method: o.method, methodDetail: o.methodDetail, provider: o.provider,
    providerOrderId: o.providerOrderId, providerPaymentId: o.providerPaymentId,
    invoiceNo: o.invoiceNo, subscriptionId: o.subscriptionId, failureReason: o.failureReason,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt ? o.paidAt.toISOString() : null,
    refundedAt: o.refundedAt ? o.refundedAt.toISOString() : null,
  };
}
const accountOutSchema = z.object({
  id: z.number(), phone: z.string(), phoneMasked: z.string(), name: z.string(),
  role: z.string(), astrologerId: z.string().nullable(),
  consentAt: z.string().nullable(), createdAt: z.string(), lastLoginAt: z.string().nullable(),
}).nullable();

export const Actions = {
  getState: defineAction({
    description: "Loads profile, subscription plan, top-up wallet, favorites, session history, transactions, saved kundlis and orders.",
    request: z.object({ guestKey: guestKeyField }),
    response: z.object({
      isOwner: z.boolean(), reviewMode: z.boolean(),
      profile: profileOut,
      subscription: subscriptionSchema,
      favorites: z.array(z.string()),
      sessions: z.array(z.object({
        id: z.number(), astrologerId: z.string(), kind: z.string(), isFree: z.boolean(),
        startedAt: z.string(), minutes: z.number(), cost: z.number(), rating: z.number().nullable(), recordingDeleted: z.boolean(),
        planMinutes: z.number(), coverage: z.string(),
      })),
      transactions: z.array(z.object({
        id: z.number(), kind: z.string(), amount: z.number(), note: z.string(), createdAt: z.string(),
      })),
      kundlis: z.array(z.object({
        id: z.number(), name: z.string(), dob: z.string(), tob: z.string(), pob: z.string(),
        rashi: z.string(), nakshatra: z.string(), lagna: z.string(), reading: z.string(),
        lat: z.number().nullable(), lon: z.number().nullable(), tz: z.string(),
      })),
      orders: z.array(z.object({
        id: z.number(), items: z.string(), total: z.number(), createdAt: z.string(),
      })),
      astrologers: z.array(z.object({
        id: z.string(), name: z.string(), initials: z.string(), color: z.string(),
        expertise: z.array(z.string()), topics: z.array(z.string()), languages: z.array(z.string()),
        exp: z.number(), rating: z.number(), orders: z.number(), price: z.number(),
        oldPrice: z.number(), online: z.boolean(), wait: z.number(), city: z.string(), about: z.string(),
      })),
      settings: z.object({ commissionPct: z.number(), freeMinutes: z.number(), minPrice: z.number(), maxPrice: z.number() }),
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const p = await getProfile(ctx, key);
      const [favs, sess, txns, kunds, ords] = await Promise.all([
        db.select().from(schema.favorites).where(scoped(schema.favorites.guest, schema.favorites.guestKey, ctx, key)),
        db.select().from(schema.sessions).where(scoped(schema.sessions.guest, schema.sessions.guestKey, ctx, key)).orderBy(desc(schema.sessions.id)).limit(50),
        db.select().from(schema.transactions).where(scoped(schema.transactions.guest, schema.transactions.guestKey, ctx, key)).orderBy(desc(schema.transactions.id)).limit(50),
        db.select().from(schema.kundlis).where(scoped(schema.kundlis.guest, schema.kundlis.guestKey, ctx, key)).orderBy(desc(schema.kundlis.id)).limit(20),
        db.select().from(schema.orders).where(scoped(schema.orders.guest, schema.orders.guestKey, ctx, key)).orderBy(desc(schema.orders.id)).limit(20),
      ]);
      return {
        isOwner: isOwnerViewer(ctx), reviewMode: !isOwnerViewer(ctx),
        subscription: subscriptionOut(await getSubscription(ctx, key)),
        profile: { name: p.name, dob: p.dob, tob: p.tob, pob: p.pob, language: p.language, wallet: p.wallet, freeUsed: p.freeUsed === 1, anonymous: p.anonymous === 1, displayName: p.displayName, lat: p.lat, lon: p.lon, tz: p.tz },
        favorites: favs.map((f) => f.astrologerId),
        sessions: sess.map((s) => ({
          id: s.id, astrologerId: s.astrologerId, kind: s.kind, isFree: s.isFree === 1,
          startedAt: s.startedAt.toISOString(), minutes: s.minutes, cost: s.cost, rating: s.rating, recordingDeleted: s.recordingDeleted === 1,
          planMinutes: s.planMinutes, coverage: s.coverage,
        })),
        transactions: txns.map((t) => ({ id: t.id, kind: t.kind, amount: t.amount, note: t.note, createdAt: t.createdAt.toISOString() })),
        kundlis: kunds.map((k) => ({ id: k.id, name: k.name, dob: k.dob, tob: k.tob, pob: k.pob, rashi: k.rashi, nakshatra: k.nakshatra, lagna: k.lagna, reading: k.reading, lat: k.lat, lon: k.lon, tz: k.tz })),
        orders: ords.map((o) => ({ id: o.id, items: o.items, total: o.total, createdAt: o.createdAt.toISOString() })),
        astrologers: await effectiveAstrologers(ctx),
        settings: await (async () => { const st = await getSettings(ctx); return { commissionPct: isOwnerViewer(ctx) ? st.commissionPct : 0, freeMinutes: st.freeMinutes, minPrice: st.minPrice, maxPrice: st.maxPrice }; })(),
      };
    },
  }),

  setLanguage: defineAction({
    description: "Sets the user's preferred app language.",
    request: z.object({
      guestKey: guestKeyField, language: langEnum }),
    response: z.object({ ok: z.boolean(), language: z.string() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const p = await getProfile(ctx, key);
      await db.update(schema.profile).set({ language: args.language }).where(eq(schema.profile.id, p.id));
      ctx.invalidateQueries();
      return { ok: true, language: args.language };
    },
  }),

  saveProfile: defineAction({
    description: "Saves the user's name and exact birth details (date, time, place with latitude/longitude and timezone) for precise chart calculation.",
    request: z.object({
      guestKey: guestKeyField,
      name: z.string().trim().max(80), dob: z.string().max(10),
      tob: z.string().max(8), pob: z.string().trim().max(120),
      lat: z.number().min(-90).max(90).nullable(),
      lon: z.number().min(-180).max(180).nullable(),
      timezone: z.string().trim().min(1).max(60),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const p = await getProfile(ctx, key);
      const { timezone, guestKey: _guestKey, ...rest } = args;
      await db.update(schema.profile).set({ ...rest, tz: timezone }).where(eq(schema.profile.id, p.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleFavorite: defineAction({
    description: "Adds or removes an astrologer from favorites.",
    request: z.object({
      guestKey: guestKeyField, astrologerId: z.string().min(1).max(10) }),
    response: z.object({ ok: z.boolean(), favorite: z.boolean() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.favorites)
        .where(and(eq(schema.favorites.astrologerId, args.astrologerId), scoped(schema.favorites.guest, schema.favorites.guestKey, ctx, key)));
      if (existing[0]) {
        await db.delete(schema.favorites)
          .where(and(eq(schema.favorites.astrologerId, args.astrologerId), scoped(schema.favorites.guest, schema.favorites.guestKey, ctx, key)));
        ctx.invalidateQueries();
        return { ok: true, favorite: false };
      }
      await db.insert(schema.favorites).values({ astrologerId: args.astrologerId, guest: guestFlag(ctx), guestKey: key });
      ctx.invalidateQueries();
      return { ok: true, favorite: true };
    },
  }),

  recharge: defineAction({
    description: "Adds an optional wallet top-up pack (demo checkout, no real payment) for extra minutes beyond the plan and store orders.",
    request: z.object({
      guestKey: guestKeyField, amount: z.number().int() }),
    response: z.object({ ok: z.boolean(), wallet: z.number(), credited: z.number(), error: z.string().nullable() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const packs: Record<number, number> = { 99: 10, 199: 30, 499: 100, 999: 250, 1999: 600 };
      const bonus = packs[args.amount];
      const p = await getProfile(ctx, key);
      if (bonus === undefined) return { ok: false, wallet: p.wallet, credited: 0, error: "Invalid pack" };
      const credited = args.amount + bonus;
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.update(schema.profile).set({ wallet: p.wallet + credited }).where(eq(schema.profile.id, p.id)),
        db.insert(schema.transactions).values({ kind: "recharge", amount: credited, guest: guestFlag(ctx), guestKey: key, note: `Wallet top-up ₹${args.amount} + ₹${bonus} bonus` }),
      ]);
      ctx.invalidateQueries();
      return { ok: true, wallet: p.wallet + credited, credited, error: null };
    },
  }),

  subscribe: defineAction({
    description: "Subscribes to, upgrades or switches a Mitra plan (Mitra Jyoti, Mitra Nakshatra, Mitra Rajayoga), monthly or yearly, demo checkout with GST included. The app checkout uses createPaymentOrder + confirmSandboxPayment instead.",
    request: z.object({
      guestKey: guestKeyField,
      planId: z.enum(["jyoti", "nakshatra", "rajayoga"]),
      cycle: z.enum(["monthly", "yearly"]),
    }),
    response: z.object({
      ok: z.boolean(), error: z.string().nullable(), subscription: subscriptionSchema,
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const res = await activateSubscription(ctx, args.planId, args.cycle, null, null, "demo checkout", key);
      ctx.invalidateQueries();
      return { ok: res.ok, error: res.error, subscription: subscriptionOut(res.row) };
    },
  }),

  cancelSubscription: defineAction({
    description: "Cancels the current Mitra plan; included minutes stay available until the period ends.",
    request: z.object({ guestKey: guestKeyField }),
    response: z.object({ ok: z.boolean(), subscription: subscriptionSchema }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const current = await getSubscription(ctx, key);
      if (!current || current.status !== "active") {
        return { ok: false, subscription: subscriptionOut(current) };
      }
      const db = ctx.db<typeof schema>();
      await db.update(schema.subscriptions)
        .set({ status: "cancelled", cancelledAt: new Date() })
        .where(eq(schema.subscriptions.id, current.id));
      await audit(ctx, "user", "subscription_cancel",
        `${planById(current.planId)?.name ?? current.planId} cancelled; access until ${current.renewsAt.toISOString().slice(0, 10)}.`);
      ctx.invalidateQueries();
      return { ok: true, subscription: subscriptionOut({ ...current, status: "cancelled" as const }) };
    },
  }),

  resumeSubscription: defineAction({
    description: "Resumes a cancelled Mitra plan before its period ends.",
    request: z.object({ guestKey: guestKeyField }),
    response: z.object({ ok: z.boolean(), subscription: subscriptionSchema }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const current = await getSubscription(ctx, key);
      if (!current || current.status !== "cancelled") {
        return { ok: false, subscription: subscriptionOut(current) };
      }
      const db = ctx.db<typeof schema>();
      await db.update(schema.subscriptions)
        .set({ status: "active", cancelledAt: null })
        .where(eq(schema.subscriptions.id, current.id));
      await audit(ctx, "user", "subscription_resume",
        `${planById(current.planId)?.name ?? current.planId} resumed.`);
      ctx.invalidateQueries();
      return { ok: true, subscription: subscriptionOut({ ...current, status: "active" as const }) };
    },
  }),

  startSession: defineAction({
    description: "Starts a chat or call session; first session is a free trial, then included plan minutes apply, with wallet top-up only for extra minutes.",
    request: z.object({
      guestKey: guestKeyField, astrologerId: z.string().min(1).max(10), kind: z.enum(["chat", "call"]), language: langEnum }),
    response: z.object({
      ok: z.boolean(), sessionId: z.number().nullable(), isFree: z.boolean(),
      pricePerMin: z.number(), error: z.string().nullable(),
      greeting: z.string().nullable(), freeMinutes: z.number(),
      planName: z.string().nullable(), planMinutesRemaining: z.number(), coverage: z.string(),
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const settings = await getSettings(ctx);
      const astro = (await effectiveAstrologers(ctx)).find((a) => a.id === args.astrologerId);
      const sub = await getSubscription(ctx, key);
      const subOut = subscriptionOut(sub);
      const planMinutesRemaining = subOut?.minutesRemaining ?? 0;
      const planName = subOut?.planName ?? null;
      if (!astro) return { ok: false, sessionId: null, isFree: false, pricePerMin: 0, error: "Astrologer not found", greeting: null, freeMinutes: settings.freeMinutes, planName, planMinutesRemaining, coverage: "none" };
      if (!astro.online) return { ok: false, sessionId: null, isFree: false, pricePerMin: astro.price, error: "offline", greeting: null, freeMinutes: settings.freeMinutes, planName, planMinutesRemaining, coverage: "none" };
      const p = await getProfile(ctx, key);
      const isFree = p.freeUsed === 0;
      const coverage = isFree ? "trial" : planMinutesRemaining > 0 ? "plan" : "topup";
      if (!isFree && planMinutesRemaining === 0 && p.wallet < astro.price * 2) {
        return {
          ok: false, sessionId: null, isFree: false, pricePerMin: astro.price,
          error: sub ? "insufficient" : "plan_needed", greeting: null,
          freeMinutes: settings.freeMinutes, planName, planMinutesRemaining, coverage: "none",
        };
      }
      const db = ctx.db<typeof schema>();
      const [s] = await db.insert(schema.sessions).values({
        astrologerId: astro.id, kind: args.kind, isFree: isFree ? 1 : 0, coverage,
        guest: guestFlag(ctx), guestKey: key,
      }).returning();
      if (!s) throw new Error("session create failed");
      if (isFree) await db.update(schema.profile).set({ freeUsed: 1 }).where(eq(schema.profile.id, p.id));
      let greeting: string | null = null;
      if (args.kind === "chat") {
        const lang = langName(args.language);
        const natalChart = p.anonymous === 1 ? null : profileChart(p);
        const profileLine = p.anonymous === 1
          ? `The seeker is in ANONYMOUS mode and goes by the display name "${p.displayName || "Guest"}". You must NOT ask for or refer to their real name, phone number, or past consultations. Only use birth details if they share them in this chat; politely invite them to share date, time and place of birth here if they wish. Do NOT invent any chart positions. Missing birth details: date of birth, exact birth time, birth place.`
          : natalChart
            ? `The seeker's name is ${p.name || "not shared"}. Their precisely calculated sidereal chart (Lahiri) is:\n${chatFacts(natalChart)}\nRefer only to these computed positions; never invent other placements or dates.`
            : "The seeker has not shared complete birth details yet, so no chart can be calculated. Politely ask for them, and do NOT invent any rashi, lagna, dasha or planetary positions. Missing birth details: date of birth, exact birth time, birth place.";
        try {
          const r = await ctx.inference.complete(
            `You are ${astro.name}, a ${astro.expertise.join(" and ")} astrologer from ${astro.city} with ${astro.exp} years of experience, greeting a seeker who just started a chat on AstroMitra. ${personaLine(astro)} ${clockLine(args.language)} ${profileLine} You are Guruji from Palakkad, Kerala. You speak ONLY Malayalam (Malayalam script), whatever language the seeker or UI uses. Write like Guruji starting a consultation: witty, dry, playfully sarcastic Malayalam. MALAYALAM QUALITY (most important): write natural spoken Kerala Malayalam (സംസാരഭാഷ), the way a senior Palakkad guruji actually talks to a youngster — never bookish translated English, never word-by-word English sentence structure. Short punchy lines, rhetorical questions, proverbs, respectful teasing: 'കേൾക്കൂ…', 'അതല്ലേ ഞാൻ പറഞ്ഞത്', 'അല്ലേ?', 'കേട്ടോ', 'സാരമില്ല', 'പതുക്കെ'. Correct Malayalam grammar and idiom; no random English words except loanwords Malayalis really use (ജോലി, ഫോൺ, ഡോക്ടർ). Write for the ear as much as the eye: commas and ellipses where Guruji would pause, because replies are also spoken aloud slowly in a deep elder voice. Manglish replies must be equally natural spoken Manglish as Malayalis type it (kelkku, saramilla, alle, ketto), not formal transliteration. ${SLANG_LINE} Start like a real elder: greeting, 'വരൂ, ഇരിക്കൂ', then the chart glance — tease the situation and common excuses, never the person's caste/gender/illness/grief; drop sarcasm and be kind for serious distress. A natural time-of-day greeting using the seeker's name if known, one personal line showing you have glanced at their chart (only facts given above, with the exact Lagna/Moon/dasha), and one easy opening question. 2-4 short sentences in 2-3 short paragraphs, no bullet points. Do not bring up being an AI unprompted and never claim to be human; if ever directly asked, honestly say you are AstroMitra's digital astrologer agent.`,
            { schema: z.object({ text: z.string() }) },
          );
          greeting = r.text;
        } catch {
          greeting = null;
        }
        if (greeting) await db.insert(schema.messages).values({ sessionId: s.id, role: "astro", text: greeting });
      }
      ctx.invalidateQueries();
      return { ok: true, sessionId: s.id, isFree, pricePerMin: astro.price, error: null, greeting, freeMinutes: settings.freeMinutes, planName, planMinutesRemaining, coverage };
    },
  }),

  sendMessage: defineAction({
    description: "Sends a chat message and returns the astrologer's reply in the chosen language.",
    request: z.object({
      guestKey: guestKeyField, sessionId: z.number().int().positive(), text: z.string().trim().min(1).max(1000), language: langEnum }),
    response: z.object({ ok: z.boolean(), reply: z.string(), error: z.string().nullable() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, args.sessionId));
      if (!s || s.guest !== guestFlag(ctx) || s.guestKey !== key) return { ok: false, reply: "", error: "Session not found" };
      const astro = (await effectiveAstrologers(ctx)).find((a) => a.id === s.astrologerId);
      const p = await getProfile(ctx, key);
      await db.insert(schema.messages).values({ sessionId: args.sessionId, role: "user", text: args.text });
      const history = await db.select().from(schema.messages)
        .where(eq(schema.messages.sessionId, args.sessionId))
        .orderBy(asc(schema.messages.id)).limit(30);
      const transcript = history.map((m) =>
        `${m.role === "user" ? "Seeker" : "Astrologer"}: ${m.text.replace(/\s*\n\s*/g, " / ")}`).join("\n");
      const lang = langName(args.language);
      const sharedBirth = parseSharedBirth(history.filter((m) => m.role === "user").map((m) => m.text));
      const natalChart = (p.anonymous === 1 ? null : profileChart(p)) ?? sharedBirth.chart;
      const missingLine = `Missing birth details: ${sharedBirth.missing.join(", ")}.`;
      const chartLine = natalChart
        ? `Seeker: ${p.anonymous === 1 ? (p.displayName || "Guest") : (p.name || "name not shared")}.` +
          `${p.anonymous === 1 ? " The seeker is ANONYMOUS: never ask for their real name, phone number or past chats." : ""}` +
          `${sharedBirth.chart && natalChart === sharedBirth.chart ? " Birth details were shared in this chat and cast from them (not saved)." : ""}` +
          ` Their precisely calculated sidereal chart (Lahiri ayanamsa, whole-sign houses) is:\n${chatFacts(natalChart)}\n` +
          `Ground every astrological statement in these computed facts — cite the relevant house lord's exact sign/degree/house/dignity, Moon nakshatra, dasha/antardasha dates and gochara for the topic asked. Never invent positions, degrees or dates that are not listed here.`
        : `Seeker: ${p.anonymous === 1 ? (p.displayName || "Guest") : (p.name || "name not shared")}.` +
          `${p.anonymous === 1 ? " The seeker is ANONYMOUS: never ask for their real name, phone number or past chats." : ""} ` +
          `No chart has been calculated yet. ${missingLine} Ask naturally for only the missing details before giving chart-based answers, and do NOT invent any rashi, lagna, dasha or planetary positions. General guidance without chart claims is fine.`;
      try {
        const r = await ctx.inference.complete(
          `You are ${astro?.name ?? "an astrologer"}, a ${astro?.expertise.join(" and ") ?? "Vedic"} astrologer (${astro?.exp ?? 10} years experience) chatting on AstroMitra. ${astro ? personaLine(astro) : ""} ${clockLine(args.language)} ${chartLine}
Conversation so far:
${transcript}
Reply as Guruji in a real consultation. LANGUAGE RULE: you speak ONLY Malayalam. If the seeker wrote Manglish (romanised Malayalam), reply in Manglish; otherwise reply in simple clear Malayalam script — even if they wrote English or Hindi, still answer in Malayalam. PERSONA: witty, dry, sarcastic Malayalam astrologer. MALAYALAM QUALITY (most important): write natural spoken Kerala Malayalam (സംസാരഭാഷ), the way a senior Palakkad guruji actually talks to a youngster — never bookish translated English, never word-by-word English sentence structure. Short punchy lines, rhetorical questions, proverbs, respectful teasing: 'കേൾക്കൂ…', 'അതല്ലേ ഞാൻ പറഞ്ഞത്', 'അല്ലേ?', 'കേട്ടോ', 'സാരമില്ല', 'പതുക്കെ'. Correct Malayalam grammar and idiom; no random English words except loanwords Malayalis really use (ജോലി, ഫോൺ, ഡോക്ടർ). Write for the ear as much as the eye: commas and ellipses where Guruji would pause, because replies are also spoken aloud slowly in a deep elder voice. Manglish replies must be equally natural spoken Manglish as Malayalis type it (kelkku, saramilla, alle, ketto), not formal transliteration. ${SLANG_LINE} PERSONA DETAIL: who teases the seeker playfully while explaining the chart precisely; sarcasm aims at the situation, common excuses and planet drama, never abusive, never mocking caste/gender/illness/grief/crisis — drop sarcasm and be kind for serious distress, health or self-harm. Every sarcastic line still carries an exact chart fact (house lord/degree/dasha date/transit) and ends with a practical step and one follow-up. Vary jokes, never repeat a line. Answer the actual question first: a factual question (lagna/rashi/nakshatra/dasha) gets a short exact answer; a timing question gets the dasha/antardasha window with its real dates, never an invented event date; a yes/no worry gets a balanced traditional reading, never a guarantee.
HOW TO SOUND HUMAN: react to what they actually said first (acknowledge the feeling/situation in your own words, use their name occasionally, not every message); vary sentence length; use natural contractions and occasional gentle fillers of your region/tradition; remember and refer back to earlier messages in this conversation; ask ONE follow-up question at a time and sometimes ask before predicting, like a real astrologer clarifying; explain the chart reasoning simply ("see, your 10th lord is..." style) citing only the computed facts given; give timing as periods, not false exact-day promises; offer at most one simple Kerala remedy (lamp, temple visit, charity, routine), and not in every message; split longer replies into 2-3 short paragraphs separated by a blank line, like chat messages; never sound like a report, a list, or a template, and never repeat the same opening twice.
Length: match the moment — 1-3 sentences for a simple/factual follow-up, up to ~170 words for a serious question, in 2-3 short paragraphs. Flow: acknowledge, analyse from the cited facts, timing, one practical step, one gentle follow-up. Be empathetic and confident, no fear-selling, no death/longevity prediction, no medical/legal/financial guarantees (doctor/lawyer/adviser first where relevant), remedies practical and optional, and do not repeat a disclaimer in every message. Do not bring up being an AI unprompted; if directly asked whether you are human/AI, honestly say you are AstroMitra's digital astrologer agent trained on traditional Jyotish, then continue helping.`,
          { schema: z.object({ text: z.string() }) },
        );
        await db.insert(schema.messages).values({ sessionId: args.sessionId, role: "astro", text: r.text });
        ctx.invalidateQueries();
        return { ok: true, reply: r.text, error: null };
      } catch {
        return { ok: false, reply: "", error: "reply_failed" };
      }
    },
  }),

  getMessages: defineAction({
    description: "Returns all messages of a chat session.",
    request: z.object({
      guestKey: guestKeyField, sessionId: z.number().int().positive() }),
    response: z.object({
      messages: z.array(z.object({ id: z.number(), role: z.string(), text: z.string(), createdAt: z.string() })),
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, args.sessionId));
      if (!s || s.guest !== guestFlag(ctx) || s.guestKey !== key) return { messages: [] };
      const rows = await db.select().from(schema.messages)
        .where(eq(schema.messages.sessionId, args.sessionId))
        .orderBy(asc(schema.messages.id)).limit(200);
      return { messages: rows.map((m) => ({ id: m.id, role: m.role, text: m.text, createdAt: m.createdAt.toISOString() })) };
    },
  }),

  endSession: defineAction({
    description: "Ends a chat/call session: trial minutes first, then included plan minutes, wallet top-up only for extra minutes; records rating.",
    request: z.object({
      guestKey: guestKeyField,
      sessionId: z.number().int().positive(),
      elapsedSeconds: z.number().int().min(0).max(7200),
      rating: z.number().int().min(1).max(5).nullable(),
    }),
    response: z.object({
      ok: z.boolean(), minutes: z.number(), cost: z.number(), wallet: z.number(),
      planMinutesUsed: z.number(), planMinutesRemaining: z.number(), planName: z.string().nullable(),
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, args.sessionId));
      const p = await getProfile(ctx, key);
      const own = s && s.guest === guestFlag(ctx) && s.guestKey === key ? s : null;
      if (!own || own.endedAt) return { ok: false, minutes: own?.minutes ?? 0, cost: own?.cost ?? 0, wallet: p.wallet, planMinutesUsed: own?.planMinutes ?? 0, planMinutesRemaining: subscriptionOut(await getSubscription(ctx, key))?.minutesRemaining ?? 0, planName: subscriptionOut(await getSubscription(ctx, key))?.planName ?? null };
      const astro = (await effectiveAstrologers(ctx)).find((a) => a.id === own.astrologerId);
      const settings = await getSettings(ctx);
      const serverSeconds = Math.max(0, Math.floor((Date.now() - own.startedAt.getTime()) / 1000));
      const seconds = Math.max(serverSeconds, Math.min(args.elapsedSeconds, serverSeconds + 120));
      const minutes = Math.max(1, Math.ceil(seconds / 60));
      // Coverage order: free trial minutes, then included plan minutes,
      // then optional wallet top-up for any extra minutes.
      const trialMinutes = own.isFree === 1 ? Math.min(minutes, settings.freeMinutes) : 0;
      const afterTrial = minutes - trialMinutes;
      const sub = await getSubscription(ctx, key);
      const subOut = subscriptionOut(sub);
      const planMinutesUsed = Math.min(afterTrial, subOut?.minutesRemaining ?? 0);
      const topupMinutes = afterTrial - planMinutesUsed;
      const cost = Math.min(p.wallet, topupMinutes * (astro?.price ?? 0));
      const wallet = p.wallet - cost;
      const coverage = topupMinutes > 0
        ? (planMinutesUsed > 0 || trialMinutes > 0 ? "mixed" : "topup")
        : planMinutesUsed > 0 ? "plan" : "trial";
      await db.update(schema.sessions).set({
        endedAt: new Date(), minutes, cost, rating: args.rating,
        planMinutes: planMinutesUsed, coverage,
      }).where(eq(schema.sessions.id, own.id));
      if (sub && planMinutesUsed > 0) {
        await db.update(schema.subscriptions)
          .set({ minutesUsed: sub.minutesUsed + planMinutesUsed })
          .where(eq(schema.subscriptions.id, sub.id));
      }
      if (cost > 0) {
        await db.batch([
          db.update(schema.profile).set({ wallet }).where(eq(schema.profile.id, p.id)),
          db.insert(schema.transactions).values({
            kind: own.kind, amount: -cost, guest: guestFlag(ctx), guestKey: key,
            note: `${own.kind === "chat" ? "Chat" : "Call"} top-up with ${astro?.name ?? "astrologer"} · ${topupMinutes} extra min`,
          }),
        ]);
      }
      ctx.invalidateQueries();
      return {
        ok: true, minutes, cost, wallet, planMinutesUsed,
        planMinutesRemaining: Math.max(0, (subOut?.minutesRemaining ?? 0) - planMinutesUsed),
        planName: subOut?.planName ?? null,
      };
    },
  }),

  getHoroscope: defineAction({
    description: "Transit-based (gochara) horoscope: actual current sidereal planetary positions counted from the Moon sign (natal chart when birth details are saved), with Sade Sati phase and current dasha; interpretation is tied to the computed placements.",
    request: z.object({
      guestKey: guestKeyField,
      signIndex: z.number().int().min(0).max(11),
      period: z.enum(["daily", "weekly", "monthly", "yearly"]), language: langEnum,
    }),
    response: z.object({
      basis: z.string(), moonSign: z.string(), lagnaSign: z.string().nullable(),
      dasha: z.string().nullable(), sadeSati: z.string().nullable(),
      asOf: z.string(), ayanamsa: z.number(),
      moonToday: z.object({ sign: z.string(), nakshatra: z.string(), pada: z.number() }),
      transits: z.array(z.object({
        graha: z.string(), sanskrit: z.string(), sign: z.string(),
        degreeInSign: z.number(), nakshatra: z.string(),
        houseFromMoon: z.number(), houseFromLagna: z.number().nullable(), retrograde: z.boolean(),
      })),
      facts: z.array(z.string()),
      summary: z.string(), love: z.string(), career: z.string(), health: z.string(),
      finance: z.string(), remedy: z.string(),
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const p = await getProfile(ctx, key);
      const natal = profileChart(p);
      const moonSignIndex = natal ? natal.moon.signIndex : args.signIndex;
      const lagnaSignIndex = natal ? natal.lagna.signIndex : null;
      const now = new Date();
      const transit = transitsAt(now, moonSignIndex, lagnaSignIndex);
      const dashaLine = natal?.dasha.currentMaha
        ? `${natal.dasha.currentMaha.lord} Mahadasha${natal.dasha.currentAntar ? ` · ${natal.dasha.currentAntar.lord} Antardasha` : ""} (${natal.dasha.currentAntar?.start ?? natal.dasha.currentMaha.start} to ${natal.dasha.currentAntar?.end ?? natal.dasha.currentMaha.end})`
        : null;
      const db = ctx.db<typeof schema>();
      const today = now.toISOString().slice(0, 10);
      const cacheKey = `gochara|${moonSignIndex}|${args.period}|${args.language}|${natal ? "natal" : "sign"}|${args.period === "daily" || args.period === "weekly" ? today : today.slice(0, 7)}`;
      const textSchema = z.object({
        summary: z.string(), love: z.string(), career: z.string(), health: z.string(),
        finance: z.string(), remedy: z.string(),
      });
      let text: z.infer<typeof textSchema> | null = null;
      const cached = await db.select().from(schema.horoscopes).where(eq(schema.horoscopes.cacheKey, cacheKey));
      if (cached[0]) {
        const parsed = textSchema.safeParse(JSON.parse(cached[0].payload));
        if (parsed.success) text = parsed.data;
      }
      if (!text) {
        const lang = langName(args.language);
        const factBlock = [
          `Moon sign (rashi): ${transit.moonSign}${natal ? `, birth nakshatra ${natal.moon.nakshatra} pada ${natal.moon.pada}, Lagna ${natal.lagna.sign}` : " (sign-based reading; no birth chart saved)"}.`,
          dashaLine ? `Current Vimshottari dasha: ${dashaLine}.` : "",
          `Transits on ${today} (sidereal, Lahiri):`,
          ...transit.facts,
          `Moon today: ${transit.moonToday.sign}, ${transit.moonToday.nakshatra} pada ${transit.moonToday.pada}.`,
        ].filter(Boolean).join("\n");
        try {
          text = await ctx.inference.complete(
            `Write a ${args.period} Vedic horoscope entirely in ${lang} language (native script), based ONLY on these computed facts — do not invent any planetary positions, dates, lucky numbers or colours:\n${factBlock}\nsummary: 3 sentences naming the most important transits above. love: 2 sentences tied to Shukra (Venus) and the 7th house from Moon as listed. career: 2 sentences tied to Shani (Saturn), Guru (Jupiter) and the 10th house from Moon as listed. health: 2 sentences tied to Chandra (Moon) today and Mangal (Mars) as listed, no medical claims. finance: 2 sentences tied to Guru and the 2nd/11th houses from Moon as listed, no financial guarantees. remedy: one simple traditional upay that fits the Saturn/Jupiter situation listed (for example Sade Sati remedy only if Sade Sati is listed).`,
            { schema: textSchema },
          );
          await db.insert(schema.horoscopes).values({ cacheKey, payload: JSON.stringify(text) })
            .onConflictDoUpdate({ target: schema.horoscopes.cacheKey, set: { payload: JSON.stringify(text) } });
        } catch {
          // Deterministic fallback built directly from the computed facts.
          const byGraha = (name: string) => transit.facts.find((f) => f.includes(`(${name})`)) ?? "";
          text = args.language === "ml" ? horoscopeMl({
            moonSignIndex, transits: transit.grahas, sadeSati: transit.sadeSati,
          }) : {
            summary: transit.facts.slice(0, 3).join(" "),
            love: byGraha("Venus"),
            career: `${byGraha("Saturn")} ${byGraha("Jupiter")}`,
            health: byGraha("Moon"),
            finance: byGraha("Jupiter"),
            remedy: transit.sadeSati
              ? "Traditional Sade Sati upay: recite Hanuman Chalisa on Tuesdays/Saturdays and serve elders; avoid hasty loans."
              : "Traditional upay: offer water to the rising Sun and keep a regular sleep routine.",
          };
        }
      }
      return {
        basis: natal ? "natal" : "sign",
        moonSign: transit.moonSign,
        lagnaSign: natal ? natal.lagna.sign : null,
        dasha: dashaLine,
        sadeSati: transit.sadeSati,
        asOf: transit.asOf,
        ayanamsa: transit.ayanamsa,
        moonToday: transit.moonToday,
        transits: transit.grahas,
        facts: transit.facts,
        ...text,
      };
    },
  }),

  getPanchang: defineAction({
    description: "Precise Panchang for a date and place: sunrise/sunset, tithi, nakshatra, yoga, karana and vara with end times, Rahu Kaal, Yamaganda, Gulika and Abhijit muhurta (Lahiri sidereal).",
    request: z.object({
      date: z.string().min(10).max(10), place: z.string().trim().min(1).max(120),
      ...birthPlaceFields,
    }),
    response: z.object({
      date: z.string(), place: z.string(), timeZone: z.string(),
      vara: z.string(), varaLord: z.string(),
      sunrise: z.string().nullable(), sunset: z.string().nullable(),
      tithi: z.object({ name: z.string(), detail: z.string(), endsAt: z.string(), endsAtLocal: z.string() }),
      nakshatra: z.object({ name: z.string(), detail: z.string(), endsAt: z.string(), endsAtLocal: z.string(), pada: z.number() }),
      yoga: z.object({ name: z.string(), detail: z.string(), endsAt: z.string(), endsAtLocal: z.string() }),
      karana: z.object({ name: z.string(), detail: z.string(), endsAt: z.string(), endsAtLocal: z.string() }),
      moonSign: z.string(), sunSign: z.string(),
      rahuKaal: z.string().nullable(), yamaganda: z.string().nullable(),
      gulika: z.string().nullable(), abhijit: z.string().nullable(),
      ayanamsa: z.number(),
      kerala: z.object({
        kollavarsham: z.object({ year: z.number(), monthMl: z.string(), monthEn: z.string(), day: z.number(), labelMl: z.string(), labelEn: z.string() }),
        varaMl: z.string(), varaEn: z.string(), tithiMl: z.string(),
        nakshatraMl: z.string(), nakshatraEn: z.string(),
        moonSignMl: z.string(), sunSignMl: z.string(),
        njattuvelaMl: z.string(), njattuvelaEn: z.string(),
        njattuvelaNoteMl: z.string(), njattuvelaNoteEn: z.string(),
        vishu: z.string(), chingam1: z.string(),
        festivalMl: z.string().nullable(), festivalEn: z.string().nullable(),
      }),
    }),
    async handler(_ctx, args) {
      return {
        ...panchangFor(args.date, args.lat, args.lon, args.timezone, args.place),
        kerala: keralaPanchangam(args.date, args.timezone),
      };
    },
  }),

  getAstroMethod: defineAction({
    description: "Calculation-method transparency data: current Lahiri ayanamsa (mean and true), ephemeris and conventions used for every chart, panchang and matching score.",
    request: z.object({}),
    response: z.object({
      ayanamsaMeanToday: z.number(), ayanamsaTrueToday: z.number(),
      ayanamsaMean2026: z.number(), today: z.string(),
    }),
    async handler() {
      const now = new Date();
      return {
        ayanamsaMeanToday: ayanamsaMean(now),
        ayanamsaTrueToday: ayanamsaTrue(now),
        ayanamsaMean2026: ayanamsaMean(new Date(Date.UTC(2026, 0, 1))),
        today: now.toISOString().slice(0, 10),
      };
    },
  }),

  generateKundli: defineAction({
    description: "Calculates and saves a precise Janam Kundli: sidereal graha longitudes to the arcsecond, Lagna, D1 and Navamsa D9 charts, Vimshottari dasha dates and a reading grounded in the computed chart (Lahiri ayanamsa).",
    request: z.object({
      guestKey: guestKeyField,
      name: z.string().trim().min(1).max(80), dob: z.string().min(10).max(10),
      tob: z.string().min(5).max(8), pob: z.string().trim().min(1).max(120),
      ...birthPlaceFields, language: langEnum,
    }),
    response: z.object({
      id: z.number(), rashi: z.string(), nakshatra: z.string(), pada: z.number(), lagna: z.string(),
      lagnaDegree: z.number(), lagnaNavamsa: z.string(), reading: z.string(),
      utcIso: z.string(), utcOffset: z.string(), julianDay: z.number(), ayanamsa: z.number(),
      houses: z.array(z.object({ house: z.number(), sign: z.string(), planets: z.array(z.string()) })),
      housesD9: z.array(z.object({ house: z.number(), sign: z.string(), planets: z.array(z.string()) })),
      grahas: z.array(z.object({
        graha: z.string(), sanskrit: z.string(), symbol: z.string(), longitude: z.number(),
        sign: z.string(), signEnglish: z.string(), degreeInSign: z.number(),
        nakshatra: z.string(), pada: z.number(), house: z.number(), speed: z.number(),
        retrograde: z.boolean(), dignity: z.string(), combust: z.boolean(), navamsaSign: z.string(),
      })),
      dasha: z.object({
        birthNakshatra: z.string(), birthLord: z.string(), balanceYearsAtBirth: z.number(),
        mahadashas: z.array(z.object({ lord: z.string(), start: z.string(), end: z.string(), years: z.number() })),
        currentMaha: z.object({ lord: z.string(), start: z.string(), end: z.string(), years: z.number() }).nullable(),
        currentAntar: z.object({ lord: z.string(), start: z.string(), end: z.string(), years: z.number() }).nullable(),
        antardashasOfCurrent: z.array(z.object({ lord: z.string(), start: z.string(), end: z.string(), years: z.number() })),
      }),
      mangal: z.object({
        fromLagna: z.boolean(), marsHouseFromLagna: z.number(),
        fromMoon: z.boolean(), marsHouseFromMoon: z.number(), cancelled: z.string().nullable(),
      }),
      rashiMl: z.string(), nakshatraMl: z.string(), lagnaMl: z.string(),
      kollavarshamBirth: z.string(),
      thalakkuri: z.object({
        lagnaMl: z.string(), lagnaEn: z.string(), rashiMl: z.string(), rashiEn: z.string(),
        nakshatraMl: z.string(), nakshatraEn: z.string(), pada: z.number(),
        dashaBalanceMl: z.string(), dashaBalanceEn: z.string(),
        currentDashaMl: z.string(), currentDashaEn: z.string(),
        chovvaMl: z.string(), chovvaEn: z.string(),
        linesMl: z.array(z.string()), linesEn: z.array(z.string()),
      }),
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const birthUtc = localToUtc(args.dob, args.tob, args.timezone);
      const chart = computeChart(birthUtc, args.lat, args.lon);
      const lang = langName(args.language);
      let reading = "";
      try {
        const r = await ctx.inference.complete(
          `Write a proper, detailed Janam Kundli reading entirely in ${lang} language (native script), for ${args.name}, in the consultation style of India's leading traditional astrologers: respectful opening, then numbered sections — 1 Lagna foundation, 2 Moon/rashi/nakshatra, 3 graha strength (exalted/own/debilitated/combust as listed), 4 career and dharma (10th/9th houses), 5 wealth (2nd/11th), 6 marriage and home (7th/4th, Navamsa, Mangal dosha), 7 health routine (no medical claims), 8 current Vimshottari dasha timing with exact dates, 9 simple satvik remedies (no fear-selling, no gemstone prescription), and a summary. Aim for 700-1000 words. If the language is Malayalam, write natural spoken Kerala Malayalam (സംസാരഭാഷ) like a senior guruji explaining face to face — 'കേൾക്കൂ…', rhetorical questions, proverbs, short lines with pauses — never bookish translated English. Use ONLY these precisely calculated chart facts — do not invent any other positions, yogas or dates:\n${chartFacts(chart)}\nExplain WHY each conclusion follows from the placement, distinguish tradition from certainty, and end by noting birth-time accuracy matters. Warm, specific and realistic.`,
          { schema: z.object({ text: z.string() }) },
        );
        reading = r.text;
      } catch {
        reading = args.language === "ml" ? detailedReadingMl(args.name, chart) : detailedKundliReading(args.name, chart);
      }
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.kundlis).values({
        name: args.name, dob: args.dob, tob: args.tob, pob: args.pob,
        rashi: chart.moon.sign, nakshatra: chart.moon.nakshatra, lagna: chart.lagna.sign, reading,
        lat: args.lat, lon: args.lon, tz: args.timezone, guest: guestFlag(ctx), guestKey: key,
      }).returning();
      ctx.invalidateQueries();
      return {
        id: row?.id ?? 0,
        rashi: chart.moon.sign, nakshatra: chart.moon.nakshatra, pada: chart.moon.pada,
        lagna: chart.lagna.sign, lagnaDegree: chart.lagna.degreeInSign,
        lagnaNavamsa: chart.lagnaNavamsaSign, reading,
        utcIso: chart.utcIso,
        utcOffset: utcOffsetLabel(args.dob, args.tob, args.timezone),
        julianDay: chart.julianDay, ayanamsa: chart.ayanamsa,
        houses: chart.housesD1, housesD9: chart.housesD9,
        grahas: chart.grahas.map((g) => ({
          graha: g.graha, sanskrit: g.sanskrit, symbol: g.symbol, longitude: g.longitude,
          sign: g.sign, signEnglish: g.signEnglish, degreeInSign: g.degreeInSign,
          nakshatra: g.nakshatra, pada: g.pada, house: g.house, speed: g.speed,
          retrograde: g.retrograde, dignity: g.dignity, combust: g.combust, navamsaSign: g.navamsaSign,
        })),
        dasha: chart.dasha,
        mangal: mangalDosha(chart),
        rashiMl: rashiMl(chart.moon.signIndex),
        nakshatraMl: nakshatraMl(chart.moon.nakshatraIndex),
        lagnaMl: rashiMl(chart.lagna.signIndex),
        kollavarshamBirth: kollavarshamFor(args.dob, args.timezone).labelMl,
        thalakkuri: thalakkuri(chart),
      };
    },
  }),

  matchKundli: defineAction({
    description: "Real Ashtakoota Guna Milan (36 points) from both calculated Moons, with koota-by-koota basis, Nadi/Bhakoot/Gana dosha flags and cancellations, Mangal dosha for both, and a verdict grounded in the computed scores.",
    request: z.object({
      boyName: z.string().trim().min(1).max(80), boyDob: z.string().min(10).max(10),
      boyTob: z.string().min(5).max(8), boyPob: z.string().trim().min(1).max(120),
      boyLat: z.number().min(-90).max(90), boyLon: z.number().min(-180).max(180),
      boyTimezone: z.string().trim().min(1).max(60),
      girlName: z.string().trim().min(1).max(80), girlDob: z.string().min(10).max(10),
      girlTob: z.string().min(5).max(8), girlPob: z.string().trim().min(1).max(120),
      girlLat: z.number().min(-90).max(90), girlLon: z.number().min(-180).max(180),
      girlTimezone: z.string().trim().min(1).max(60),
      language: langEnum,
    }),
    response: z.object({
      total: z.number(), max: z.number(),
      kootas: z.array(z.object({ name: z.string(), got: z.number(), max: z.number(), basis: z.string() })),
      boyRashi: z.string(), girlRashi: z.string(),
      boyNakshatra: z.string(), girlNakshatra: z.string(),
      boyLagna: z.string(), girlLagna: z.string(),
      doshas: z.array(z.string()), cancellations: z.array(z.string()),
      mangalDosha: z.string(), verdict: z.string(),
      porutham: z.object({
        items: z.array(z.object({
          key: z.string(), nameMl: z.string(), nameEn: z.string(), status: z.string(),
          basisMl: z.string(), basisEn: z.string(), essential: z.boolean().optional(),
        })),
        score: z.number(), goodCount: z.number(), mediumCount: z.number(), badCount: z.number(),
        rajjuOk: z.boolean(), vedhaOk: z.boolean(), verdictMl: z.string(), verdictEn: z.string(),
      }),
      papa: z.object({
        boyTotal: z.number(), girlTotal: z.number(), balanced: z.boolean(),
        verdictMl: z.string(), verdictEn: z.string(),
        boyDetail: z.array(z.object({ graha: z.string(), grahaMl: z.string(), house: z.number(), points: z.number() })),
        girlDetail: z.array(z.object({ graha: z.string(), grahaMl: z.string(), house: z.number(), points: z.number() })),
        boyChovvaMl: z.string(), boyChovvaEn: z.string(),
        girlChovvaMl: z.string(), girlChovvaEn: z.string(),
      }),
    }),
    async handler(ctx, args) {
      const boyChart = computeChart(localToUtc(args.boyDob, args.boyTob, args.boyTimezone), args.boyLat, args.boyLon);
      const girlChart = computeChart(localToUtc(args.girlDob, args.girlTob, args.girlTimezone), args.girlLat, args.girlLon);
      const match = ashtakoota(boyChart.moon.longitude, girlChart.moon.longitude);
      const porutham = dasaPorutham(boyChart, girlChart);
      const papa = papaSamyam(boyChart, girlChart);
      const boyMangal = mangalDosha(boyChart);
      const girlMangal = mangalDosha(girlChart);
      const mangalLine = (who: string, m: typeof boyMangal) =>
        `${who}: Mars in house ${m.marsHouseFromLagna} from Lagna, house ${m.marsHouseFromMoon} from Moon — ` +
        (m.fromLagna ? "Mangal dosha present" : "no Mangal dosha from Lagna") +
        (m.cancelled ? `; ${m.cancelled}` : "");
      const mangalSummary = `${mangalLine(args.boyName, boyMangal)}. ${mangalLine(args.girlName, girlMangal)}.` +
        (boyMangal.fromLagna && girlMangal.fromLagna && !boyMangal.cancelled && !girlMangal.cancelled
          ? " Both Manglik: traditionally the two doshas cancel each other."
          : "");
      const lang = langName(args.language);
      let verdict = "";
      try {
        const r = await ctx.inference.complete(
          `Write a Kundli matching verdict entirely in ${lang} language (native script), 4-5 sentences, using ONLY these computed facts — do not invent scores or positions:\n` +
          `${args.boyName}: Moon ${boyChart.moon.sign}, ${boyChart.moon.nakshatra} pada ${boyChart.moon.pada}, Lagna ${boyChart.lagna.sign}. ` +
          `${args.girlName}: Moon ${girlChart.moon.sign}, ${girlChart.moon.nakshatra} pada ${girlChart.moon.pada}, Lagna ${girlChart.lagna.sign}.\n` +
          `Ashtakoota total ${match.total} of 36. Kootas: ${match.kootas.map((k) => `${k.name} ${k.got}/${k.max}`).join(", ")}.\n` +
          `Kerala Dasa Porutham ${porutham.score} of 10 (Rajju ${porutham.rajjuOk ? "ok" : "dosham"}, Vedha ${porutham.vedhaOk ? "ok" : "present"}). Papa samyam: boy ${papa.boy.total}, girl ${papa.girl.total}, balanced=${papa.balanced}.\n` +
          `Doshas: ${match.doshas.length ? match.doshas.join("; ") : "none"}. Cancellations: ${match.cancellations.length ? match.cancellations.join("; ") : "none"}.\n${mangalSummary}\n` +
          `Explain what the score means (18 is the usual minimum, 25+ good), strengths, one area to nurture, and note that guna milan is a first screen and full charts decide.`,
          { schema: z.object({ text: z.string() }) },
        );
        verdict = r.text;
      } catch {
        verdict = args.language === "ml"
          ? `${porutham.verdictMl} ${papa.verdictMl} അഷ്ടകൂടം ${match.total}/36.`
          : `Ashtakoota score ${match.total} of 36 (${match.total >= 25 ? "good" : match.total >= 18 ? "acceptable" : "below the usual minimum of 18"}). ` +
          (match.doshas.length ? `Doshas: ${match.doshas.join("; ")}. ` : "No Nadi/Bhakoot/Gana dosha. ") +
          (match.cancellations.length ? `Cancellations: ${match.cancellations.join("; ")}.` : "");
      }
      return {
        total: match.total, max: match.max, kootas: match.kootas,
        boyRashi: boyChart.moon.sign, girlRashi: girlChart.moon.sign,
        boyNakshatra: `${boyChart.moon.nakshatra} pada ${boyChart.moon.pada}`,
        girlNakshatra: `${girlChart.moon.nakshatra} pada ${girlChart.moon.pada}`,
        boyLagna: boyChart.lagna.sign, girlLagna: girlChart.lagna.sign,
        doshas: match.doshas, cancellations: match.cancellations,
        mangalDosha: mangalSummary, verdict,
        porutham,
        papa: {
          boyTotal: papa.boy.total, girlTotal: papa.girl.total, balanced: papa.balanced,
          verdictMl: papa.verdictMl, verdictEn: papa.verdictEn,
          boyDetail: papa.boy.detail, girlDetail: papa.girl.detail,
          boyChovvaMl: papa.boyChovva.labelMl, boyChovvaEn: papa.boyChovva.labelEn,
          girlChovvaMl: papa.girlChovva.labelMl, girlChovvaEn: papa.girlChovva.labelEn,
        },
      };
    },
  }),

  tarotReading: defineAction({
    description: "Interprets three picked tarot cards for a question in the chosen language.",
    request: z.object({
      question: z.string().trim().min(1).max(300),
      cards: z.array(z.string().min(1).max(40)).length(3),
      language: langEnum,
    }),
    response: z.object({ reading: z.string() }),
    async handler(ctx, args) {
      const r = await ctx.inference.complete(
        `You are Guruji from Palakkad, Kerala, reading tarot on AstroMitra. The seeker asked: "${args.question}". They drew three cards: Past = ${args.cards[0]}, Present = ${args.cards[1]}, Future = ${args.cards[2]}. You speak ONLY Malayalam: if the question is Manglish (romanised Malayalam), reply in Manglish slang; otherwise Malayalam script — even if the question is English. ${SLANG_LINE} About 6-8 sentences in short spoken bursts: interpret each card in position, connect them into one story, tease gently, end with clear guidance and one follow-up question. Drop teasing if the question shows distress. Do not bring up being an AI unprompted; if directly asked, honestly say you are AstroMitra's digital astrologer agent.`,
        { schema: z.object({ text: z.string() }) },
      );
      return { reading: r.text };
    },
  }),

  placeOrder: defineAction({
    description: "Places a remedies-store order paid from the top-up wallet, with the member plan discount applied.",
    request: z.object({
      guestKey: guestKeyField,
      items: z.array(z.object({ productId: z.string().min(1).max(10), qty: z.number().int().min(1).max(10) })).min(1).max(20),
    }),
    response: z.object({
      ok: z.boolean(), orderId: z.number().nullable(), total: z.number(), wallet: z.number(),
      error: z.string().nullable(), subtotal: z.number(), discount: z.number(), discountPct: z.number(),
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const p = await getProfile(ctx, key);
      let subtotal = 0;
      const lines: string[] = [];
      for (const item of args.items) {
        const prod = PRODUCTS.find((x) => x.id === item.productId);
        if (!prod) return { ok: false, orderId: null, total: 0, wallet: p.wallet, error: "Unknown product", subtotal: 0, discount: 0, discountPct: 0 };
        subtotal += prod.price * item.qty;
        lines.push(`${prod.name} × ${item.qty}`);
      }
      const discountPct = subscriptionOut(await getSubscription(ctx, key))?.storeDiscountPct ?? 0;
      const discount = Math.round((subtotal * discountPct) / 100);
      const total = subtotal - discount;
      if (p.wallet < total) return { ok: false, orderId: null, total, wallet: p.wallet, error: "insufficient", subtotal, discount, discountPct };
      const db = ctx.db<typeof schema>();
      const [order] = await db.insert(schema.orders).values({ items: lines.join(", "), total, guest: guestFlag(ctx), guestKey: key }).returning();
      await db.batch([
        db.update(schema.profile).set({ wallet: p.wallet - total }).where(eq(schema.profile.id, p.id)),
        db.insert(schema.transactions).values({ kind: "order", amount: -total, guest: guestFlag(ctx), guestKey: key, note: `Store order: ${lines.join(", ")}` }),
      ]);
      ctx.invalidateQueries();
      return { ok: true, orderId: order?.id ?? null, total, wallet: p.wallet - total, error: null, subtotal, discount, discountPct };
    },
  }),
  setPrivacy: defineAction({
    description: "Saves anonymous mode and the display name astrologers see instead of personal details.",
    request: z.object({
      guestKey: guestKeyField, anonymous: z.boolean(), displayName: z.string().trim().max(40) }),
    response: z.object({ ok: z.boolean(), anonymous: z.boolean(), displayName: z.string() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const p = await getProfile(ctx, key);
      await db.update(schema.profile)
        .set({ anonymous: args.anonymous ? 1 : 0, displayName: args.displayName })
        .where(eq(schema.profile.id, p.id));
      ctx.invalidateQueries();
      return { ok: true, anonymous: args.anonymous, displayName: args.displayName };
    },
  }),

  exportMyData: defineAction({
    description: "Exports everything AstroMitra stores about the signed-in account (profile, chats, kundlis, wallet, payment orders) as a downloadable JSON document.",
    request: z.object({
      guestKey: guestKeyField, token: z.string().max(200).optional() }),
    response: z.object({ filename: z.string(), content: z.string() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      // Guests never act on an account token: their export is the demo
      // partition only, never the owner's or an account's data.
      const account = isOwnerViewer(ctx) ? await accountForToken(ctx, args.token) : null;
      const p = await getProfile(ctx, key);
      const paymentRows = account
        ? await db.select().from(schema.paymentOrders)
            .where(eq(schema.paymentOrders.accountId, account.id)).orderBy(asc(schema.paymentOrders.id))
        : await db.select().from(schema.paymentOrders)
            .where(scoped(schema.paymentOrders.guest, schema.paymentOrders.guestKey, ctx, key)).orderBy(asc(schema.paymentOrders.id));
      const paymentOrders = paymentRows.map((o) => ({
        invoiceNo: o.invoiceNo, plan: planById(o.planId)?.name ?? o.planId, cycle: o.cycle,
        amountInr: o.amountPaise / 100, gstInr: o.gstPaise / 100, status: o.status,
        method: o.method, provider: o.provider, createdAt: o.createdAt.toISOString(),
        paidAt: o.paidAt ? o.paidAt.toISOString() : null,
      }));
      // A signed-in account that is not linked to the single-owner profile
      // exports only its own account + payment data, never someone else's.
      if (account && p.accountId !== account.id) {
        const own = {
          exportedAt: new Date().toISOString(), app: "AstroMitra",
          account: accountOut(account), paymentOrders,
        };
        await audit(ctx, "user", "data_export", "Account exported its own data (self-service, Privacy screen).");
        return { filename: "astromitra-my-data.json", content: JSON.stringify(own, null, 2) };
      }
      const sub = await getSubscription(ctx, key);
      const allSubs = await db.select().from(schema.subscriptions)
        .where(scoped(schema.subscriptions.guest, schema.subscriptions.guestKey, ctx, key)).orderBy(asc(schema.subscriptions.id));
      const [favs, sess, txns, kunds, ords] = await Promise.all([
        db.select().from(schema.favorites).where(scoped(schema.favorites.guest, schema.favorites.guestKey, ctx, key)),
        db.select().from(schema.sessions).where(scoped(schema.sessions.guest, schema.sessions.guestKey, ctx, key)).orderBy(asc(schema.sessions.id)),
        db.select().from(schema.transactions).where(scoped(schema.transactions.guest, schema.transactions.guestKey, ctx, key)).orderBy(asc(schema.transactions.id)),
        db.select().from(schema.kundlis).where(scoped(schema.kundlis.guest, schema.kundlis.guestKey, ctx, key)).orderBy(asc(schema.kundlis.id)),
        db.select().from(schema.orders).where(scoped(schema.orders.guest, schema.orders.guestKey, ctx, key)).orderBy(asc(schema.orders.id)),
      ]);
      const sessIds = sess.map((x) => x.id);
      const msgs = sessIds.length
        ? await db.select().from(schema.messages)
            .where(inArray(schema.messages.sessionId, sessIds)).orderBy(asc(schema.messages.id))
        : [];
      const doc = {
        exportedAt: new Date().toISOString(),
        app: "AstroMitra",
        note: "Everything AstroMitra stores about you. AstroMitra never scans installed apps and never shares your phone number with astrologers.",
        account: account ? accountOut(account) : null,
        paymentOrders,
        profile: {
          name: p.name, dateOfBirth: p.dob, birthTime: p.tob, birthPlace: p.pob,
          birthLatitude: p.lat, birthLongitude: p.lon, birthTimezone: p.tz,
          language: p.language, walletBalanceInr: p.wallet,
          anonymousMode: p.anonymous === 1, displayName: p.displayName,
        },
        subscription: subscriptionOut(sub),
        subscriptionHistory: allSubs.map((x) => ({
          plan: planById(x.planId)?.name ?? x.planId, cycle: x.cycle, status: x.status,
          pricePaidInr: x.pricePaid, minutesUsedThisMonth: x.minutesUsed,
          startedAt: x.startedAt.toISOString(), renewsAt: x.renewsAt.toISOString(),
        })),
        favoriteAstrologerIds: favs.map((f) => f.astrologerId),
        sessions: sess.map((s) => ({
          id: s.id, astrologerId: s.astrologerId, kind: s.kind, isFree: s.isFree === 1,
          startedAt: s.startedAt.toISOString(),
          endedAt: s.endedAt ? s.endedAt.toISOString() : null,
          minutes: s.minutes, costInr: s.cost, planMinutesUsed: s.planMinutes, coverage: s.coverage, rating: s.rating,
          recordingDeleted: s.recordingDeleted === 1,
        })),
        chatMessages: msgs.map((m) => ({
          sessionId: m.sessionId, from: m.role, text: m.text, at: m.createdAt.toISOString(),
        })),
        walletTransactions: txns.map((t) => ({
          kind: t.kind, amountInr: t.amount, note: t.note, at: t.createdAt.toISOString(),
        })),
        savedKundlis: kunds.map((k) => ({
          name: k.name, dateOfBirth: k.dob, birthTime: k.tob, birthPlace: k.pob,
          birthLatitude: k.lat, birthLongitude: k.lon, birthTimezone: k.tz,
          rashi: k.rashi, nakshatra: k.nakshatra, lagna: k.lagna, reading: k.reading,
        })),
        orders: ords.map((o) => ({ items: o.items, totalInr: o.total, at: o.createdAt.toISOString() })),
      };
      await audit(ctx, "user", "data_export", "User exported their data (self-service, Privacy screen).");
      return { filename: "astromitra-my-data.json", content: JSON.stringify(doc, null, 2) };
    },
  }),

  deleteMyData: defineAction({
    description: "Permanently deletes the user's profile, subscription, chats, recordings, kundlis, orders and wallet history.",
    request: z.object({
      guestKey: guestKeyField, confirm: z.literal(true), token: z.string().max(200).optional() }),
    response: z.object({ ok: z.boolean(), error: z.string().nullable() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const account = isOwnerViewer(ctx) ? await accountForToken(ctx, args.token) : null;
      const existingProfile = await getProfile(ctx, key);
      if (account && existingProfile.accountId !== account.id) {
        return { ok: false, error: "account_not_linked" };
      }
      // Only this viewer's partition is wiped: a guest deleting demo data
      // can never delete the owner's rows, and vice versa.
      const ownSessions = await db.select({ id: schema.sessions.id }).from(schema.sessions)
        .where(scoped(schema.sessions.guest, schema.sessions.guestKey, ctx, key));
      const ownIds = ownSessions.map((x) => x.id);
      if (ownIds.length) {
        await db.delete(schema.messages).where(inArray(schema.messages.sessionId, ownIds));
      }
      await db.batch([
        db.delete(schema.subscriptions).where(scoped(schema.subscriptions.guest, schema.subscriptions.guestKey, ctx, key)),
        db.delete(schema.sessions).where(scoped(schema.sessions.guest, schema.sessions.guestKey, ctx, key)),
        db.delete(schema.transactions).where(scoped(schema.transactions.guest, schema.transactions.guestKey, ctx, key)),
        db.delete(schema.kundlis).where(scoped(schema.kundlis.guest, schema.kundlis.guestKey, ctx, key)),
        db.delete(schema.orders).where(scoped(schema.orders.guest, schema.orders.guestKey, ctx, key)),
        db.delete(schema.favorites).where(scoped(schema.favorites.guest, schema.favorites.guestKey, ctx, key)),
        db.update(schema.profile).set({
          name: "", dob: "", tob: "", pob: "", wallet: 0, freeUsed: 0,
          anonymous: 0, displayName: "", lat: null, lon: null, tz: "Asia/Kolkata", accountId: null,
        }).where(eq(schema.profile.id, existingProfile.id)),
      ]);
      await audit(ctx, "user", "data_delete", "User deleted all data (self-service). Audit entry kept without personal details.");
      ctx.invalidateQueries();
      return { ok: true, error: null };
    },
  }),

  getRecording: defineAction({
    description: "Returns a downloadable record of a call session, unless the user deleted that recording.",
    request: z.object({
      guestKey: guestKeyField, sessionId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean(), filename: z.string(), content: z.string(), error: z.string().nullable() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, args.sessionId));
      if (!s || s.guest !== guestFlag(ctx) || s.guestKey !== key || s.kind !== "call") return { ok: false, filename: "", content: "", error: "not_found" };
      if (s.recordingDeleted === 1) return { ok: false, filename: "", content: "", error: "deleted" };
      const astro = (await effectiveAstrologers(ctx)).find((a) => a.id === s.astrologerId);
      const lines = [
        "AstroMitra call recording record",
        `Astrologer: ${astro?.name ?? s.astrologerId}`,
        `Started: ${s.startedAt.toISOString()}`,
        `Ended: ${s.endedAt ? s.endedAt.toISOString() : "in progress"}`,
        `Duration billed: ${s.minutes} minute(s)`,
        `Plan minutes used: ${s.planMinutes}`,
        `Wallet top-up charged: Rs ${s.cost} (GST included)`,
        "",
        "Calls are recorded for quality and dispute resolution only.",
        "You can delete this recording any time from Privacy in AstroMitra.",
      ];
      await audit(ctx, "user", "recording_download", `User downloaded recording record for call session ${s.id}.`);
      return { ok: true, filename: `astromitra-call-${s.id}.txt`, content: lines.join("\n"), error: null };
    },
  }),

  deleteRecording: defineAction({
    description: "Deletes the recording of one call session at the user's request.",
    request: z.object({
      guestKey: guestKeyField, sessionId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      await db.update(schema.sessions).set({ recordingDeleted: 1 })
        .where(and(eq(schema.sessions.id, args.sessionId), scoped(schema.sessions.guest, schema.sessions.guestKey, ctx, key)));
      await audit(ctx, "user", "recording_delete", `User deleted recording for call session ${args.sessionId}.`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  requestOtp: defineAction({
    description: "Starts phone-OTP login for an Indian mobile number. Sandbox delivery: no SMS provider is configured, so the code is returned as a clearly-labelled demo code instead of a fake SMS send.",
    request: z.object({ phone: z.string().trim().min(10).max(15), consent: z.boolean() }),
    response: z.object({
      ok: z.boolean(), error: z.string().nullable(), isNewAccount: z.boolean(),
      sandbox: z.boolean(), demoCode: z.string().nullable(),
      expiresInSec: z.number(), resendAfterSec: z.number(),
    }),
    async handler(ctx, args) {
      // Friend-review guests get no OTP at all: a sandbox code shown
      // in-app must never sign anyone in as an existing account.
      if (!isOwnerViewer(ctx)) {
        return { ok: false, error: "demo_login_disabled", isNewAccount: false, sandbox: true, demoCode: null, expiresInSec: 0, resendAfterSec: 0 };
      }
      const phone = normalizePhone(args.phone);
      if (!phone) {
        return { ok: false, error: "invalid_phone", isNewAccount: false, sandbox: true, demoCode: null, expiresInSec: 0, resendAfterSec: 0 };
      }
      const res = await issueOtp(ctx, phone, args.consent);
      return { ...res, sandbox: true };
    },
  }),

  verifyOtp: defineAction({
    description: "Verifies the OTP, creates the account on first login (privacy consent required), and returns a server session token. New accounts always get the user role.",
    request: z.object({
      phone: z.string().trim().min(10).max(15),
      code: z.string().trim().min(6).max(6),
      name: z.string().trim().max(80),
      consent: z.boolean(),
    }),
    response: z.object({
      ok: z.boolean(), error: z.string().nullable(), isNewAccount: z.boolean(),
      token: z.string().nullable(), account: accountOutSchema,
    }),
    async handler(ctx, args) {
      if (!isOwnerViewer(ctx)) {
        return { ok: false, error: "demo_login_disabled", isNewAccount: false, token: null, account: null };
      }
      const phone = normalizePhone(args.phone);
      if (!phone) return { ok: false, error: "invalid_phone", isNewAccount: false, token: null, account: null };
      const res = await verifyOtp(ctx, phone, args.code, args.name, args.consent);
      ctx.invalidateQueries();
      return {
        ok: res.ok, error: res.error, isNewAccount: res.isNewAccount,
        token: res.token, account: res.account ? accountOut(res.account) : null,
      };
    },
  }),

  getSession: defineAction({
    description: "Returns the signed-in account for a session token, or null when signed out or expired.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ account: accountOutSchema }),
    async handler(ctx, args) {
      if (!isOwnerViewer(ctx)) return { account: null };
      const account = await accountForToken(ctx, args.token);
      return { account: account ? accountOut(account) : null };
    },
  }),

  logout: defineAction({
    description: "Revokes the session token server-side and signs the account out.",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      if (!isOwnerViewer(ctx)) return { ok: true };
      await revokeToken(ctx, args.token);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteAccount: defineAction({
    description: "Permanently deletes the signed-in account, its sessions and payment orders; for the account linked to the profile it also wipes profile, chats, kundlis, orders and wallet history.",
    request: z.object({ token: z.string().max(200), confirm: z.literal(true) }),
    response: z.object({ ok: z.boolean(), error: z.string().nullable() }),
    async handler(ctx, args) {
      const account = isOwnerViewer(ctx) ? await accountForToken(ctx, args.token) : null;
      if (!account) return { ok: false, error: "not_signed_in" };
      const db = ctx.db<typeof schema>();
      const p = await getProfile(ctx, "");
      const linked = p.accountId === account.id;
      await writeAudit(ctx, "auth", "account_delete",
        `Account deleted for ${maskPhone(account.phone)}${linked ? " including linked profile data" : ""}.`);
      if (linked) {
        const ownSessions = await db.select({ id: schema.sessions.id }).from(schema.sessions)
          .where(eq(schema.sessions.guest, 0));
        const ownIds = ownSessions.map((x) => x.id);
        if (ownIds.length) {
          await db.delete(schema.messages).where(inArray(schema.messages.sessionId, ownIds));
        }
        await db.batch([
          db.delete(schema.subscriptions).where(eq(schema.subscriptions.guest, 0)),
          db.delete(schema.sessions).where(eq(schema.sessions.guest, 0)),
          db.delete(schema.transactions).where(eq(schema.transactions.guest, 0)),
          db.delete(schema.kundlis).where(eq(schema.kundlis.guest, 0)),
          db.delete(schema.orders).where(eq(schema.orders.guest, 0)),
          db.delete(schema.favorites).where(eq(schema.favorites.guest, 0)),
          db.update(schema.profile).set({
            name: "", dob: "", tob: "", pob: "", wallet: 0, freeUsed: 0,
            anonymous: 0, displayName: "", lat: null, lon: null, tz: "Asia/Kolkata", accountId: null,
          }).where(eq(schema.profile.id, p.id)),
        ]);
      }
      await db.batch([
        db.delete(schema.paymentOrders).where(eq(schema.paymentOrders.accountId, account.id)),
        db.delete(schema.authSessions).where(eq(schema.authSessions.accountId, account.id)),
        db.delete(schema.otpChallenges).where(eq(schema.otpChallenges.phone, account.phone)),
        db.delete(schema.accounts).where(eq(schema.accounts.id, account.id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true, error: null };
    },
  }),

  createPaymentOrder: defineAction({
    description: "Creates a GST-inclusive subscription payment order (UPI/card/netbanking). Sandbox provider until Razorpay credentials are configured — no real money moves.",
    request: z.object({
      guestKey: guestKeyField,
      planId: z.enum(["jyoti", "nakshatra", "rajayoga"]),
      cycle: z.enum(["monthly", "yearly"]),
      method: z.enum(["upi", "card", "netbanking"]),
      methodDetail: z.string().trim().max(60),
      token: z.string().max(200).optional(),
    }),
    response: z.object({
      ok: z.boolean(), error: z.string().nullable(), sandbox: z.boolean(),
      order: paymentOrderOut.nullable(),
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const plan = planById(args.planId);
      if (!plan) return { ok: false, error: "plan_not_found", sandbox: true, order: null };
      const guest = !isOwnerViewer(ctx);
      const account = guest ? null : await accountForToken(ctx, args.token);
      if (!guest && !account) return { ok: false, error: "login_required", sandbox: true, order: null };
      const price = args.cycle === "monthly" ? plan.monthly : plan.yearly;
      const amountPaise = price * 100;
      const basePaise = Math.round(amountPaise / 1.18);
      // Never store full card numbers or raw UPI ids: last-4 / masked only.
      const detail = args.method === "card"
        ? `Card •••• ${args.methodDetail.replace(/\D/g, "").slice(-4)}`
        : args.method === "upi" && args.methodDetail.includes("@")
          ? `${args.methodDetail.slice(0, 2)}•••@${args.methodDetail.split("@")[1] ?? ""}`
          : args.methodDetail.slice(0, 40);
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.paymentOrders).values({
        accountId: account?.id ?? null, planId: plan.id, cycle: args.cycle,
        amountPaise, basePaise, gstPaise: amountPaise - basePaise,
        status: "created", method: args.method, methodDetail: detail, provider: "sandbox",
        guest: guestFlag(ctx), guestKey: key,
      }).returning();
      if (!row) return { ok: false, error: "order_create_failed", sandbox: true, order: null };
      const [updated] = await db.update(schema.paymentOrders)
        .set({ providerOrderId: `sbx_order_${row.id}` })
        .where(eq(schema.paymentOrders.id, row.id)).returning();
      await writeAudit(ctx, "payment", "order_created",
        `${plan.name} ${args.cycle} order ${row.id} ₹${price} via ${args.method} (sandbox, GST incl.).`);
      ctx.invalidateQueries();
      return { ok: true, error: null, sandbox: true, order: paymentOrderToOut(updated ?? row) };
    },
  }),

  confirmSandboxPayment: defineAction({
    description: "Completes a sandbox payment order as paid, failed or pending; a paid order activates the plan and issues a GST invoice number. Clearly sandbox — no real payment is claimed.",
    request: z.object({
      guestKey: guestKeyField,
      orderId: z.number().int().positive(),
      outcome: z.enum(["success", "failure", "pending"]),
      token: z.string().max(200).optional(),
    }),
    response: z.object({
      ok: z.boolean(), error: z.string().nullable(), sandbox: z.boolean(),
      order: paymentOrderOut.nullable(), subscription: subscriptionSchema,
    }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const [order] = await db.select().from(schema.paymentOrders)
        .where(eq(schema.paymentOrders.id, args.orderId));
      if (!order) return { ok: false, error: "order_not_found", sandbox: true, order: null, subscription: null };
      if (!isOwnerViewer(ctx)) {
        // Guests may only complete their own demo-partition orders.
        if (order.guest !== 1 || order.guestKey !== key) {
          return { ok: false, error: "order_not_yours", sandbox: true, order: null, subscription: null };
        }
      } else {
        const account = await accountForToken(ctx, args.token);
        if (order.guest === 1) {
          return { ok: false, error: "order_not_yours", sandbox: true, order: null, subscription: null };
        }
        if (order.accountId !== null && account?.id !== order.accountId) {
          return { ok: false, error: "order_not_yours", sandbox: true, order: null, subscription: null };
        }
      }
      if (order.status === "paid" || order.status === "refunded" || order.status === "failed") {
        return { ok: false, error: `order_${order.status}`, sandbox: true, order: paymentOrderToOut(order), subscription: subscriptionOut(await getSubscription(ctx, key)) };
      }
      if (args.outcome === "pending") {
        const [row] = await db.update(schema.paymentOrders)
          .set({ status: "pending" }).where(eq(schema.paymentOrders.id, order.id)).returning();
        await writeAudit(ctx, "payment", "order_pending", `Order ${order.id} pending (sandbox).`);
        ctx.invalidateQueries();
        return { ok: true, error: null, sandbox: true, order: row ? paymentOrderToOut(row) : null, subscription: subscriptionOut(await getSubscription(ctx, key)) };
      }
      if (args.outcome === "failure") {
        const [row] = await db.update(schema.paymentOrders)
          .set({ status: "failed", failureReason: "Sandbox simulated failure — no money was taken." })
          .where(eq(schema.paymentOrders.id, order.id)).returning();
        await writeAudit(ctx, "payment", "order_failed", `Order ${order.id} failed (sandbox simulated).`);
        ctx.invalidateQueries();
        return { ok: true, error: null, sandbox: true, order: row ? paymentOrderToOut(row) : null, subscription: subscriptionOut(await getSubscription(ctx, key)) };
      }
      const invoiceNo = `AM-${new Date().getFullYear()}-${String(order.id).padStart(5, "0")}`;
      const activation = await activateSubscription(
        ctx, order.planId, order.cycle, order.accountId, order.id, "sandbox checkout — no real payment", key,
      );
      const [row] = await db.update(schema.paymentOrders).set({
        status: "paid", paidAt: new Date(), invoiceNo,
        providerPaymentId: `sbx_pay_${order.id}`,
        subscriptionId: activation.row?.id ?? null,
      }).where(eq(schema.paymentOrders.id, order.id)).returning();
      await writeAudit(ctx, "payment", "order_paid",
        `Order ${order.id} paid ₹${(order.amountPaise / 100).toLocaleString("en-IN")} via ${order.method}, invoice ${invoiceNo} (sandbox).`);
      ctx.invalidateQueries();
      return {
        ok: true, error: activation.ok ? null : activation.error, sandbox: true,
        order: row ? paymentOrderToOut(row) : null,
        subscription: subscriptionOut(activation.row),
      };
    },
  }),

  getPaymentOrders: defineAction({
    description: "Lists payment orders with GST invoice details for the signed-in account (all orders for the Space owner in demo preview).",
    request: z.object({
      guestKey: guestKeyField, token: z.string().max(200).optional() }),
    response: z.object({ orders: z.array(paymentOrderOut) }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      if (!isOwnerViewer(ctx)) {
        const guestRows = await db.select().from(schema.paymentOrders)
          .where(and(eq(schema.paymentOrders.guest, 1), eq(schema.paymentOrders.guestKey, key)))
          .orderBy(desc(schema.paymentOrders.id)).limit(50);
        return { orders: guestRows.map(paymentOrderToOut) };
      }
      const account = await accountForToken(ctx, args.token);
      const rows = account
        ? await db.select().from(schema.paymentOrders)
            .where(eq(schema.paymentOrders.accountId, account.id))
            .orderBy(desc(schema.paymentOrders.id)).limit(50)
        : await db.select().from(schema.paymentOrders)
            .where(eq(schema.paymentOrders.guest, 0))
            .orderBy(desc(schema.paymentOrders.id)).limit(50);
      return { orders: rows.map(paymentOrderToOut) };
    },
  }),

  paymentWebhook: defineAction({
    description: "Webhook-ready endpoint shape for Razorpay events. Until a webhook secret is configured it verifies nothing, mutates nothing, and says so.",
    request: z.object({
      provider: z.string().trim().min(1).max(30),
      event: z.string().trim().min(1).max(60),
      providerOrderId: z.string().trim().max(80),
      signature: z.string().trim().max(200),
    }),
    response: z.object({ ok: z.boolean(), error: z.string().nullable() }),
    async handler(ctx, args) {
      await writeAudit(ctx, "payment", "webhook_rejected",
        `${args.provider} webhook "${args.event}" for ${args.providerOrderId || "unknown order"} rejected: webhook secret not configured.`);
      return { ok: false, error: "webhook_not_configured" };
    },
  }),

  deleteKundli: defineAction({
    description: "Permanently deletes one saved kundli by id, leaving the profile and other saved kundlis untouched.",
    request: z.object({
      guestKey: guestKeyField, id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean(), deleted: z.boolean() }),
    async handler(ctx, args) {
      const key = partitionKey(ctx, args.guestKey);
      const db = ctx.db<typeof schema>();
      const existing = await db.select({ id: schema.kundlis.id }).from(schema.kundlis)
        .where(and(eq(schema.kundlis.id, args.id), scoped(schema.kundlis.guest, schema.kundlis.guestKey, ctx, key)));
      if (!existing[0]) return { ok: true, deleted: false };
      await db.delete(schema.kundlis)
        .where(and(eq(schema.kundlis.id, args.id), scoped(schema.kundlis.guest, schema.kundlis.guestKey, ctx, key)));
      await audit(ctx, "user", "kundli_delete", "User deleted one saved kundli (self-service). Audit entry kept without personal details.");
      ctx.invalidateQueries();
      return { ok: true, deleted: true };
    },
  }),
  submitReviewFeedback: defineAction({
    description: "Saves friend-review feedback from the demo preview (rating, what they liked, what confused them, would they pay and which plan tier) for the owner's feedback inbox.",
    request: z.object({
      name: z.string().trim().max(80),
      rating: z.number().int().min(1).max(5),
      liked: z.string().trim().max(1000),
      confused: z.string().trim().max(1000),
      wouldPay: z.enum(["yes", "maybe", "no"]),
      planTier: z.enum(["jyoti", "nakshatra", "rajayoga"]).nullable(),
      language: langEnum,
    }),
    response: z.object({ ok: z.boolean(), id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.reviewFeedback).values({
        name: args.name, rating: args.rating, liked: args.liked,
        confused: args.confused, wouldPay: args.wouldPay,
        planTier: args.wouldPay === "no" ? null : args.planTier,
        language: args.language,
      }).returning();
      await audit(ctx, "review", "feedback_submitted",
        `Friend-review feedback received: ${args.rating}/5, would pay: ${args.wouldPay}${args.planTier ? ` (${args.planTier})` : ""}.`);
      ctx.invalidateQueries();
      return { ok: true, id: row?.id ?? 0 };
    },
  }),
  appRelease: defineAction({
    description: "Reports the latest AstroMitra app version and what's new, so Android, PWA, browser and guest clients can show the update popup on open without reinstalling.",
    request: z.object({ guestKey: guestKeyField, language: langEnum }),
    response: z.object({ version: z.string(), whatsNew: z.string() }),
    async handler(_ctx, args) {
      return { version: APP_RELEASE.version, whatsNew: APP_RELEASE.whatsNew[args.language] };
    },
  }),
  ...panelActions,
} satisfies ActionsModule;
