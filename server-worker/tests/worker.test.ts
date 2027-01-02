import { describe, expect, test } from "bun:test";
import { handle, issueSession, costLog } from "../src/index";
const origin = { origin: "https://arjunjayashankr2020-code.github.io", "content-type": "application/json" };
async function call(path: string, body: any, env: any = {}, token?: string) {
  const t = token ?? await issueSession(env, "dev1", body.__minutes ?? 30);
  return handle(new Request(`https://w${path}`, { method: "POST",
    headers: { ...origin, authorization: `Bearer ${t}` }, body: JSON.stringify(body) }), env);
}
describe("worker demo", () => {
  test("health demo, origin blocked", async () => {
    expect((await (await handle(new Request("https://w/health", { headers: origin }), {})).json()).mode).toBe("demo");
    expect((await handle(new Request("https://w/health", { headers: { origin: "https://evil.example" } }), {})).status).toBe(403);
  });
  test("chat demo, minutes counted, cost log no text", async () => {
    const r = await (await call("/chat", { text: "രഹസ്യം ജോലി", offlineAnswer: "ജോലി കാര്യം നോക്കാം." })).json();
    expect(r.ok).toBe(true); expect(r.provider).toBe("demo"); expect(r.minutesRemaining).toBe(29);
    expect(JSON.stringify(costLog)).not.toContain("രഹസ്യം");
  });
  test("minutes finished refused, safety bypasses, kill switch", async () => {
    expect((await call("/chat", { text: "ജോലി", __minutes: 0 })).status).toBe(402);
    const s = await (await call("/chat", { text: "എനിക്ക് മരിക്കണം", __minutes: 0 })).json();
    expect(s.reply).toContain("14416");
    expect((await call("/chat", { text: "ഹായ്" }, { AI_ENABLED: "false" })).status).toBe(503);
    expect((await call("/tts", { text: "ഹായ്" }, { VOICE_ENABLED: "false" })).status).toBe(503);
  });
  test("facts mismatch falls back, tts/stt demo 501", async () => {
    const r = await (await call("/chat", { text: "ദശ", facts: { antarEnd: "2028-07-11" }, offlineAnswer: "ശരിയായ ഉത്തരം 2028." })).json();
    expect(r.reply).toContain("2028");
    expect((await call("/tts", { text: "നമസ്കാരം" })).status).toBe(501);
  });
  test("invalid session 401", async () => {
    expect((await call("/chat", { text: "ഹായ്" }, {}, "bad.token")).status).toBe(401);
  });
});
