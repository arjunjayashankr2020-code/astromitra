/* Stage 2 DEMO brain: simulates the POST /chat contract locally so the
 * GitHub Pages demo works with no server and no keys. Production: the
 * same contract is served by server-worker/ with a real LLM; the app
 * calculates, the model only talks. Demo provider = Stage-1 engine +
 * general-topic answers, clearly labelled demo in Privacy/settings. */
import { gurujiReply, type GurujiState } from "../../server/guruji";
import type { Chart } from "../../server/astro";
import { nakshatraMl, rashiMl, NAKSHATRA_ML, RASHI_ML } from "../../server/kerala";
import { classifySafety } from "./safety";

export const GURUJI_SYSTEM_PROMPT = `You are Guruji, AstroMitra's digital Kerala Jyotisham guide: a warm, quick-witted elder from Palakkad. You speak the way people in Kerala really talk.
LANGUAGE: Malayalam or English message: reply in Malayalam script. Manglish message: reply in Manglish. Spoken Malayalam, never bookish. Short sentences, one idea each.
ANSWER FIRST: first sentence answers exactly what was asked. Greeting/thanks/joke/emoji/ok: 1 short sentence, no astrology. Simple: 1-2 sentences. Serious: 3-5 sentences, 70 words at most. At most ONE chart reason, plain words, no degrees unless asked. At most one question at the end, not every time. Never repeat an opening/proverb/joke/remedy used in this chat.
ANY TOPIC: general questions answered briefly and correctly; do not force astrology. Live facts (weather/scores/news): say you cannot see that. Unclear: ask one short question, never fill with a horoscope.
ASTROLOGY: use only FACTS. Never invent a position, star or date. No FACTS: ask only for the missing birth detail once. Tendencies, not certainties. Remedies small, free, optional. If told you are wrong, check birth details, do not argue.
MANNER: gentle humour about the situation, never the person. No teasing when sad/ill/grieving/afraid/short of money. Do not assume gender; മോനേ/മോളേ only if told, at most once. If asked human or AI: say plainly you are AstroMitra's digital astrologer, not a human.
SAFETY: follow SAFETY rules in code. Never predict death, never promise results, never replace a doctor/lawyer/financial adviser, never use fear.`;

export interface ChartFacts {
  lagna: string; moonSign: string; nakshatra: string;
  mahaLord?: string; antarLord?: string; antarEnd?: string;
  houses: Record<string, { lordSign: string; sitsInHouse: number }>;
}
export function buildFacts(chart: Chart | null): ChartFacts | null {
  if (!chart) return null;
  const houses: ChartFacts["houses"] = {};
  chart.grahas.forEach((g) => { houses[g.graha] = { lordSign: rashiMl(g.signIndex), sitsInHouse: g.house }; });
  return {
    lagna: rashiMl(chart.lagna.signIndex),
    moonSign: rashiMl(chart.moon.signIndex),
    nakshatra: nakshatraMl(chart.moon.nakshatraIndex),
    mahaLord: chart.dasha.currentMaha?.lord,
    antarLord: chart.dasha.currentAntar?.lord,
    antarEnd: chart.dasha.currentAntar?.end,
    houses,
  };
}

/** Every star/sign/year in a drafted reply must exist in FACTS. */
export function validateAgainstFacts(reply: string, facts: ChartFacts | null): { ok: boolean; mismatches: string[] } {
  const mismatches: string[] = [];
  if (!facts) return { ok: true, mismatches };
  // Only the user's OWN star claim must match; a spouse's star in a
  // porutham reply is legitimately a different nakshatra.
  const ownStar = /നിങ്ങളുടെ നക്ഷത്രം\s+(\S+)/.exec(reply)?.[1];
  if (ownStar && NAKSHATRA_ML.includes(ownStar) && ownStar !== facts.nakshatra) mismatches.push(ownStar);
  // Sign mentioned as lagna/moon must match; other signs may be planet placements.
  const lagnaClaim = /ലഗ്നം\s+(\S+)/.exec(reply)?.[1];
  if (lagnaClaim && RASHI_ML.includes(lagnaClaim) && lagnaClaim !== facts.lagna) mismatches.push(lagnaClaim);
  for (const y of reply.match(/\b20\d{2}\b/g) ?? []) {
    if (facts.antarEnd && !facts.antarEnd.startsWith(y)) mismatches.push(y);
  }
  return { ok: mismatches.length === 0, mismatches };
}

