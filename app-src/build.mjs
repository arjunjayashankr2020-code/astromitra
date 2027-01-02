/* Builds the exact AstroMitra app into ../pwa/ as a static bundle
 * GitHub Pages can serve. Run: bun install && bun run build (from app-src/)
 *
 * Release stamping (QA 0.13.2): APP_RELEASE.version in server/catalog.ts is
 * the single source. This build FAILS if package.json or voice.ts disagree,
 * and stamps every release artifact from that one value: versioned
 * app.<v>.js/.css, voice-bank.<v>.js, index.html refs, pwa/version.json
 * (notes = whatsNew.ml) and sw.js CACHE + shell list. No manual copies. */
import tailwind from "bun-plugin-tailwind";
import { mkdir, writeFile, readFile, copyFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outdir = join(here, "..", "pwa");

const catalog = await readFile(join(here, "server/catalog.ts"), "utf8");
const version = catalog.match(/APP_RELEASE = \{\s*\n\s*version: "([\d.]+)"/)?.[1];
const whatsNewMl = catalog.match(/whatsNew: \{\s*\n\s*ml: "([^"]+)"/)?.[1];
if (!version || !whatsNewMl) throw new Error("APP_RELEASE version/whatsNew.ml not found in server/catalog.ts");
const pkg = JSON.parse(await readFile(join(here, "package.json"), "utf8"));
if (pkg.version !== version) throw new Error(`package.json version ${pkg.version} != APP_RELEASE ${version}`);
const voiceTs = await readFile(join(here, "src/voice.ts"), "utf8");
if (!voiceTs.includes(`VOICE_BANK_FILE = "voice-bank.${version}.js"`))
  throw new Error(`src/voice.ts VOICE_BANK_FILE must be voice-bank.${version}.js`);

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
await mkdir(outdir, { recursive: true });

/* Versioned copies the page/SW actually load (cache-busting per release). */
await copyFile(join(outdir, "app.js"), join(outdir, `app.${version}.js`));
await copyFile(join(outdir, "app.css"), join(outdir, `app.${version}.css`));
console.log("wrote", join(outdir, `app.${version}.js`), "+", `app.${version}.css`);

/* index.html from the template in app-src/, refs stamped to this version. */
const template = (await readFile(join(here, "index.html"), "utf8"))
  .replace(/app\.[\d.]+\.(js|css)/g, `app.${version}.$1`);
await writeFile(join(outdir, "index.html"), template);
console.log("wrote", join(outdir, "index.html"));

/* Lazy-loaded pre-recorded neural voice bank (keeps main bundle lean). */
await copyFile(join(here, "voice-bank.js"), join(outdir, `voice-bank.${version}.js`));
console.log("wrote", join(outdir, `voice-bank.${version}.js`));

/* Update signal + service worker cache, stamped from the same version. */
await writeFile(join(outdir, "version.json"),
  JSON.stringify({ version, notes: whatsNewMl }, null, 2) + "\n");
console.log("wrote", join(outdir, "version.json"), version);
const swPath = join(outdir, "sw.js");
const sw = (await readFile(swPath, "utf8"))
  .replace(/const CACHE = "astromitra-v[\d.]+";/, `const CACHE = "astromitra-v${version}";`)
  .replace(/app\.[\d.]+\.(js|css)/g, `app.${version}.$1`);
await writeFile(swPath, sw);
console.log("stamped", swPath, "CACHE astromitra-v" + version);
