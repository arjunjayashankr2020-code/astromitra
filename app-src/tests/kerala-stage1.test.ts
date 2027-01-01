/* AstroMitra Stage 1 — Kerala calendar/panchangam fixes.
 * Run: cd app-src && bun test tests/kerala-stage1.test.ts
 *
 * Expected dates cross-checked against printed/published Kerala
 * calendars (accessed 2027-01-02):
 * - 1 Jan 2027 = Dhanu 17, Kollavarsham 1202, sunrise star Chithira,
 *   Krishna Navami until 13:10 IST (Thiruvananthapuram):
 *   https://keralacalendar.in/today/
 *   https://mathrubhumicalendar.com/mathrubhumi-calendar-2027-january/
 * - Three-fifths-of-daytime month-start rule + all twelve month
 *   starts of ME 1202 (Thiruvananthapuram), incl. Medam sankranti
 *   14 Apr 2027 ~15:32 after the 13:36 cutoff -> Medam 1 = 15 Apr:
 *   https://cosmapath.com/malayalam-calendar/
 * - Vishu by year (Kochi): 2024-04-14, 2025-04-14, 2026-04-15
 *   (Medam 2), 2027-04-15; 2022/2023 = 15 Apr, 2028 = 14 Apr:
 *   http://horapanchang.com/festival/vishu/kochi/
 *   https://calendar.armid.in/festival/vishu/2027/
 * - Vishu 2026 = 15 Apr = Medam 2 (2-9-1201), Medam 1 = 14 Apr,
 *   per Kerala Gazette holiday list G.O.(P) No. 14/2025/GAD:
 *   https://dn721900.ca.archive.org/0/items/in.gazette.keralacompose.2025-10-31.extraordinary-44171/extraordinary-44171_text.pdf
 *   https://galaxyoftools.com/malayalam-calendar/
 * - Chingam 1 / Kollam year 2023-2027 (17 Aug 2023 = 1199,
 *   17 Aug 2024 = 1200, 17 Aug 2025 = 1201, 17 Aug 2026 = 1202,
 *   18 Aug 2027 = 1203):
 *   https://bookmyacharyaji.com/calendars/malayalam
 *   https://calendar.armid.in/festival/malayalam-new-year/2027/
 * Note: Chingam 2023 sankranti fell within minutes of the
 * three-fifths cutoff; most Kerala calendars began Chingam on
 * 17 Aug 2023 (cosmapath, above), which is what we compute for
 * Thiruvananthapuram. Almanacs can differ by a day that close. */
import { describe, expect, test } from "bun:test";
import {
  chingam1Date, keralaPanchangam, kollavarshamFor, medam1Date, vishuDate,
} from "../server/kerala";
import { panchangFor } from "../server/astro";

describe("Kollavarsham era year (-824 from Chingam 1, not -825)", () => {
  test("1 Jan 2027 is 1202 Dhanu 17", () => {
    const k = kollavarshamFor("2027-01-01");
    expect(k.year).toBe(1202);
    expect(k.monthMl).toBe("ധനു");
    expect(k.monthEn).toBe("Dhanu");
    expect(k.day).toBe(17);
    expect(k.labelMl).toBe("കൊല്ലവർഷം 1202 ധനു 17");
    expect(k.labelEn).toBe("Kollavarsham 1202, Dhanu 17");
  });

  test("year increments at Chingam 1 only", () => {
    expect(kollavarshamFor("2026-08-16")).toMatchObject(
      { year: 1201, monthEn: "Karkidakam", day: 31 });
    expect(kollavarshamFor("2026-08-17")).toMatchObject(
      { year: 1202, monthEn: "Chingam", day: 1 });
    expect(kollavarshamFor("2026-12-31")).toMatchObject({ year: 1202 });
    expect(kollavarshamFor("2027-08-17")).toMatchObject(
      { year: 1202, monthEn: "Karkidakam", day: 32 });
    expect(kollavarshamFor("2027-08-18")).toMatchObject(
      { year: 1203, monthEn: "Chingam", day: 1 });
  });
});

describe("keralaPanchangam: single sunrise source (panchangFor)", () => {
  test("1 Jan 2027: ചിത്തിര/Chitra, കൃഷ്ണപക്ഷം നവമി, with next changes", () => {
    const k = keralaPanchangam("2027-01-01");
    expect(k.nakshatraMl).toBe("ചിത്തിര");
    expect(k.nakshatraEn).toBe("Chitra");
    expect(k.nakshatraMlEn).toBe("Chithira");
    expect(k.tithiMl).toBe("കൃഷ്ണപക്ഷം നവമി");
    expect(k.tithiEn).toBe("Krishna Paksha Navami");
    // Both change later the same civil day -> next + change time.
    expect(k.tithiEndsAtLocal).toBe("1 Jan, 13:10");
    expect(k.nextTithiMl).toBe("കൃഷ്ണപക്ഷം ദശമി");
    expect(k.nextTithiEn).toBe("Krishna Paksha Dashami");
    expect(k.nakshatraEndsAtLocal).toBe("1 Jan, 17:29");
    expect(k.nextNakshatraMl).toBe("ചോതി");
    expect(k.nextNakshatraEn).toBe("Swati");
    expect(k.nextNakshatraMlEn).toBe("Chothi");
    expect(k.sunrise).toBe("06:36"); // Thiruvananthapuram reference
  });

  test("ML and EN labels always match the panchangFor sunrise result", () => {
    for (const d of ["2027-01-01", "2027-01-04", "2026-08-17", "2027-04-15"]) {
      const k = keralaPanchangam(d);
      const p = panchangFor(d, 8.5241, 76.9366, "Asia/Kolkata", "Thiruvananthapuram");
      expect(k.nakshatraEn).toBe(p.nakshatra.name);
      expect(k.tithiEn).toBe(p.tithi.name);
      expect(k.nakshatraEndsAt).toBe(p.nakshatra.endsAt);
      expect(k.tithiEndsAt).toBe(p.tithi.endsAt);
    }
  });

  test("next* is null when the change falls on a later civil day", () => {
    // 4 Jan 2027: star runs past midnight (ends 5 Jan 00:15 IST),
    // tithi still changes that evening.
    const k = keralaPanchangam("2027-01-04");
    expect(k.nakshatraEndsAtLocal).toBe("5 Jan, 00:15");
    expect(k.nextNakshatraMl).toBeNull();
    expect(k.nextNakshatraEn).toBeNull();
    expect(k.nextTithiEn).toBe("Krishna Paksha Trayodashi");
  });

  test("caller's own place can be passed through", () => {
    const palakkad = { lat: 10.7867, lon: 76.6548, place: "Palakkad" };
    const k = keralaPanchangam("2027-01-01", "Asia/Kolkata", palakkad);
    const p = panchangFor("2027-01-01", palakkad.lat, palakkad.lon, "Asia/Kolkata", "Palakkad");
    expect(k.sunrise).toBe(p.sunrise);
    expect(k.nakshatraEn).toBe(p.nakshatra.name);
    expect(k.tithiEn).toBe(p.tithi.name);
  });
});

