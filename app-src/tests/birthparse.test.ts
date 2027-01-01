/* Kerala/Gulf places + Malayalam birth-detail parser tests.
 * Run: cd app-src && bun test tests/birthparse.test.ts */
import { describe, expect, test } from "bun:test";
import { PLACES, KERALA_DISTRICTS, findPlace, nearestMatches } from "../src/local/places";
import { parseBirthDetails } from "../src/local/birthparse";

describe("places data", () => {
  test("150+ places covering all 14 Kerala districts", () => {
    expect(PLACES.length).toBeGreaterThanOrEqual(150);
    for (const d of KERALA_DISTRICTS) {
      const inDistrict = PLACES.filter((p) => p.district === d);
      expect(inDistrict.length).toBeGreaterThanOrEqual(10);
    }
  });

  test("every Kerala place: ML+EN names, sane coords, Asia/Kolkata", () => {
    for (const p of PLACES.filter((x) => x.state === "Kerala")) {
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.nameMl).toMatch(/[\u0D00-\u0D7F]/);
      expect(p.lat).toBeGreaterThan(8); expect(p.lat).toBeLessThan(13);
      expect(p.lon).toBeGreaterThan(74); expect(p.lon).toBeLessThan(78);
      expect(p.tz).toBe("Asia/Kolkata");
      expect(p.timezone).toBe(p.tz);
    }
  });

  test("Gulf cities carry their own IANA timezone, never Kolkata", () => {
    const expected: Record<string, string> = {
      Dubai: "Asia/Dubai", "Abu Dhabi": "Asia/Dubai", Sharjah: "Asia/Dubai",
      Doha: "Asia/Qatar", Riyadh: "Asia/Riyadh", Jeddah: "Asia/Riyadh",
      Dammam: "Asia/Riyadh", "Kuwait City": "Asia/Kuwait",
      Muscat: "Asia/Muscat", Manama: "Asia/Bahrain",
    };
    for (const [name, tz] of Object.entries(expected)) {
      const p = PLACES.find((x) => x.name === name);
      expect(p, name).toBeDefined();
      expect(p!.tz).toBe(tz);
      expect(p!.nameMl).toMatch(/[\u0D00-\u0D7F]/);
    }
    expect(findPlace("ബഹ്റൈൻ")?.name).toBe("Manama");
    expect(findPlace("ദുബായിൽ ജനിച്ചു")?.name).toBe("Dubai");
  });

  test("findPlace: English, Malayalam, inflected, variants, fuzzy", () => {
    expect(findPlace("Alathur")?.name).toBe("Alathur");
    expect(findPlace("ആലത്തൂർ")?.name).toBe("Alathur");
    expect(findPlace("ആലത്തൂരിൽ ജനിച്ചു")?.name).toBe("Alathur");
    expect(findPlace("പാലക്കാട്ടിൽ")?.name).toBe("Palakkad");
    expect(findPlace("born in Palghat")?.name).toBe("Palakkad");
    expect(findPlace("Calicut")?.name).toBe("Kozhikode");
    expect(findPlace("Trivandrum")?.name).toBe("Thiruvananthapuram");
    expect(findPlace("Palakad")?.name).toBe("Palakkad"); // one typo
    expect(findPlace("North Paravur")?.district).toBe("Ernakulam"); // longest wins
    expect(findPlace("hello, how are you")).toBeNull();
  });

  test("nearestMatches: fuzzy suggestions in both scripts", () => {
    expect(nearestMatches("Palakkd")[0]?.place.name).toBe("Palakkad");
    expect(nearestMatches("alathoor")[0]?.place.name).toBe("Alathur");
    expect(nearestMatches("ആലത്തൂ")[0]?.place.name).toBe("Alathur");
    expect(nearestMatches("thrissur")[0]?.score).toBe(1);
    expect(nearestMatches("")).toEqual([]);
  });
});

describe("parseBirthDetails — required examples", () => {
  test("15 ജൂൺ 1995 രാവിലെ 8:30 പാലക്കാട്", () => {
    const r = parseBirthDetails("15 ജൂൺ 1995 രാവിലെ 8:30 പാലക്കാട്");
    expect(r.dob).toBe("1995-06-15");
    expect(r.tob).toBe("08:30");
    expect(r.pob).toBe("Palakkad");
    expect(r.place?.nameMl).toBe("പാലക്കാട്");
    expect(r.tz).toBe("Asia/Kolkata");
    expect(r.complete).toBe(true);
    expect(r.chartReady).toBe(true);
    expect(r.needsClarification).toBe(false);
    expect(r.confirmText).toContain("15 ജൂൺ 1995");
    expect(r.confirmText).toContain("രാവിലെ 8:30");
    expect(r.confirmText).toContain("പാലക്കാട്");
  });

  test("15/06/1995 രാത്രി 8:30 Palakkad -> 20:30", () => {
    const r = parseBirthDetails("15/06/1995 രാത്രി 8:30 Palakkad");
    expect(r.dob).toBe("1995-06-15");
    expect(r.tob).toBe("20:30");
    expect(r.pob).toBe("Palakkad");
    expect(r.complete).toBe(true);
  });

  test("Alathur found, with district + coords", () => {
    const r = parseBirthDetails("Alathur");
    expect(r.place?.name).toBe("Alathur");
    expect(r.place?.district).toBe("Palakkad");
    expect(r.lat).toBeCloseTo(10.65, 1);
    expect(r.lon).toBeCloseTo(76.55, 1);
    expect(r.missing).toEqual(["dob", "tob"]);
  });
});

