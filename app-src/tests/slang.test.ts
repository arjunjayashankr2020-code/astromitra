/* Guruji Malayalam slang + exact voice delivery tests.
 * Run: cd app-src && bun test tests/slang.test.ts */
import { describe, expect, test } from "bun:test";
import { localInference } from "../src/local/sdk";
import {
  SLANG_LEXICON, TEASING_TERMS_MANGLISH, TEASING_TERMS_ML, countSlang,
} from "../src/local/slang";
import {
  classifyBurst, cleanForSpeech, deliveryPlan, manglishToMalayalam, shapeForSpeech,
} from "../src/voice";

/* A fixed computed-chart prompt in the exact shape server/actions.ts
 * sends (chatFacts). Degrees/dates below must survive into replies. */
const CHART = `Persona: name=Guruji; city=Palakkad, Kerala; expertise=Kerala Jyotisham; topics=career,marriage; languages=ml; experience=30 years; about=senior guruji.
UI language: ml (Malayalam). Local hour: 10.
The seeker's name is Test. Their precisely calculated sidereal chart (Lahiri) is:
Lagna Mesha 12°30′00″ (Ashwini pada 2), Navamsa Lagna Simha.
Moon sign (rashi) Karka, birth nakshatra Pushya pada 3.
Grahas (sidereal, Lahiri ayanamsa 24°13′13″): Surya (Sun) Simha 15°10′00″, Purva Phalguni pada 1, house 5 from Lagna, own sign, Navamsa Simha; Chandra (Moon) Karka 8°20′00″, Pushya pada 3, house 4 from Lagna, own sign, Navamsa Karka; Mangal (Mars) Makara 20°05′00″, Shravana pada 4, house 10 from Lagna, exalted, Navamsa Makara; Budh (Mercury) Kanya 3°40′00″, Uttara Phalguni pada 2, house 6 from Lagna, own sign, Navamsa Kanya; Guru (Jupiter) Dhanu 18°15′00″, Purva Ashadha pada 2, house 9 from Lagna, own sign, Navamsa Dhanu; Shukra (Venus) Tula 11°11′00″, Swati pada 2, house 7 from Lagna, own sign, Navamsa Tula; Shani (Saturn) Tula 25°00′00″, Vishakha pada 2, house 7 from Lagna, exalted, Navamsa Tula; Rahu (Rahu) Vrishabha 9°09′00″, Krittika pada 4, house 2 from Lagna, Navamsa Vrishabha; Ketu (Ketu) Vrishchika 9°09′00″, Anuradha pada 2, house 8 from Lagna, Navamsa Vrishchika.
Vimshottari: Jupiter Mahadasha 2020-01-15 to 2036-01-15, Saturn Antardasha 2025-06-01 to 2027-12-20.
House lords: 1st lord Mangal (Mars) in house 10 (Makara 20°05′00″, exalted); 2nd lord Shukra (Venus) in house 7 (Tula 11°11′00″, own sign); 3rd lord Budh (Mercury) in house 6 (Kanya 3°40′00″, own sign); 4th lord Chandra (Moon) in house 4 (Karka 8°20′00″, own sign); 5th lord Surya (Sun) in house 5 (Simha 15°10′00″, own sign); 6th lord Budh (Mercury) in house 6 (Kanya 3°40′00″, own sign); 7th lord Shukra (Venus) in house 7 (Tula 11°11′00″, own sign); 8th lord Mangal (Mars) in house 10 (Makara 20°05′00″, exalted); 9th lord Guru (Jupiter) in house 9 (Dhanu 18°15′00″, own sign); 10th lord Shani (Saturn) in house 7 (Tula 25°00′00″, exalted); 11th lord Shani (Saturn) in house 7 (Tula 25°00′00″, exalted); 12th lord Guru (Jupiter) in house 9 (Dhanu 18°15′00″, own sign).
Occupants: house 4: Chandra; house 5: Surya; house 7: Shukra, Shani; house 10: Mangal.
Next Antardasha: Mercury 2027-12-20 to 2030-03-28.
Transits today (gochara, Lahiri): Shani (Saturn) transits Meena 12.3° (Revati), 9th house from Moon, 12th house from Lagna; Guru (Jupiter) transits Mithuna 20.1° (Punarvasu), 12th house from Moon, 3rd house from Lagna.
Sade Sati: none at present (Shani in 9th house from Moon sign).
Mangal dosha: Mangal in house 10 from Lagna, house 7 from Moon, not flagged from Lagna.`;

const ask = async (msg: string, prior = "") =>
  (await localInference(`${CHART}\n${prior}Seeker: ${msg}`)).text;

