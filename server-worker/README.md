# AstroMitra server-worker — Stage 2/3 (DEMO mode default)
No keys = demo provider, zero cost. Endpoints POST /session /chat /tts /stt, GET /health.
Origin allowlist, rate limit, daily cap, 12s timeout, signed session, server minutes
(in-memory demo; KV/D1 production), admin kill switches AI_ENABLED/VOICE_ENABLED,
cost log without message text, safety always bypasses minutes/kill switch.
Adapters coded, inactive without secrets: LLM (model=LLM_MODEL config), Sarvam Bulbul
ml-IN shubh pace 0.95, Azure ml-IN-MidhunNeural, ElevenLabs, Sarvam Saaras STT.
## Go real
1. Cloudflare account; cd server-worker && npx wrangler login
2. npx wrangler secret put LLM_API_KEY / SARVAM_API_KEY / SESSION_SIGNING_SECRET
   (optional ELEVENLABS_API_KEY, AZURE_SPEECH_KEY)
3. npx wrangler deploy; set app backend URL (localStorage astromitra-backend-url)
4. Production still needs: real OTP+DLT, Razorpay+GSTIN, KV/D1 minutes, per-account data.
Never put keys in repo/app/APK.
