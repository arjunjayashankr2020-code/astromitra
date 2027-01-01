import { integer, primaryKey, real, sqliteTable, text } from "../src/local/db";

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  name: text("name").notNull().default(""),
  dob: text("dob").notNull().default(""),
  tob: text("tob").notNull().default(""),
  pob: text("pob").notNull().default(""),
  language: text("language").notNull().default("ml"),
  wallet: integer("wallet").notNull().default(0),
  freeUsed: integer("free_used").notNull().default(0),
  anonymous: integer("anonymous").notNull().default(0),
  displayName: text("display_name").notNull().default(""),
  lat: real("lat"),
  lon: real("lon"),
  tz: text("tz").notNull().default("Asia/Kolkata"),
  accountId: integer("account_id"),
  guestKey: text("guest_key").notNull().default(""),
});

/* Friend-review partition: rows with guest = 1 belong to the shared-link
   demo experience (clean demo profile id 2); guest = 0 is the owner's
   private data. Server actions scope every read/write by viewer, so a
   shared-link visitor never sees or overwrites the owner's rows. */
export const favorites = sqliteTable("favorites", {
  astrologerId: text("astrologer_id").notNull(),
  guest: integer("guest").notNull().default(0),
  guestKey: text("guest_key").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.astrologerId, t.guest, t.guestKey] })]);

export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  astrologerId: text("astrologer_id").notNull(),
  kind: text("kind", { enum: ["chat", "call"] }).notNull(),
  isFree: integer("is_free").notNull().default(0),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  endedAt: integer("ended_at", { mode: "timestamp_ms" }),
  minutes: integer("minutes").notNull().default(0),
  cost: integer("cost").notNull().default(0),
  rating: integer("rating"),
  recordingDeleted: integer("recording_deleted").notNull().default(0),
  planMinutes: integer("plan_minutes").notNull().default(0),
  coverage: text("coverage").notNull().default(""),
  guest: integer("guest").notNull().default(0),
  guestKey: text("guest_key").notNull().default(""),
  stateJson: text("state_json").notNull().default(""),
});

export const subscriptions = sqliteTable("subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  planId: text("plan_id", { enum: ["jyoti", "nakshatra", "rajayoga"] }).notNull(),
  cycle: text("cycle", { enum: ["monthly", "yearly"] }).notNull(),
  status: text("status", { enum: ["active", "cancelled", "replaced"] }).notNull().default("active"),
  pricePaid: integer("price_paid").notNull(),
  minutesUsed: integer("minutes_used").notNull().default(0),
  minutesPeriod: text("minutes_period").notNull().default(""),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  renewsAt: integer("renews_at", { mode: "timestamp_ms" }).notNull(),
  cancelledAt: integer("cancelled_at", { mode: "timestamp_ms" }),
  accountId: integer("account_id"),
  paymentOrderId: integer("payment_order_id"),
  guest: integer("guest").notNull().default(0),
  guestKey: text("guest_key").notNull().default(""),
});

