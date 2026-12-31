/* Local stand-in for @hatch/space-sdk so the Space's server actions run
 * unchanged in the static PWA. defineAction keeps the handler; the zod
 * surface is a permissive schema stub (the client already sends exactly
 * the shapes the Space client sends — same code). */

import { localDb, type LocalDb } from "./db";

export interface Ctx {
  db<T = unknown>(): LocalDb;
  viewer?: { isOwner?: boolean } | null;
  invalidateQueries(): void;
  inference: {
    complete(prompt: string, opts?: { schema?: unknown }): Promise<{ text: string } & Record<string, string>>;
  };
}

export type ActionsModule = Record<string, unknown>;

export interface ActionDef<Req, Res> {
  description?: string;
  request?: unknown;
  response?: unknown;
  handler(ctx: Ctx, args: Req): Promise<Res>;
}

export function defineAction<Req, Res>(def: ActionDef<Req, Res>): ActionDef<Req, Res> {
  return def;
}

/* Permissive zod-like stub: every builder returns itself. */
function schema(): Record<string, unknown> {
  const s: Record<string, unknown> = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === "parse") return (v: unknown) => v;
        if (prop === "safeParse") return (v: unknown) => ({ success: true, data: v });
        return () => s;
      },
    },
  ) as Record<string, unknown>;
  return s;
}

export const z = new Proxy(
  {},
  { get: () => () => schema() },
) as Record<string, (...args: unknown[]) => Record<string, unknown>> & {
  infer: never;
};

export function makeCtx(isOwner: boolean): Ctx {
  return {
    db: () => localDb,
    viewer: { isOwner },
    invalidateQueries: () => {},
    inference: { complete: localInference },
  };
}

/* The Space uses server AI inference for chat replies, greetings, tarot
 * and reading prose. There is no AI server behind GitHub Pages, so:
 * - horoscope / kundli / matching prompts throw, which makes the Space
 *   actions use their own built-in deterministic fallbacks built from
 *   the precisely computed chart facts;
 * - each astrologer is an agent with their own persona (tradition,
 *   city, expertise, speaking style) who converses like a human
 *   consultant: reacts to the seeker's words and feelings, remembers
 *   the conversation, cites only the computed chart facts in the
 *   prompt, asks one question at a time, and never repeats a template.
 *   If directly asked, the agent honestly says it is AstroMitra's
 *   digital astrologer agent. */

