# AstroMitra Stage 2–4 setup — what Arjun must provide

Stage 1 (v0.12.0) needs no keys. For the AI brain + human voice + live calls:

## Accounts / keys needed (never paste keys in chat or repo — server secrets only)
1. **Cloudflare account** (free) — Worker backend `server-worker/` + KV/D1 for sessions/minutes. Arjun creates account; `wrangler login` on his machine or CI token as secret.
2. **Sarvam AI account** — dashboard.sarvam.ai → API key (`api-subscription-key` header).
   - TTS: `POST https://api.sarvam.ai/text-to-speech`, model `bulbul:v3` (ml-IN recommended male speaker: `shubh`) or `bulbul:v4-flash`; streaming `POST /text-to-speech/stream`. Current docs: docs.sarvam.ai (checked 2027-01-02). Pay-as-you-go reported ~₹3/1,000 chars Bulbul v3, ~₹2 v4 Flash (verify on pricing page before launch).
   - STT: Saaras v4 (Saarika v2.5 deprecated), `POST https://api.sarvam.ai/speech-to-text`, ml-IN, REST audio ≤30s, formats incl. WebM/MP4/AAC/OGG. Reported ~₹0.49/min pay-as-you-go.
3. **LLM provider key** for Guruji's brain (choose after Malayalam comparison): Sarvam LLM, or OpenAI/Anthropic/Google. Model name will be config, not hardcoded.
4. **OTP provider** (MSG91/Twilio/Firebase) + DLT sender/template for real login — backend must own minutes before paid AI/voice.
5. **Razorpay** merchant KYC + keys + GSTIN for real payments (existing launch gap).
6. Optional voice alternatives: ElevenLabs key, Azure Speech key (ml-IN-MidhunNeural) for the voice test page comparison.

## Commands (Stage 2, after accounts exist)
```
cd server-worker && npm i && npx wrangler login
npx wrangler secret put SARVAM_API_KEY
npx wrangler secret put LLM_API_KEY
npx wrangler secret put SESSION_SIGNING_SECRET
npx wrangler deploy
```
Daily spend cap, per-device rate limit, origin allowlist (GitHub Pages origin only), 12s timeout, cost log (no message text), admin kill-switch for AI/voice — all server-side.

## Cost protection (must ship with Stage 2)
Real OTP login, signed session, server-counted minutes; `/chat` `/tts` `/stt` refused when minutes finished; safety replies always free.