describe("slang lexicon", () => {
  test("covers the required Kerala slang, documented with tone + Manglish twin", () => {
    const ml = SLANG_LEXICON.map((e) => e.ml);
    for (const term of ["മോനേ", "ചെക്കാ", "പയ്യാ", "ചുമ്മാ", "വെറുതെ", "തള്ളല്ലേ", "സീൻ",
      "പണി കിട്ടും", "അടിപൊളി", "കിടു", "പൊളി", "ഒന്ന് പോയേ", "അതൊക്കെ ശരിയാകും",
      "കേട്ടോ", "അല്ലേടാ", "എന്താടാ", "ശരിയാക്കാം", "നോക്കാം", "പിന്നെ", "അപ്പൊ", "ഇപ്പൊ",
      "ഒക്കെ", "ബെസ്റ്റ്", "സൂപ്പർ", "തകർപ്പൻ", "വൻ", "ചെറിയ പണിയല്ല", "കാശ്", "പണി",
      "കെട്ട്", "പെണ്ണ്", "ചെറുക്കൻ", "വീട്ടുകാർ", "നാട്ടുകാർ", "മനസ്സിലായോ", "അത്രേയുള്ളൂ",
      "സാരമില്ല", "വിട്ടേക്ക്", "ടെൻഷൻ അടിക്കേണ്ട", "ഫ്രീ ആകൂ", "റിലാക്സ്"]) {
      expect(ml).toContain(term);
    }
    for (const e of SLANG_LEXICON) {
      expect(e.manglish.length).toBeGreaterThan(1);
      expect(e.gloss.length).toBeGreaterThan(3);
      expect(e.use.length).toBeGreaterThan(3);
    }
    expect(SLANG_LEXICON.some((e) => e.category === "palakkad")).toBe(true);
    // Careful-tone familiarity is flagged, never free-for-all.
    expect(SLANG_LEXICON.find((e) => e.ml === "എന്താടാ")!.tone).toBe("careful");
    expect(SLANG_LEXICON.find((e) => e.ml === "അല്ലേടാ")!.tone).toBe("careful");
  });
});

describe("Guruji replies carry slang (6 topics) with exact facts", () => {
  const topics: Array<[string, string]> = [
    ["career", "എനിക്ക് ജോലി കിട്ടുമോ ഗുരുജി?"],
    ["marriage", "എന്റെ കല്യാണം എപ്പോൾ നടക്കും?"],
    ["money", "പണം കൈയിൽ നിൽക്കുന്നില്ല, എന്ത് ചെയ്യും?"],
    ["love", "പ്രണയത്തിന്റെ കാര്യം എങ്ങനെ പോകും?"],
    ["property", "വീട് വാങ്ങാൻ പറ്റുമോ ഈ വർഷം?"],
    ["foreign", "വിദേശത്ത് ജോലിക്ക് പോകാൻ പറ്റുമോ?"],
  ];
  for (const [name, q] of topics) {
    test(`${name}: slang density + exact lord/degree/dasha date`, async () => {
      const reply = await ask(q);
      console.log(`\n[${name}] slang=${countSlang(reply, "ml")}\n${reply}`);
      expect(countSlang(reply, "ml")).toBeGreaterThanOrEqual(5);
      expect(reply).toMatch(/°/);                       // exact degree cited
      expect(reply).toContain("2027");                  // dasha date cited
      expect(reply.replace(/Test/g, "")).not.toMatch(/[A-Za-z]{4,}/); // Malayalam only (seeker name aside)
    });
  }

  test("greeting opens with slang", async () => {
    const reply = (await localInference(
      `${CHART}\nYou are Guruji, greeting a seeker who just started a chat on AstroMitra.`)).text;
    console.log(`\n[greeting] slang=${countSlang(reply, "ml")}\n${reply}`);
    expect(countSlang(reply, "ml")).toBeGreaterThanOrEqual(4);
  });

  test("tarot carries slang, Malayalam only", async () => {
    const reply = (await localInference(
      `You are an intuitive tarot reader. The seeker asked: "ജോലി കിട്ടുമോ". They drew three cards: Past = The Tower, Present = The Star, Future = The Sun.`)).text;
    console.log(`\n[tarot] slang=${countSlang(reply, "ml")}\n${reply}`);
    expect(countSlang(reply, "ml")).toBeGreaterThanOrEqual(4);
  });

  test("closing + thanks carry slang", async () => {
    expect(countSlang(await ask("bye"), "ml")).toBeGreaterThanOrEqual(2);
    expect(countSlang(await ask("നന്ദി ഗുരുജി"), "ml")).toBeGreaterThanOrEqual(2);
  });

  test("no repeat loops: consecutive replies vary slang lines", async () => {
    const first = await ask("എനിക്ക് ജോലി കിട്ടുമോ?");
    const second = await ask("ജോലിയിൽ പ്രമോഷൻ കിട്ടുമോ?",
      `Seeker: എനിക്ക് ജോലി കിട്ടുമോ?\nAstrologer: ${first.replace(/\n/g, " ")}\n`);
    // Slang beats rotate: ack, sarcastic line and follow-up all differ
    // (chart-fact paragraphs legitimately repeat the same exact facts).
    expect(second.split("\n\n")[0]).not.toBe(first.split("\n\n")[0]);
    expect(second.split("\n\n").at(-1)).not.toBe(first.split("\n\n").at(-1));
  });
});

