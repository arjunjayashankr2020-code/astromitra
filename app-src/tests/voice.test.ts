/* Guruji voice engine tests — mock speechSynthesis, iOS-like.
 * Run: cd app-src && bun test tests/voice.test.ts
 *
 * The mock reproduces the iPhone failure: speak() outside a user
 * gesture (and before any gesture unlock) is dropped silently — no
 * onstart, no onend, no error. The engine must unlock inside a
 * gesture, speak the first burst synchronously, retain utterances,
 * fall back to the default voice, and never stall its queue. */
import { beforeEach, describe, expect, test } from "bun:test";
import {
  __resetVoiceStateForTests, activeUtteranceCount, getVoiceOn, hasMalayalamVoice,
  pickVoiceForSpeech, setVoiceOn, setVoicePhrasesForTests, speakMalayalam, stopSpeaking, unlockVoice, voiceUnlocked,
} from "../src/voice";

class MockUtterance {
  lang = ""; voice: unknown = null; rate = 1; pitch = 1; volume = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}

interface MockVoice { lang: string; name: string; default?: boolean }

class MockSynth {
  voices: MockVoice[] = [];
  speaking = false;
  pending = false;
  spoken: MockUtterance[] = [];
  dropped: MockUtterance[] = [];
  cancelCount = 0;
  resumeCount = 0;
  /* iOS simulation */
  gesture = false;      // test sets true while "tapping"
  iosUnlocked = false;  // a gesture speak unlocks the session
  autoEnd = true;       // fire onstart, then onend shortly after
  onvoiceschanged: (() => void) | null = null;
  private listeners: Record<string, Array<() => void>> = {};
  getVoices() { return this.voices; }
  addEventListener(ev: string, cb: () => void) { (this.listeners[ev] ??= []).push(cb); }
  resume() { this.resumeCount += 1; }
  cancel() { this.cancelCount += 1; this.speaking = false; this.pending = false; }
  speak(u: MockUtterance) {
    if (!this.gesture && !this.iosUnlocked) { this.dropped.push(u); return; } // iOS silent drop
    if (this.gesture) this.iosUnlocked = true;
    this.spoken.push(u);
    this.speaking = true;
    setTimeout(() => {
      u.onstart?.();
      if (this.autoEnd) setTimeout(() => { this.speaking = false; u.onend?.(); }, 5);
    }, 0);
  }
}

let synth: MockSynth;
let store: Map<string, string>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  synth = new MockSynth();
  store = new Map();
  (globalThis as Record<string, unknown>).window = {
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockUtterance,
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    },
    setTimeout, clearTimeout, setInterval, clearInterval,
  };
  __resetVoiceStateForTests();
  setVoicePhrasesForTests([]); // dynamic device-voice path under test
  synth.voices = [{ lang: "ml-IN", name: "Malayalam", default: true }];
});

describe("iOS gesture unlock", () => {
  test("unlock inside a tap speaks a silent utterance once, then speech works outside gestures", async () => {
    synth.gesture = true;
    expect(unlockVoice()).toBe(true);
    expect(voiceUnlocked()).toBe(true);
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0]!.volume).toBe(0);
    expect(synth.resumeCount).toBeGreaterThan(0);
    expect(unlockVoice()).toBe(true); // idempotent
    expect(synth.spoken).toHaveLength(1);
    synth.gesture = false; // greeting/reply later, no gesture
    let ended = false;
    expect(speakMalayalam("കേൾക്കൂ മോനേ.", { onEnd: () => { ended = true; } })).toBe(true);
    await sleep(600);
    expect(synth.dropped).toHaveLength(0);
    expect(synth.spoken.length).toBeGreaterThan(1);
    expect(ended).toBe(true);
  });

  test("without unlock, iOS drops speech — but the queue still finishes via start-timeout", async () => {
    synth.gesture = false;
    let ended = false;
    speakMalayalam("കേൾക്കൂ മോനേ.", { startTimeoutMs: 30, onEnd: () => { ended = true; } });
    expect(synth.dropped).toHaveLength(1); // the old silent failure
    await sleep(700);
    expect(ended).toBe(true); // never stalls / speaking indicator clears
    expect(activeUtteranceCount()).toBe(0);
  });
});

