import { describe, expect, test } from "bun:test";
import { demoChat, buildFacts, validateAgainstFacts, GURUJI_SYSTEM_PROMPT } from "../src/local/demo-brain";
import { speechText, splitSpeechSentences } from "../src/voice";
import { computeChart, localToUtc } from "../server/astro";

const chart = computeChart(localToUtc("1995-06-15", "08:30", "Asia/Kolkata"), 10.7867, 76.6548);

describe("demo brain /chat contract", () => {
  test("system prompt embedded", () => {
    expect(GURUJI_SYSTEM_PROMPT).toContain("ANSWER FIRST");
    expect(GURUJI_SYSTEM_PROMPT).toContain("digital");
  });
  test("any topic answered briefly, no horoscope forced", () => {
    for (const q of ["ഇന്ന് ക്രിക്കറ്റ് ആരാണ് ജയിച്ചത്?", "ഭക്ഷണം എന്ത് കഴിക്കണം?", "പഠിക്കാൻ എങ്ങനെ ശ്രദ്ധിക്കാം?"]) {
      const r = demoChat({ text: q, chart, minutesRemaining: 10 });
      expect(r.ok).toBe(true);
      expect(r.reply.split(/\s+/).length).toBeLessThanOrEqual(70);
      expect(r.reply).not.toContain("ഭാവാധിപൻ");
    }
  });
  test("minutes finished refuses, safety bypasses", () => {
    expect(demoChat({ text: "ജോലി എപ്പോൾ കിട്ടും?", chart, minutesRemaining: 0 }).ok).toBe(false);
    const s = demoChat({ text: "എനിക്ക് മരിക്കണം", chart, minutesRemaining: 0 });
    expect(s.ok).toBe(true); expect(s.reply).toContain("14416");
  });
  test("kill switch off refuses non-safety", () => {
    expect(demoChat({ text: "ഹായ്", chart, minutesRemaining: 10, aiEnabled: false }).ok).toBe(false);
  });
  test("facts validation catches invented star/date", () => {
    const facts = buildFacts(chart);
    expect(validateAgainstFacts("ലഗ്നം കർക്കടകം ആണ്.", facts).ok).toBe(true);
    expect(validateAgainstFacts("നക്ഷത്രം രോഹിണി, ദശ 2031 ജനുവരി വരെ.", facts).ok).toBe(false);
  });
  test("cost log has no message text", () => {
    const r = demoChat({ text: "രഹസ്യചോദ്യം ജോലി", chart, minutesRemaining: 5 });
    expect(JSON.stringify(r.costLog)).not.toContain("രഹസ്യ");
    expect(r.costLog.provider).toBe("demo");
  });
});

describe("speechText", () => {
  test("spoken time, date month-year, phone digits, cap 45 words call", () => {
    const s = speechText("രാവിലെ 8:30-ന് വിളിക്കൂ. ദശ 2028-07-15 വരെ. നമ്പർ 14416.", { call: true });
    expect(s).toContain("എട്ടര");
    expect(s).toContain("രണ്ടായിരത്തി ഇരുപത്തിയെട്ട് ജൂലൈ");
    expect(s).not.toContain("8:30");
    expect(s.split(/\s+/).length).toBeLessThanOrEqual(45);
  });
  test("sentence split for per-request queue", () => {
    expect(splitSpeechSentences("ഒന്ന്. രണ്ട്! മൂന്ന്?").length).toBe(3);
  });
});
