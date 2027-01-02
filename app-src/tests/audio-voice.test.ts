/* Guruji real-audio voice tests (v0.11.2) — mock HTMLAudioElement.
 * Run: cd app-src && bun test tests/audio-voice.test.ts
 *
 * Primary path must be MP3 audio chunks (Google Translate TTS ml),
 * first play() synchronous inside the tap, sequential queue on ONE
 * reused element, fallback audio -> speechSynthesis -> Malayalam
 * error hint, never silent. */
import { beforeEach, describe, expect, test } from "bun:test";
import {
  VOICE_ERROR_ML, __resetVoiceStateForTests, cachedChunkUrlCount, chunkForSpeech,
  getDeviceVoiceOnly, preloadSpeech, setDeviceVoiceOnly, speakMalayalam,
  stopSpeaking, ttsChunkUrl, unlockVoice, voiceUnlocked,
} from "../src/voice";

class MockAudio {
  static instances: MockAudio[] = [];
  static mode: "ok" | "reject" | "error" | "hang" | "noend" = "ok";
  src = ""; preload = ""; playbackRate = 1; currentTime = 5; paused = true;
  preservePitch = true;
  playCount = 0; pauseCount = 0; loadCount = 0;
  playedSrcs: string[] = [];
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onplaying: (() => void) | null = null;
  oncanplay: (() => void) | null = null;
  constructor(src?: string) { if (src) this.src = src; MockAudio.instances.push(this); }
  load() { this.loadCount += 1; }
  pause() { this.pauseCount += 1; this.paused = true; }
  play(): Promise<void> {
    this.playCount += 1;
    this.playedSrcs.push(this.src);
    this.paused = false;
    if (MockAudio.mode === "reject") return Promise.reject(new Error("NotAllowedError"));
    if (MockAudio.mode === "error") {
      setTimeout(() => this.onerror?.(), 0);
      return Promise.resolve();
    }
    if (MockAudio.mode === "hang") return Promise.resolve(); // never plays
    setTimeout(() => {
      this.onplaying?.();
      if (MockAudio.mode === "ok") setTimeout(() => this.onended?.(), 5);
    }, 0);
    return Promise.resolve();
  }
}

class MockUtterance {
  lang = ""; voice: unknown = null; rate = 1; pitch = 1; volume = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}

class MockSynth {
  voices = [{ lang: "ml-IN", name: "Malayalam", default: true }];
  speaking = false; pending = false;
  spoken: MockUtterance[] = [];
  drop = false; // iOS silent drop: no onstart ever
  onvoiceschanged: (() => void) | null = null;
  getVoices() { return this.voices; }
  addEventListener() {}
  resume() {}
  cancel() { this.speaking = false; this.pending = false; }
  speak(u: MockUtterance) {
    this.spoken.push(u);
    if (this.drop) return;
    this.speaking = true;
    setTimeout(() => { u.onstart?.(); setTimeout(() => { this.speaking = false; u.onend?.(); }, 5); }, 0);
  }
}

let synth: MockSynth;
let store: Map<string, string>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const shared = () => MockAudio.instances[0]!;

beforeEach(() => {
  synth = new MockSynth();
  store = new Map();
  MockAudio.instances = [];
  MockAudio.mode = "ok";
  (globalThis as Record<string, unknown>).window = {
    Audio: MockAudio,
    speechSynthesis: synth,
    SpeechSynthesisUtterance: MockUtterance,
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    },
    setTimeout, clearTimeout, setInterval, clearInterval,
  };
  __resetVoiceStateForTests();
});

describe("chunking for audio TTS", () => {
  test("chunks are <=180 chars, first <=120, at sentence boundaries", () => {
    const sentence = "കേൾക്കൂ മോനേ, ശനി തുലാം രാശിയിൽ പത്താം ഭാവത്തിൽ ഇരിക്കുന്നു, അതാണ് കണക്ക്, ചുമ്മാ പറയുന്നതല്ല.";
    const chunks = chunkForSpeech(Array(6).fill(sentence).join(" "));
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0]!.length).toBeLessThanOrEqual(120);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(180);
    expect(chunks.join(" ")).toContain("ശനി തുലാം രാശിയിൽ");
  });

  test("one long sentence splits at clauses/words, never over cap", () => {
    const long = `കേൾക്കൂ മോനേ, ${"ജാതകത്തിൽ ഗ്രഹങ്ങൾ ഓരോ ഭാവത്തിലും ഇരിക്കുന്നത് നോക്കി, ".repeat(12)}അതാണ് കാര്യം.`;
    const chunks = chunkForSpeech(long);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(180);
  });

  test("Manglish is transliterated and numbers spoken before chunking", () => {
    const chunks = chunkForSpeech("Kelkku mone, shani 10-aam bhaavathil aanu, ketto?");
    const joined = chunks.join(" ");
    expect(joined).toContain("കേൾക്കൂ");
    expect(joined).not.toContain("kelkku");
    expect(joined).not.toMatch(/\d/);
  });

  test("chunk URL is the verified Malayalam MP3 endpoint, cached", () => {
    const url = ttsChunkUrl("കേൾക്കൂ മോനേ.");
    expect(url).toStartWith("https://translate.google.com/translate_tts?ie=UTF-8&tl=ml&client=tw-ob&q=");
    expect(decodeURIComponent(url.split("q=")[1]!)).toBe("കേൾക്കൂ മോനേ.");
    expect(ttsChunkUrl("കേൾക്കൂ മോനേ.")).toBe(url);
    expect(cachedChunkUrlCount()).toBe(1);
  });
});

