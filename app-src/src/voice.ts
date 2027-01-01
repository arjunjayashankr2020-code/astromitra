/* Guruji voice: Malayalam text-to-speech + Malayalam voice input.
 * Web Speech API only, fully guarded — if the device has no Malayalam
 * voice or no recognition, everything degrades gracefully to text.
 * TTS is ml-IN only: Guruji speaks only Malayalam. */

export interface VoiceLike { lang: string; name: string; default?: boolean }

/** Pick the best Malayalam voice; null when the device has none. */
export function pickMalayalamVoice<T extends VoiceLike>(voices: T[]): T | null {
  const ml = voices.filter((v) => /^ml([-_]|$)/i.test(v.lang));
  if (!ml.length) return null;
  return ml.find((v) => /ml[-_]IN/i.test(v.lang)) ?? ml[0] ?? null;
}

/** Strip markdown/emoji/symbols that sound bad read aloud. */
export function cleanForSpeech(text: string): string {
  return text
    .replace(/[*_#>`~]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const ttsSupported = (): boolean =>
  typeof window !== "undefined" && "speechSynthesis" in window &&
  typeof window.SpeechSynthesisUtterance === "function";

export const recognitionSupported = (): boolean =>
  typeof window !== "undefined" &&
  Boolean((window as unknown as Record<string, unknown>).SpeechRecognition ||
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition);

let speaking = false;
export const isSpeaking = () => speaking;

export function stopSpeaking(): void {
  try {
    if (ttsSupported()) window.speechSynthesis.cancel();
  } catch { /* guarded */ }
  speaking = false;
}

/** Speak Malayalam text. Returns false when TTS is unavailable. */
export function speakMalayalam(
  text: string,
  opts: { onStart?: () => void; onEnd?: () => void; rate?: number } = {},
): boolean {
  const clean = cleanForSpeech(text);
  if (!clean || !ttsSupported()) return false;
  try {
    const synth = window.speechSynthesis;
    const utter = new window.SpeechSynthesisUtterance(clean);
    utter.lang = "ml-IN";
    const voice = pickMalayalamVoice(synth.getVoices());
    if (voice) utter.voice = voice;
    utter.rate = opts.rate ?? 0.96;
    utter.pitch = 0.92;
    utter.onstart = () => { speaking = true; opts.onStart?.(); };
    utter.onend = () => { speaking = false; opts.onEnd?.(); };
    utter.onerror = () => { speaking = false; opts.onEnd?.(); };
    synth.speak(utter);
    return true;
  } catch {
    speaking = false;
    return false;
  }
}

export interface RecognitionHandle { stop: () => void }

/** Listen for Malayalam speech; interim + final transcripts via callback. */
export function listenMalayalam(opts: {
  onResult: (transcript: string, isFinal: boolean) => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
}): RecognitionHandle | null {
  if (!recognitionSupported()) return null;
  try {
    const Ctor = ((window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as
      new () => {
        lang: string; interimResults: boolean; continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
        onend: (() => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        start: () => void; stop: () => void;
      };
    const rec = new Ctor();
    rec.lang = "ml-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      let transcript = "";
      let isFinal = false;
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r?.[0]) transcript += r[0].transcript;
        if (r?.isFinal) isFinal = true;
      }
      if (transcript.trim()) opts.onResult(transcript.trim(), isFinal);
    };
    rec.onend = () => opts.onEnd?.();
    rec.onerror = (e) => { opts.onError?.(e.error ?? "recognition_error"); opts.onEnd?.(); };
    rec.start();
    return { stop: () => { try { rec.stop(); } catch { /* guarded */ } } };
  } catch {
    return null;
  }
}