export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("session_id").notNull(),
  role: text("role", { enum: ["user", "astro"] }).notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const transactions = sqliteTable("transactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  amount: integer("amount").notNull(),
  note: text("note").notNull(),
  guest: integer("guest").notNull().default(0),
  guestKey: text("guest_key").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const kundlis = sqliteTable("kundlis", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  dob: text("dob").notNull(),
  tob: text("tob").notNull(),
  pob: text("pob").notNull(),
  rashi: text("rashi").notNull(),
  nakshatra: text("nakshatra").notNull(),
  lagna: text("lagna").notNull(),
  reading: text("reading").notNull(),
  lat: real("lat"),
  lon: real("lon"),
  tz: text("tz").notNull().default("Asia/Kolkata"),
  guest: integer("guest").notNull().default(0),
  guestKey: text("guest_key").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const orders = sqliteTable("orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  items: text("items").notNull(),
  total: integer("total").notNull(),
  guest: integer("guest").notNull().default(0),
  guestKey: text("guest_key").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const horoscopes = sqliteTable("horoscopes", {
  cacheKey: text("cache_key").primaryKey(),
  payload: text("payload").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const astroOverrides = sqliteTable("astro_overrides", {
  astrologerId: text("astrologer_id").primaryKey(),
  online: integer("online"),
  price: integer("price"),
  languages: text("languages"),
  topics: text("topics"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const panelRequests = sqliteTable("panel_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  astrologerId: text("astrologer_id").notNull(),
  kind: text("kind", { enum: ["chat", "call"] }).notNull(),
  displayName: text("display_name").notNull(),
  topic: text("topic").notNull(),
  language: text("language").notNull(),
  sharedDetail: text("shared_detail").notNull().default(""),
  status: text("status", { enum: ["pending", "accepted", "rejected"] }).notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const panelSessions = sqliteTable("panel_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  astrologerId: text("astrologer_id").notNull(),
  displayName: text("display_name").notNull(),
  kind: text("kind", { enum: ["chat", "call"] }).notNull(),
  minutes: integer("minutes").notNull(),
  gross: integer("gross").notNull(),
  rating: integer("rating"),
  review: text("review").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const payouts = sqliteTable("payouts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  astrologerId: text("astrologer_id").notNull(),
  amount: integer("amount").notNull(),
  periodLabel: text("period_label").notNull(),
  status: text("status", { enum: ["pending", "paid"] }).notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  paidAt: integer("paid_at", { mode: "timestamp_ms" }),
});

export const applications = sqliteTable("applications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  city: text("city").notNull(),
  expertise: text("expertise").notNull(),
  topics: text("topics").notNull(),
  languages: text("languages").notNull(),
  exp: integer("exp").notNull(),
  price: integer("price").notNull().default(30),
  checklist: text("checklist").notNull().default("{}"),
  status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const disputes = sqliteTable("disputes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  displayName: text("display_name").notNull(),
  astrologerId: text("astrologer_id").notNull(),
  amount: integer("amount").notNull(),
  reason: text("reason").notNull(),
  status: text("status", { enum: ["open", "refunded", "rejected"] }).notNull().default("open"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const moderationFlags = sqliteTable("moderation_flags", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  detail: text("detail").notNull(),
  subject: text("subject").notNull(),
  severity: text("severity").notNull().default("medium"),
  status: text("status", { enum: ["open", "actioned", "dismissed"] }).notNull().default("open"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  detail: text("detail").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const platformSettings = sqliteTable("platform_settings", {
  id: integer("id").primaryKey(),
  commissionPct: integer("commission_pct").notNull().default(30),
  freeMinutes: integer("free_minutes").notNull().default(5),
  minPrice: integer("min_price").notNull().default(10),
  maxPrice: integer("max_price").notNull().default(200),
});

/* Production account system: phone-OTP accounts with server-side sessions.
   OTP codes and session tokens are only ever stored as SHA-256 hashes.
   Roles are assigned by an admin (or the Space owner in demo preview);
   a fresh signup is always role "user". */
export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  phone: text("phone").notNull().unique(),
  name: text("name").notNull().default(""),
  role: text("role", { enum: ["user", "astrologer", "admin"] }).notNull().default("user"),
  astrologerId: text("astrologer_id"),
  status: text("status", { enum: ["active", "disabled"] }).notNull().default("active"),
  consentAt: integer("consent_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  lastLoginAt: integer("last_login_at", { mode: "timestamp_ms" }),
});

export const authSessions = sqliteTable("auth_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
});

export const otpChallenges = sqliteTable("otp_challenges", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  phone: text("phone").notNull(),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  consumedAt: integer("consumed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/* Webhook-ready payment orders. Provider fields stay sandbox-labelled
   until real Razorpay credentials are configured; amounts in paise,
   GST-inclusive (18% GST extracted from the plan price). */
export const paymentOrders = sqliteTable("payment_orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id"),
  planId: text("plan_id", { enum: ["jyoti", "nakshatra", "rajayoga"] }).notNull(),
  cycle: text("cycle", { enum: ["monthly", "yearly"] }).notNull(),
  amountPaise: integer("amount_paise").notNull(),
  basePaise: integer("base_paise").notNull(),
  gstPaise: integer("gst_paise").notNull(),
  status: text("status", { enum: ["created", "pending", "paid", "failed", "refunded"] }).notNull().default("created"),
  method: text("method").notNull().default("upi"),
  methodDetail: text("method_detail").notNull().default(""),
  provider: text("provider").notNull().default("sandbox"),
  providerOrderId: text("provider_order_id").notNull().default(""),
  providerPaymentId: text("provider_payment_id").notNull().default(""),
  invoiceNo: text("invoice_no").notNull().default(""),
  subscriptionId: integer("subscription_id"),
  failureReason: text("failure_reason").notNull().default(""),
  guest: integer("guest").notNull().default(0),
  guestKey: text("guest_key").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  paidAt: integer("paid_at", { mode: "timestamp_ms" }),
  refundedAt: integer("refunded_at", { mode: "timestamp_ms" }),
});

export const contentItems = sqliteTable("content_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["horoscope", "remedy"] }).notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  status: text("status", { enum: ["draft", "published"] }).notNull().default("draft"),
  sponsored: integer("sponsored").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/* Friend-review feedback submitted from the shared-link demo. Read only
   by the owner/admin in the admin panel feedback inbox. */
export const reviewFeedback = sqliteTable("review_feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default(""),
  rating: integer("rating").notNull(),
  liked: text("liked").notNull().default(""),
  confused: text("confused").notNull().default(""),
  wouldPay: text("would_pay", { enum: ["yes", "maybe", "no"] }).notNull(),
  planTier: text("plan_tier", { enum: ["jyoti", "nakshatra", "rajayoga"] }),
  language: text("language").notNull().default("ml"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
