#!/usr/bin/env python3
"""Regenerate app-src/voice-bank.js: pre-recorded neural Malayalam
phrase bank for Guruji (demo). Requires: pip install edge-tts, ffmpeg.
Voice ml-IN-MidhunNeural (male), rate -5%, pitch -2Hz, 24kbps mono.
Phrases live in tools/voice-phrases.json. Bump VOICE_BANK_FILE in
app-src/src/voice.ts + build.mjs copy target when the version changes."""
import asyncio, base64, json, os, subprocess, sys, tempfile
import edge_tts

PHRASES = json.load(open(os.path.join(os.path.dirname(__file__), "voice-phrases.json")))

async def one(pid, text, tmp):
    raw, out = f"{tmp}/{pid}.raw.mp3", f"{tmp}/{pid}.mp3"
    await edge_tts.Communicate(text, "ml-IN-MidhunNeural", rate="-5%", pitch="-2Hz").save(raw)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", raw, "-ac", "1", "-ar", "24000",
                    "-codec:a", "libmp3lame", "-b:a", "24k", out], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-i", out, "-f", "null", "-"], check=True)  # decode check
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
                                         "format=duration", "-of", "csv=p=0", out]))
    return pid, text, out, dur, os.path.getsize(out)

async def main():
    with tempfile.TemporaryDirectory() as tmp:
        sem = asyncio.Semaphore(6)
        async def wrap(p):
            async with sem:
                return await one(p[0], p[1], tmp)
        results = await asyncio.gather(*[wrap(p) for p in PHRASES])
        lines = ["/* Guruji pre-recorded neural demo voice bank — generated locally with",
                 " * edge-tts, voice ml-IN-MidhunNeural (male), rate -5%, pitch -2Hz,",
                 " * re-encoded 24kbps mono 24kHz MP3, embedded as data URIs and lazy-",
                 " * loaded only when voice is first used, so the main bundle stays lean.",
                 " * No third-party voice endpoint at runtime. Production: Sarvam /tts.",
                 " * Regenerate: python3 tools/gen-voice-bank.py */",
                 "window.__GURUJI_VOICE_BANK__ = ["]
        for pid, text, out, dur, size in results:
            b64 = base64.b64encode(open(out, "rb").read()).decode()
            lines.append(f'{{id:{json.dumps(pid)},text:{json.dumps(text, ensure_ascii=False)},src:"data:audio/mpeg;base64,{b64}"}},')
            print(pid, f"{dur:.2f}s", size)
        lines.append("];")
        dest = os.path.join(os.path.dirname(__file__), "..", "app-src", "voice-bank.js")
        open(dest, "w").write("\n".join(lines) + "\n")
        print("TOTAL", len(results), f"{sum(r[3] for r in results):.1f}s",
              sum(r[4] for r in results), "bytes")

if __name__ == "__main__":
    asyncio.run(main())
