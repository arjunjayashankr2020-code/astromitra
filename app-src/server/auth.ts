import type { Ctx } from "../src/local/sdk";
import { and, desc, eq, isNull } from "../src/local/db";
import * as schema from "./schema";

/* Phone-OTP account system.
 *
 * Production shape, sandbox delivery: OTP challenges, hashed codes,
 * attempt limits, expiry, hashed session tokens and server-side role
 * checks are all real. The only sandbox seam is SMS delivery — no OTP
 * provider (MSG91 / Twilio / Firebase) credentials are configured, so
 * requestOtp returns the code to the client clearly labelled as a demo
 * code instead of pretending an SMS was sent. Wiring a provider means
 * sending the code through it and returning demoCode: null; nothing
 * else in the flow changes.
 *
 * Roles: a fresh signup is always "user". "astrologer" and "admin" are
 * assigned by an admin (adminSetAccountRole) or by the Space owner in
 * demo preview. Panel actions accept either a verified owner viewer
 * (demo preview inside Muse) or a session token whose account role
 * matches — never a client-supplied role claim.
 */

export type AccountRole = "user" | "astrologer" | "admin";
export type AccountRow = typeof schema.accounts.$inferSelect;

export const OTP_TTL_SEC = 300;
export const OTP_RESEND_SEC = 30;
export const OTP_MAX_ATTEMPTS = 5;
export const SESSION_TTL_DAYS = 30;

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + ((buf[0] ?? 0) % 900000));
}

function randomToken(): string {
  return `${crypto.randomUUID()}.${crypto.randomUUID()}`;
}

