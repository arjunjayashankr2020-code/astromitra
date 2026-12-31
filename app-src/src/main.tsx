import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./theme.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const rootEl = document.querySelector<HTMLElement>("[data-astromitra-root]");
if (!rootEl) throw new Error("missing AstroMitra root element");

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);

/* Offline shell: register the service worker (same-origin http(s) only;
 * skipped in the Android WebView file/asset contexts and file://). */
if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {
      /* app still works online without the offline shell */
    });
  });
}

/* Splash failsafe: whatever happens in React, the splash node is gone
   after 4s so the app can never be blocked behind it. */
window.setTimeout(() => document.getElementById("am-splash")?.remove(), 4000);