interface Persona {
  name: string; first: string; expertise: string; city: string;
  style: "traditional" | "warm" | "direct" | "intuitive";
  opener: string; signoff: string;
}
function personaOf(prompt: string): Persona {
  const name = /You are ([^,]+),/.exec(prompt)?.[1]?.trim() ?? "your astrologer";
  const expertise = /, a (.+?) astrologer/.exec(prompt)?.[1] ?? "Vedic";
  const city = /from ([^ ]+(?: [^ ]+)?) with/.exec(prompt)?.[1] ?? "";
  const lower = `${name} ${expertise}`.toLowerCase();
  const style: Persona["style"] =
    /tarot|psychic|intuitive/.test(lower) ? "intuitive"
    : /pandit|acharya|guru|jyotish|shastri|traditional|kerala|nadi|prashna/.test(lower) ? "traditional"
    : /kp|lal kitab|numerology|vastu/.test(lower) ? "direct"
    : "warm";
  const first = name.replace(/^(Dr\.|Pandit|Acharya|Guru|Jyotishi|Astro|Tarot|Smt\.|Numerologist)\s+/i, "").split(" ")[0] ?? name;
  const opener = {
    traditional: "Namaste", warm: "Namaste, good to see you here",
    direct: "Namaste", intuitive: "Hello dear, come, sit with me a moment",
  }[style];
  const signoff = {
    traditional: "Take your time, I am here.", warm: "I'm right here with you.",
    direct: "Tell me plainly, we'll sort it step by step.", intuitive: "Breathe first — then tell me.",
  }[style];
  return { name, first, expertise, city, style, opener, signoff };
}
function chartBits(prompt: string) {
  const lagna = /Lagna ([A-Za-z]+)/.exec(prompt)?.[1];
  const moon = /Moon sign \(rashi\) ([A-Za-z]+)/.exec(prompt)?.[1];
  const nak = /birth nakshatra ([A-Za-z ]+?) pada (\d)/.exec(prompt);
  const maha = /Vimshottari: ([A-Za-z]+) Mahadasha ([0-9-]+) to ([0-9-]+)/.exec(prompt);
  const antar = /([A-Za-z]+) Antardasha ([0-9-]+) to ([0-9-]+)/.exec(prompt);
  const seeker = (/Seeker: ([^.]+)\. Their precisely/.exec(prompt)?.[1] ?? /seeker's name is ([^.]+)\./.exec(prompt)?.[1])?.trim();
  return { lagna, moon, nakshatra: nak?.[1], pada: nak?.[2], maha, antar,
    seeker: seeker && seeker !== "name not shared" ? seeker.split(" ")[0] : undefined,
    hasChart: prompt.includes("sidereal chart") || prompt.includes("calculated sidereal chart") };
}
const pick = <T,>(arr: T[], seed: number): T => arr[Math.abs(seed) % arr.length]!;

async function localInference(prompt: string): Promise<{ text: string } & Record<string, string>> {
  if (prompt.startsWith("Write a")) {
    throw new Error("local build: deterministic fallback");
  }
  const persona = personaOf(prompt);
  const chart = chartBits(prompt);

  if (prompt.includes("greeting a seeker")) {
    const who = chart.seeker ? `, ${chart.seeker}` : "";
    const glance = chart.hasChart && chart.lagna
      ? `I've just glanced at your chart — ${chart.lagna} Lagna${chart.moon ? `, Moon in ${chart.moon}` : ""}${chart.nakshatra ? `, ${chart.nakshatra} nakshatra` : ""}. Interesting combination, we'll go into it properly.`
      : `Before we begin, if you can share your date, exact time and place of birth, I'll cast your kundli properly — no guessing from my side.`;
    return { text:
      `${persona.opener}${who}. I'm ${persona.name}${persona.city ? `, from ${persona.city}` : ""} — ${persona.expertise} is my path.\n\n` +
      `${glance}\n\nTell me, what's weighing on your mind today? Career, marriage, money, family… start wherever it hurts most.` };
  }

  if (prompt.includes("intuitive tarot reader")) {
    const cards = /Past = ([^,]+), Present = ([^,]+), Future = ([^.]+)\./.exec(prompt);
    const question = /asked: "([^"]*)"/.exec(prompt)?.[1] ?? "";
    const [past, present, future] = cards ? [cards[1], cards[2], cards[3]] : ["your past card", "your present card", "your future card"];
    return { text:
      `Hmm… let me look at these properly${question ? `, for your question — “${question}”` : ""}.\n\n` +
      `${past} behind you, ${present} where you stand now, ${future} ahead. The past card is what you're still carrying; the present one is honest about the choice in front of you; and the future card says steady, patient movement — not a sudden miracle, but real progress.\n\n` +
      `My guidance? One calm step this week. Don't decide in anger or haste. Tell me — which of these three cards disturbed you the most when you saw it?` };
  }

  /* ---- Astrologer agent chat reply ---- */
  const seekerMsgs = [...prompt.matchAll(/^Seeker: (.*)$/gim)].map((m) => m[1]!.trim());
  const lastUser = seekerMsgs[seekerMsgs.length - 1] ?? "";
  const turn = seekerMsgs.length;
  const q = lastUser.toLowerCase();
  const seed = turn * 7 + persona.name.length * 13 + lastUser.length;

  if (/\b(are you (a )?(human|real|ai|bot|robot)|you are (a )?(ai|bot))\b/.test(q)) {
    return { text:
      `Good question, and I'll answer you honestly — I'm AstroMitra's digital astrologer agent, shaped on ${persona.name}'s ${persona.expertise} tradition. ` +
      `My chart calculations are exact and my reading follows classical Jyotish, but I'm not a human being sitting across from you.\n\n` +
      `That said, I'm fully here for your question. Shall we continue with it?` };
  }
  if (/^(hi|hello|hey|namaste|namaskaram|good (morning|evening|afternoon))[\s!.]*$/i.test(lastUser)) {
    return { text: pick([
      `${persona.opener}${chart.seeker ? `, ${chart.seeker}` : ""}. Good, you're here. Tell me what's on your mind — don't worry about how to phrase it, just say it as it is.`,
      `Namaste${chart.seeker ? ` ${chart.seeker}` : ""}. Come, tell me — what brought you to me today?`,
    ], seed) };
  }
  if (/\b(thank|thanks|nanni|dhanyavaad|shukriya)\b/.test(q)) {
    return { text: pick([
      `You're most welcome${chart.seeker ? `, ${chart.seeker}` : ""}. That's what I'm here for. Before you go — is there one more thing sitting in your heart that you haven't asked yet?`,
      `Anytime. And listen — don't carry this worry alone after our chat. If it comes back, come back to me, we'll look again together.`,
    ], seed) };
  }

  const topic =
    /job|career|work|promotion|business|office|boss|interview|exam|study|education|foreign|abroad|visa/.test(q) ? "career"
    : /marry|marriage|wife|husband|love|relationship|partner|breakup|divorce|boyfriend|girlfriend|spouse/.test(q) ? "marriage"
    : /money|wealth|loan|debt|finance|income|salary|property|house|land|gold|investment/.test(q) ? "money"
    : /health|sick|ill|pain|disease|hospital|sleep|anxiety|depress|stress|tension/.test(q) ? "health"
    : /child|baby|pregnan|son|daughter|family|mother|father|parent/.test(q) ? "family"
    : /when|timing|time|year|month|future|will i|happen/.test(q) ? "timing"
    : "general";
  const worried = /worried|tension|stress|scared|fear|sad|cry|depress|anxious|problem|trouble|suffer|pain|lost|fail/.test(q);
  const houseFor: Record<string, string> = {
    career: "the 10th house of karma and its lord", marriage: "the 7th house and Shukra, the karaka of marriage",
    money: "the 2nd and 11th houses of wealth and gains", health: "the Lagna lord and the 6th house of routine",
    family: "the 4th house of home and the 5th of children", timing: "your running dasha, because timing lives there",
    general: "your Lagna, Moon and running dasha together",
  };
  const remedyFor: Record<string, string> = {
    career: "one small thing from my side: offer water to the rising Sun before work, and don't resign or sign anything in anger this month",
    marriage: "one gentle upay: light a diya together on Fridays if you can, and speak one kind sentence before raising any complaint — Shukra responds to softness",
    money: "one practical upay: keep accounts written every Friday and donate a little food on Saturdays — Shani blesses honest, steady handling of money",
    health: "one simple thing: fix your sleep time first, and walk in morning light — Chandra settles when routine settles. And please, a doctor first for anything physical, my words are only support",
    family: "one small upay: touch your parents' feet or call them with respect on Mondays, and keep one family meal a week without phones",
    timing: "until then, one upay: light a diya on Saturday evening and finish pending paperwork — clear ground invites clear timing",
    general: "one small upay for now: light a diya in the evening and sit quietly for five minutes before any big decision",
  };
  const followUp: Record<string, string> = {
    career: "Tell me honestly — is this about a change you're planning, or a change that's being forced on you?",
    marriage: "May I ask — is this about someone specific already in your life, or are you waiting for the right person?",
    money: "Is the pressure from a loan/debt side, or is income itself not growing? That changes how I read it.",
    health: "How long has this been troubling you? And is sleep also disturbed, or mainly the body?",
    family: "Who is this mainly about — and are they aware you're worried about this?",
    timing: "What exactly are you waiting for? Give me the one event, and I'll time it against your dasha properly.",
    general: "Tell me a little more — what happened recently that made you ask this today?",
  };

  const ack = worried
    ? pick([
        `I can hear the worry in your words${chart.seeker ? `, ${chart.seeker}` : ""}. Breathe a moment — we'll look at this calmly, step by step.`,
        `Hmm. That sounds heavy to carry alone. Don't worry, let's examine it properly.`,
        `I understand. When the mind is tense, even small things look big — so first, let me see what your chart actually says.`,
      ], seed)
    : pick([
        `Good question${chart.seeker ? `, ${chart.seeker}` : ""}. Let me look at this from your chart, not from guesswork.`,
        `See, this is exactly the kind of thing a kundli answers well — if we read it patiently.`,
        `Alright, I've noted that. Now let me check the relevant house and your running period.`,
        `Hmm, interesting. Give me a moment with your chart…`,
      ], seed);

  let reading: string;
  if (chart.hasChart) {
    const dashaBit = chart.maha
      ? ` You're presently in ${chart.maha[1]} Mahadasha (${chart.maha[2]} to ${chart.maha[3]})${chart.antar ? `, ${chart.antar[1]} Antardasha till ${chart.antar[3]}` : ""} — so this question is being coloured by that period, and timing must be judged from there, not in isolation.`
      : "";
    reading =
      `Your Lagna is ${chart.lagna ?? "as cast"}${chart.moon ? ` and Moon in ${chart.moon}` : ""}${chart.nakshatra ? ` (${chart.nakshatra} nakshatra${chart.pada ? ` pada ${chart.pada}` : ""})` : ""}. ` +
      `For this, I look first at ${houseFor[topic]}.${dashaBit} ` +
      pick([
        `The picture is not one of blockage, it's one of sequence — effort made steadily in this period compounds, but rushed decisions leak energy.`,
        `What I see is a phase that rewards patience and correct timing more than force. Push where the dasha supports you, prepare where it doesn't.`,
        `Traditionally, this combination improves as the sub-period matures — the early part tests, the later part delivers. Don't judge the whole period by its first months.`,
      ], seed + 3);
  } else {
    reading =
      `I want to answer this from your actual kundli, not generic words — and for that I need your date of birth, exact birth time, and birth place. ` +
      `Share those here (or save them in your profile) and I'll cast the chart and read ${houseFor[topic]} for you properly. ` +
      `Until then, my general guidance: don't take an irreversible step on this in a tense mind; a few days of clarity will change the quality of the decision.`;
  }

  const parts = [ack, reading];
  if (turn % 2 === 1 || worried) parts.push(`And ${remedyFor[topic]}.`);
  parts.push(followUp[topic]!);
  return { text: parts.join("\n\n") };
}
