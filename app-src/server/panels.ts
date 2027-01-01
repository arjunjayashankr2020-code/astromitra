import { defineAction, z, type Ctx } from "../src/local/sdk";
import { desc, eq } from "../src/local/db";
import * as schema from "./schema";
import { ASTROLOGERS, planById, type Astrologer, type LangCode } from "./catalog";
import { maskPhone, requireRole } from "./auth";

// Astrologer + Admin panel backend (demo marketplace state, persisted).
// Privacy rule enforced here: panel payloads only ever carry anonymous display
// names and details shared inside a session — never phone numbers, installed
// apps, or a seeker's past chats.

const langEnum = z.enum(["en", "hi", "ml", "ta", "te", "kn", "bn", "mr", "gu", "pa"]);

// Panel authorization is server-side and role-based: a signed-in account
// whose stored role matches (admin is a superset), or the verified Space
// owner in clearly-labelled demo preview inside Muse. A client-supplied
// role claim is never trusted. Payloads stay privacy-scoped (anonymous
// display names, masked phones) and panel actions are audit-logged.
const csv = (s: string | null | undefined): string[] =>
  s ? s.split(",").map((x) => x.trim()).filter(Boolean) : [];

export async function getSettings(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.platformSettings).where(eq(schema.platformSettings.id, 1));
  if (rows[0]) return rows[0];
  const [created] = await db.insert(schema.platformSettings).values({ id: 1 }).returning();
  if (!created) throw new Error("settings create failed");
  await seedPanelDemo(ctx);
  return created;
}

export async function audit(ctx: Ctx, actor: string, action: string, detail: string) {
  const db = ctx.db<typeof schema>();
  await db.insert(schema.auditLog).values({ actor, action, detail });
}

const COLORS = ["#7C3AED", "#DB2777", "#0F766E", "#EA580C", "#1D4ED8", "#B45309"];
function approvedToAstrologer(app: typeof schema.applications.$inferSelect): Astrologer {
  const initials = app.name.replace(/^(Dr\.|Pandit|Acharya|Smt\.|Jyotishi)\s+/i, "")
    .split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase() || "AM";
  return {
    id: `app-${app.id}`, name: app.name, initials,
    color: COLORS[app.id % COLORS.length] ?? "#7C3AED",
    expertise: csv(app.expertise), topics: csv(app.topics),
    languages: csv(app.languages) as LangCode[],
    exp: app.exp, rating: 5, orders: 0, price: app.price, oldPrice: app.price * 2,
    online: true, wait: 0, city: app.city,
    about: `${csv(app.expertise).join(" and ")} astrologer from ${app.city}, newly verified on AstroMitra.`,
  };
}

/** Catalog astrologers + admin-approved applicants, with panel overrides applied. */
export async function effectiveAstrologers(ctx: Ctx): Promise<Astrologer[]> {
  const db = ctx.db<typeof schema>();
  const [overrides, apps] = await Promise.all([
    db.select().from(schema.astroOverrides),
    db.select().from(schema.applications).where(eq(schema.applications.status, "approved")),
  ]);
  const byId = new Map(overrides.map((o) => [o.astrologerId, o]));
  const apply = (a: Astrologer): Astrologer => {
    const o = byId.get(a.id);
    if (!o) return a;
    return {
      ...a,
      online: o.online === null ? a.online : o.online === 1,
      price: o.price ?? a.price,
      oldPrice: o.price ? o.price * 2 : a.oldPrice,
      languages: o.languages ? (csv(o.languages) as LangCode[]) : a.languages,
      topics: o.topics ? csv(o.topics) : a.topics,
    };
  };
  // Kerala edition: Guruji (a1) is the only customer-facing astrologer.
  void apps;
  return ASTROLOGERS.filter((a) => a.id === "a1").map(apply);
}

