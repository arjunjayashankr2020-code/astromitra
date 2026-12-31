import { useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bell, CalendarDays, Check, CreditCard, Crown, Download, Landmark, Moon, Percent,
  ReceiptText, ScrollText, ShieldCheck, Smartphone, Sparkles, Users, X,
} from "lucide-react";
import { actionFields } from "./local/fields";
import type { Actions } from "../server/actions";
import { PLANS, type LangCode, type Plan, type PlanCycle } from "../server/catalog";

const FIELDS = actionFields<typeof Actions>();
import { api } from "./api";
import { t } from "./i18n";
import { at, invoiceText, type Account, type PaymentOrder } from "./auth";

export interface Subscription {
  id: number; planId: string; planName: string; cycle: string; status: string;
  pricePaid: number; minutesIncluded: number; minutesUsed: number;
  minutesRemaining: number; storeDiscountPct: number; minutesResetAt: string;
  startedAt: string; renewsAt: string;
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const fmtDate = (lang: LangCode, iso: string) =>
  new Date(iso).toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, {
    day: "numeric", month: "short", year: "numeric",
  });

const PLAN_ICONS = { jyoti: Sparkles, nakshatra: Moon, rajayoga: Crown } as const;

export function planFeatures(lang: LangCode, plan: Plan): string[] {
  const base = [
    t(lang, "horoscopeIncluded"),
    t(lang, "kundliMatchingIncluded"),
    `${t(lang, "queue")}: ${t(lang, plan.queue === "standard" ? "standardQueue" : plan.queue === "priority" ? "priorityQueue" : "featuredQueue")}`,
    `${t(lang, "birthProfiles")}: ${plan.profiles === 0 ? t(lang, "unlimited") : plan.profiles}`,
  ];
  if (plan.id === "nakshatra") {
    return [
      `${t(lang, "everythingIn")} Mitra Jyoti`,
      `${t(lang, "queue")}: ${t(lang, "priorityQueue")}`,
      t(lang, "monthlyPrediction"),
      t(lang, "panchangAlerts"),
      `${t(lang, "birthProfiles")}: 3`,
      `${plan.storeDiscountPct}% ${t(lang, "storeDiscount").toLowerCase()}`,
    ];
  }
  if (plan.id === "rajayoga") {
    return [
      `${t(lang, "everythingIn")} Mitra Nakshatra`,
      t(lang, "priorityVaishnav"),
      t(lang, "dedicatedConsult"),
      `${t(lang, "birthProfiles")}: ${t(lang, "unlimited")}`,
      `${plan.storeDiscountPct}% ${t(lang, "storeDiscount").toLowerCase()}`,
      t(lang, "exclusiveRemedies"),
    ];
  }
  return base;
}

