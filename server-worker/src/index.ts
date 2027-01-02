/* AstroMitra server-worker (Stage 2/3). DEMO MODE by default: no keys
 * -> deterministic demo provider, zero cost. Production: set secrets
 * (wrangler secret put ...) — keys NEVER in repo/app/APK.
 * Endpoints: POST /session /chat /tts /stt, GET /health.
 * Cost protection: signed session, server-counted minutes (in-memory
 * in demo; KV/D1 in production), origin allowlist, per-device rate
 * limit, daily spend cap, 12s timeout, admin kill switches
 * (AI_ENABLED/VOICE_ENABLED env), cost log without message text.
 * Safety replies always work, even with no minutes / AI disabled. */

export interface Env {
  ALLOWED_ORIGIN?: string; AI_ENABLED?: string; VOICE_ENABLED?: string;
  LLM_MODEL?: string; LLM_API_KEY?: string; LLM_BASE_URL?: string;
  SARVAM_API_KEY?: string; ELEVENLABS_API_KEY?: string; AZURE_SPEECH_KEY?: string;
  SESSION_SIGNING_SECRET?: string; DAILY_SPEND_CAP_PAISE?: string;
}
export const SYSTEM_PROMPT = `You are Guruji, AstroMitra's digital Kerala Jyotisham guide. Answer first, short spoken Malayalam (Manglish to Manglish), 70 words max, one chart reason from FACTS only, never invent positions/dates, live facts: say you cannot see them, no teasing when sad/ill/grieving, digital astrologer if asked, never predict death or promise results.`;

const SAFETY_RE = /മരിക്കണം|ജീവിക്കാൻ തോന്നുന്നില്ല|ആത്മഹത്യ|marikkanam|jeevikkanda|suicide|kill myself|want to die/i;
const SAFETY_REPLY = "ഞാൻ ഇവിടെയുണ്ട്. ഇപ്പോൾ നിങ്ങൾ സുരക്ഷിതരാണോ? കൂടെ ആരെങ്കിലും ഉണ്ടോ? Tele-MANAS 14416 (സൗജന്യം, 24x7) അല്ലെങ്കിൽ 112 വിളിക്കൂ.";

const minutesStore = new Map<string, number>(); // demo; prod KV/D1
const rateStore = new Map<string, number[]>();
export const costLog: Array<Record<string, unknown>> = [];
let spentTodayPaise = 0;

async function sign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function issueSession(env: Env, deviceId: string, minutes = 30): Promise<string> {
  const secret = env.SESSION_SIGNING_SECRET ?? "demo-only-secret-change-in-production";
  const payload = btoa(JSON.stringify({ deviceId, exp: Date.now() + 86400000 }));
  minutesStore.set(deviceId, minutes);
  return `${payload}.${await sign(payload, secret)}`;
}
async function verifySession(env: Env, token: string): Promise<string | null> {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const secret = env.SESSION_SIGNING_SECRET ?? "demo-only-secret-change-in-production";
  if (await sign(payload, secret) !== sig) return null;
  try {
    const data = JSON.parse(atob(payload));
    if (data.exp < Date.now()) return null;
    return String(data.deviceId);
  } catch { return null; }
}
function rateLimited(deviceId: string): boolean {
  const now = Date.now();
  const hits = (rateStore.get(deviceId) ?? []).filter((t) => now - t < 60000);
  hits.push(now); rateStore.set(deviceId, hits);
  return hits.length > 30;
}
async function withTimeout<T>(p: Promise<T>, ms = 12000): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
}
export function validateFacts(reply: string, facts: any): boolean {
  if (!facts) return true;
  const years = reply.match(/\b20\d{2}\b/g) ?? [];
  return years.every((y: string) => !facts.antarEnd || String(facts.antarEnd).startsWith(y));
}