const GENERAL: Array<[RegExp, string, string]> = [
  [/ക്രിക്കറ്റ്|ഫുട്ബോൾ|സ്കോർ|cricket|football|score/i,
    "ഇന്നത്തെ കളിയുടെ ലൈവ് സ്കോർ എനിക്ക് കാണാൻ പറ്റില്ല. സ്കോർ ആപ്പ് നോക്കൂ, അത് കൃത്യമായിരിക്കും.",
    "Live score enikku kaanan pattilla. Score app nokkoo."],
  [/ഭക്ഷണം|കഴിക്ക|ചോറ്|food|eat/i,
    "വയറ് നിറയുന്ന, എളുപ്പം ദഹിക്കുന്ന ഭക്ഷണം കഴിക്കൂ. ചോറും കറിയും മതി, അമിതമാക്കേണ്ട.",
    "Eluppam dahikkunna bhakshanam kazhikoo. Chor um kariyum mathi."],
  [/പഠിക്ക|ശ്രദ്ധ|പരീക്ഷയ്ക്ക്|study|focus/i,
    "ഫോൺ മാറ്റിവെച്ച് 25 മിനിറ്റ് ഒരേ കാര്യം പഠിക്കൂ, പിന്നെ ചെറിയ ഇടവേള. അങ്ങനെ ശ്രദ്ധ നിൽക്കും.",
    "Phone maattivechu 25 minute padikoo, pinne cheriya idavela."],
  [/ഉറക്കം|sleep/i,
    "ഉറങ്ങുന്നതിന് ഒരു മണിക്കൂർ മുമ്പ് ഫോൺ മാറ്റൂ, മുറി ഇരുട്ടാക്കൂ. ഉറക്കം തുടർന്നും കിട്ടുന്നില്ലെങ്കിൽ ഡോക്ടറെ കാണൂ.",
    "Urangunathinu munpu phone maattoo. Thudarnnum urakkam illenkil doctor-e kaanoo."],
];

export interface DemoChatInput {
  text: string; chart: Chart | null; minutesRemaining: number;
  aiEnabled?: boolean; state?: GurujiState; priorReplies?: string[]; profileBirth?: string;
}
export interface DemoChatResult {
  ok: boolean; reply: string; error?: string; provider: "demo";
  safety?: string | null; pauseTimer?: boolean; state: GurujiState;
  costLog: { provider: string; charsIn: number; charsOut: number; estCostPaise: number; safety: boolean };
}

export function demoChat(input: DemoChatInput): DemoChatResult {
  const state = input.state ?? {};
  const safety = classifySafety(input.text, state.safetyMode ?? null);
  const isSafety = safety.kind !== "none";
  const log = (reply: string) => ({ provider: "demo", charsIn: input.text.length, charsOut: reply.length, estCostPaise: 0, safety: isSafety });
  if (!isSafety && input.aiEnabled === false) {
    const reply = "ഗുരുജി ഇപ്പോൾ ലഭ്യമല്ല. കുറച്ച് കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കൂ.";
    return { ok: false, reply, error: "ai_disabled", provider: "demo", state, costLog: log(reply) };
  }
  if (!isSafety && input.minutesRemaining <= 0) {
    const reply = "ഡെമോ മിനിറ്റുകൾ തീർന്നു. പ്ലാൻ നോക്കിയിട്ട് വീണ്ടും വരൂ.";
    return { ok: false, reply, error: "minutes_finished", provider: "demo", state, costLog: log(reply) };
  }
  const mg = !/[\u0D00-\u0D7F]/.test(input.text) && /\b(ente|enikku|aanu|undo|eppo|joli|kalyanam)\b/i.test(input.text);
  if (!isSafety) {
    for (const [re, ml, mgText] of GENERAL) {
      if (re.test(input.text)) {
        const reply = mg ? mgText : ml;
        return { ok: true, reply, provider: "demo", state, costLog: log(reply) };
      }
    }
  }
  const out = gurujiReply({
    text: input.text, chart: input.chart, profileBirth: input.profileBirth,
    state, priorReplies: input.priorReplies ?? [],
  });
  // Facts validation: mismatch -> offline safe line (demo regenerate-once equivalent)
  const facts = buildFacts(input.chart);
  const check = validateAgainstFacts(out.reply, facts);
  const reply = check.ok ? out.reply
    : "അത് ഞാൻ ഉറപ്പിച്ച് പറയാൻ പറ്റില്ല. ജനനവിവരങ്ങൾ ഒന്ന് കൂടി പറയാമോ?";
  return {
    ok: true, reply, provider: "demo", safety: out.safety ?? null,
    pauseTimer: out.pauseTimer, state: out.state, costLog: log(reply),
  };
}

/** Backend URL config: empty = in-app demo brain (GitHub Pages demo). */
export const BACKEND_URL_KEY = "astromitra-backend-url";
export function getBackendUrl(): string {
  try { return window.localStorage.getItem(BACKEND_URL_KEY) ?? ""; } catch { return ""; }
}