async function seedPanelDemo(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  const h = 3600_000;
  await db.batch([
    db.insert(schema.panelRequests).values([
      { astrologerId: "a1", kind: "chat", displayName: "StarSeeker", topic: "Marriage", language: "ml", sharedDetail: "Shared in session: DOB 14 Mar 1996, Kochi", createdAt: new Date(now - 2 * 60_000) },
      { astrologerId: "a1", kind: "call", displayName: "Guest-4821", topic: "Love", language: "en", sharedDetail: "Shared in session: partner's rashi is Simha", createdAt: new Date(now - 5 * 60_000) },
      { astrologerId: "a1", kind: "chat", displayName: "MoonChild", topic: "Health", language: "ta", sharedDetail: "", createdAt: new Date(now - 9 * 60_000) },
      { astrologerId: "a1", kind: "chat", displayName: "KashiYatri", topic: "Career", language: "hi", sharedDetail: "Shared in session: DOB 2 Nov 1991, Lucknow", createdAt: new Date(now - 4 * 60_000) },
      { astrologerId: "a1", kind: "call", displayName: "Guest-9910", topic: "Love", language: "pa", sharedDetail: "", createdAt: new Date(now - 7 * 60_000) },
    ]),
    db.insert(schema.panelSessions).values([
      { astrologerId: "a1", displayName: "StarSeeker", kind: "chat", minutes: 14, gross: 574, rating: 5, review: "Explained my dasha so clearly in Malayalam. Very calm, no fear tactics.", createdAt: new Date(now - 2 * h) },
      { astrologerId: "a1", displayName: "Guest-2214", kind: "call", minutes: 9, gross: 369, rating: 5, review: "Marriage timing guidance matched our family plans.", createdAt: new Date(now - 4 * h) },
      { astrologerId: "a1", displayName: "LotusPath", kind: "chat", minutes: 21, gross: 861, rating: 4, review: "Detailed reading, simple remedies. Will consult again.", createdAt: new Date(now - 6 * h) },
      { astrologerId: "a1", displayName: "Guest-7302", kind: "chat", minutes: 11, gross: 451, rating: 5, review: "Patient and precise about my job change.", createdAt: new Date(now - 26 * h) },
      { astrologerId: "a1", displayName: "RiverStone", kind: "call", minutes: 16, gross: 656, rating: 5, review: "Felt heard. Practical upay, nothing expensive pushed.", createdAt: new Date(now - 30 * h) },
      { astrologerId: "a1", displayName: "Guest-1044", kind: "chat", minutes: 12, gross: 384, rating: 5, review: "Career dasha explained step by step.", createdAt: new Date(now - 3 * h) },
    ]),
    db.insert(schema.payouts).values([
      { astrologerId: "a1", amount: 12480, periodLabel: "This week · pending settlement", status: "pending", createdAt: new Date(now - 24 * h) },
      { astrologerId: "a1", amount: 18920, periodLabel: "Last week", status: "paid", createdAt: new Date(now - 8 * 24 * h), paidAt: new Date(now - 7 * 24 * h) },
      { astrologerId: "a1", amount: 16240, periodLabel: "Two weeks ago", status: "paid", createdAt: new Date(now - 15 * 24 * h), paidAt: new Date(now - 14 * 24 * h) },
      { astrologerId: "a1", amount: 9840, periodLabel: "This week · pending settlement", status: "pending", createdAt: new Date(now - 24 * h) },
      { astrologerId: "a1", amount: 21360, periodLabel: "This week · pending settlement", status: "pending", createdAt: new Date(now - 24 * h) },
      { astrologerId: "a1", amount: 11220, periodLabel: "Last week", status: "paid", createdAt: new Date(now - 8 * 24 * h), paidAt: new Date(now - 7 * 24 * h) },
    ]),
    db.insert(schema.applications).values([
      { name: "Jyotishi Anitha Varma", city: "Palakkad", expertise: "Vedic,Prashna", topics: "Marriage,Career,Health", languages: "ml,en,ta", exp: 12, price: 34, checklist: JSON.stringify({ idProof: true, credentials: true, interview: true, bank: false, privacyTraining: true }), createdAt: new Date(now - 20 * h) },
      { name: "Pandit Gurpreet Anand", city: "Patiala", expertise: "Vedic,Palmistry", topics: "Career,Property", languages: "pa,hi,en", exp: 14, price: 30, checklist: JSON.stringify({ idProof: true, credentials: false, interview: false, bank: false, privacyTraining: false }), createdAt: new Date(now - 44 * h) },
      { name: "Astro Falguni Desai", city: "Vadodara", expertise: "Tarot,Numerology", topics: "Love,Finance", languages: "gu,hi,en", exp: 8, price: 25, checklist: JSON.stringify({ idProof: true, credentials: true, interview: false, bank: true, privacyTraining: true }), createdAt: new Date(now - 8 * h) },
      { name: "Acharya Subrata Banerjee", city: "Howrah", expertise: "Vedic,KP Astrology", topics: "Education,Career,Finance", languages: "bn,en,hi", exp: 17, price: 38, checklist: JSON.stringify({ idProof: true, credentials: true, interview: true, bank: true, privacyTraining: true }), createdAt: new Date(now - 3 * h) },
    ]),
    db.insert(schema.disputes).values([
      { displayName: "Guest-4821", astrologerId: "a1", amount: 243, reason: "Chat disconnected twice but plan minutes kept counting.", createdAt: new Date(now - 5 * h) },
      { displayName: "StarSeeker", astrologerId: "a1", amount: 156, reason: "Astrologer pushed an expensive remedy after saying it was free advice.", createdAt: new Date(now - 28 * h) },
      { displayName: "MoonChild", astrologerId: "a1", amount: 110, reason: "Call audio was unclear; wants plan minutes restored.", createdAt: new Date(now - 50 * h) },
    ]),
    db.insert(schema.moderationFlags).values([
      { kind: "Off-platform payment", detail: "Astrologer shared a personal UPI ID in chat and asked to pay outside AstroMitra.", subject: "Astro Kavitha Reddy (a13)", severity: "high", createdAt: new Date(now - 6 * h) },
      { kind: "Fear-mongering upsell", detail: "Seeker reported being told a 'severe dosha' needs a ₹11,000 puja booked immediately.", subject: "Acharya Vikram Singh (a14)", severity: "high", createdAt: new Date(now - 28 * h) },
      { kind: "Spam remedy link", detail: "Repeated external store links posted in live session comments.", subject: "Guest-7731", severity: "low", createdAt: new Date(now - 12 * h) },
    ]),
    db.insert(schema.auditLog).values([
      { actor: "user", action: "data_export", detail: "User exported their data (self-service, Privacy screen).", createdAt: new Date(now - 26 * h) },
      { actor: "admin", action: "recording_access", detail: "Recording opened for dispute review only; seeker notified in Privacy.", createdAt: new Date(now - 5 * h) },
      { actor: "user", action: "data_delete", detail: "User deleted all data (self-service). Audit entry kept without personal details.", createdAt: new Date(now - 3 * 24 * h) },
      { actor: "system", action: "app_scan_check", detail: "Release check: no installed-app scanning code present.", createdAt: new Date(now - 2 * 24 * h) },
    ]),
    db.insert(schema.contentItems).values([
      { kind: "horoscope", title: "Daily horoscope intro (all rashis)", body: "Your rashi reading for today, with love, career, health, finance, lucky number and a simple remedy.", status: "published", sponsored: 0, updatedAt: new Date(now - 24 * h) },
      { kind: "horoscope", title: "Shani gochar special note", body: "Saturn transit guidance for Makara, Kumbha and Meena rashi, with Sade Sati remedies.", status: "draft", sponsored: 0, updatedAt: new Date(now - 10 * h) },
      { kind: "remedy", title: "Natural Yellow Sapphire (Pukhraj)", body: "Certified gemstone listing in the remedies store. Sponsored placement, always labelled.", status: "published", sponsored: 1, updatedAt: new Date(now - 24 * h) },
      { kind: "remedy", title: "Navagraha Shanti Kit", body: "Nine-planet puja essentials with vidhi booklet.", status: "published", sponsored: 0, updatedAt: new Date(now - 24 * h) },
    ]),
  ]);
}