/** Normalizes an Indian mobile to +91XXXXXXXXXX, or null when invalid. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  const national = digits.length === 12 && digits.startsWith("91")
    ? digits.slice(2)
    : digits.length === 11 && digits.startsWith("0")
      ? digits.slice(1)
      : digits;
  if (!/^[6-9]\d{9}$/.test(national)) return null;
  return `+91${national}`;
}

export function maskPhone(phone: string): string {
  return phone.length >= 4 ? `+91 ••••••${phone.slice(-4)}` : phone;
}

export async function writeAudit(ctx: Ctx, actor: string, action: string, detail: string) {
  const db = ctx.db<typeof schema>();
  await db.insert(schema.auditLog).values({ actor, action, detail });
}

export async function accountByPhone(ctx: Ctx, phone: string): Promise<AccountRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.accounts).where(eq(schema.accounts.phone, phone)).limit(1);
  return rows[0] ?? null;
}

export interface OtpIssue {
  ok: boolean;
  error: string | null;
  isNewAccount: boolean;
  demoCode: string | null;
  expiresInSec: number;
  resendAfterSec: number;
}

export async function issueOtp(ctx: Ctx, phone: string, consent: boolean): Promise<OtpIssue> {
  const db = ctx.db<typeof schema>();
  const existing = await accountByPhone(ctx, phone);
  if (existing && existing.role !== "user") {
    // Sandbox OTPs are shown in-app, so they must never authenticate a
    // privileged (astrologer/admin) account. Those logins wait for a real
    // SMS provider; the owner uses demo preview meanwhile.
    await writeAudit(ctx, "auth", "otp_privileged_blocked",
      `Sandbox OTP refused for privileged account ${maskPhone(phone)} (role ${existing.role}).`);
    return { ok: false, error: "privileged_login_requires_sms", isNewAccount: false, demoCode: null, expiresInSec: 0, resendAfterSec: 0 };
  }
  if (existing && existing.status === "disabled") {
    return { ok: false, error: "account_disabled", isNewAccount: false, demoCode: null, expiresInSec: 0, resendAfterSec: 0 };
  }
  if (!existing && !consent) {
    return { ok: false, error: "consent_required", isNewAccount: true, demoCode: null, expiresInSec: 0, resendAfterSec: 0 };
  }
  const recent = await db.select().from(schema.otpChallenges)
    .where(and(eq(schema.otpChallenges.phone, phone), isNull(schema.otpChallenges.consumedAt)))
    .orderBy(desc(schema.otpChallenges.id)).limit(1);
  const last = recent[0];
  if (last && Date.now() - last.createdAt.getTime() < OTP_RESEND_SEC * 1000
      && last.expiresAt.getTime() > Date.now()) {
    const wait = Math.ceil((OTP_RESEND_SEC * 1000 - (Date.now() - last.createdAt.getTime())) / 1000);
    return { ok: false, error: "resend_too_soon", isNewAccount: !existing, demoCode: null, expiresInSec: 0, resendAfterSec: wait };
  }
  const code = randomCode();
  await db.insert(schema.otpChallenges).values({
    phone,
    codeHash: await sha256Hex(`${phone}:${code}`),
    expiresAt: new Date(Date.now() + OTP_TTL_SEC * 1000),
  });
  await writeAudit(ctx, "auth", "otp_requested",
    `OTP requested for ${maskPhone(phone)} (${existing ? "existing" : "new"} account, sandbox delivery).`);
  // Sandbox seam: with a real SMS provider this code is sent by SMS and
  // demoCode is null. It is returned here ONLY so the prototype login can
  // be exercised, and the UI labels it as a demo code, never as an SMS.
  return {
    ok: true, error: null, isNewAccount: !existing, demoCode: code,
    expiresInSec: OTP_TTL_SEC, resendAfterSec: OTP_RESEND_SEC,
  };
}

export interface OtpVerify {
  ok: boolean;
  error: string | null;
  token: string | null;
  account: AccountRow | null;
  isNewAccount: boolean;
}

export async function verifyOtp(
  ctx: Ctx, phone: string, code: string, name: string, consent: boolean,
): Promise<OtpVerify> {
  const db = ctx.db<typeof schema>();
  const fail = (error: string): OtpVerify => ({ ok: false, error, token: null, account: null, isNewAccount: false });
  const challenges = await db.select().from(schema.otpChallenges)
    .where(and(eq(schema.otpChallenges.phone, phone), isNull(schema.otpChallenges.consumedAt)))
    .orderBy(desc(schema.otpChallenges.id)).limit(1);
  const challenge = challenges[0];
  if (!challenge) return fail("otp_not_requested");
  if (challenge.expiresAt.getTime() <= Date.now()) return fail("otp_expired");
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) return fail("otp_locked");
  const codeHash = await sha256Hex(`${phone}:${code.trim()}`);
  if (codeHash !== challenge.codeHash) {
    await db.update(schema.otpChallenges)
      .set({ attempts: challenge.attempts + 1 })
      .where(eq(schema.otpChallenges.id, challenge.id));
    await writeAudit(ctx, "auth", "otp_failed", `Wrong OTP entered for ${maskPhone(phone)}.`);
    return fail(challenge.attempts + 1 >= OTP_MAX_ATTEMPTS ? "otp_locked" : "otp_wrong");
  }
  await db.update(schema.otpChallenges)
    .set({ consumedAt: new Date() })
    .where(eq(schema.otpChallenges.id, challenge.id));

  let account = await accountByPhone(ctx, phone);
  const isNewAccount = !account;
  if (!account) {
    if (!consent) return fail("consent_required");
    const [created] = await db.insert(schema.accounts).values({
      phone, name: name.trim(), role: "user", consentAt: new Date(), lastLoginAt: new Date(),
    }).returning();
    if (!created) return fail("account_create_failed");
    account = created;
    // Link the first account to the existing single-owner profile data so
    // export/delete act on the right person's data. Later accounts stay
    // unlinked until per-account data partitioning ships (see go-live).
    const profiles = await db.select().from(schema.profile).where(eq(schema.profile.id, 1)).limit(1);
    if (profiles[0] && profiles[0].accountId === null) {
      await db.update(schema.profile).set({ accountId: account.id }).where(eq(schema.profile.id, 1));
    }
    await writeAudit(ctx, "auth", "account_created", `New account created for ${maskPhone(phone)} with privacy consent.`);
  } else {
    if (account.status === "disabled") return fail("account_disabled");
    if (account.role !== "user") return fail("privileged_login_requires_sms");
    const [updated] = await db.update(schema.accounts)
      .set({
        lastLoginAt: new Date(),
        ...(name.trim() && !account.name ? { name: name.trim() } : {}),
        ...(consent && !account.consentAt ? { consentAt: new Date() } : {}),
      })
      .where(eq(schema.accounts.id, account.id)).returning();
    if (updated) account = updated;
  }

  const token = randomToken();
  await db.insert(schema.authSessions).values({
    accountId: account.id,
    tokenHash: await sha256Hex(token),
    expiresAt: new Date(Date.now() + SESSION_TTL_DAYS * 24 * 3600 * 1000),
  });
  await writeAudit(ctx, "auth", "login", `Signed in: ${maskPhone(phone)} (role ${account.role}).`);
  return { ok: true, error: null, token, account, isNewAccount };
}

export async function accountForToken(
  ctx: Ctx, token: string | undefined | null,
): Promise<AccountRow | null> {
  if (!token) return null;
  const db = ctx.db<typeof schema>();
  const tokenHash = await sha256Hex(token);
  const sessions = await db.select().from(schema.authSessions)
    .where(and(eq(schema.authSessions.tokenHash, tokenHash), isNull(schema.authSessions.revokedAt)))
    .limit(1);
  const session = sessions[0];
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;
  const rows = await db.select().from(schema.accounts)
    .where(eq(schema.accounts.id, session.accountId)).limit(1);
  const account = rows[0] ?? null;
  return account && account.status === "active" ? account : null;
}

export async function revokeToken(ctx: Ctx, token: string): Promise<AccountRow | null> {
  const account = await accountForToken(ctx, token);
  const db = ctx.db<typeof schema>();
  await db.update(schema.authSessions)
    .set({ revokedAt: new Date() })
    .where(eq(schema.authSessions.tokenHash, await sha256Hex(token)));
  if (account) {
    await writeAudit(ctx, "auth", "logout", `Signed out: ${maskPhone(account.phone)}.`);
  }
  return account;
}

/** Server-side role gate for panel/admin actions.
 *  Allowed: the verified Space owner (demo preview inside Muse), or a
 *  signed-in account whose stored role is in `roles` (admin is a superset).
 *  Returns the account when token-authenticated, null for owner preview. */
export async function requireRole(
  ctx: Ctx, token: string | undefined | null, roles: AccountRole[],
): Promise<AccountRow | null> {
  if (ctx.viewer?.isOwner) return null;
  const account = await accountForToken(ctx, token);
  if (account && (roles.includes(account.role) || account.role === "admin")) return account;
  throw new Error("This panel needs a signed-in account with the right role.");
}

export function accountOut(account: AccountRow) {
  return {
    id: account.id,
    phone: account.phone,
    phoneMasked: maskPhone(account.phone),
    name: account.name,
    role: account.role,
    astrologerId: account.astrologerId,
    consentAt: account.consentAt ? account.consentAt.toISOString() : null,
    createdAt: account.createdAt.toISOString(),
    lastLoginAt: account.lastLoginAt ? account.lastLoginAt.toISOString() : null,
  };
}