describe("voice selection + fallback", () => {
  test("prefers a Malayalam voice", () => {
    const en = { lang: "en-US", name: "Samantha", default: true };
    const ml = { lang: "ml-IN", name: "Malayalam" };
    expect(pickVoiceForSpeech([en, ml])).toBe(ml);
  });

  test("no Malayalam voice: never wrong-language robot, clear message instead", async () => {
    synth.voices = [{ lang: "en-US", name: "Samantha", default: true }];
    synth.gesture = true;
    expect(hasMalayalamVoice()).toBe(false); // UI shows install hint
    let error = "";
    speakMalayalam("കേൾക്കൂ മോനേ.", { onError: (m) => { error = m; } });
    await sleep(600);
    expect(synth.spoken).toHaveLength(0);
    expect(error).toContain("മലയാളം ശബ്ദം ഇല്ല");
  });

  test("hasMalayalamVoice: null while loading, true when present", () => {
    synth.voices = [];
    expect(hasMalayalamVoice()).toBeNull();
    __resetVoiceStateForTests();
    synth.voices = [{ lang: "ml-IN", name: "Malayalam" }];
    expect(hasMalayalamVoice()).toBe(true);
  });

  test("pitch is clamped to an audible range", async () => {
    synth.gesture = true;
    speakMalayalam("തള്ളല്ലേ മോനേ.", { pitch: 0.1 });
    const u = synth.spoken[synth.spoken.length - 1]!;
    expect(u.pitch).toBeGreaterThanOrEqual(0.95); // crystal clear: near-natural pitch
    await sleep(600);
  });
});

describe("queue robustness", () => {
  test("idle speak never calls cancel() (iOS cancel-then-speak drop)", async () => {
    synth.gesture = true;
    speakMalayalam("കേൾക്കൂ മോനേ.");
    expect(synth.cancelCount).toBe(0);
    expect(synth.spoken).toHaveLength(1); // synchronous first burst
    await sleep(600);
  });

  test("utterances are retained until onend, bursts advance in order", async () => {
    synth.gesture = true;
    synth.autoEnd = false;
    let ended = false;
    speakMalayalam("കേൾക്കൂ മോനേ. ജാതകം നോക്കാം.", { onEnd: () => { ended = true; } });
    await sleep(20);
    expect(activeUtteranceCount()).toBe(1); // retained, not GC-able
    synth.spoken[0]!.onend?.();
    await sleep(700); // pause-after, then burst 2
    expect(synth.spoken.length).toBeGreaterThanOrEqual(2);
    expect(activeUtteranceCount()).toBe(1);
    synth.spoken[synth.spoken.length - 1]!.onend?.();
    await sleep(700);
    expect(ended).toBe(true);
    expect(activeUtteranceCount()).toBe(0);
  });

  test("missing onend: duration-timeout fallback advances and ends", async () => {
    synth.gesture = true;
    synth.autoEnd = false; // onstart fires, onend never does
    let ended = false;
    speakMalayalam("കേൾക്കൂ മോനേ.", { burstTimeoutMs: 40, onEnd: () => { ended = true; } });
    await sleep(800);
    expect(ended).toBe(true);
    expect(activeUtteranceCount()).toBe(0);
  });

  test("replacing live speech cancels once; stale callbacks are ignored (generation guard)", async () => {
    synth.gesture = true;
    synth.autoEnd = false;
    speakMalayalam("കേൾക്കൂ മോനേ.");
    await sleep(20);
    const first = synth.spoken[0]!;
    speakMalayalam("ജാതകം നോക്കാം.");
    expect(synth.cancelCount).toBe(1);
    await sleep(200);
    expect(synth.spoken.length).toBeGreaterThanOrEqual(2);
    first.onend?.(); // stale: must not advance/kill the new queue
    await sleep(50);
    expect(activeUtteranceCount()).toBe(1);
    stopSpeaking();
    expect(activeUtteranceCount()).toBe(0);
  });

  test("synth.resume() runs periodically while speaking (Chrome pause bug)", async () => {
    synth.gesture = true;
    synth.autoEnd = false;
    speakMalayalam("കേൾക്കൂ മോനേ.", { resumeIntervalMs: 20, burstTimeoutMs: 5000 });
    const before = synth.resumeCount;
    await sleep(90);
    expect(synth.resumeCount).toBeGreaterThan(before + 1);
    stopSpeaking();
  });
});

describe("voice preference", () => {
  test("ON by default and persists", () => {
    expect(getVoiceOn()).toBe(true);
    setVoiceOn(false);
    expect(getVoiceOn()).toBe(false);
    setVoiceOn(true);
    expect(getVoiceOn()).toBe(true);
  });
});