describe("register rules", () => {
  test("English question -> Malayalam slang reply", async () => {
    const reply = await ask("When will I get a job promotion?");
    expect(countSlang(reply, "ml")).toBeGreaterThanOrEqual(5);
    expect(reply).not.toMatch(/\b(when|will|your|job)\b/i);
  });

  test("Manglish slang in -> Manglish slang out", async () => {
    const reply = await ask("guruji ente joli scene enthaanu mone, promotion kittumo");
    console.log(`\n[manglish] slang=${countSlang(reply, "manglish")}\n${reply}`);
    expect(countSlang(reply, "manglish")).toBeGreaterThanOrEqual(5);
    expect(reply).not.toMatch(/[\u0D00-\u0D7F]/);
    expect(reply).toMatch(/°/);
  });

  test("distress: kindness only, no teasing slang, no sarcasm", async () => {
    const reply = await ask("ഗുരുജി എനിക്ക് വലിയ വിഷമമാണ്, അമ്മ മരിച്ചു, കരച്ചിൽ വരുന്നു");
    console.log(`\n[distress]\n${reply}`);
    for (const term of TEASING_TERMS_ML) expect(reply).not.toContain(term);
    expect(reply).toContain("സാരമില്ല");
  });

  test("health: no teasing slang", async () => {
    const reply = await ask("എന്റെ ആരോഗ്യം മോശമാണ്, ഉറക്കം ഇല്ല");
    for (const term of TEASING_TERMS_ML) expect(reply).not.toContain(term);
  });

  test("Manglish distress: no teasing slang", async () => {
    const reply = await ask("guruji enikku valare vishamam aanu, amma marichu, karachil varunnu");
    for (const term of TEASING_TERMS_MANGLISH) {
      expect(new RegExp(`(?<![a-z])${term}(?![a-z])`).test(reply.toLowerCase())).toBe(false);
    }
  });
});

describe("exact voice delivery", () => {
  test("burst classification: teasing slower/lower, question rising, reassure soft", () => {
    const plan = deliveryPlan("തള്ളല്ലേ മോനേ, ചുമ്മാ ഇരുന്നാൽ പണി കിട്ടും. മനസ്സിലായോ? സാരമില്ല, ടെൻഷൻ അടിക്കേണ്ട. അടിപൊളി ഇരിപ്പാണ് അത്.");
    const by = (k: string) => plan.find((b) => b.kind === k)!;
    expect(by("teasing").rate).toBeLessThan(by("statement")?.rate ?? 0.85);
    expect(by("teasing").pitch).toBeLessThan(0.8);
    expect(by("teasing").pauseAfterMs).toBeGreaterThanOrEqual(540);
    expect(by("question").pitch).toBeGreaterThan(0.8);
    expect(by("reassure").rate).toBeLessThan(0.85);
    expect(by("praise").pitch).toBeGreaterThan(0.8);
    expect(classifyBurst("അല്ലേ?")).toBe("question");
  });

  test("short bursts + clause beats: queue pauses, ellipsis preserved", () => {
    const plan = deliveryPlan("കേൾക്കൂ മോനേ… ശനി തുലാം രാശിയിൽ 25°00′ ഇരിക്കുന്നു, പത്താം ഭാവാധിപനായി. അതല്ലേ ഞാൻ പറഞ്ഞത്?");
    expect(plan.length).toBeGreaterThanOrEqual(3);
    expect(plan.every((b) => b.pauseAfterMs >= 300)).toBe(true);
    // Degree spoken in Malayalam words, not digits.
    expect(plan.map((b) => b.text).join(" ")).toContain("ഡിഗ്രി");
    expect(plan.map((b) => b.text).join(" ")).not.toMatch(/\d/);
  });

  test("slang tail stress shaping + spoken dates/numbers retained", () => {
    expect(shapeForSpeech("അതൊക്കെ ശരിയാകും കേട്ടോ")).toContain("… കേട്ടോ");
    const spoken = cleanForSpeech("അന്തർദശ 20 ഡിസംബർ 2027 വരെ, ₹1,299 മാസം");
    expect(spoken).toContain("ഡിസംബർ");
    expect(spoken).toContain("രൂപ");
    expect(spoken).not.toMatch(/\d/);
  });

  test("Manglish slang transliterates to Malayalam for TTS", () => {
    const ml = manglishToMalayalam("mone chumma thallalle scene adipoli kidu pani kittum ketto");
    for (const w of ["മോനേ", "ചുമ്മാ", "തള്ളല്ലേ", "സീൻ", "അടിപൊളി", "കിടു", "പണി", "കിട്ടും", "കേട്ടോ"]) {
      expect(ml).toContain(w);
    }
    const plan = deliveryPlan("Thallalle mone, chumma irunnaal pani kittum, ketto?");
    expect(plan[0]!.text).toContain("തള്ളല്ലേ");
  });
});