/* Provider adapters: inactive without keys (demo provider answers). */
async function llmChat(env: Env, body: any): Promise<string | null> {
  if (!env.LLM_API_KEY) return null;
  const res = await withTimeout(fetch(env.LLM_BASE_URL ?? "https://api.sarvam.ai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.LLM_API_KEY}` },
    body: JSON.stringify({
      model: env.LLM_MODEL ?? "sarvam-m",
      messages: [{ role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `FACTS:${JSON.stringify(body.facts ?? null)}\n${(body.messages ?? []).slice(-20).map((m: any) => `${m.role}: ${m.text}`).join("\n")}` }],
    }),
  }));
  const data: any = await res.json();
  return data?.choices?.[0]?.message?.content ?? null;
}
async function neuralTts(env: Env, text: string): Promise<ArrayBuffer | null> {
  if (env.SARVAM_API_KEY) {
    const res = await withTimeout(fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "content-type": "application/json", "api-subscription-key": env.SARVAM_API_KEY },
      body: JSON.stringify({ text, target_language_code: "ml-IN", model: "bulbul:v3", speaker: "shubh", pace: 0.95 }),
    }));
    const data: any = await res.json();
    const b64 = data?.audios?.[0];
    if (b64) return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
  }
  if (env.AZURE_SPEECH_KEY) {
    const res = await withTimeout(fetch("https://centralindia.tts.speech.microsoft.com/cognitiveservices/v1", {
      method: "POST",
      headers: { "Ocp-Apim-Subscription-Key": env.AZURE_SPEECH_KEY, "content-type": "application/ssml+xml", "x-microsoft-outputformat": "audio-24khz-48kbitrate-mono-mp3" },
      body: `<speak version="1.0" xml:lang="ml-IN"><voice name="ml-IN-MidhunNeural">${text}</voice></speak>`,
    }));
    if (res.ok) return res.arrayBuffer();
  }
  if (env.ELEVENLABS_API_KEY) {
    const res = await withTimeout(fetch("https://api.elevenlabs.io/v1/text-to-speech/ml-demo-voice", {
      method: "POST",
      headers: { "content-type": "application/json", "xi-api-key": env.ELEVENLABS_API_KEY },
      body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
    }));
    if (res.ok) return res.arrayBuffer();
  }
  return null;
}
async function stt(env: Env, audio: ArrayBuffer): Promise<string | null> {
  if (!env.SARVAM_API_KEY) return null;
  const form = new FormData();
  form.append("file", new Blob([audio]), "audio.webm");
  form.append("model", "saaras:v4");
  form.append("language_code", "ml-IN");
  const res = await withTimeout(fetch("https://api.sarvam.ai/speech-to-text", {
    method: "POST", headers: { "api-subscription-key": env.SARVAM_API_KEY }, body: form,
  }));
  const data: any = await res.json();
  return data?.transcript ?? null;
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const origin = req.headers.get("origin") ?? "";
  const allowed = env.ALLOWED_ORIGIN ?? "https://arjunjayashankr2020-code.github.io";
  const cors = { "access-control-allow-origin": allowed, "access-control-allow-headers": "content-type,authorization", "access-control-allow-methods": "POST,GET,OPTIONS" };
  const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj),
    { status, headers: { "content-type": "application/json", ...cors } });
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (origin && origin !== allowed && !origin.startsWith("http://localhost")) return json({ error: "origin_not_allowed" }, 403);
  if (url.pathname === "/health") return json({ ok: true, mode: env.LLM_API_KEY ? "production" : "demo" });

  const body: any = req.method === "POST" && (req.headers.get("content-type") ?? "").includes("json")
    ? await req.json().catch(() => ({})) : {};
  if (url.pathname === "/session") {
    const deviceId = String(body.deviceId ?? "demo-device");
    return json({ token: await issueSession(env, deviceId, Number(body.minutes ?? 30)), mode: "demo" });
  }
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const deviceId = await verifySession(env, token);
  if (!deviceId) return json({ error: "invalid_session" }, 401);
  if (rateLimited(deviceId)) return json({ error: "rate_limited" }, 429);
  const cap = Number(env.DAILY_SPEND_CAP_PAISE ?? 100000);
  const minutes = minutesStore.get(deviceId) ?? 0;
  const text = String(body.text ?? body.messages?.at(-1)?.text ?? "");
  const isSafety = SAFETY_RE.test(text);

  if (url.pathname === "/chat") {
    if (isSafety) return json({ ok: true, reply: SAFETY_REPLY, safety: "crisis", provider: "safety" });
    if (env.AI_ENABLED === "false") return json({ ok: false, error: "ai_disabled" }, 503);
    if (minutes <= 0) return json({ ok: false, error: "minutes_finished" }, 402);
    if (spentTodayPaise >= cap) return json({ ok: false, error: "daily_cap" }, 429);
    let reply = await llmChat(env, body).catch(() => null);
    let provider = reply ? "llm" : "demo";
    if (!reply) reply = String(body.offlineAnswer ?? "നമസ്കാരം. പറയൂ, എന്താണ് കാര്യം? (ഡെമോ)");
    if (!validateFacts(reply, body.facts)) {
      reply = await llmChat(env, body).catch(() => null) ?? String(body.offlineAnswer ?? "അത് ഉറപ്പിച്ച് പറയാൻ പറ്റില്ല.");
      provider = "fallback";
    }
    minutesStore.set(deviceId, minutes - 1);
    const est = provider === "demo" ? 0 : 50;
    spentTodayPaise += est;
    costLog.push({ at: Date.now(), provider, charsIn: text.length, charsOut: reply.length, estCostPaise: est });
    return json({ ok: true, reply, provider, minutesRemaining: minutes - 1 });
  }
  if (url.pathname === "/tts") {
    if (env.VOICE_ENABLED === "false") return json({ ok: false, error: "voice_disabled" }, 503);
    if (!isSafety && minutes <= 0) return json({ ok: false, error: "minutes_finished" }, 402);
    const audio = await neuralTts(env, text).catch(() => null);
    if (!audio) return json({ ok: false, error: "demo_no_neural_voice", hint: "device voice fallback" }, 501);
    return new Response(audio, { headers: { "content-type": "audio/mpeg", ...cors } });
  }
  if (url.pathname === "/stt") {
    if (env.VOICE_ENABLED === "false") return json({ ok: false, error: "voice_disabled" }, 503);
    if (minutes <= 0) return json({ ok: false, error: "minutes_finished" }, 402);
    const transcript = await stt(env, await req.arrayBuffer()).catch(() => null);
    if (!transcript) return json({ ok: false, error: "demo_no_stt", hint: "browser recognition fallback" }, 501);
    if (SAFETY_RE.test(transcript)) return json({ ok: true, transcript, safety: "crisis", reply: SAFETY_REPLY });
    return json({ ok: true, transcript });
  }
  return json({ error: "not_found" }, 404);
}
export default { fetch: (req: Request, env: Env) => handle(req, env) };