describe("audio queue", () => {
  test("first play() is synchronous inside the tap; natural rate, pitch preserved", async () => {
    let started = false;
    const ok = speakMalayalam("കേൾക്കൂ മോനേ, ഗുരുജി ഇവിടെയുണ്ട്.", { onStart: () => { started = true; } });
    // No await yet: this is still the tap handler's tick.
    expect(ok).toBe(true);
    expect(started).toBe(true); // speaking indicator immediately
    expect(shared().playCount).toBe(1);
    expect(shared().src).toContain("translate_tts");
    expect(shared().playbackRate).toBeCloseTo(1);
    expect(shared().preservePitch).toBe(true);
    expect(synth.spoken).toHaveLength(0); // device voice NOT primary
    await sleep(300);
  });

  test("chunks play sequentially on the one reused element, in order", async () => {
    const sentence = "കേൾക്കൂ മോനേ, ശനി തുലാം രാശിയിൽ പത്താം ഭാവത്തിൽ ഇരിക്കുന്നു, അതാണ് കണക്ക്, ചുമ്മാ പറയുന്നതല്ല.";
    const text = Array(4).fill(sentence).join(" ");
    const chunks = chunkForSpeech(text);
    let ended = false;
    speakMalayalam(text, { onEnd: () => { ended = true; } });
    await sleep(160 * chunks.length + 600);
    expect(ended).toBe(true);
    expect(shared().playedSrcs).toEqual(chunks.map((c) => ttsChunkUrl(c)));
    expect(synth.spoken).toHaveLength(0);
  });

  test("stopSpeaking pauses and resets the element; queue does not advance", async () => {
    MockAudio.mode = "noend";
    speakMalayalam("കേൾക്കൂ മോനേ, ഗുരുജി ഇവിടെയുണ്ട്. ജാതകം നോക്കാം മോനേ.");
    await sleep(20);
    stopSpeaking();
    expect(shared().pauseCount).toBeGreaterThan(0);
    expect(shared().currentTime).toBe(0);
    const plays = shared().playCount;
    await sleep(300);
    expect(shared().playCount).toBe(plays);
  });

  test("playing but no onended: duration timeout advances and ends", async () => {
    MockAudio.mode = "noend";
    let ended = false;
    speakMalayalam("കേൾക്കൂ മോനേ.", { burstTimeoutMs: 40, onEnd: () => { ended = true; } });
    await sleep(500);
    expect(ended).toBe(true);
  });

  test("preloadSpeech warms the greeting MP3 without playing it", () => {
    expect(preloadSpeech("നമസ്കാരം മോനേ, വരൂ ഇരിക്കൂ.")).toBe(true);
    expect(shared().src).toContain("translate_tts");
    expect(shared().preload).toBe("auto");
    expect(shared().loadCount).toBeGreaterThan(0);
    expect(shared().playCount).toBe(0); // no autoplay attempt
  });

  test("unlockVoice primes the shared element with a silent clip in the tap", async () => {
    expect(unlockVoice()).toBe(true);
    expect(shared().playCount).toBe(1);
    expect(shared().src).toStartWith("data:audio/wav");
    await sleep(20);
    expect(voiceUnlocked()).toBe(true);
    // A later reply reuses the same (now unlocked) element.
    speakMalayalam("കേൾക്കൂ മോനേ.");
    expect(shared().src).toContain("translate_tts");
    await sleep(300);
  });
});

describe("fallback chain — never silent", () => {
  test("audio error falls back to device speechSynthesis", async () => {
    MockAudio.mode = "error";
    let error = "";
    let ended = false;
    speakMalayalam("കേൾക്കൂ മോനേ.", {
      onError: (m) => { error = m; }, onEnd: () => { ended = true; },
    });
    await sleep(900);
    expect(synth.spoken.length).toBeGreaterThan(0);
    expect(error).toBe("");
    expect(ended).toBe(true);
  });

  test("play() rejection (iOS gesture block) falls back to device voice", async () => {
    MockAudio.mode = "reject";
    speakMalayalam("കേൾക്കൂ മോനേ.");
    await sleep(900);
    expect(synth.spoken.length).toBeGreaterThan(0);
  });

  test("audio never starts (network hang): start timeout falls back", async () => {
    MockAudio.mode = "hang";
    speakMalayalam("കേൾക്കൂ മോനേ.", { audioStartTimeoutMs: 30 });
    await sleep(900);
    expect(synth.spoken.length).toBeGreaterThan(0);
  });

  test("both paths fail: Malayalam error hint + onEnd, not silence", async () => {
    MockAudio.mode = "error";
    synth.drop = true; // device voice silently drops too
    let error = "";
    let ended = false;
    speakMalayalam("കേൾക്കൂ മോനേ.", {
      startTimeoutMs: 30,
      onError: (m) => { error = m; }, onEnd: () => { ended = true; },
    });
    await sleep(900);
    expect(error).toBe(VOICE_ERROR_ML);
    expect(ended).toBe(true);
  });
});

describe("device-voice-only preference", () => {
  test("off by default, persists, and skips audio/network entirely", async () => {
    expect(getDeviceVoiceOnly()).toBe(false);
    setDeviceVoiceOnly(true);
    expect(getDeviceVoiceOnly()).toBe(true);
    speakMalayalam("കേൾക്കൂ മോനേ.");
    expect(MockAudio.instances).toHaveLength(0); // no TTS request at all
    expect(synth.spoken.length).toBeGreaterThan(0);
    await sleep(700);
    setDeviceVoiceOnly(false);
    expect(getDeviceVoiceOnly()).toBe(false);
  });
});