describe("AM/PM is never assumed", () => {
  test("bare 8:30 needs clarification, tob stays null", () => {
    const r = parseBirthDetails("15 ജൂൺ 1995 8:30 പാലക്കാട്");
    expect(r.tob).toBeNull();
    expect(r.needsClarification).toBe(true);
    expect(r.ambiguousTime?.candidates).toEqual(["08:30", "20:30"]);
    expect(r.clarification?.questionMl).toContain("രാവിലെ ആണോ, രാത്രി ആണോ");
    expect(r.chartReady).toBe(false);
    expect(r.confirmText).toContain("രാവിലെ ആണോ, രാത്രി ആണോ");
  });

  test("clarification reply resolves through the merge", () => {
    const r1 = parseBirthDetails("15 ജൂൺ 1995 8:30 പാലക്കാട്");
    const r2 = parseBirthDetails("രാത്രി", r1);
    expect(r2.tob).toBe("20:30");
    expect(r2.needsClarification).toBe(false);
    expect(r2.complete).toBe(true);
    expect(parseBirthDetails("രാവിലെ", r1).tob).toBe("08:30");
    expect(parseBirthDetails("pm", r1).tob).toBe("20:30");
  });

  test("24-hour times are clear without a marker", () => {
    expect(parseBirthDetails("13:30").tob).toBe("13:30");
    expect(parseBirthDetails("0:30").tob).toBe("00:30");
    expect(parseBirthDetails("13:30").needsClarification).toBe(false);
  });

  test("explicit am/pm and day-parts resolve", () => {
    expect(parseBirthDetails("8:30 am").tob).toBe("08:30");
    expect(parseBirthDetails("8:30 PM").tob).toBe("20:30");
    expect(parseBirthDetails("രാവിലെ 8:30").tob).toBe("08:30");
    expect(parseBirthDetails("raavile 8:30").tob).toBe("08:30");
    expect(parseBirthDetails("raathri 8:30").tob).toBe("20:30");
    expect(parseBirthDetails("uchakku 12:30").tob).toBe("12:30");
    expect(parseBirthDetails("ഉച്ചയ്ക്ക് 1:15").tob).toBe("13:15");
    expect(parseBirthDetails("vaikunneram 6:45").tob).toBe("18:45");
    expect(parseBirthDetails("വൈകുന്നേരം 6:45").tob).toBe("18:45");
    expect(parseBirthDetails("സന്ധ്യയ്ക്ക് 6:30").tob).toBe("18:30");
    expect(parseBirthDetails("പുലർച്ചെ 4:30").tob).toBe("04:30");
    expect(parseBirthDetails("അർദ്ധരാത്രി 12:30").tob).toBe("00:30");
    expect(parseBirthDetails("രാത്രി 12:30").tob).toBe("00:30");
  });
});

describe("Malayalam time forms", () => {
  test("മണി forms, dotted time, word hours", () => {
    expect(parseBirthDetails("രാവിലെ 8 മണി").tob).toBe("08:00");
    expect(parseBirthDetails("രാത്രി 8 മണി 30 മിനിറ്റ്").tob).toBe("20:30");
    expect(parseBirthDetails("രാവിലെ എട്ട് മണി").tob).toBe("08:00");
    expect(parseBirthDetails("രാവിലെ 8.30").tob).toBe("08:30");
    expect(parseBirthDetails("raathri 8.30").tob).toBe("20:30");
    expect(parseBirthDetails("രാവിലെ 8").tob).toBe("08:00");
  });

  test("half-past words: എട്ടര ഏഴര ഒമ്പതര and friends", () => {
    expect(parseBirthDetails("രാവിലെ എട്ടര").tob).toBe("08:30");
    expect(parseBirthDetails("രാത്രി എട്ടര").tob).toBe("20:30");
    expect(parseBirthDetails("രാവിലെ ഏഴര").tob).toBe("07:30");
    expect(parseBirthDetails("രാവിലെ ഒമ്പതര").tob).toBe("09:30");
    expect(parseBirthDetails("രാവിലെ ആറര").tob).toBe("06:30");
    expect(parseBirthDetails("വൈകുന്നേരം അഞ്ചര").tob).toBe("17:30");
    expect(parseBirthDetails("raavile ettara").tob).toBe("08:30");
    /* Half-past with no day-part is still ambiguous — never assumed. */
    const r = parseBirthDetails("എട്ടര");
    expect(r.tob).toBeNull();
    expect(r.needsClarification).toBe(true);
  });
});

