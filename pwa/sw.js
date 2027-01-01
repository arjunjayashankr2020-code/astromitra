/* AstroMitra service worker (Android PWA + browser).
   Production-hosting source: serve this file at the site root as /sw.js
   and register it there (the Muse artifact bundler ships one JS bundle,
   so it cannot be served separately from the Space — see pwa.tsx).
   Activation on AstroMitra's own domain / Play TWA, in the page:
     if ("serviceWorker" in navigator) {
       const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
       // updatefound -> waiting worker -> show the same in-app update
       // popup; "Update now" posts { type: "SKIP_WAITING" } and reloads
       // on controllerchange. The server appRelease version check in
       // pwa.tsx keeps working alongside it on every surface.
     }
   Bump CACHE with APP_RELEASE.version in server/src/catalog.ts on release.
   Caching rules, privacy-first:
   - App shell + static assets (JS/CSS/icons/fonts): cached for fast,
     offline-capable opens.
   - Navigations: network-first, cache/offline page as fallback.
   - Data/actions/account responses: NEVER cached — always network-only,
     so personal data can never be served stale or leak between users. */
const CACHE = "astromitra-v0.11.0";

const OFFLINE_HTML = `<!doctype html><html lang="ml"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AstroMitra — Offline</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
background:radial-gradient(130% 150% at 88% -10%,#4a3410 0%,#241750 38%,#120b30 68%,#08051a 100%);
color:#f7efda;font-family:Georgia,serif;text-align:center;padding:24px}
.card{max-width:380px;border:1px solid rgba(201,162,39,.45);border-radius:24px;padding:36px 28px;
background:rgba(12,7,34,.55)}h1{font-size:28px;margin:0 0 8px;color:#e8c877}
p{font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#d8cff2}
button{margin-top:18px;border:0;border-radius:999px;padding:12px 28px;font-size:15px;font-weight:700;
background:linear-gradient(115deg,#8a6a1c,#c9a227 30%,#f6e9c4 50%,#c9a227 72%,#8a6a1c);color:#1d1403;cursor:pointer}
</style></head><body><div class="card"><div style="font-size:40px" aria-hidden>☾</div>
<h1>AstroMitra</h1><p>ഇപ്പോൾ ഇന്റർനെറ്റില്ല, സാരമില്ല. നിങ്ങളുടെ ജാതകങ്ങളും ചാറ്റുകളും സുരക്ഷിതമാണ് — ഇന്റർനെറ്റ് വന്നാൽ വീണ്ടും ശ്രമിക്കൂ എന്ന് അമർത്തൂ.</p>
<button onclick="location.reload()">വീണ്ടും ശ്രമിക്കൂ</button></div></body></html>`;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      const scope = self.registration.scope;
      const shell = [scope, scope + "index.html", scope + "app.0.11.0.js", scope + "app.0.11.0.css",
        scope + "manifest.webmanifest", scope + "icons/icon-192.png",
        scope + "icons/icon-512.png", scope + "icons/icon-512-maskable.png"];
      await Promise.allSettled(shell.map((url) => cache.add(url)));
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

const isDataRequest = (url) =>
  url.pathname.includes("/actions") || url.pathname.includes("/api/");
const isStaticAsset = (request, url) =>
  ["script", "style", "image", "font"].includes(request.destination) ||
  /\.(?:js|css|png|jpe?g|webp|svg|woff2?)$/.test(url.pathname);

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return; // writes/actions: network only
  const url = new URL(request.url);
  if (isDataRequest(url)) return; // personal/account data: never cached
  if (url.pathname.endsWith("/version.json")) {
    // The update signal: always fresh from the network, never cached.
    event.respondWith(fetch(request, { cache: "no-store" }));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          return res;
        })
        .catch(async () =>
          (await caches.match(request)) ||
          (await caches.match(self.registration.scope + "index.html")) ||
          new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } }),
        ),
    );
    return;
  }

  if (isStaticAsset(request, url)) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone()).catch(() => {});
            return res;
          })
          .catch(() => cached);
        return cached || network;
      }),
    );
    return;
  }

  event.respondWith(fetch(request).catch(() => caches.match(request)));
});
