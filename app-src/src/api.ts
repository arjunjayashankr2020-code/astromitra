/* Local action client for the GitHub PWA / Android build.
 *
 * In the Space, `api` POSTs to the server actions. Here the very same
 * action handlers (app-src/server/) run on-device against a
 * localStorage-backed DB, so every screen, flow and feature behaves
 * exactly as in the Space — profile, kundlis, chats, plan, wallet,
 * panels and feedback simply persist on this device instead of a
 * server.
 *
 * Viewer mode mirrors the Space: the owner view (full app, role
 * switcher, astrologer + admin panels, OTP login) is the default.
 * Opening the app with ?review=1 gives the friend-review guest view
 * (demo banner, checklist, feedback, no panels/login), exactly like a
 * shared-link guest in the Space. */

import { Actions } from "../server/actions";
import { APP_RELEASE } from "../server/catalog";
import { makeCtx } from "./local/sdk";

export type ApiResponse<T, K extends keyof T> = T[K] extends (
  ...args: never[]
) => Promise<infer R>
  ? R
  : never;
export type ApiRequest<T, K extends keyof T> = T[K] extends (
  args: infer A,
) => unknown
  ? A
  : never;

type ActionsMap = typeof Actions;
type Api = {
  [K in keyof ActionsMap]: (
    args: Parameters<ActionsMap[K]["handler"]>[1],
  ) => ReturnType<ActionsMap[K]["handler"]>;
};

function guestKey(): string {
  try {
    const existing = localStorage.getItem("astromitra-guest-key");
    if (existing && /^[A-Za-z0-9-]{16,64}$/.test(existing)) return existing;
    const fresh = crypto.randomUUID();
    localStorage.setItem("astromitra-guest-key", fresh);
    return fresh;
  } catch {
    return crypto.randomUUID();
  }
}

const isReviewGuest = (): boolean => {
  try {
    return new URLSearchParams(window.location.search).get("review") === "1";
  } catch {
    return false;
  }
};

/* Update check: version.json beside the app is the published release
 * (never cached by the service worker). Falls back to the bundled
 * release when offline or opened from a file. */
async function appRelease(args: { language: string }) {
  try {
    const res = await fetch("version.json", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { version?: string; notes?: string };
      if (data.version) {
        return { version: data.version, whatsNew: data.notes ?? "" };
      }
    }
  } catch { /* offline: bundled version below */ }
  const lang = args.language as keyof typeof APP_RELEASE.whatsNew;
  return {
    version: APP_RELEASE.version,
    whatsNew: APP_RELEASE.whatsNew[lang] ?? APP_RELEASE.whatsNew.en,
  };
}

export const api = new Proxy({} as Api, {
  get(_target, prop: string) {
    if (prop === "appRelease") return appRelease;
    const action = (Actions as unknown as Record<string, { handler: Function }>)[prop];
    if (!action) return undefined;
    return (args: Record<string, unknown> = {}) =>
      action.handler(makeCtx(!isReviewGuest()), { ...args, guestKey: guestKey() });
  },
}) as Api;