describe("dates", () => {
  test("Malayalam months, digits, 2-digit years, Manglish", () => {
    expect(parseBirthDetails("൧൫ ജൂൺ ൧൯൯൫").dob).toBe("1995-06-15");
    expect(parseBirthDetails("15/06/95").dob).toBe("1995-06-15");
    expect(parseBirthDetails("15-06-05").dob).toBe("2005-06-15");
    expect(parseBirthDetails("15 ജൂൺ 95").dob).toBe("1995-06-15");
    expect(parseBirthDetails("ജൂണിൽ 15, 1995").dob).toBe("1995-06-15"); // locative month
    expect(parseBirthDetails("ജൂൺ 15, 1995").dob).toBe("1995-06-15");
    expect(parseBirthDetails("15 June 1995").dob).toBe("1995-06-15");
    expect(parseBirthDetails("June 15, 1995").dob).toBe("1995-06-15");
    expect(parseBirthDetails("1995-06-15").dob).toBe("1995-06-15");
    expect(parseBirthDetails("3 മാർച്ച് 2001").dob).toBe("2001-03-03");
    expect(parseBirthDetails("25 ഡിസംബർ 1999").dob).toBe("1999-12-25");
  });

  test("invalid calendar date is rejected with a warning", () => {
    const r = parseBirthDetails("31/02/1995");
    expect(r.dob).toBeNull();
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  test("dotted date is not mistaken for a dotted time", () => {
    const r = parseBirthDetails("15.06.1995 രാവിലെ 8.30 പാലക്കാട്");
    expect(r.dob).toBe("1995-06-15");
    expect(r.tob).toBe("08:30");
  });
});

describe("multi-message merge + unknown time", () => {
  test("date, then time, then place across messages", () => {
    let r = parseBirthDetails("15 ജൂൺ 1995");
    expect(r.missing).toEqual(["tob", "pob"]);
    r = parseBirthDetails("രാവിലെ എട്ടര", r);
    expect(r.dob).toBe("1995-06-15");
    expect(r.tob).toBe("08:30");
    expect(r.missing).toEqual(["pob"]);
    r = parseBirthDetails("ആലത്തൂർ", r);
    expect(r.complete).toBe(true);
    expect(r.chartReady).toBe(true);
    expect(r.pob).toBe("Alathur");
  });

  test("day+month first, bare year later", () => {
    let r = parseBirthDetails("15 ജൂൺ");
    expect(r.dob).toBeNull();
    expect(r.dateParts).toEqual({ day: 15, month: 6 });
    r = parseBirthDetails("1995", r);
    expect(r.dob).toBe("1995-06-15");
  });

  test("later correction overrides earlier value", () => {
    let r = parseBirthDetails("15 ജൂൺ 1995 രാവിലെ 8:30 പാലക്കാട്");
    r = parseBirthDetails("അല്ല, ആലത്തൂർ ആണ്", r);
    expect(r.pob).toBe("Alathur");
    expect(r.dob).toBe("1995-06-15");
  });

  test("സമയം അറിയില്ല sets timeUnknown, never invents a time", () => {
    const r = parseBirthDetails("15 ജൂൺ 1995 പാലക്കാട്, സമയം അറിയില്ല");
    expect(r.timeUnknown).toBe(true);
    expect(r.tob).toBeNull();
    expect(r.missing).toEqual([]);
    expect(r.complete).toBe(true);
    expect(r.chartReady).toBe(false); // cannot cast Lagna without a time
    expect(r.confirmText).toContain("സമയം അറിയില്ല");
    expect(parseBirthDetails("samayam ariyilla").timeUnknown).toBe(true);
  });

  test("Gulf birth keeps Gulf timezone through the parse", () => {
    const r = parseBirthDetails("15 ജൂൺ 1995 രാവിലെ 8:30 ദുബായ്");
    expect(r.pob).toBe("Dubai");
    expect(r.tz).toBe("Asia/Dubai");
    expect(r.chartReady).toBe(true);
  });

  test("empty / unrelated text asks for everything in Malayalam", () => {
    const r = parseBirthDetails("എന്റെ ജോലി എങ്ങനെയാകും?");
    expect(r.complete).toBe(false);
    expect(r.missing).toEqual(["dob", "tob", "pob"]);
    expect(r.confirmText).toContain("ജനനത്തീയതി");
  });
});