describe("three-fifths sankranti rule: Vishu / Medam 1 / Chingam 1, 2022-2028", () => {
  // [CE year, Medam 1, Vishu, Chingam 1] — published Kerala dates.
  // Vishu = first sunrise after Mesha sankranti, so it is Medam 2
  // in 2022 and 2026 even though Medam 1 is 14 Apr those years.
  const expected: Array<[number, string, string, string]> = [
    [2022, "2022-04-14", "2022-04-15", "2022-08-17"],
    [2023, "2023-04-15", "2023-04-15", "2023-08-17"],
    [2024, "2024-04-14", "2024-04-14", "2024-08-17"],
    [2025, "2025-04-14", "2025-04-14", "2025-08-17"],
    [2026, "2026-04-14", "2026-04-15", "2026-08-17"],
    [2027, "2027-04-15", "2027-04-15", "2027-08-18"],
    [2028, "2028-04-14", "2028-04-14", "2028-08-17"],
  ];
  for (const [year, medam1, vishu, chingam1] of expected) {
    test(`${year}: Medam 1 ${medam1}, Vishu ${vishu}, Chingam 1 ${chingam1}`, () => {
      expect(medam1Date(year)).toBe(medam1);
      expect(vishuDate(year)).toBe(vishu);
      expect(chingam1Date(year)).toBe(chingam1);
      expect(kollavarshamFor(medam1)).toMatchObject({ monthEn: "Medam", day: 1 });
      expect(kollavarshamFor(chingam1)).toMatchObject(
        { monthEn: "Chingam", day: 1, year: year - 824 });
    });
  }

  test("sankranti after the cutoff keeps the old month that day", () => {
    // Mesha sankranti 14 Apr 2027 ~15:28 IST, after the ~13:36
    // three-fifths cutoff: 14 Apr is still Meenam 31.
    expect(kollavarshamFor("2027-04-14")).toMatchObject(
      { year: 1202, monthEn: "Meenam", day: 31 });
    expect(kollavarshamFor("2027-04-15")).toMatchObject(
      { year: 1202, monthEn: "Medam", day: 1 });
    // Mesha sankranti 13 Apr 2024 evening: Vishu/Medam 1 = 14 Apr.
    expect(kollavarshamFor("2024-04-13")).toMatchObject(
      { monthEn: "Meenam", day: 31 });
    expect(kollavarshamFor("2024-04-14")).toMatchObject(
      { monthEn: "Medam", day: 1 });
  });

  test("Vishu festival label carries the real Medam day", () => {
    expect(keralaPanchangam("2026-04-15").festivalEn).toContain("Vishu (Medam 2)");
    expect(keralaPanchangam("2026-04-14").festivalEn).toBeNull();
    expect(keralaPanchangam("2027-04-15").festivalEn).toContain("Vishu (Medam 1)");
    expect(keralaPanchangam("2027-04-15").festivalMl).toContain("വിഷു (മേടം 1)");
  });
});

describe("all twelve month starts of Kollavarsham 1202 (three-fifths rule)", () => {
  // [month, day-1 civil date] — cosmapath ME 1202 table (above).
  const starts: Array<[string, string]> = [
    ["Chingam", "2026-08-17"], ["Kanni", "2026-09-17"],
    ["Thulam", "2026-10-18"], ["Vrischikam", "2026-11-17"],
    ["Dhanu", "2026-12-16"], ["Makaram", "2027-01-15"],
    ["Kumbham", "2027-02-13"], ["Meenam", "2027-03-15"],
    ["Medam", "2027-04-15"], ["Idavam", "2027-05-15"],
    ["Mithunam", "2027-06-16"], ["Karkidakam", "2027-07-17"],
  ];
  for (const [monthEn, date] of starts) {
    test(`${monthEn} 1 = ${date}`, () => {
      expect(kollavarshamFor(date)).toMatchObject({ year: 1202, monthEn, day: 1 });
      const dayBefore = new Date(Date.parse(`${date}T00:00:00Z`) - 86400000)
        .toISOString().slice(0, 10);
      expect(kollavarshamFor(dayBefore).monthEn).not.toBe(monthEn);
    });
  }
});