function usePlanMutations(lang: LangCode, showToast: (m: string) => void) {
  const queryClient = useQueryClient();
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["state"] });
    queryClient.invalidateQueries({ queryKey: ["panel"] });
  };
  const cancelMut = useMutation({
    mutationFn: () => api.cancelSubscription({}),
    onSuccess: () => { invalidate(); showToast(t(lang, "cancelPlan")); },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const resumeMut = useMutation({
    mutationFn: () => api.resumeSubscription({}),
    onSuccess: () => { invalidate(); showToast(`👑 ${t(lang, "currentPlan")}`); },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  return { cancelMut, resumeMut };
}

export function CurrentPlanCard({ lang, subscription, showToast, onViewPlans }: {
  lang: LangCode; subscription: Subscription | null;
  showToast: (m: string) => void; onViewPlans?: () => void;
}) {
  const { cancelMut, resumeMut } = usePlanMutations(lang, showToast);
  const [confirmCancel, setConfirmCancel] = useState(false);
  if (!subscription) {
    return (
      <section className="lux-panel relative mt-4 overflow-hidden rounded-[24px] p-5 text-white sm:p-6" aria-label={t(lang, "plans")}>
        <div className="relative flex flex-wrap items-center gap-4">
          <span className="badge-gold flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-[0_10px_24px_rgba(201,162,39,.45)]">
            <Crown size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-extrabold">{t(lang, "plansTitle")}</h2>
            <p className="text-sm text-[#d8cff2]">{t(lang, "plansSub")}</p>
          </div>
          {onViewPlans && (
            <button type="button" onClick={onViewPlans} aria-label={t(lang, "viewPlans")}
              className="btn-gold flex h-11 items-center rounded-full px-6 font-display font-extrabold shadow-[0_12px_28px_rgba(201,162,39,.5)]">
              {t(lang, "viewPlans")}
            </button>
          )}
        </div>
      </section>
    );
  }
  const pct = subscription.minutesIncluded
    ? Math.min(100, Math.round((subscription.minutesUsed / subscription.minutesIncluded) * 100))
    : 0;
  const cancelled = subscription.status === "cancelled";
  return (
    <section className="lux-panel rise relative mt-4 overflow-hidden rounded-[24px] p-5 text-white sm:p-6"
      aria-label={`${t(lang, "currentPlan")}: ${subscription.planName}`}>
      <div className="relative">
        <div className="flex flex-wrap items-start gap-3">
          <span className="badge-gold flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-[0_10px_24px_rgba(201,162,39,.45)]">
            <Crown size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-extrabold tracking-[0.16em] text-[#e8c877] uppercase">{t(lang, "currentPlan")}</p>
            <h2 className="gold-text font-display text-[26px] leading-tight font-extrabold">{subscription.planName}</h2>
            <p className="text-sm text-[#d8cff2]">
              {inr(subscription.pricePaid)} · {subscription.cycle === "yearly" ? t(lang, "yearly") : t(lang, "monthly")}
              {" · "}{cancelled ? t(lang, "cancelsOn") : t(lang, "renewsOn")} {fmtDate(lang, subscription.renewsAt)}
              {" · "}{t(lang, "inclGst")}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${cancelled ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>
            {cancelled ? t(lang, "cancelPlan") : `✓ ${t(lang, "currentPlan")}`}
          </span>
        </div>
        <div className="mt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-display text-lg font-extrabold">
              {subscription.minutesRemaining} {t(lang, "minutesLeft")}
            </span>
            <span className="text-[#cbbfe8]">
              {subscription.minutesUsed} {t(lang, "minutesUsedOf")} {subscription.minutesIncluded} {t(lang, "includedMinutes")}
              {" · "}{t(lang, "minutesReset")} {fmtDate(lang, subscription.minutesResetAt)}
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/15" role="img"
            aria-label={`${subscription.minutesRemaining} ${t(lang, "minutesLeft")}`}>
            <div className="bar-fill h-full rounded-full bg-gradient-to-r from-[#8a6a1c] via-[#c9a227] to-[#f6e9c4]"
              style={{ width: `${Math.max(0, 100 - pct)}%` }} />
          </div>
          {subscription.storeDiscountPct > 0 && (
            <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#c9a227]/15 px-3 py-1 text-xs font-bold text-[#e8c877] ring-1 ring-[#c9a227]/40">
              <Percent size={12} /> {subscription.storeDiscountPct}% {t(lang, "memberDiscount")}
            </p>
          )}
        </div>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-[#c9a227]/25 pt-4">
          {onViewPlans && (
            <button type="button" onClick={onViewPlans} aria-label={t(lang, "managePlan")}
              className="btn-gold flex h-11 items-center rounded-full px-5 font-display text-sm font-extrabold">
              {t(lang, "managePlan")}
            </button>
          )}
          {cancelled ? (
            <button type="button" disabled={resumeMut.isPending} onClick={() => resumeMut.mutate()}
              aria-label={`${t(lang, "resumePlan")} ${subscription.planName}`}
              className="flex h-11 items-center rounded-full border-[1.5px] border-[#c9a227] px-5 font-display text-sm font-bold text-[#e8c877] disabled:opacity-40">
              {resumeMut.isPending ? t(lang, "loading") : t(lang, "resumePlan")}
            </button>
          ) : confirmCancel ? (
            <>
              <span className="flex items-center text-sm text-[#d8cff2]">{t(lang, "cancelsOn")} {fmtDate(lang, subscription.renewsAt)}</span>
              <button type="button" disabled={cancelMut.isPending}
                onClick={() => { cancelMut.mutate(); setConfirmCancel(false); }}
                aria-label={`${t(lang, "cancelPlan")} ${subscription.planName}`}
                className="flex h-11 items-center rounded-full bg-red-600 px-5 font-display text-sm font-bold text-white disabled:opacity-40">
                {cancelMut.isPending ? t(lang, "loading") : t(lang, "cancelPlan")}
              </button>
              <button type="button" onClick={() => setConfirmCancel(false)} aria-label={t(lang, "cancel")}
                className="flex h-11 items-center rounded-full bg-white/10 px-5 font-display text-sm font-bold ring-1 ring-white/30">
                {t(lang, "cancel")}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmCancel(true)}
              aria-label={`${t(lang, "cancelPlan")} ${subscription.planName}`}
              className="flex h-11 items-center rounded-full bg-white/10 px-5 font-display text-sm font-bold ring-1 ring-white/30">
              {t(lang, "cancelPlan")}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export function PlansSection({ lang, subscription, freeAvailable, showToast, compact = false, onViewPlans, token = null, account = null, onLogin, reviewMode = false }: {
  lang: LangCode; subscription: Subscription | null; freeAvailable: boolean;
  showToast: (m: string) => void; compact?: boolean; onViewPlans?: () => void;
  token?: string | null; account?: Account | null; onLogin?: () => void;
  reviewMode?: boolean;
}) {
  const [cycle, setCycle] = useState<PlanCycle>(
    subscription?.cycle === "yearly" ? "yearly" : "monthly",
  );
  const [confirm, setConfirm] = useState<Plan | null>(null);
  const { resumeMut } = usePlanMutations(lang, showToast);
  const currentPlan = PLANS.find((p) => p.id === subscription?.planId);

  const ctaFor = (plan: Plan): { label: string; disabled: boolean; action: () => void } => {
    if (subscription && subscription.planId === plan.id) {
      if (subscription.status === "cancelled") {
        return { label: t(lang, "resumePlan"), disabled: resumeMut.isPending, action: () => resumeMut.mutate() };
      }
      if (subscription.cycle === cycle) {
        return { label: `✓ ${t(lang, "currentPlan")}`, disabled: true, action: () => undefined };
      }
      return { label: t(lang, "switchPlan"), disabled: false, action: () => setConfirm(plan) };
    }
    if (subscription && currentPlan) {
      return {
        label: plan.monthly > currentPlan.monthly ? t(lang, "upgradePlan") : t(lang, "switchPlan"),
        disabled: false, action: () => setConfirm(plan),
      };
    }
    return { label: t(lang, "subscribe"), disabled: false, action: () => setConfirm(plan) };
  };

  return (
    <section aria-label={t(lang, "plans")} className={compact ? "" : "mt-2"}>
      {!compact && (
        <div className="mt-5 text-center">
          <p className="badge-gold inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-extrabold tracking-[0.16em] uppercase shadow-[0_8px_20px_rgba(201,162,39,.4)]">
            <Crown size={12} /> {t(lang, "plans")}
          </p>
          <h1 className="gold-text mt-3 font-display text-[34px] leading-tight font-extrabold sm:text-[42px]">{t(lang, "plansTitle")}</h1>
          <p className="mx-auto mt-2 max-w-xl text-[15px] leading-relaxed text-[var(--dim)]">{t(lang, "plansSub")}</p>
          {freeAvailable && (
            <p className="mt-2 text-sm font-bold text-[var(--gold-deep)]">🎉 {t(lang, "firstFreeApplied")}</p>
          )}
        </div>
      )}

      {/* Monthly / yearly toggle */}
      <div className="mt-5 flex justify-center">
        <div className="flex rounded-full border border-[var(--gold)]/50 bg-[var(--surface)] p-1 shadow-[var(--shadow-card)]" role="tablist" aria-label={t(lang, "plans")}>
          {(["monthly", "yearly"] as const).map((c) => (
            <button key={c} type="button" role="tab" aria-selected={cycle === c}
              aria-label={c === "monthly" ? t(lang, "monthly") : `${t(lang, "yearly")} · ${t(lang, "twoMonthsFree")}`}
              onClick={() => setCycle(c)}
              className={`flex h-10 items-center gap-1.5 rounded-full px-5 font-display text-sm font-bold ${
                cycle === c ? "btn-gold shadow-[0_8px_20px_rgba(201,162,39,.4)]" : "text-[var(--dim)]"
              }`}>
              {t(lang, c)}
              {c === "yearly" && (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${cycle === c ? "bg-[#1d1403]/15" : "bg-[var(--gold-tint)] text-[var(--gold-deep)]"}`}>
                  {t(lang, "twoMonthsFree")}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid items-stretch gap-4 md:grid-cols-3">
        {PLANS.map((plan, i) => {
          const Icon = PLAN_ICONS[plan.id];
          const isCurrent = subscription?.planId === plan.id && subscription.status === "active";
          const price = cycle === "monthly" ? plan.monthly : Math.round(plan.yearly / 12);
          const cta = ctaFor(plan);
          const dark = plan.id === "rajayoga";
          const features = planFeatures(lang, plan);
          return (
            <article key={plan.id} style={{ animationDelay: `${i * 90}ms` }}
              aria-label={`${plan.name} ${inr(cycle === "monthly" ? plan.monthly : plan.yearly)}`}
              className={`rise relative flex flex-col overflow-hidden rounded-[26px] p-6 ${
                plan.popular ? "order-first md:order-none" : ""
              } ${
                dark
                  ? "lux-panel text-white"
                  : `card ${plan.popular ? "!border-2 !border-[var(--gold)] shadow-[0_20px_48px_rgba(201,162,39,.28)]" : ""}`
              }`}>
              {plan.popular && (
                <p className="badge-gold absolute top-4 right-4 rounded-full px-3 py-1 text-[10px] font-extrabold tracking-[0.14em] uppercase shadow-[0_8px_20px_rgba(201,162,39,.45)]">
                  {t(lang, "mostPopular")}
                </p>
              )}
              {isCurrent && (
                <p className="absolute top-4 right-4 rounded-full bg-emerald-600 px-3 py-1 text-[10px] font-extrabold tracking-[0.14em] text-white uppercase">
                  ✓ {t(lang, "currentPlan")}
                </p>
              )}
              <div className="relative flex flex-1 flex-col">
                <span className={`flex h-12 w-12 items-center justify-center rounded-full ${
                  dark ? "badge-gold" : "bg-[var(--ink)] text-[var(--gold-soft)] ring-1 ring-[var(--gold)]/50"
                }`}>
                  <Icon size={22} />
                </span>
                <h2 className={`mt-3.5 font-display text-[24px] leading-tight font-extrabold ${dark ? "gold-text" : "text-[var(--text)]"}`}>
                  {plan.name}
                </h2>
                <p className="mt-2 flex items-baseline gap-1">
                  <span className="font-display text-[38px] leading-none font-extrabold">{inr(price)}</span>
                  <span className={dark ? "text-[#cbbfe8]" : "text-[var(--dim)]"}>
                    {cycle === "monthly" ? t(lang, "perMonth") : t(lang, "perMonthEq")}
                  </span>
                </p>
                <p className={`mt-1 text-xs font-semibold ${dark ? "text-[#e8c877]" : "text-[var(--gold-deep)]"}`}>
                  {cycle === "yearly"
                    ? `${inr(plan.yearly)}${t(lang, "perYear")} · ${t(lang, "twoMonthsFree")} · ${t(lang, "inclGst")}`
                    : `${t(lang, "inclGst")} · ${t(lang, "cancelAnytime").split("·")[0]?.trim()}`}
                </p>
                <p className={`mt-3 inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-sm font-extrabold ${
                  dark ? "bg-[#c9a227]/15 text-[#e8c877] ring-1 ring-[#c9a227]/40" : "bg-[var(--gold-tint)] text-[var(--gold-deep)] ring-1 ring-[var(--gold)]/35"
                }`}>
                  {plan.minutes} {t(lang, "includedMinutes")}
                </p>
                <ul className="mt-4 flex-1 space-y-2 text-sm leading-snug">
                  {(compact ? features.slice(0, 5) : features).map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check size={16} className={`mt-0.5 shrink-0 ${dark ? "text-[#e8c877]" : "text-emerald-600"}`} />
                      <span className={dark ? "text-[#e6def7]" : ""}>{f}</span>
                    </li>
                  ))}
                </ul>
                <button type="button" disabled={cta.disabled}
                  onClick={cta.action}
                  aria-label={`${cta.label} ${plan.name} ${inr(cycle === "monthly" ? plan.monthly : plan.yearly)}`}
                  className={`mt-6 flex h-12 w-full items-center justify-center rounded-full font-display font-extrabold disabled:opacity-50 ${
                    plan.popular || dark
                      ? "btn-gold shadow-[0_12px_28px_rgba(201,162,39,.45)]"
                      : "border-[1.5px] border-[var(--gold)] text-[var(--gold-deep)]"
                  }`}>
                  {cta.label}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-[var(--dim)]">
        <ShieldCheck size={14} className="shrink-0 text-emerald-600" /> {t(lang, "cancelAnytime")}
      </p>
      {compact && onViewPlans && (
        <div className="mt-3 text-center">
          <button type="button" onClick={onViewPlans} aria-label={t(lang, "comparePlans")}
            className="font-display text-sm font-bold text-[var(--gold-deep)]">
            {t(lang, "comparePlans")} →
          </button>
        </div>
      )}

      {!compact && <ComparisonTable lang={lang} />}

      {/* Checkout sheet (portal: the animated page container would
          otherwise trap fixed positioning at the page bottom) */}
      {confirm && (
        <CheckoutSheet
          lang={lang} plan={confirm} cycle={cycle} token={token} account={account}
          onLogin={onLogin} showToast={showToast} onClose={() => setConfirm(null)}
          reviewMode={reviewMode}
        />
      )}
    </section>
  );
}

type PayMethod = "upi" | "card" | "netbanking";
type CheckoutStage = "form" | "success" | "failure" | "pending";

function CheckoutSheet({ lang, plan, cycle, token, account, onLogin, showToast, onClose, reviewMode = false }: {
  lang: LangCode; plan: Plan; cycle: PlanCycle;
  token: string | null; account: Account | null;
  onLogin?: () => void; showToast: (m: string) => void; onClose: () => void;
  reviewMode?: boolean;
}) {
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<PayMethod>("upi");
  const [upiId, setUpiId] = useState("");
  const [cardNo, setCardNo] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [bank, setBank] = useState("HDFC Bank");
  const [stage, setStage] = useState<CheckoutStage>("form");
  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const [error, setError] = useState("");
  const price = cycle === "monthly" ? plan.monthly : plan.yearly;
  const base = Math.round((price / 1.18) * 100) / 100;
  const gst = Math.round((price - base) * 100) / 100;
  const money = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["state"] });
    queryClient.invalidateQueries({ queryKey: ["panel"] });
    queryClient.invalidateQueries({ queryKey: ["paymentOrders"] });
  };
  const confirmMut = useMutation({
    mutationFn: (args: { orderId: number; outcome: "success" | "failure" | "pending" }) =>
      api.confirmSandboxPayment({ orderId: args.orderId, outcome: args.outcome, ...(token ? { token } : {}) }),
    onSuccess: (res) => {
      invalidate();
      if (res.order) setOrder(res.order);
      if (res.order?.status === "paid") {
        setStage("success");
        showToast(`👑 ${t(lang, "welcomeTo")} ${plan.name}`);
      } else if (res.order?.status === "pending") {
        setStage("pending");
      } else if (res.order?.status === "failed") {
        setStage("failure");
      } else {
        setError(t(lang, "errorRetry"));
      }
    },
    onError: () => setError(t(lang, "errorRetry")),
  });
  const payMut = useMutation({
    mutationFn: async (outcome: "success" | "failure" | "pending") => {
      const detail = method === "upi" ? upiId.trim()
        : method === "card" ? cardNo.replace(/\D/g, "").slice(-4)
          : bank;
      const created = await api.createPaymentOrder({
        planId: plan.id, cycle, method, methodDetail: detail,
        ...(token ? { token } : {}),
      });
      if (!created.ok || !created.order) throw new Error(created.error ?? "order_failed");
      return confirmMut.mutateAsync({ orderId: created.order.id, outcome });
    },
    onError: () => setError(t(lang, "errorRetry")),
  });
  const busy = payMut.isPending || confirmMut.isPending;

  const validate = (): boolean => {
    if (method === "upi" && upiId.trim() && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upiId.trim())) {
      setError(lang === "ml" ? "സാധുവായ UPI ഐഡി നൽകൂ (ഉദാ: name@okhdfc)." : "Enter a valid UPI ID (e.g. name@okhdfc).");
      return false;
    }
    if (method === "card") {
      const digits = cardNo.replace(/\D/g, "");
      const [mm = "", yy = ""] = expiry.split("/");
      const expOk = /^\d{2}$/.test(mm) && /^\d{2}$/.test(yy)
        && Number(mm) >= 1 && Number(mm) <= 12
        && new Date(2000 + Number(yy), Number(mm)) > new Date();
      if (digits.length < 15 || digits.length > 16 || !expOk || !/^\d{3}$/.test(cvv)) {
        setError(lang === "ml"
          ? "കാർഡ് നമ്പർ, കാലാവധി (MM/YY), CVV എന്നിവ പരിശോധിക്കൂ. സാൻഡ്‌ബോക്സിൽ യഥാർത്ഥ കാർഡ് ഉപയോഗിക്കരുത്."
          : "Check the card number, expiry (MM/YY) and CVV. Never enter a real card in sandbox.");
        return false;
      }
    }
    setError("");
    return true;
  };
  const pay = (outcome: "success" | "failure" | "pending") => {
    if (busy || !validate()) return;
    payMut.mutate(outcome);
  };
  const downloadInvoice = () => {
    if (!order) return;
    const url = URL.createObjectURL(new Blob([invoiceText(order, account)], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `astromitra-invoice-${order.invoiceNo || order.id}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const methodTabs: Array<[PayMethod, string, typeof Smartphone]> = [
    ["upi", "UPI", Smartphone],
    ["card", lang === "ml" ? "കാർഡ്" : "Card", CreditCard],
    ["netbanking", lang === "ml" ? "നെറ്റ് ബാങ്കിംഗ്" : "Netbanking", Landmark],
  ];
  const fieldCls = "h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base outline-none focus:border-[var(--gold)]";

  return createPortal(
    <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/55 sm:items-center"
      role="dialog" aria-modal="true" aria-label={`${t(lang, "confirmSubscribe")} ${plan.name}`}>
      <div className="reveal max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold tracking-[0.16em] text-[var(--gold-deep)] uppercase">{t(lang, "plans")}</p>
            <h2 className="font-display text-[24px] font-extrabold">{plan.name}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t(lang, "cancel")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)]">
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 rounded-2xl bg-[var(--surface2)] p-4 text-sm">
          <p className="flex justify-between"><span className="text-[var(--dim)]">{plan.name} · {cycle === "monthly" ? t(lang, "monthly") : t(lang, "yearly")}</span><span>{money(base)}</span></p>
          <p className="mt-1 flex justify-between"><span className="text-[var(--dim)]">GST (18%)</span><span>{money(gst)}</span></p>
          <p className="mt-2 flex items-baseline justify-between border-t border-[var(--border)] pt-2">
            <span className="font-bold">{lang === "ml" ? "ആകെ" : "Total"} · {t(lang, "inclGst")}</span>
            <span className="font-display text-2xl font-extrabold">{inr(price)}</span>
          </p>
          <p className="mt-2 flex items-start gap-1.5 text-xs leading-snug text-[var(--dim)]">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
            <span>{t(lang, "autoRenewNote")}</span>
          </p>
        </div>

        <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900 ring-1 ring-amber-300 dark:bg-amber-950 dark:text-amber-200">
          {at(lang, "sandboxPayment")}. {reviewMode
            ? (lang === "ml"
              ? "ഇത് ഡെമോ ചെക്കൗട്ടാണ് — യഥാർത്ഥ പണം പോകില്ല, ലോഗിൻ വേണ്ട."
              : "This is a demo checkout — no real money moves and no sign-in is needed.")
            : lang === "ml"
              ? "Razorpay ബന്ധിപ്പിക്കുന്നതുവരെ ഇത് ഡെമോ ചെക്കൗട്ടാണ്."
              : "This is a demo checkout until Razorpay is connected (see Go-live checklist)."}
        </p>

        {stage === "success" && order ? (
          <div className="mt-5 text-center">
            <span className="pop-in mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-[0_14px_30px_rgba(5,150,105,.4)]">
              <Check size={32} />
            </span>
            <h3 className="mt-3 font-display text-xl font-extrabold">{at(lang, "paid")} · {plan.name}</h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {at(lang, "invoice")} {order.invoiceNo} · {money(order.amountPaise / 100)} · {order.method.toUpperCase()} {order.methodDetail}
            </p>
            <div className="mt-5 grid gap-2">
              <button type="button" onClick={downloadInvoice} aria-label={at(lang, "downloadInvoice")}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-[var(--gold)] font-display font-bold text-[var(--gold-deep)]">
                <Download size={17} /> {at(lang, "downloadInvoice")}
              </button>
              <button type="button" onClick={onClose} aria-label={at(lang, "close")}
                className="btn-gold flex h-12 items-center justify-center rounded-xl font-display font-extrabold">
                {at(lang, "close")}
              </button>
            </div>
          </div>
        ) : stage === "pending" && order ? (
          <div className="mt-5 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-500 text-white">
              <ReceiptText size={30} />
            </span>
            <h3 className="mt-3 font-display text-xl font-extrabold">{at(lang, "pending")}</h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {lang === "ml"
                ? "പേയ്‌മെന്റ് സ്ഥിരീകരണത്തിനായി കാത്തിരിക്കുന്നു. സാൻഡ്‌ബോക്സിൽ ഇത് പൂർത്തിയാക്കാം."
                : "Waiting for payment confirmation. In sandbox you can complete it now; live payments confirm by Razorpay webhook."}
            </p>
            <div className="mt-5 grid gap-2">
              <button type="button" disabled={busy}
                onClick={() => confirmMut.mutate({ orderId: order.id, outcome: "success" })}
                aria-label={lang === "ml" ? "സാൻഡ്‌ബോക്സ് പേയ്‌മെന്റ് പൂർത്തിയാക്കൂ" : "Complete sandbox payment"}
                className="btn-gold flex h-12 items-center justify-center rounded-xl font-display font-extrabold disabled:opacity-50">
                {busy ? t(lang, "loading") : lang === "ml" ? "സാൻഡ്‌ബോക്സ് പേയ്‌മെന്റ് പൂർത്തിയാക്കൂ" : "Complete sandbox payment"}
              </button>
              <button type="button" onClick={onClose} aria-label={at(lang, "close")}
                className="h-12 rounded-xl border border-[var(--border)] font-display font-bold">
                {at(lang, "close")}
              </button>
            </div>
          </div>
        ) : stage === "failure" && order ? (
          <div className="mt-5 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white">
              <X size={30} />
            </span>
            <h3 className="mt-3 font-display text-xl font-extrabold">{at(lang, "failed")}</h3>
            <p className="mt-1 text-sm text-[var(--dim)]">{order.failureReason}</p>
            <div className="mt-5 grid gap-2">
              <button type="button" onClick={() => { setStage("form"); setOrder(null); }}
                aria-label={lang === "ml" ? "വീണ്ടും ശ്രമിക്കൂ" : "Try again"}
                className="btn-gold flex h-12 items-center justify-center rounded-xl font-display font-extrabold">
                {lang === "ml" ? "വീണ്ടും ശ്രമിക്കൂ" : "Try again"}
              </button>
              <button type="button" onClick={onClose} aria-label={at(lang, "close")}
                className="h-12 rounded-xl border border-[var(--border)] font-display font-bold">
                {at(lang, "close")}
              </button>
            </div>
          </div>
        ) : !account && !reviewMode ? (
          <div className="mt-5">
            <p className="text-sm leading-relaxed text-[var(--dim)]">{at(lang, "notSignedIn")}</p>
            <button type="button" onClick={() => { onClose(); onLogin?.(); }} aria-label={at(lang, "loginTitle")}
              className="btn-gold mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl font-display font-extrabold">
              <Smartphone size={18} /> {at(lang, "login")}
            </button>
          </div>
        ) : (
          <form className="mt-5 grid gap-3" onSubmit={(e) => { e.preventDefault(); pay("success"); }}>
            <div className="grid grid-cols-3 gap-2" role="tablist" aria-label={lang === "ml" ? "പേയ്‌മെന്റ് രീതി" : "Payment method"}>
              {methodTabs.map(([key, label, Icon]) => (
                <button key={key} type="button" role="tab" aria-selected={method === key} aria-label={label}
                  onClick={() => setMethod(key)}
                  className={`flex h-12 items-center justify-center gap-1.5 rounded-xl font-display text-sm font-bold ${
                    method === key ? "bg-[var(--ink)] text-[var(--gold-soft)]" : "border border-[var(--border)]"
                  }`}>
                  <Icon size={16} /> {label}
                </button>
              ))}
            </div>
            {method === "upi" && (
              <label className="grid gap-1.5 text-sm font-semibold">
                UPI ID
                <input {...FIELDS.createPaymentOrder.methodDetail} aria-label="UPI ID" placeholder="yourname@okhdfc" autoComplete="off"
                  value={upiId} onChange={(e) => setUpiId(e.target.value)} className={fieldCls} />
                <span className="text-xs font-normal text-[var(--dim)]">
                  {lang === "ml" ? "GPay, PhonePe, Paytm UPI ആപ്പുകൾ പിന്തുണയ്ക്കും (ലൈവ് ആകുമ്പോൾ)." : "GPay, PhonePe and Paytm UPI apps will be supported when live."}
                </span>
              </label>
            )}
            {method === "card" && (
              <div className="grid gap-3">
                <label className="grid gap-1.5 text-sm font-semibold">
                  {lang === "ml" ? "കാർഡ് നമ്പർ (സാൻഡ്‌ബോക്സ് ടെസ്റ്റ് കാർഡ് മാത്രം)" : "Card number (sandbox test card only)"}
                  <input aria-label={lang === "ml" ? "കാർഡ് നമ്പർ" : "Card number"} inputMode="numeric" autoComplete="off"
                    placeholder="4111 1111 1111 1111" value={cardNo}
                    onChange={(e) => setCardNo(e.target.value.replace(/[^\d ]/g, "").slice(0, 19))} className={fieldCls} />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1.5 text-sm font-semibold">
                    MM/YY
                    <input aria-label="Card expiry MM/YY" inputMode="numeric" placeholder="12/28"
                      value={expiry} onChange={(e) => setExpiry(e.target.value.replace(/[^\d/]/g, "").slice(0, 5))} className={fieldCls} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-semibold">
                    CVV
                    <input aria-label="CVV" inputMode="numeric" type="password" placeholder="•••"
                      value={cvv} onChange={(e) => setCvv(e.target.value.replace(/\D/g, "").slice(0, 3))} className={fieldCls} />
                  </label>
                </div>
                <span className="text-xs text-[var(--dim)]">
                  {lang === "ml" ? "കാർഡ് വിവരങ്ങൾ സെർവറിൽ സൂക്ഷിക്കില്ല; അവസാന 4 അക്കങ്ങൾ മാത്രം രസീതിൽ." : "Card details are never stored; only the last 4 digits appear on the receipt."}
                </span>
              </div>
            )}
            {method === "netbanking" && (
              <label className="grid gap-1.5 text-sm font-semibold">
                {lang === "ml" ? "ബാങ്ക് തിരഞ്ഞെടുക്കൂ" : "Select bank"}
                <select aria-label={lang === "ml" ? "ബാങ്ക്" : "Bank"} value={bank}
                  onChange={(e) => setBank(e.target.value)} className={fieldCls}>
                  {["HDFC Bank", "State Bank of India", "ICICI Bank", "Axis Bank", "Federal Bank", "South Indian Bank", "Kotak Mahindra", "Punjab National Bank"].map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </label>
            )}
            {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
            <button type="submit" disabled={busy}
              aria-label={`${lang === "ml" ? "പണമടയ്ക്കൂ" : "Pay"} ${inr(price)} ${plan.name}`}
              className="btn-gold flex h-12 items-center justify-center gap-2 rounded-xl font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)] disabled:opacity-50">
              <Crown size={18} />
              {busy ? t(lang, "loading") : `${lang === "ml" ? "പണമടയ്ക്കൂ" : "Pay"} ${inr(price)}`}
            </button>
            <div className="flex justify-center gap-4 text-xs font-bold text-[var(--dim)]">
              <button type="button" disabled={busy} onClick={() => pay("failure")}
                aria-label={lang === "ml" ? "പരാജയം സിമുലേറ്റ് ചെയ്യൂ" : "Simulate failure"} className="underline disabled:opacity-50">
                {lang === "ml" ? "പരാജയം സിമുലേറ്റ് ചെയ്യൂ" : "Simulate failure"}
              </button>
              <button type="button" disabled={busy} onClick={() => pay("pending")}
                aria-label={lang === "ml" ? "തീർപ്പാക്കാനുള്ളത് സിമുലേറ്റ് ചെയ്യൂ" : "Simulate pending"} className="underline disabled:opacity-50">
                {lang === "ml" ? "തീർപ്പാക്കാനുള്ളത് സിമുലേറ്റ് ചെയ്യൂ" : "Simulate pending"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}


function ComparisonTable({ lang }: { lang: LangCode }) {
  const rows: Array<{ label: string; icon: typeof Check; values: string[] }> = [
    {
      label: t(lang, "includedMinutes"), icon: CalendarDays,
      values: PLANS.map((p) => `${p.minutes}`),
    },
    {
      label: t(lang, "queue"), icon: Users,
      values: PLANS.map((p) => t(lang, p.queue === "standard" ? "standardQueue" : p.queue === "priority" ? "priorityQueue" : "featuredQueue")),
    },
    {
      label: t(lang, "birthProfiles"), icon: ScrollText,
      values: PLANS.map((p) => (p.profiles === 0 ? t(lang, "unlimited") : `${p.profiles}`)),
    },
    {
      label: t(lang, "monthlyPrediction"), icon: Moon,
      values: PLANS.map((p) => (p.monthlyPrediction ? "✓" : "—")),
    },
    {
      label: t(lang, "panchangAlerts"), icon: Bell,
      values: PLANS.map((p) => (p.panchangAlerts ? "✓" : "—")),
    },
    {
      label: t(lang, "storeDiscount"), icon: Percent,
      values: PLANS.map((p) => (p.storeDiscountPct ? `${p.storeDiscountPct}%` : "—")),
    },
    {
      label: t(lang, "featuredAccess"), icon: Crown,
      values: PLANS.map((p) => (p.featuredAccess ? "✓" : "—")),
    },
    {
      label: t(lang, "dedicatedConsult"), icon: Sparkles,
      values: PLANS.map((p) => (p.dedicatedConsult ? "✓" : "—")),
    },
    {
      label: t(lang, "exclusiveRemedies"), icon: ShieldCheck,
      values: PLANS.map((p) => (p.exclusiveRemedies ? "✓" : "—")),
    },
  ];
  return (
    <section className="card mt-8 overflow-hidden" aria-label={t(lang, "comparePlans")}>
      <h2 className="p-5 pb-3 font-display text-xl font-extrabold">{t(lang, "comparePlans")}</h2>
      <div>
        <table className="w-full table-fixed text-xs sm:text-sm">
          <colgroup><col className="w-[34%]" /><col className="w-[22%]" /><col className="w-[22%]" /><col className="w-[22%]" /></colgroup>
          <thead>
            <tr className="border-y border-[var(--border)] bg-[var(--surface2)] text-left">
              <th className="px-3 py-3 font-semibold text-[var(--dim)] sm:px-4">{t(lang, "plans")}</th>
              {PLANS.map((p) => (
                <th key={p.id} className="px-1.5 py-3 text-center font-display font-extrabold break-words sm:px-3">
                  {p.name.replace("Mitra ", "")}
                  <span className="block text-xs font-semibold text-[var(--gold-deep)]">
                    {inr(p.monthly)}{t(lang, "perMonth")}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, icon: Icon, values }) => (
              <tr key={label} className="border-b border-[var(--border)] last:border-0">
                <td className="px-3 py-3 sm:px-4">
                  <span className="flex items-center gap-2 font-semibold">
                    <Icon size={15} className="shrink-0 text-[var(--gold-deep)]" /> {label}
                  </span>
                </td>
                {values.map((v, i) => (
                  <td key={i} className={`px-1.5 py-3 text-center break-words sm:px-3 ${v === "✓" ? "font-extrabold text-emerald-600" : v === "—" ? "text-[var(--dim)]" : "font-semibold"}`}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="p-4 text-xs leading-relaxed text-[var(--dim)]">
        {t(lang, "horoscopeIncluded")} · {t(lang, "kundliMatchingIncluded")} — {PLANS.map((p) => p.name).join(" · ")}
      </p>
    </section>
  );
}
