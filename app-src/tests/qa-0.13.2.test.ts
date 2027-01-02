/* QA 0.13.1 audit regression tests (see QA-AUDIT-0.13.1.md).
 * Run: cd app-src && bun test tests/qa-0.13.2.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isValidBirthDate } from "../server/actions";
import { APP_RELEASE } from "../server/catalog";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("M6 future/invalid birth dates rejected", () => {
  const today = new Date(Date.UTC(2027, 0, 2));
  test("past and today accepted", () => {
    expect(isValidBirthDate("1995-06-15", today)).toBe(true);
    expect(isValidBirthDate("2027-01-02", today)).toBe(true);
  });
  test("future rejected", () => {
    expect(isValidBirthDate("2027-01-03", today)).toBe(false);
    expect(isValidBirthDate("2999-01-01", today)).toBe(false);
  });
  test("impossible/garbage dates rejected", () => {
    expect(isValidBirthDate("2027-02-31", today)).toBe(false);
    expect(isValidBirthDate("15-06-1995", today)).toBe(false);
    expect(isValidBirthDate("", today)).toBe(false);
  });
});

describe("H2 release version stamped from one source", () => {
  test("catalog, package.json, voice bank and index agree", () => {
    const v = APP_RELEASE.version;
    expect(JSON.parse(read("package.json")).version).toBe(v);
    expect(read("src/voice.ts")).toContain(`VOICE_BANK_FILE = "voice-bank.${v}.js"`);
    expect(read("index.html")).toContain(`app.${v}.js`);
    expect(read("index.html")).toContain(`app.${v}.css`);
  });
  test("build stamps versioned assets, version.json and SW cache", () => {
    const build = read("build.mjs");
    expect(build).toContain("app.${version}.js");
    expect(build).toContain("voice-bank.${version}.js");
    expect(build).toContain("version.json");
    expect(build).toContain("astromitra-v${version}");
  });
});

describe("H1/M1/M2/M3/M4/M5/M7 UI regressions", () => {
  const app = read("src/App.tsx");
  test("header labels wait for sm, wordmark hidden on narrow phones", () => {
    expect(app).not.toContain("min-[430px]:inline");
    expect(app).toContain("hidden font-display text-[19px]");
  });
  test("tap targets at least 44px tall", () => {
    expect(read("src/theme.css")).toContain("min-height: 2.75rem");
  });
  test("html lang follows chosen language, never forced ml", () => {
    expect(app).not.toContain('document.documentElement.lang = "ml"');
    expect(app).toContain("document.documentElement.lang = lang");
  });
  test("pinch zoom not disabled", () => {
    expect(read("index.html")).not.toContain("user-scalable=no");
  });
  test("horoscope uses Malayalam rashi names in Malayalam UI", () => {
    expect(app).toContain('lang === "ml" ? s.ml : s.vedic');
  });
  test("home search does not navigate on focus", () => {
    expect(app).not.toContain('onFocus={() => goView("astrologers")}');
  });
  test("no English Close aria-labels", () => {
    expect(app).not.toContain('aria-label="Close"');
  });
  test("DOB inputs capped at today", () => {
    expect(app.match(/max=\{todayLocal\(\)\}/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
  });
});