const checklistOut = z.object({
  idProof: z.boolean(), credentials: z.boolean(), interview: z.boolean(),
  bank: z.boolean(), privacyTraining: z.boolean(),
});
function parseChecklist(s: string) {
  try {
    const p = JSON.parse(s) as Record<string, unknown>;
    return {
      idProof: p.idProof === true, credentials: p.credentials === true,
      interview: p.interview === true, bank: p.bank === true,
      privacyTraining: p.privacyTraining === true,
    };
  } catch {
    return { idProof: false, credentials: false, interview: false, bank: false, privacyTraining: false };
  }
}

export const panelActions = {
  getPanelState: defineAction({
    description: "Loads astrologer + admin panel state: subscription KPIs, requests, pool earnings, payouts, applications, disputes, flags, audit log, settings and content.",
    request: z.object({ sessionToken: z.string().max(200).optional() }),
    response: z.object({
      settings: z.object({ commissionPct: z.number(), freeMinutes: z.number(), minPrice: z.number(), maxPrice: z.number() }),
      requests: z.array(z.object({
        id: z.number(), astrologerId: z.string(), kind: z.string(), displayName: z.string(),
        topic: z.string(), language: z.string(), sharedDetail: z.string(), status: z.string(), createdAt: z.string(),
      })),
      panelSessions: z.array(z.object({
        id: z.number(), astrologerId: z.string(), displayName: z.string(), kind: z.string(),
        minutes: z.number(), gross: z.number(), rating: z.number().nullable(), review: z.string(), createdAt: z.string(),
      })),
      payouts: z.array(z.object({
        id: z.number(), astrologerId: z.string(), amount: z.number(), periodLabel: z.string(),
        status: z.string(), createdAt: z.string(), paidAt: z.string().nullable(),
      })),
      applications: z.array(z.object({
        id: z.number(), name: z.string(), city: z.string(), expertise: z.array(z.string()),
        topics: z.array(z.string()), languages: z.array(z.string()), exp: z.number(), price: z.number(),
        checklist: checklistOut, status: z.string(), createdAt: z.string(),
      })),
      disputes: z.array(z.object({
        id: z.number(), displayName: z.string(), astrologerId: z.string(), amount: z.number(),
        reason: z.string(), status: z.string(), createdAt: z.string(),
      })),
      flags: z.array(z.object({
        id: z.number(), kind: z.string(), detail: z.string(), subject: z.string(),
        severity: z.string(), status: z.string(), createdAt: z.string(),
      })),
      audit: z.array(z.object({
        id: z.number(), actor: z.string(), action: z.string(), detail: z.string(), createdAt: z.string(),
      })),
      content: z.array(z.object({
        id: z.number(), kind: z.string(), title: z.string(), body: z.string(),
        status: z.string(), sponsored: z.boolean(), updatedAt: z.string(),
      })),
      accounts: z.array(z.object({
        id: z.number(), phoneMasked: z.string(), name: z.string(), role: z.string(),
        astrologerId: z.string().nullable(), status: z.string(),
        createdAt: z.string(), lastLoginAt: z.string().nullable(),
      })),
      paymentOrders: z.array(z.object({
        id: z.number(), accountId: z.number().nullable(), planId: z.string(), planName: z.string(),
        cycle: z.string(), amountPaise: z.number(), status: z.string(), method: z.string(),
        provider: z.string(), invoiceNo: z.string(), createdAt: z.string(),
        paidAt: z.string().nullable(), refundedAt: z.string().nullable(),
      })),
      stats: z.object({
        userSessions: z.number(), revenue: z.number(), refunds: z.number(),
        orders: z.number(), walletBalance: z.number(), ratedSessions: z.number(), avgRating: z.number(),
        subscribers: z.number(),
        subscribersByTier: z.object({ jyoti: z.number(), nakshatra: z.number(), rajayoga: z.number() }),
        mrr: z.number(), arr: z.number(), arpu: z.number(), churnPct: z.number(),
        subscriptionRevenue: z.number(), topupRevenue: z.number(),
      }),
    }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["astrologer", "admin"]);
      const db = ctx.db<typeof schema>();
      const settings = await getSettings(ctx);
      const [requests, panelSessions, payouts, applications, disputes, flags, auditRows, content, sessions, orders, txns, profileRows, subs, accountRows, paymentRows] =
        await Promise.all([
          db.select().from(schema.panelRequests).orderBy(desc(schema.panelRequests.id)).limit(50),
          db.select().from(schema.panelSessions).orderBy(desc(schema.panelSessions.id)).limit(100),
          db.select().from(schema.payouts).orderBy(desc(schema.payouts.id)).limit(50),
          db.select().from(schema.applications).orderBy(desc(schema.applications.id)).limit(50),
          db.select().from(schema.disputes).orderBy(desc(schema.disputes.id)).limit(50),
          db.select().from(schema.moderationFlags).orderBy(desc(schema.moderationFlags.id)).limit(50),
          db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.id)).limit(80),
          db.select().from(schema.contentItems).orderBy(desc(schema.contentItems.id)).limit(50),
          // Owner partition only: friend-review guest demo activity
          // (guest = 1) never inflates KPIs or the payments list.
          db.select().from(schema.sessions).where(eq(schema.sessions.guest, 0)),
          db.select().from(schema.orders).where(eq(schema.orders.guest, 0)),
          db.select().from(schema.transactions).where(eq(schema.transactions.guest, 0)),
          db.select().from(schema.profile).where(eq(schema.profile.id, 1)),
          db.select().from(schema.subscriptions).where(eq(schema.subscriptions.guest, 0)),
          db.select().from(schema.accounts).orderBy(desc(schema.accounts.id)).limit(100),
          db.select().from(schema.paymentOrders).where(eq(schema.paymentOrders.guest, 0))
            .orderBy(desc(schema.paymentOrders.id)).limit(100),
        ]);
      const rated = sessions.filter((s) => s.rating !== null);
      // Subscription KPIs from this app's actual subscription rows.
      // MRR uses monthly-equivalent price (yearly / 12). Churn is
      // cancelled / (active + cancelled) in-period subscriptions.
      const nowMs = Date.now();
      const liveSubs = subs.filter((x) => x.status !== "replaced" && x.renewsAt.getTime() > nowMs);
      const activeSubs = liveSubs.filter((x) => x.status === "active");
      const cancelledSubs = liveSubs.filter((x) => x.status === "cancelled");
      const byTier = { jyoti: 0, nakshatra: 0, rajayoga: 0 };
      let mrr = 0;
      for (const x of activeSubs) {
        byTier[x.planId] += 1;
        const plan = planById(x.planId);
        if (plan) mrr += x.cycle === "monthly" ? plan.monthly : plan.yearly / 12;
      }
      mrr = Math.round(mrr);
      const subscriptionRevenue = subs.reduce((a, x) => a + x.pricePaid, 0);
      const topupRevenue = sessions.reduce((a, x) => a + x.cost, 0);
      return {
        settings: {
          commissionPct: settings.commissionPct, freeMinutes: settings.freeMinutes,
          minPrice: settings.minPrice, maxPrice: settings.maxPrice,
        },
        requests: requests.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        panelSessions: panelSessions.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() })),
        payouts: payouts.map((p) => ({
          ...p, createdAt: p.createdAt.toISOString(),
          paidAt: p.paidAt ? p.paidAt.toISOString() : null,
        })),
        applications: applications.map((a) => ({
          id: a.id, name: a.name, city: a.city, expertise: csv(a.expertise), topics: csv(a.topics),
          languages: csv(a.languages), exp: a.exp, price: a.price,
          checklist: parseChecklist(a.checklist), status: a.status, createdAt: a.createdAt.toISOString(),
        })),
        disputes: disputes.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() })),
        flags: flags.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() })),
        audit: auditRows.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
        content: content.map((c) => ({
          id: c.id, kind: c.kind, title: c.title, body: c.body, status: c.status,
          sponsored: c.sponsored === 1, updatedAt: c.updatedAt.toISOString(),
        })),
        accounts: accountRows.map((a) => ({
          id: a.id, phoneMasked: maskPhone(a.phone), name: a.name, role: a.role,
          astrologerId: a.astrologerId, status: a.status,
          createdAt: a.createdAt.toISOString(),
          lastLoginAt: a.lastLoginAt ? a.lastLoginAt.toISOString() : null,
        })),
        paymentOrders: paymentRows.map((o) => ({
          id: o.id, accountId: o.accountId, planId: o.planId,
          planName: planById(o.planId)?.name ?? o.planId, cycle: o.cycle,
          amountPaise: o.amountPaise, status: o.status, method: o.method,
          provider: o.provider, invoiceNo: o.invoiceNo,
          createdAt: o.createdAt.toISOString(),
          paidAt: o.paidAt ? o.paidAt.toISOString() : null,
          refundedAt: o.refundedAt ? o.refundedAt.toISOString() : null,
        })),
        stats: {
          userSessions: sessions.length,
          revenue: subscriptionRevenue + topupRevenue + orders.reduce((a, o) => a + o.total, 0),
          refunds: txns.filter((t) => t.kind === "refund").reduce((a, t) => a + t.amount, 0),
          orders: orders.length,
          walletBalance: profileRows[0]?.wallet ?? 0,
          ratedSessions: rated.length,
          avgRating: rated.length ? Math.round((rated.reduce((a, s) => a + (s.rating ?? 0), 0) / rated.length) * 100) / 100 : 0,
          subscribers: activeSubs.length,
          subscribersByTier: byTier,
          mrr, arr: mrr * 12,
          arpu: activeSubs.length ? Math.round(mrr / activeSubs.length) : 0,
          churnPct: liveSubs.length ? Math.round((cancelledSubs.length / liveSubs.length) * 1000) / 10 : 0,
          subscriptionRevenue, topupRevenue,
        },
      };
    },
  }),

  astroSetAvailability: defineAction({
    description: "Sets an astrologer's online/offline availability, reflected immediately in the user app.",
    request: z.object({ sessionToken: z.string().max(200).optional(), astrologerId: z.string().min(1).max(20), online: z.boolean() }),
    response: z.object({ ok: z.boolean(), online: z.boolean() }),
    async handler(ctx, args) {
      const account = await requireRole(ctx, args.sessionToken, ["astrologer"]);
      if (account?.role === "astrologer" && account.astrologerId && account.astrologerId !== args.astrologerId) {
        throw new Error("Astrologer accounts can only change their own availability.");
      }
      const db = ctx.db<typeof schema>();
      await getSettings(ctx);
      await db.insert(schema.astroOverrides)
        .values({ astrologerId: args.astrologerId, online: args.online ? 1 : 0, updatedAt: new Date() })
        .onConflictDoUpdate({ target: schema.astroOverrides.astrologerId, set: { online: args.online ? 1 : 0, updatedAt: new Date() } });
      await audit(ctx, "astrologer", "availability", `${args.astrologerId} went ${args.online ? "online" : "offline"}.`);
      ctx.invalidateQueries();
      return { ok: true, online: args.online };
    },
  }),

  astroUpdateProfile: defineAction({
    description: "Updates an astrologer's extra-minute top-up rate, languages and specialisations within platform limits; plan sessions pay from the subscription pool.",
    request: z.object({
      sessionToken: z.string().max(200).optional(),
      astrologerId: z.string().min(1).max(20),
      price: z.number().int().min(1).max(1000),
      languages: z.array(langEnum).min(1).max(10),
      topics: z.array(z.string().min(1).max(30)).min(1).max(7),
    }),
    response: z.object({ ok: z.boolean(), error: z.string().nullable() }),
    async handler(ctx, args) {
      const account = await requireRole(ctx, args.sessionToken, ["astrologer"]);
      if (account?.role === "astrologer" && account.astrologerId && account.astrologerId !== args.astrologerId) {
        throw new Error("Astrologer accounts can only edit their own profile.");
      }
      const db = ctx.db<typeof schema>();
      const settings = await getSettings(ctx);
      if (args.price < settings.minPrice || args.price > settings.maxPrice) {
        return { ok: false, error: `Top-up rate must be ₹${settings.minPrice}–₹${settings.maxPrice}/min` };
      }
      await db.insert(schema.astroOverrides)
        .values({
          astrologerId: args.astrologerId, price: args.price,
          languages: args.languages.join(","), topics: args.topics.join(","), updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: schema.astroOverrides.astrologerId,
          set: { price: args.price, languages: args.languages.join(","), topics: args.topics.join(","), updatedAt: new Date() },
        });
      await audit(ctx, "astrologer", "profile_update", `${args.astrologerId} set top-up rate ₹${args.price}/min, languages ${args.languages.join("/")}, topics ${args.topics.join("/")}.`);
      ctx.invalidateQueries();
      return { ok: true, error: null };
    },
  }),

  respondRequest: defineAction({
    description: "Accepts or rejects an incoming chat/call request; accepting records the session and a pending subscription-pool payout.",
    request: z.object({ sessionToken: z.string().max(200).optional(), requestId: z.number().int().positive(), accept: z.boolean() }),
    response: z.object({ ok: z.boolean(), status: z.string(), earned: z.number() }),
    async handler(ctx, args) {
      const account = await requireRole(ctx, args.sessionToken, ["astrologer"]);
      const db = ctx.db<typeof schema>();
      const settings = await getSettings(ctx);
      const [req] = await db.select().from(schema.panelRequests).where(eq(schema.panelRequests.id, args.requestId));
      if (account?.role === "astrologer" && account.astrologerId && req && account.astrologerId !== req.astrologerId) {
        throw new Error("Astrologer accounts can only respond to their own requests.");
      }
      if (!req || req.status !== "pending") return { ok: false, status: req?.status ?? "missing", earned: 0 };
      const status = args.accept ? "accepted" : "rejected";
      await db.update(schema.panelRequests).set({ status }).where(eq(schema.panelRequests.id, req.id));
      let earned = 0;
      if (args.accept) {
        const astro = (await effectiveAstrologers(ctx)).find((a) => a.id === req.astrologerId);
        const minutes = req.kind === "call" ? 9 : 13;
        const gross = minutes * (astro?.price ?? 30);
        earned = Math.round(gross * (1 - settings.commissionPct / 100));
        await db.batch([
          db.insert(schema.panelSessions).values({
            astrologerId: req.astrologerId, displayName: req.displayName, kind: req.kind,
            minutes, gross, rating: 5, review: "",
          }),
          db.insert(schema.payouts).values({
            astrologerId: req.astrologerId, amount: earned,
            periodLabel: `${req.kind === "call" ? "Call" : "Chat"} with ${req.displayName} · ${minutes} min`,
            status: "pending",
          }),
        ]);
      }
      await audit(ctx, "astrologer", `request_${status}`, `${req.kind} request from ${req.displayName} ${status} by ${req.astrologerId}.`);
      ctx.invalidateQueries();
      return { ok: true, status, earned };
    },
  }),

  adminUpdateChecklist: defineAction({
    description: "Ticks or unticks one verification checklist item for an astrologer application.",
    request: z.object({
      sessionToken: z.string().max(200).optional(),
      applicationId: z.number().int().positive(),
      item: z.enum(["idProof", "credentials", "interview", "bank", "privacyTraining"]),
      done: z.boolean(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      await getSettings(ctx);
      const [app] = await db.select().from(schema.applications).where(eq(schema.applications.id, args.applicationId));
      if (!app) return { ok: false };
      const checklist = { ...parseChecklist(app.checklist), [args.item]: args.done };
      await db.update(schema.applications).set({ checklist: JSON.stringify(checklist) })
        .where(eq(schema.applications.id, app.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminDecideApplication: defineAction({
    description: "Approves (only with a complete verification checklist) or rejects an astrologer application; approved astrologers appear in the user app.",
    request: z.object({ sessionToken: z.string().max(200).optional(), applicationId: z.number().int().positive(), approve: z.boolean() }),
    response: z.object({ ok: z.boolean(), status: z.string(), error: z.string().nullable() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      await getSettings(ctx);
      const [app] = await db.select().from(schema.applications).where(eq(schema.applications.id, args.applicationId));
      if (!app || app.status !== "pending") return { ok: false, status: app?.status ?? "missing", error: "Already decided" };
      if (args.approve && !Object.values(parseChecklist(app.checklist)).every(Boolean)) {
        return { ok: false, status: app.status, error: "checklist_incomplete" };
      }
      const status = args.approve ? "approved" : "rejected";
      await db.update(schema.applications).set({ status }).where(eq(schema.applications.id, app.id));
      await audit(ctx, "admin", `application_${status}`, `${app.name} (${app.city}) ${status}.`);
      ctx.invalidateQueries();
      return { ok: true, status, error: null };
    },
  }),

  adminResolveDispute: defineAction({
    description: "Refunds a dispute to the seeker's wallet or rejects it, with an audit entry either way.",
    request: z.object({ sessionToken: z.string().max(200).optional(), disputeId: z.number().int().positive(), refund: z.boolean() }),
    response: z.object({ ok: z.boolean(), status: z.string(), wallet: z.number() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      await getSettings(ctx);
      const [d] = await db.select().from(schema.disputes).where(eq(schema.disputes.id, args.disputeId));
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (!d || d.status !== "open") return { ok: false, status: d?.status ?? "missing", wallet: p?.wallet ?? 0 };
      const status = args.refund ? "refunded" : "rejected";
      await db.update(schema.disputes).set({ status }).where(eq(schema.disputes.id, d.id));
      let wallet = p?.wallet ?? 0;
      if (args.refund && p) {
        wallet = p.wallet + d.amount;
        await db.batch([
          db.update(schema.profile).set({ wallet }).where(eq(schema.profile.id, 1)),
          db.insert(schema.transactions).values({
            kind: "refund", amount: d.amount,
            note: `Dispute refund · ${d.displayName} · ${d.reason.slice(0, 60)}`,
          }),
        ]);
      }
      await audit(ctx, "admin", `dispute_${status}`, `₹${d.amount} dispute from ${d.displayName} ${status}.`);
      ctx.invalidateQueries();
      return { ok: true, status, wallet };
    },
  }),

  adminModerateFlag: defineAction({
    description: "Actions or dismisses a chat moderation / fraud flag.",
    request: z.object({ sessionToken: z.string().max(200).optional(), flagId: z.number().int().positive(), action: z.enum(["actioned", "dismissed"]) }),
    response: z.object({ ok: z.boolean(), status: z.string() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      await getSettings(ctx);
      const [f] = await db.select().from(schema.moderationFlags).where(eq(schema.moderationFlags.id, args.flagId));
      if (!f || f.status !== "open") return { ok: false, status: f?.status ?? "missing" };
      await db.update(schema.moderationFlags).set({ status: args.action }).where(eq(schema.moderationFlags.id, f.id));
      await audit(ctx, "admin", `flag_${args.action}`, `${f.kind} · ${f.subject} ${args.action}.`);
      ctx.invalidateQueries();
      return { ok: true, status: args.action };
    },
  }),

  adminPayPayout: defineAction({
    description: "Marks an astrologer payout as paid.",
    request: z.object({ sessionToken: z.string().max(200).optional(), payoutId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean(), status: z.string() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      await getSettings(ctx);
      const [pay] = await db.select().from(schema.payouts).where(eq(schema.payouts.id, args.payoutId));
      if (!pay || pay.status !== "pending") return { ok: false, status: pay?.status ?? "missing" };
      await db.update(schema.payouts).set({ status: "paid", paidAt: new Date() }).where(eq(schema.payouts.id, pay.id));
      await audit(ctx, "admin", "payout_paid", `₹${pay.amount} paid to ${pay.astrologerId} (${pay.periodLabel}).`);
      ctx.invalidateQueries();
      return { ok: true, status: "paid" };
    },
  }),

  adminUpdateSettings: defineAction({
    description: "Updates platform pool-share, trial minutes and top-up rate limits used by billing and payouts.",
    request: z.object({
      sessionToken: z.string().max(200).optional(),
      commissionPct: z.number().int().min(0).max(60),
      freeMinutes: z.number().int().min(0).max(15),
      minPrice: z.number().int().min(1).max(100),
      maxPrice: z.number().int().min(20).max(1000),
    }),
    response: z.object({ ok: z.boolean(), error: z.string().nullable() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      await getSettings(ctx);
      if (args.maxPrice <= args.minPrice) return { ok: false, error: "Max price must exceed min price" };
      const { sessionToken: _sessionToken, ...settingsValues } = args;
      await db.update(schema.platformSettings).set(settingsValues).where(eq(schema.platformSettings.id, 1));
      await audit(ctx, "admin", "settings_update", `Platform pool share ${args.commissionPct}%, trial ${args.freeMinutes} min, top-up rate ₹${args.minPrice}–₹${args.maxPrice}/min.`);
      ctx.invalidateQueries();
      return { ok: true, error: null };
    },
  }),

  adminSaveContent: defineAction({
    description: "Creates or updates a horoscope/remedy content item, including sponsored labelling.",
    request: z.object({
      sessionToken: z.string().max(200).optional(),
      id: z.number().int().positive().nullable(),
      kind: z.enum(["horoscope", "remedy"]),
      title: z.string().trim().min(1).max(120),
      body: z.string().trim().min(1).max(600),
      status: z.enum(["draft", "published"]),
      sponsored: z.boolean(),
    }),
    response: z.object({ ok: z.boolean(), id: z.number() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      await getSettings(ctx);
      const values = {
        kind: args.kind, title: args.title, body: args.body,
        status: args.status, sponsored: args.sponsored ? 1 : 0, updatedAt: new Date(),
      };
      let id = args.id ?? 0;
      if (args.id) {
        await db.update(schema.contentItems).set(values).where(eq(schema.contentItems.id, args.id));
      } else {
        const [row] = await db.insert(schema.contentItems).values(values).returning();
        id = row?.id ?? 0;
      }
      await audit(ctx, "admin", "content_save", `${args.kind} "${args.title}" ${args.status}${args.sponsored ? " (sponsored, labelled)" : ""}.`);
      ctx.invalidateQueries();
      return { ok: true, id };
    },
  }),

  adminDeleteContent: defineAction({
    description: "Deletes a horoscope/remedy content item.",
    request: z.object({ sessionToken: z.string().max(200).optional(), id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      await getSettings(ctx);
      await db.delete(schema.contentItems).where(eq(schema.contentItems.id, args.id));
      await audit(ctx, "admin", "content_delete", `Content item ${args.id} deleted.`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminSetAccountRole: defineAction({
    description: "Assigns an account's role (user, astrologer or admin) and optionally links an astrologer profile; admin/owner only, audit-logged.",
    request: z.object({
      sessionToken: z.string().max(200).optional(),
      accountId: z.number().int().positive(),
      role: z.enum(["user", "astrologer", "admin"]),
      astrologerId: z.string().max(20).nullable(),
    }),
    response: z.object({ ok: z.boolean(), error: z.string().nullable() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, args.accountId));
      if (!account) return { ok: false, error: "account_not_found" };
      await db.update(schema.accounts)
        .set({ role: args.role, astrologerId: args.role === "astrologer" ? args.astrologerId : null })
        .where(eq(schema.accounts.id, account.id));
      await audit(ctx, "admin", "account_role",
        `${maskPhone(account.phone)} role ${account.role} -> ${args.role}${args.role === "astrologer" && args.astrologerId ? ` (profile ${args.astrologerId})` : ""}.`);
      ctx.invalidateQueries();
      return { ok: true, error: null };
    },
  }),

  adminRefundPayment: defineAction({
    description: "Refunds a paid subscription payment order (sandbox: marks refunded, cancels the linked plan, audit-logged); admin/owner only.",
    request: z.object({
      sessionToken: z.string().max(200).optional(),
      orderId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.boolean(), status: z.string(), error: z.string().nullable() }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      const [order] = await db.select().from(schema.paymentOrders).where(eq(schema.paymentOrders.id, args.orderId));
      if (!order) return { ok: false, status: "missing", error: "order_not_found" };
      if (order.status !== "paid") return { ok: false, status: order.status, error: "not_paid" };
      await db.update(schema.paymentOrders)
        .set({ status: "refunded", refundedAt: new Date() })
        .where(eq(schema.paymentOrders.id, order.id));
      if (order.subscriptionId) {
        await db.update(schema.subscriptions)
          .set({ status: "cancelled", cancelledAt: new Date() })
          .where(eq(schema.subscriptions.id, order.subscriptionId));
      }
      await db.insert(schema.transactions).values({
        kind: "refund", amount: Math.round(order.amountPaise / 100), guest: order.guest,
        note: `Subscription refund · ${planById(order.planId)?.name ?? order.planId} · invoice ${order.invoiceNo || order.id} (${order.provider})`,
      });
      await audit(ctx, "admin", "payment_refund",
        `Refunded ₹${(order.amountPaise / 100).toLocaleString("en-IN")} for ${planById(order.planId)?.name ?? order.planId} order ${order.id} (${order.provider}).`);
      ctx.invalidateQueries();
      return { ok: true, status: "refunded", error: null };
    },
  }),

  getReviewFeedback: defineAction({
    description: "Owner/admin-only inbox of friend-review feedback: ratings, likes, confusion points, would-pay answers and preferred plan tiers, with summary counts.",
    request: z.object({ sessionToken: z.string().max(200).optional() }),
    response: z.object({
      items: z.array(z.object({
        id: z.number(), name: z.string(), rating: z.number(), liked: z.string(),
        confused: z.string(), wouldPay: z.string(), planTier: z.string().nullable(),
        language: z.string(), createdAt: z.string(),
      })),
      summary: z.object({
        total: z.number(), avgRating: z.number(),
        wouldPayYes: z.number(), wouldPayMaybe: z.number(), wouldPayNo: z.number(),
        tiers: z.object({ jyoti: z.number(), nakshatra: z.number(), rajayoga: z.number() }),
      }),
    }),
    async handler(ctx, args) {
      await requireRole(ctx, args.sessionToken, ["admin"]);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.reviewFeedback)
        .orderBy(desc(schema.reviewFeedback.id)).limit(200);
      const tiers = { jyoti: 0, nakshatra: 0, rajayoga: 0 };
      for (const r of rows) if (r.planTier) tiers[r.planTier] += 1;
      return {
        items: rows.map((r) => ({
          id: r.id, name: r.name, rating: r.rating, liked: r.liked,
          confused: r.confused, wouldPay: r.wouldPay, planTier: r.planTier,
          language: r.language, createdAt: r.createdAt.toISOString(),
        })),
        summary: {
          total: rows.length,
          avgRating: rows.length
            ? Math.round((rows.reduce((a, r) => a + r.rating, 0) / rows.length) * 100) / 100
            : 0,
          wouldPayYes: rows.filter((r) => r.wouldPay === "yes").length,
          wouldPayMaybe: rows.filter((r) => r.wouldPay === "maybe").length,
          wouldPayNo: rows.filter((r) => r.wouldPay === "no").length,
          tiers,
        },
      };
    },
  }),
};
