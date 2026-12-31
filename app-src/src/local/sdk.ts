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
 *   the precisely computed chart facts (same numbers, plainer prose);
 * - chat / greeting / tarot get a deterministic on-device reply so the
 *   flow works end to end (labelled demo, like the rest of the app). */
async function localInference(prompt: string): Promise<{ text: string } & Record<string, string>> {
  if (prompt.startsWith("Write a")) {
    throw new Error("local build: deterministic fallback");
  }
  if (prompt.includes("greeting a seeker")) {
    const name = /You are ([^,]+),/.exec(prompt)?.[1] ?? "your astrologer";
    return {
      text: `Namaste, I am ${name}. I have looked at the details you shared — please ask me your question, and I will guide you with a careful, chart-based reading.`,
    };
  }
  if (prompt.includes("intuitive tarot reader")) {
    const cards = /Past = ([^,]+), Present = ([^,]+), Future = ([^.]+)\./.exec(prompt);
    const question = /asked: "([^"]*)"/.exec(prompt)?.[1] ?? "";
    const [past, present, future] = cards ? [cards[1], cards[2], cards[3]] : ["your past card", "your present card", "your future card"];
    return {
      text:
        `${question ? `For your question — “${question}” — the cards speak in three parts. ` : "The cards speak in three parts. "}` +
        `${past} in the past position shows what has shaped this situation: an influence you are still carrying, and it is time to honour it without letting it decide for you. ` +
        `${present} in the present position is the heart of the matter right now — meet it honestly, because the choice in front of you is clearer than it feels. ` +
        `${future} in the future position points to where this is heading if you act with patience and clarity: steady progress rather than a sudden turn. ` +
        `My guidance: take one calm, practical step this week, avoid deciding in haste or anger, and trust the direction these three cards make together.`,
    };
  }
  /* Astrologer chat reply. */
  const name = /You are ([^,]+),/.exec(prompt)?.[1] ?? "your astrologer";
  const lastUser = [...prompt.matchAll(/^Seeker: (.*)$/gim)].pop()?.[1]?.trim();
  const chartLine = prompt.includes("sidereal chart")
    ? " I have kept your chart in mind while reading this — your current dasha period favours patient, well-timed action over rushed decisions."
    : " If you share your birth date, time and place in your profile, I can ground my guidance in your exact kundli.";
  return {
    text:
      `Thank you for trusting me with this${lastUser ? ` — about “${lastUser.slice(0, 120)}”` : ""}. ` +
      `As ${name}, my reading is that this phase asks for steadiness: the grahas support effort made consistently, and results build over the coming weeks rather than overnight.${chartLine} ` +
      `One simple upay: light a diya on Saturday evening and spend a few quiet minutes in prayer or meditation before any big decision. ` +
      `Tell me a little more — is this mainly about career, relationships, or peace of mind?`,
  };
}
