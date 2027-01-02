/* Builds the exact AstroMitra app into ../pwa/ as a static bundle
 * GitHub Pages can serve (index.html + app.js + app.css).
 * Run: bun install && bun run build   (from app-src/) */
import tailwind from "bun-plugin-tailwind";
import { mkdir, writeFile, readFile, copyFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outdir = join(here, "..", "pwa");

const result = await Bun.build({
  entrypoints: [join(here, "src/main.tsx")],
  outdir,
  naming: { entry: "app.[ext]", chunk: "app-[name].[ext]", asset: "assets/[name].[ext]" },
  target: "browser",
  format: "iife",
  minify: true,
  sourcemap: "none",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [tailwind],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
for (const output of result.outputs) {
  console.log(output.path, output.size, "bytes");
}

/* index.html from the template in app-src/ (same head as the Space). */
const template = await readFile(join(here, "index.html"), "utf8");
await mkdir(outdir, { recursive: true });
await writeFile(join(outdir, "index.html"), template);
console.log("wrote", join(outdir, "index.html"));
/* Lazy-loaded pre-recorded neural voice bank (keeps main bundle lean). */
await copyFile(join(here, "voice-bank.js"), join(outdir, "voice-bank.0.13.1.js"));
console.log("wrote", join(outdir, "voice-bank.0.13.1.js"));
