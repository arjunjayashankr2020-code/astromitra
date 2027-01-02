import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "./local/ui";
import { actionFields } from "./local/fields";
import {
  AlertTriangle, BadgeCheck, Calculator, CalendarDays, Check, ChevronDown, Clock, Crown, Download,
  EyeOff, Gem, Globe, Heart, History, Home, IndianRupee, Layers, Lock, MessageCircle, Mic,
  MicOff, Moon, Phone, PhoneOff, Plus, Radio, ScrollText, Search, Send, ShieldCheck,
  ShoppingBag, Sparkles, Star, Sun, Trash2, User, Volume2, VolumeX, Wallet, X,
} from "lucide-react";
import type { Actions } from "../server/actions";
import { api, type ApiResponse } from "./api";
import { LANGUAGES, PLACES, PRODUCTS, SIGNS, type Astrologer, type LangCode } from "../server/catalog";
import { AstrologerPanel, AdminPanel, pt, type Role } from "./panels";
import { t, type I18nKey } from "./i18n";
import { CurrentPlanCard, PlansSection, type Subscription } from "./plans";
import {
  AccountCard, GoLiveCard, LoginSheet, PaymentOrdersCard, at, loadToken, saveToken, useSession,
  type Account,
} from "./auth";
import { logoUrl } from "./assets/logo";
import { DemoNoteCard, FeedbackSheet, ReviewBanner, ReviewChecklist, rt, type ReviewTask } from "./review";
import { AppAboutCard, PwaManager } from "./pwa";
import {
  getDeviceVoiceOnly, getVoiceOn, hasMalayalamVoice, listenMalayalam,
  preloadSpeech, recognitionSupported, setDeviceVoiceOnly, setVoiceOn as setVoiceOnPref,
  speakMalayalam, stopSpeaking, subscribeVoices, unlockVoice, voiceSupported, voiceUnlocked,
  type RecognitionHandle,
} from "./voice";
import { DEVAPRASHNAM_INFO, KERALA_REMEDIES, RASHI_ML } from "../server/kerala";

const FIELDS = actionFields<typeof Actions>();
type State = ApiResponse<typeof api, "getState">;
type View = "home" | "astrologers" | "plans" | "horoscope" | "kundli" | "shop" | "wallet" | "me" | "privacy";
type Service = "kundli" | "matching" | "panchang" | "tarot" | "numerology" | "method";

const TOPICS = ["love", "career", "marriage", "health", "finance", "property", "education"] as const;
const topicLabel = (lang: LangCode, topic: string) => t(lang, topic.toLowerCase() as I18nKey);
const langNative = (code: string) => LANGUAGES.find((l) => l.code === code)?.native ?? code;
const fmtOrders = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : `${n}`);
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const gstOf = (price: number) => Math.round((price - price / 1.18) * 100) / 100;
function downloadFile(filename: string, content: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* AstroMitra logo (Logo 1): gold zodiac-A with star apex inside a
   nakshatra ring on deep midnight. Circular crop keeps the A legible
   even at header size; the gold ring separates it from any surface. */
function LogoMark({ size = 44, glow = false, className = "" }: { size?: number; glow?: boolean; className?: string }) {
  return (
    <img
      src={logoUrl}
      alt=""
      aria-hidden
      width={size}
      height={size}
      draggable={false}
      className={`shrink-0 rounded-full object-cover ring-1 ring-[#c9a227]/70 select-none ${glow ? "logo-glow" : "shadow-[0_6px_18px_rgba(201,162,39,0.35)]"} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

function Stars({ rating, size = 13 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "text-[var(--border)]"} />
      ))}
    </span>
  );
}

function Avatar({ astro, size = 56 }: { astro: Astrologer; size?: number }) {
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <span
        className="flex h-full w-full items-center justify-center rounded-full font-display font-bold text-white ring-1 ring-[var(--gold)]/50"
        style={{ background: `linear-gradient(135deg, ${astro.color}, var(--ink))`, fontSize: size * 0.36 }}
        aria-hidden
      >
        {astro.initials}
      </span>
      <span
        className={`absolute right-0 bottom-0 h-3.5 w-3.5 rounded-full border-2 border-[var(--surface)] ${astro.online ? "bg-green-500" : "bg-gray-400"}`}
        aria-hidden
      />
    </span>
  );
}

/* Deterministic starfield: twinkling gold stars, no layout cost */
const STARS = Array.from({ length: 30 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  top: `${(i * 53 + 7) % 100}%`,
  size: 1.5 + ((i * 7) % 3),
  delay: `${(i % 9) * 0.32}s`,
}));
function Starfield() {
  return (
    <span className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden>
      {STARS.map((st, i) => (
        <span key={i} className="twinkle absolute rounded-full bg-[#f0d48a]"
          style={{ left: st.left, top: st.top, width: st.size, height: st.size, animationDelay: st.delay }} />
      ))}
    </span>
  );
}

/* Slowly rotating zodiac wheel + counter-rotating nakshatra ring,
   orbiting planet and glowing moon at the centre. */
function ZodiacRing({ size = 288, className = "" }: { size?: number; className?: string }) {
  const r = size / 2;
  return (
    <div className={`pointer-events-none z-0 shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden>
      <div className="spin-slow absolute inset-0 rounded-full border border-[#c9a227]/40">
        {SIGNS.map((sg, i) => (
          <span key={sg.id} className="absolute top-1/2 left-1/2 text-[#e8c877]/85"
            style={{ fontSize: Math.max(11, size * 0.052), transform: `rotate(${i * 30}deg) translateY(-${r - size * 0.055}px) translate(-50%,-50%)` }}>
            {sg.symbol + "\uFE0E"}
          </span>
        ))}
      </div>
      <div className="spin-rev absolute rounded-full border border-dashed border-[#c9a227]/30" style={{ inset: size * 0.13 }}>
        {Array.from({ length: 27 }, (_, i) => (
          <span key={i} className="absolute top-1/2 left-1/2 h-1 w-1 rounded-full bg-[#e8c877]/70"
            style={{ transform: `rotate(${(i * 360) / 27}deg) translateY(-${r - size * 0.13}px) translate(-50%,-50%)` }} />
        ))}
      </div>
      <div className="absolute rounded-full border border-[#e8c877]/15" style={{ inset: size * 0.24 }} />
      <div className="orbit absolute" style={{ inset: size * 0.24 }}>
        <span className="absolute top-0 left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-[#f6e9c4] to-[#c9a227] shadow-[0_0_12px_rgba(232,200,119,.9)]" />
      </div>
      <div className="orbit-rev absolute" style={{ inset: size * 0.13 }}>
        <span className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-[#cbbfe8] shadow-[0_0_8px_rgba(203,191,232,.9)]" />
      </div>
      <span className="absolute inset-0 flex items-center justify-center">
        <Moon size={size * 0.13} className="moon-glow fill-amber-200 text-[#e8c877]" />
      </span>
    </div>
  );
}

/* Premium splash on cold open only (~1.8s, tap to skip). Removed by a
   timer in App; main.tsx has an independent failsafe that removes the
   node after 4s, so it can never block or black-screen the app. */
function SplashScreen({ onSkip }: { onSkip: () => void }) {
  return (
    <div id="am-splash" role="button" tabIndex={0} aria-label="AstroMitra — tap to skip"
      onClick={onSkip} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSkip(); }}
      className="splash-screen fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center overflow-hidden px-6 text-center text-white">
      <Starfield />
      <ZodiacRing size={340} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[58%] opacity-60" />
      <div className="splash-in relative z-10 flex flex-col items-center">
        <LogoMark size={124} glow />
        <p className="gold-text mt-6 font-display text-[42px] leading-none font-extrabold tracking-tight">AstroMitra</p>
        <p className="font-serif-it mt-2.5 text-[18px] text-[#e8dcbb]">കേരളത്തിന്റെ സ്വന്തം മലയാള ജ്യോതിഷം</p>
        <p className="mt-1 text-[13px] text-[#cbbfe8]">ഗുരുജി നിങ്ങളോട് മലയാളത്തിൽ സംസാരിക്കും</p>
        <div className="gold-rule mt-6 w-28" aria-hidden />
        <div className="mt-6 h-1 w-36 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Loading">
          <div className="splash-bar h-full w-full rounded-full bg-gradient-to-r from-[#8a6a1c] via-[#e8c877] to-[#f6e9c4]" />
        </div>
      </div>
    </div>
  );
}

/* Featured demo astrologer: Guruji (Palakkad, Kerala) */
function FeaturedAstrologer({ astro, lang, favorite, freeAvailable, subscription, onChat, onCall, onOpen, onFav }: CardProps) {
  return (
    <section className="lux-panel rise relative mt-4 overflow-hidden rounded-[28px] p-6 text-white sm:p-8" style={{ animationDelay: "90ms" }}
      aria-label={`${t(lang, "featuredAstrologer")}: ${astro.name}`}>
      <Starfield />
      <ZodiacRing size={300} className="absolute -top-24 -right-24 opacity-45 sm:-top-16 sm:-right-14 sm:opacity-70" />
      <span className="float-slow absolute top-5 right-6 text-xl text-[#e8c877]/70" aria-hidden>♃</span>
      <span className="float-slower absolute right-16 bottom-6 hidden text-lg text-[#cbbfe8]/60 sm:block" aria-hidden>♄</span>
      <div className="relative">
        <p className="badge-gold inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-extrabold tracking-[0.16em] uppercase shadow-[0_8px_20px_rgba(201,162,39,.4)]">
          <Sparkles size={12} /> {t(lang, "featuredAstrologer")}
        </p>
        <p className="font-serif-it mt-2.5 text-[17px] text-[#e8dcbb]">{t(lang, "featuredSub")}</p>
        <p className="mt-2 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-white/25"><Volume2 size={11} /> {t(lang, "gurujiOnlyMl")} · {t(lang, "voiceReply")}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-white/25">{t(lang, "demoProfile")}</span>
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-5">
          <button type="button" onClick={() => onOpen(astro)} aria-label={`${t(lang, "viewProfile")} ${astro.name}`} className="relative shrink-0">
            <span className="orbit absolute -inset-2.5 rounded-full border border-dashed border-[#c9a227]/50" aria-hidden>
              <span className="absolute top-0 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e8c877] shadow-[0_0_10px_rgba(232,200,119,.95)]" />
            </span>
            <Avatar astro={astro} size={92} />
          </button>
          <div className="min-w-0 flex-1 basis-56">
            <button type="button" onClick={() => onOpen(astro)} aria-label={`${t(lang, "viewProfile")} ${astro.name}`} className="text-left">
              <span className="gold-text font-display text-[30px] leading-tight font-extrabold sm:text-[34px]">{lang === "ml" ? "ഗുരുജി" : astro.name}</span>
            </button>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#d8cff2]">
              {astro.expertise.join(", ")} · {astro.city} · ഡിജിറ്റൽ ജ്യോതിഷി
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
              
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" aria-hidden /> {t(lang, "online")}
              </span>
            </p>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#d8cff2]">{astro.about}</p>
            <p className="mt-2.5 flex flex-wrap gap-1.5">
              {astro.languages.map((l) => (
                <span key={l} className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold ring-1 ring-white/20">{langNative(l)}</span>
              ))}
              {astro.topics.map((tp) => (
                <span key={tp} className="rounded-full bg-[#c9a227]/15 px-2.5 py-0.5 text-xs font-semibold text-[#e8c877] ring-1 ring-[#c9a227]/40">{topicLabel(lang, tp)}</span>
              ))}
            </p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#c9a227]/25 pt-5">
          <div className="mr-auto leading-tight">
            {freeAvailable ? (
              <><span className="gold-text font-display text-xl font-extrabold">FREE</span>
              <span className="block text-[11px] font-semibold text-[#e8c877]">{t(lang, "trialMinutes")} · {t(lang, "inPlansFrom")} ₹299{t(lang, "perMonth")}</span></>
            ) : subscription && subscription.minutesRemaining > 0 ? (
              <><span className="gold-text font-display text-xl font-extrabold">{t(lang, "includedInPlan")}</span>
              <span className="block text-[11px] font-semibold text-[#e8c877]">{subscription.planName} · {subscription.minutesRemaining} {t(lang, "minutesLeft")}</span></>
            ) : subscription ? (
              <><span className="font-display text-xl font-extrabold">₹{astro.price}{t(lang, "perMin")}</span>
              <span className="block text-[11px] font-semibold text-[#e8c877]">{t(lang, "extraMinutes")} · {t(lang, "walletTopUp")}</span></>
            ) : (
              <><span className="gold-text font-display text-xl font-extrabold">{t(lang, "inPlansFrom")} ₹299{t(lang, "perMonth")}</span>
              <span className="block text-[11px] font-semibold text-[#e8c877]">{t(lang, "priorityGuruji")}</span></>
            )}
          </div>
          <button type="button" onClick={() => onFav(astro)} aria-label={`${t(lang, "favorites")} ${astro.name}`} aria-pressed={favorite}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/25">
            <Heart size={18} className={favorite ? "fill-rose-400 text-rose-400" : "text-white"} />
          </button>
          <button type="button" disabled={!astro.online} onClick={() => onChat(astro)} aria-label={`${t(lang, "chat")} ${astro.name}`}
            className="flex h-11 min-w-28 flex-1 items-center justify-center gap-2 rounded-full border-[1.5px] border-[#c9a227] font-display font-bold text-[#e8c877] disabled:opacity-40 sm:flex-none sm:px-7">
            <MessageCircle size={17} /> {t(lang, "chat")}
          </button>
          <button type="button" disabled={!astro.online} onClick={() => onCall(astro)} aria-label={`${t(lang, "call")} ${astro.name}`}
            className="btn-gold flex h-11 min-w-28 flex-1 items-center justify-center gap-2 rounded-full font-display font-extrabold shadow-[0_12px_28px_rgba(201,162,39,.45)] disabled:opacity-40 sm:flex-none sm:px-7">
            <Phone size={17} /> {t(lang, "call")}
          </button>
        </div>
      </div>
    </section>
  );
}

interface CardProps {
  astro: Astrologer; lang: LangCode; favorite: boolean; freeAvailable: boolean;
  subscription: Subscription | null;
  onChat: (a: Astrologer) => void; onCall: (a: Astrologer) => void;
  onOpen: (a: Astrologer) => void; onFav: (a: Astrologer) => void; index?: number;
}

function AstrologerCard({ astro, lang, favorite, freeAvailable, subscription, onChat, onCall, onOpen, onFav, index = 0 }: CardProps) {
  return (
    <article style={{ animationDelay: `${Math.min(index, 8) * 70}ms` }} className="card rise relative overflow-hidden p-5 before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-[var(--gold)] before:to-transparent">
      <div className="flex gap-3.5">
        <button type="button" onClick={() => onOpen(astro)} aria-label={`${t(lang, "viewProfile")} ${astro.name}`} className="shrink-0">
          <Avatar astro={astro} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button type="button" onClick={() => onOpen(astro)} className="text-left" aria-label={`${t(lang, "viewProfile")} ${astro.name}`}>
              <span className="flex items-center gap-1 font-display text-base leading-tight font-bold text-[var(--text)]">
                {astro.name}
                <span className="text-xs font-bold text-[var(--gold-deep)]">ഡിജിറ്റൽ ജ്യോതിഷി</span>
              </span>
            </button>
            <button
              type="button" onClick={() => onFav(astro)}
              aria-label={`${t(lang, "favorites")} ${astro.name}`}
              aria-pressed={favorite}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)]"
            >
              <Heart size={17} className={favorite ? "fill-rose-500 text-rose-500" : "text-[var(--dim)]"} />
            </button>
          </div>
          <p className="truncate text-xs text-[var(--dim)]">{astro.expertise.join(", ")} · {astro.city}</p>
          {astro.id === "a1" && (
            <p className="badge-gold mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.12em] uppercase">
              <Sparkles size={10} /> {t(lang, "featuredAstrologer")}
            </p>
          )}
          <p className="truncate text-xs text-[var(--dim)]">{astro.languages.map(langNative).join(", ")}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--dim)]">
            
            
            <span aria-hidden>·</span>
            
            <span aria-hidden>·</span>
            <span className={astro.online ? "font-semibold text-[var(--gold-deep)]" : ""}>
              {astro.online ? t(lang, "online") : `${t(lang, "wait")} ~${astro.wait} ${t(lang, "minutes")}`}
            </span>
          </div>
        </div>
      </div>
      <div className="mt-3.5 flex items-center gap-2 border-t border-[var(--border)] pt-3.5">
        <div className="mr-auto leading-tight">
          {freeAvailable ? (
            <>
              <span className="font-display text-base font-bold text-[var(--gold-deep)]">FREE</span>
              <span className="block text-[11px] font-semibold text-[var(--gold-deep)]">{t(lang, "trialMinutes")}</span>
            </>
          ) : subscription && subscription.minutesRemaining > 0 ? (
            <>
              <span className="font-display text-base font-bold text-[var(--gold-deep)]">{t(lang, "includedInPlan")}</span>
              <span className="block text-[11px] font-semibold text-[var(--gold-deep)]">{subscription.minutesRemaining} {t(lang, "minutesLeft")}</span>
            </>
          ) : subscription ? (
            <>
              <span className="font-display text-base font-bold text-[var(--text)]">₹{astro.price}{t(lang, "perMin")}</span>
              <span className="block text-[11px] font-semibold text-[var(--gold-deep)]">{t(lang, "extraMinutes")} · {t(lang, "topUp")}</span>
            </>
          ) : (
            <>
              <span className="font-display text-base font-bold text-[var(--gold-deep)]">{t(lang, "inPlansFrom")} ₹299{t(lang, "perMonth")}</span>
              <span className="block text-[11px] font-semibold text-[var(--dim)]">{t(lang, "includedMinutes")}</span>
            </>
          )}
        </div>
        <button
          type="button" disabled={!astro.online} onClick={() => onChat(astro)}
          aria-label={`${t(lang, "chat")} ${astro.name}`}
          className="flex h-10 min-w-24 flex-1 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[var(--gold)] font-display text-sm font-bold text-[var(--gold-deep)] disabled:opacity-40 sm:flex-none sm:px-5"
        >
          <MessageCircle size={16} /> {t(lang, "chat")}
        </button>
        <button
          type="button" disabled={!astro.online} onClick={() => onCall(astro)}
          aria-label={`${t(lang, "call")} ${astro.name}`}
          className="btn-gold flex h-10 min-w-24 flex-1 items-center justify-center gap-1.5 rounded-xl font-display text-sm font-extrabold shadow-[0_10px_24px_rgba(201,162,39,0.4)] disabled:opacity-40 sm:flex-none sm:px-5"
        >
          <Phone size={16} /> {t(lang, "call")}
        </button>
      </div>
    </article>
  );
}

function SectionTitle({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="mt-9 mb-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[22px] font-bold tracking-wide text-[var(--text)]">{title}</h2>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="shrink-0 text-sm font-semibold text-[var(--gold-deep)]">
          {actionLabel} →
        </button>
      )}
      </div>
      <div className="gold-rule mt-2.5 w-16 !opacity-80" aria-hidden />
    </div>
  );
}

/* Birth place with exact coordinates: city search (Indian cities with
   city-centre lat/lon) or manual latitude/longitude + IANA timezone.
   Precise Lagna needs this — a name alone cannot be calculated from. */
interface PlaceValue { label: string; lat: number; lon: number; tz: string }
const DEFAULT_PLACE: PlaceValue = { label: "Palakkad, Kerala", lat: 10.7867, lon: 76.6548, tz: "Asia/Kolkata" };
const TIMEZONES = [
  "Asia/Kolkata", "Asia/Kathmandu", "Asia/Dhaka", "Asia/Colombo", "Asia/Dubai",
  "Asia/Singapore", "Asia/Kuala_Lumpur", "Europe/London", "America/New_York",
  "America/Chicago", "America/Los_Angeles", "Australia/Sydney", "UTC",
];
function placeFromProfile(state: State): PlaceValue {
  const p = state.profile;
  if (p.lat !== null && p.lon !== null) {
    return { label: p.pob || "Saved birth place", lat: p.lat, lon: p.lon, tz: p.tz || "Asia/Kolkata" };
  }
  return DEFAULT_PLACE;
}

function PlaceField({ lang, label, value, onChange }: {
  lang: LangCode; label: string; value: PlaceValue; onChange: (v: PlaceValue) => void;
}) {
  const listId = useId();
  const [manual, setManual] = useState(false);
  const matched = PLACES.find((p) => Math.abs(p.lat - value.lat) < 0.0001 && Math.abs(p.lon - value.lon) < 0.0001);
  return (
    <div className="grid gap-2">
      <Field label={label}>
        <select
          aria-label={label}
          className={inputCls}
          value={manual ? "__manual" : matched ? matched.name : "__custom"}
          onChange={(e) => {
            if (e.target.value === "__manual") { setManual(true); return; }
            setManual(false);
            const place = PLACES.find((p) => p.name === e.target.value);
            if (place) onChange({ label: `${place.nameMl ?? place.name}, ${place.state}`, lat: place.lat, lon: place.lon, tz: place.tz ?? "Asia/Kolkata" });
          }}
        >
          {!matched && !manual && <option value="__custom">{value.label} ({value.lat.toFixed(4)}°, {value.lon.toFixed(4)}°)</option>}
          <optgroup label={lang === "ml" ? "കേരളം" : "Kerala"}>
            {PLACES.filter((p) => p.state === "Kerala").map((p) => (
              <option key={`${p.name}-${p.lat}`} value={p.name}>{p.nameMl ? `${p.nameMl} (${p.name})` : p.name}, {p.state} · {p.lat.toFixed(2)}°N {p.lon.toFixed(2)}°E</option>
            ))}
          </optgroup>
          <optgroup label={lang === "ml" ? "മറ്റ് സ്ഥലങ്ങൾ" : "Other places"}>
            {PLACES.filter((p) => p.state !== "Kerala").map((p) => (
              <option key={`${p.name}-${p.lat}`} value={p.name}>{p.nameMl ? `${p.nameMl} (${p.name})` : p.name}, {p.state} · {p.lat.toFixed(2)}°N {p.lon.toFixed(2)}°E</option>
            ))}
          </optgroup>
          <option value="__manual">{t(lang, "manualCoordinates")}…</option>
        </select>
      </Field>
      {manual && (
        <div className="grid grid-cols-2 gap-2">
          <Field label={t(lang, "pob")}>
            <input aria-label={`${label} ${t(lang, "pob")}`} className={inputCls} value={value.label}
              onChange={(e) => onChange({ ...value, label: e.target.value })} placeholder="Village / city, country" />
          </Field>
          <Field label={t(lang, "timezone")}>
            <input aria-label={`${label} ${t(lang, "timezone")}`} className={inputCls} value={value.tz} list={listId}
              onChange={(e) => onChange({ ...value, tz: e.target.value })} />
            <datalist id={listId}>{TIMEZONES.map((tz) => <option key={tz} value={tz} />)}</datalist>
          </Field>
          <Field label={`${t(lang, "latitude")} (°)`}>
            <input aria-label={`${label} ${t(lang, "latitude")}`} className={inputCls} type="number" step="0.0001" {...FIELDS.generateKundli.lat}
              value={value.lat} onChange={(e) => onChange({ ...value, lat: Number(e.target.value) })} />
          </Field>
          <Field label={`${t(lang, "longitude")} (°)`}>
            <input aria-label={`${label} ${t(lang, "longitude")}`} className={inputCls} type="number" step="0.0001" {...FIELDS.generateKundli.lon}
              value={value.lon} onChange={(e) => onChange({ ...value, lon: Number(e.target.value) })} />
          </Field>
        </div>
      )}
      {!manual && (
        <p className="text-xs text-[var(--dim)]">
          {value.lat.toFixed(4)}°, {value.lon.toFixed(4)}° · {value.tz}
        </p>
      )}
    </div>
  );
}

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/* Real Panchang from the calculation engine (Lahiri sidereal): tithi,
   nakshatra, yoga, karana with exact end times, sunrise/sunset for the
   place, Rahu Kaal / Yamaganda / Gulika / Abhijit from daylight division. */
function PanchangCard({ lang, compact = false, place, date }: {
  lang: LangCode; compact?: boolean; place: PlaceValue; date?: string;
}) {
  const day = date ?? todayLocal();
  const q = useQuery({
    queryKey: ["panchang", day, place.lat, place.lon, place.tz],
    queryFn: () => api.getPanchang({ date: day, place: place.label, lat: place.lat, lon: place.lon, timezone: place.tz }),
    staleTime: 1000 * 60 * 30,
  });
  const d = q.data;
  const rows: Array<[string, string, typeof Sun]> = d ? [
    [t(lang, "kollavarsham"), lang === "ml" ? d.kerala.kollavarsham.labelMl : d.kerala.kollavarsham.labelEn, CalendarDays],
    [t(lang, "vara"), lang === "ml" ? `${d.kerala.varaMl} · ${d.vara}` : `${d.kerala.varaEn} · ${d.vara}`, CalendarDays],
    [t(lang, "tithi"), `${lang === "ml" ? d.kerala.tithiMl : d.tithi.name} · ${t(lang, "endsAt")} ${d.tithi.endsAtLocal}`, Moon],
    [t(lang, "nakshatra"), `${lang === "ml" ? d.kerala.nakshatraMl : d.kerala.nakshatraEn} · ${t(lang, "pada")} ${d.nakshatra.pada} · ${t(lang, "endsAt")} ${d.nakshatra.endsAtLocal}`, Sparkles],
    [t(lang, "njattuvela"), lang === "ml" ? `${d.kerala.njattuvelaMl} ഞാറ്റുവേല` : `${d.kerala.njattuvelaEn} njattuvela`, Sun],
    [t(lang, "yoga"), `${d.yoga.name} · ${t(lang, "endsAt")} ${d.yoga.endsAtLocal}`, Sun],
    [t(lang, "karana"), `${d.karana.name} · ${t(lang, "endsAt")} ${d.karana.endsAtLocal}`, CalendarDays],
    [t(lang, "sunrise"), d.sunrise ?? "—", Sun],
    [t(lang, "sunset"), d.sunset ?? "—", Moon],
    [t(lang, "rahuKaal"), d.rahuKaal ?? "—", Clock],
    [t(lang, "yamaganda"), d.yamaganda ?? "—", Clock],
    [t(lang, "gulika"), d.gulika ?? "—", Clock],
    [t(lang, "abhijit"), d.abhijit ?? "—", Sparkles],
    [t(lang, "rashi"), lang === "ml" ? `☽ ${d.kerala.moonSignMl} · ☉ ${d.kerala.sunSignMl}` : `☽ ${d.moonSign} · ☉ ${d.sunSign}`, Moon],
  ] : [];
  return (
    <div className="h-full rounded-[var(--radius)] border border-[var(--gold)]/40 bg-[var(--gold-tint)] p-4 shadow-[var(--shadow-card)]">
      <h3 className="flex flex-wrap items-center gap-2 font-display text-base font-bold text-[var(--text)]">
        <CalendarDays size={18} className="text-[var(--gold-deep)]" /> {t(lang, "todayPanchang")}
        <span className="ml-auto text-xs font-normal text-[var(--dim)]">
          {place.label} · {new Date(`${day}T00:00:00`).toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, { weekday: "long", day: "numeric", month: "long" })}
        </span>
      </h3>
      {q.isPending && <p className="py-6 text-center text-sm text-[var(--dim)]">{t(lang, "generating")}</p>}
      {q.isError && (
        <div className="py-6 text-center">
          <p className="text-sm text-[var(--dim)]">{t(lang, "errorRetry")}</p>
          <button type="button" onClick={() => q.refetch()} className="mt-2 h-10 rounded-xl bg-[var(--accent)] px-4 font-bold text-white">{t(lang, "submit")}</button>
        </div>
      )}
      {d && (
        <>
          <dl className={`mt-3 grid ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"} gap-3`}>
            {(compact ? rows.slice(0, 6) : rows).map(([label, value, Icon]) => (
              <div key={label}>
                <dt className="flex items-center gap-1 text-xs text-[var(--dim)]"><Icon size={13} /> {label}</dt>
                <dd className="text-sm font-semibold text-[var(--text)]">{value}</dd>
              </div>
            ))}
          </dl>
          {(lang === "ml" ? d.kerala.festivalMl : d.kerala.festivalEn) && (
            <p className="mt-3 rounded-xl bg-[var(--surface)] px-3 py-2 text-sm font-bold text-[var(--gold-deep)] ring-1 ring-[var(--gold)]/40">
              🎉 {lang === "ml" ? d.kerala.festivalMl : d.kerala.festivalEn}
            </p>
          )}
          <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
            {lang === "ml" ? d.kerala.njattuvelaNoteMl : d.kerala.njattuvelaNoteEn}
            {" "}വിഷു / Vishu: {d.kerala.vishu} · ചിങ്ങം 1 / Chingam 1: {d.kerala.chingam1}
          </p>
          <p className="mt-2 text-xs text-[var(--dim)]">
            {t(lang, "avoidRahu")} · Lahiri ayanamsa {formatDeg(d.ayanamsa)} · {place.lat.toFixed(2)}°, {place.lon.toFixed(2)}°
          </p>
        </>
      )}
    </div>
  );
}

/** Degrees to °′″ for display (mirrors the server formatter). */
function formatDeg(deg: number): string {
  const totalSec = Math.round(deg * 3600);
  const d = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec - d * 3600) / 60);
  const s = totalSec - d * 3600 - m * 60;
  return `${d}°${String(m).padStart(2, "0")}′${String(s).padStart(2, "0")}″`;
}

const TAROT_DECK = ["The Fool","The Magician","The High Priestess","The Empress","The Emperor","The Hierophant","The Lovers","The Chariot","Strength","The Hermit","Wheel of Fortune","Justice","The Hanged Man","Death","Temperance","The Devil","The Tower","The Star","The Moon","The Sun","Judgement","The World"];
const REVIEW_POOL = [
  { name: "Priya S.", stars: 5, text: "Very accurate about my job change. Explained dasha clearly and gave simple remedies." },
  { name: "Rahul M.", stars: 5, text: "Spoke in my language, patient and to the point. Marriage prediction matched our family plans." },
  { name: "Anitha K.", stars: 4, text: "Good guidance on health and career. Will consult again during my next dasha change." },
  { name: "Vikram T.", stars: 5, text: "No fear-mongering, only practical upay. Felt much calmer after the session." },
];

interface SessionState {
  id: number; astro: Astrologer; kind: "chat" | "call"; isFree: boolean; startedAt: number;
  walletAtStart: number; anonymous: boolean; displayName: string; freeMinutes: number;
  planName: string | null; planMinutesRemaining: number;
}

export function App() {
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
    link.type = "image/webp";
    link.href = logoUrl;
  }, []);
  const queryClient = useQueryClient();
  const stateQ = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const state: State | undefined = stateQ.data;
  const [localLang, setLocalLang] = useState<LangCode | null>(null);
  /* Kerala Malayalam edition: Malayalam is the default on first open.
     A language the user explicitly chose (flag below) is respected. */
  const langChosen = typeof window !== "undefined" &&
    (() => { try { return localStorage.getItem("astromitra-lang-chosen") === "1"; } catch { return false; } })();
  const lang: LangCode = localLang ??
    (langChosen ? ((state?.profile.language as LangCode | undefined) ?? "ml") : "ml");
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const [view, setView] = useState<View>("home");
  const [role, setRole] = useState<Role>("user");
  const [service, setService] = useState<Service>("kundli");
  const [langSheet, setLangSheet] = useState(false);
  const [profileAstro, setProfileAstro] = useState<Astrologer | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [ratingFor, setRatingFor] = useState<SessionState | null>(null);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState<string>("all");
  const [langFilter, setLangFilter] = useState<string>("all");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [myLangOnly, setMyLangOnly] = useState(false);
  const [sort, setSort] = useState("popular");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [token, setToken] = useState<string | null>(() => loadToken());
  const [loginOpen, setLoginOpen] = useState(false);
  const sessionQ = useSession(token);
  // Friend-review mode: shared-link guests (server says reviewMode) get a
  // clean demo partition, no panels/role switcher/login. Owner unchanged.
  const reviewMode = state?.reviewMode ?? false;
  const account: Account | null = reviewMode ? null : (sessionQ.data?.account ?? null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // Premium splash: once per cold open (App mount), never on tab switches.
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const id = window.setTimeout(() => setSplash(false), reduced ? 700 : 1800);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    const unlock = () => unlockVoice();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);
  const handleSignedIn = (newToken: string) => {
    saveToken(newToken);
    setToken(newToken);
    setLoginOpen(false);
  };
  const handleSignedOut = () => {
    saveToken(null);
    setToken(null);
    setRole("user");
  };
  const [priceConfirm, setPriceConfirm] = useState<{ astro: Astrologer; kind: "chat" | "call" } | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const showToast = (msg: string) => { setToast(msg); window.setTimeout(() => setToast(""), 4200); };

  const setLangMut = useMutation({
    mutationFn: (language: LangCode) => api.setLanguage({ language }),
    onSuccess: invalidate,
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const chooseLang = (code: LangCode) => {
    try { localStorage.setItem("astromitra-lang-chosen", "1"); } catch { /* private mode */ }
    setLocalLang(code);
    setLangSheet(false);
    setLangMut.mutate(code);
  };
  const favMut = useMutation({
    mutationFn: (astrologerId: string) => api.toggleFavorite({ astrologerId }),
    onSuccess: invalidate,
    onError: () => showToast(t(lang, "errorRetry")),
  });

  const startMut = useMutation({
    mutationFn: (args: { astro: Astrologer; kind: "chat" | "call" }) =>
      api.startSession({ astrologerId: args.astro.id, kind: args.kind, language: lang }),
    onSuccess: (res, args) => {
      invalidate();
      if (!res.ok || res.sessionId === null) {
        if (res.error === "offline") { showToast(t(lang, "offline")); return; }
        showToast(res.error === "plan_needed" ? t(lang, "planNeeded") : t(lang, "insufficient"));
        setView(res.error === "plan_needed" ? "plans" : "wallet");
        return;
      }
      setProfileAstro(null);
      setPriceConfirm(null);
      setSession({
        id: res.sessionId, astro: args.astro, kind: args.kind, isFree: res.isFree, startedAt: Date.now(),
        walletAtStart: state?.profile.wallet ?? 0,
        anonymous: state?.profile.anonymous ?? false,
        displayName: state?.profile.displayName || t(lang, "guest"),
        freeMinutes: res.freeMinutes,
        planName: res.planName, planMinutesRemaining: res.planMinutesRemaining,
      });
      if (res.greeting) setChatSeed({ sessionId: res.sessionId, greeting: res.greeting });
    },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const [chatSeed, setChatSeed] = useState<{ sessionId: number; greeting: string } | null>(null);
  const startSession = (astro: Astrologer, kind: "chat" | "call") => {
    unlockVoice(); // inside the tap: iOS only unlocks TTS in a gesture
    if (startMut.isPending) return;
    setPriceConfirm({ astro, kind });
  };
  const confirmStart = () => {
    unlockVoice(); // the "answer/start" tap that lets Guruji speak
    if (!priceConfirm || startMut.isPending) return;
    showToast(t(lang, "connecting"));
    startMut.mutate(priceConfirm);
  };

  const astrologers = useMemo(
    () => (state?.astrologers ?? []) as unknown as Astrologer[],
    [state],
  );
  const favorites = useMemo(() => new Set(state?.favorites ?? []), [state]);
  const freeAvailable = state ? !state.profile.freeUsed : true;
  const subscription: Subscription | null = state?.subscription ?? null;
  const featured = astrologers.find((a) => a.id === "a1"); // Guruji
  const wallet = state?.profile.wallet ?? 0;

  const filtered = useMemo(() => {
    let list = astrologers.filter((a) => {
      if (onlineOnly && !a.online) return false;
      if (myLangOnly && !a.languages.includes(lang)) return false;
      if (langFilter !== "all" && !a.languages.includes(langFilter as LangCode)) return false;
      if (topic !== "all" && !a.topics.some((x) => x.toLowerCase() === topic)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${a.name} ${a.expertise.join(" ")} ${a.topics.join(" ")} ${a.city} ${a.languages.map(langNative).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list = [...list].sort((a, b) => {
      switch (sort) {
        case "priceLow": return a.price - b.price;
        case "priceHigh": return b.price - a.price;
        case "rating": return b.rating - a.rating;
        case "exp": return b.exp - a.exp;
        default: return b.orders - a.orders;
      }
    });
    return list;
  }, [astrologers, search, topic, langFilter, onlineOnly, myLangOnly, sort, lang]);

  const goService = (s: Service) => { setService(s); setView("kundli"); window.scrollTo({ top: 0 }); };
  const goView = (v: View) => { setView(v); window.scrollTo({ top: 0 }); };

  const cardProps = {
    lang, freeAvailable, subscription,
    onChat: (a: Astrologer) => startSession(a, "chat"),
    onCall: (a: Astrologer) => startSession(a, "call"),
    onOpen: setProfileAstro,
    onFav: (a: Astrologer) => favMut.mutate(a.id),
  };

  const services: Array<{ key: Service | "horoscope" | "shop"; label: string; icon: typeof Sun; bg: string }> = [
    { key: "kundli", label: t(lang, "freeKundli"), icon: ScrollText, bg: "#4c2a85" },
    { key: "matching", label: t(lang, "kundliMatching"), icon: Heart, bg: "#8e2453" },
    { key: "horoscope", label: t(lang, "dailyHoroscope"), icon: Sun, bg: "#9a7414" },
    { key: "panchang", label: t(lang, "panchang"), icon: CalendarDays, bg: "#8a6a1c" },
    { key: "tarot", label: t(lang, "tarot"), icon: Layers, bg: "#5b2a86" },
    { key: "numerology", label: t(lang, "numerology"), icon: Calculator, bg: "#27407c" },
    { key: "shop", label: t(lang, "remedies"), icon: Gem, bg: "#14532d" },
  ];

  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("voicetest") === "1") return <VoiceTestPage />;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {splash && <SplashScreen onSkip={() => setSplash(false)} />}
      <SafeAreaTopScrim backgroundColor="var(--indigo-deep)" />
      {/* Android + PWA: install prompt, update popup on open, offline screen.
          Runs for owner and friend-review guests alike. */}
      <PwaManager lang={lang} />
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#c9a227]/35 bg-[var(--indigo-deep)] text-white shadow-[0_10px_30px_rgba(16,11,38,0.35)]">
        <div className="mx-auto flex max-w-5xl items-center gap-1.5 px-3 pt-safe pb-3 sm:gap-2 sm:px-6">
          <button type="button" onClick={() => { setRole("user"); goView("home"); }} aria-label="AstroMitra home" className="flex shrink-0 items-center gap-2.5 text-left">
            <LogoMark size={44} />
            <span className="leading-tight">
              <span className="hidden font-display text-[19px] font-extrabold tracking-tight whitespace-nowrap min-[430px]:block">Astro<span className="text-[#e8c877]">Mitra</span></span>
              <span className="hidden max-w-52 truncate text-[11px] text-[#cbbfe8] sm:block">{t(lang, "tagline")}</span>
            </span>
          </button>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button" onClick={() => setLangSheet(true)}
              aria-label={`${t(lang, "chooseLanguage")}: ${langNative(lang)}`}
              className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-white/12 px-2.5 text-sm font-bold whitespace-nowrap ring-1 ring-white/25 sm:px-3.5 sm:h-10"
            >
              <Globe size={16} className="text-[#e8c877]" /> <span className="hidden sm:inline">{langNative(lang)}</span> <ChevronDown size={14} className="hidden sm:block" />
            </button>
            <button
              type="button" onClick={() => { setRole("user"); goView("plans"); }}
              aria-label={subscription
                ? `${t(lang, "currentPlan")}: ${subscription.planName}, ${subscription.minutesRemaining} ${t(lang, "minutesLeft")}`
                : t(lang, "viewPlans")}
              className="btn-gold flex h-11 min-w-11 items-center justify-center gap-1 rounded-full px-2.5 text-sm font-extrabold whitespace-nowrap shadow-[0_4px_14px_rgba(201,162,39,0.5)] sm:px-3.5 sm:h-10"
            >
              <Crown size={16} />
              <span className="hidden sm:inline">
                {subscription ? `${subscription.planName.replace("Mitra ", "")} · ${subscription.minutesRemaining}m` : t(lang, "plans")}
              </span>
            </button>
            <button
              type="button" onClick={() => { setRole("user"); goView("privacy"); }} aria-label={t(lang, "privacy")}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 ring-1 ring-white/25 sm:h-10 sm:w-10"
            >
              <ShieldCheck size={18} className="text-[#e8c877]" />
            </button>
            {reviewMode ? (
              <button
                type="button" onClick={() => setFeedbackOpen(true)}
                aria-label={rt(lang, "giveFeedback")}
                className="btn-gold flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-extrabold whitespace-nowrap sm:px-3.5 sm:h-10"
              >
                <Star size={16} />
                <span className="hidden max-w-28 truncate sm:inline">{rt(lang, "giveFeedback")}</span>
              </button>
            ) : (
            <button
              type="button"
              onClick={() => (account ? (setRole("user"), goView("me")) : setLoginOpen(true))}
              aria-label={account ? `${at(lang, "signedInAs")}: ${account.name || account.phoneMasked}` : at(lang, "loginTitle")}
              className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-white/12 px-2.5 text-sm font-bold whitespace-nowrap ring-1 ring-white/25 sm:px-3.5 sm:h-10"
            >
              <ShieldCheck size={16} className="text-[#e8c877]" />
              <span className="hidden max-w-24 truncate sm:inline">
                {account ? (account.name || account.phoneMasked) : at(lang, "login")}
              </span>
            </button>
            )}
            <button
              type="button" onClick={() => { setRole("user"); goView("me"); }} aria-label={t(lang, "profile")}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 ring-1 ring-white/25 sm:h-10 sm:w-10"
            >
              <User size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* Role switcher (owner demo preview only — never for review guests) */}
      {state && !reviewMode && (
      <div className="border-b border-[var(--border)] bg-[var(--surface)]/80">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--surface2)] p-1 sm:flex-none" role="tablist" aria-label="Role">
            {([
              ["user", pt(lang, "user")],
              ["astrologer", pt(lang, "astrologer")],
              ["admin", pt(lang, "admin")],
            ] as Array<[Role, string]>).map(([r, label]) => (
              <button
                key={r} type="button" role="tab" aria-selected={role === r} aria-label={label}
                onClick={() => { setRole(r); window.scrollTo({ top: 0 }); }}
                className={`flex h-11 flex-1 items-center justify-center rounded-full px-2 font-display text-sm font-bold whitespace-nowrap sm:flex-none sm:px-4 ${
                  role === r ? "bg-[var(--ink)] text-[var(--gold-soft)] shadow-[0_6px_16px_rgba(16,11,38,0.35)]" : "text-[var(--dim)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="badge-gold inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wide uppercase shadow-[0_4px_12px_rgba(201,162,39,.35)]">
            <Sparkles size={11} /> {pt(lang, "demoMode")}
          </span>
          {account && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-700 ring-1 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300">
              <ShieldCheck size={11} /> {account.phoneMasked} · {account.role}
            </span>
          )}
          {role !== "user" && (
            <span className="hidden items-center gap-1.5 text-xs text-[var(--dim)] sm:inline-flex">
              <ShieldCheck size={13} className="text-[var(--gold-deep)]" /> {t(lang, "astroCantSee")}
            </span>
          )}
        </div>
      </div>
      )}

      <main className="mx-auto max-w-5xl px-4 pb-28 sm:px-6">
        <div key={`${role}-${view}`} className="screen-in">
        {stateQ.isPending && (
          <div className="flex flex-col items-center py-20 text-center" role="status" aria-label={t(lang, "loading")}>
            <span className="relative inline-flex">
              <span className="orbit absolute -inset-3 rounded-full border border-dashed border-[#c9a227]/60" aria-hidden>
                <span className="absolute top-0 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e8c877] shadow-[0_0_10px_rgba(232,200,119,.95)]" />
              </span>
              <LogoMark size={116} glow className="pop-in" />
            </span>
            <p className="gold-text mt-6 font-display text-[30px] font-extrabold tracking-tight">AstroMitra</p>
            <p className="font-serif-it mt-1 text-[16px] text-[var(--dim)]">{t(lang, "tagline")}</p>
            <p className="mt-4 text-sm text-[var(--dim)]">{t(lang, "loading")}</p>
          </div>
        )}
        {stateQ.isError && (
          <div className="py-16 text-center">
            <p className="text-[var(--dim)]">{t(lang, "errorRetry")}</p>
            <button type="button" onClick={() => stateQ.refetch()} className="mt-3 h-11 rounded-xl bg-[var(--accent)] px-5 font-bold text-white">
              {t(lang, "submit")}
            </button>
          </div>
        )}

        {state && !reviewMode && role === "astrologer" && (
          <AstrologerPanel lang={lang} astrologers={astrologers} showToast={showToast} token={token} />
        )}
        {state && !reviewMode && role === "admin" && (
          <AdminPanel lang={lang} astrologers={astrologers} showToast={showToast} token={token} />
        )}

        {state && role === "user" && view === "home" && (
          <>
            {reviewMode && (
              <>
                <ReviewBanner lang={lang} onFeedback={() => setFeedbackOpen(true)}
                  onChecklist={() => document.getElementById("review-checklist")?.scrollIntoView({ behavior: "smooth", block: "start" })} />
                <div id="review-checklist" className="scroll-mt-24">
                  <ReviewChecklist lang={lang} onFeedback={() => setFeedbackOpen(true)}
                    onGo={(task: ReviewTask) => {
                      if (task === "kundli") goService("kundli");
                      else if (task === "chat") goView("astrologers");
                      else if (task === "plans") goView("plans");
                      else setLangSheet(true);
                    }} />
                </div>
              </>
            )}
            {/* Free first banner */}
            <section className="lux-panel rise relative mt-4 overflow-hidden rounded-[28px] p-6 text-white sm:p-9">
              <Starfield />
              <span className="float-slow absolute top-6 left-[46%] hidden text-lg text-[#e8c877]/60 sm:block" aria-hidden>☉</span>
              <span className="float-slower absolute bottom-8 left-[58%] hidden text-base text-[#cbbfe8]/50 sm:block" aria-hidden>♀</span>
              <ZodiacRing size={320} className="absolute -top-24 -right-24 opacity-55 sm:-top-14 sm:-right-12 sm:opacity-90" />
              <div className="relative z-10 max-w-xl">
                <div className="flex items-center gap-3.5">
                  <LogoMark size={58} glow />
                  <div className="leading-tight">
                    <p className="gold-text font-display text-[26px] font-extrabold tracking-tight">AstroMitra</p>
                    <p className="font-serif-it text-[15px] text-[#e8dcbb]">{t(lang, "tagline")}</p>
                  </div>
                </div>
                <h1 className="gold-text mt-4 font-display text-[36px] leading-[1.12] font-extrabold sm:text-[46px]">
                  {subscription ? subscription.planName : t(lang, "plansTitle")}
                </h1>
                <div className="gold-rule mt-4 w-24" aria-hidden />
                <p className="mt-3 max-w-md text-[15px] leading-relaxed text-[#d8cff2]">
                  {subscription
                    ? `${subscription.minutesRemaining} ${t(lang, "minutesLeft")} · ${t(lang, "includedInPlan")}`
                    : t(lang, "plansSub")}
                </p>
                {freeAvailable && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#c9a227]/15 px-3 py-1 text-xs font-extrabold text-[#e8c877] ring-1 ring-[#c9a227]/40">
                    🎉 {t(lang, "freeFirst")} · {t(lang, "freeFirstSub")}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => goView("astrologers")} className="btn-gold flex h-11 items-center gap-2 rounded-full px-7 font-display font-extrabold shadow-[0_12px_28px_rgba(201,162,39,0.5)]">
                    <MessageCircle size={17} /> {t(lang, "talkNow")}
                  </button>
                  <button type="button" onClick={() => goView("plans")} aria-label={subscription ? t(lang, "managePlan") : t(lang, "viewPlans")}
                    className="flex h-11 items-center gap-1.5 rounded-xl bg-white/12 px-4 font-display font-bold ring-1 ring-[#c9a227]/50">
                    <Crown size={16} className="text-[#e8c877]" /> {subscription ? t(lang, "managePlan") : t(lang, "viewPlans")}
                  </button>
                  <button type="button" onClick={() => setLangSheet(true)} className="flex h-11 items-center gap-1.5 rounded-xl bg-white/12 px-4 font-display font-bold ring-1 ring-white/35">
                    <Globe size={16} /> {langNative(lang)}
                  </button>
                </div>
                <dl className="mt-6 flex flex-wrap gap-x-7 gap-y-2 border-t border-[#c9a227]/25 pt-5 text-sm">
                  <div className="flex items-center gap-1.5">
                    <dt className="sr-only">ഡിജിറ്റൽ ജ്യോതിഷി</dt>
                    <dd><b>{lang === "ml" ? "ഗുരുജി" : "Guruji"}</b> <span className="text-[#cbbfe8]">{t(lang, "keralaJyotisham")}</span></dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-green-400" aria-hidden />
                    <dt className="sr-only">{t(lang, "online")}</dt>
                    <dd><b>{astrologers.filter((a) => a.online).length}</b> <span className="text-[#cbbfe8]">{t(lang, "online")}</span></dd>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Globe size={16} className="text-[#e8c877]" />
                    <dt className="sr-only">{t(lang, "language")}</dt>
                    <dd><b>{LANGUAGES.length}</b> <span className="text-[#cbbfe8]">{t(lang, "language")}</span></dd>
                  </div>
                </dl>
                <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[#c9a227]/25 pt-5" aria-label={t(lang, "chooseLanguage")}>
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.code} type="button" onClick={() => chooseLang(l.code)}
                      aria-label={`${t(lang, "language")}: ${l.english}`} aria-pressed={lang === l.code}
                      className={`flex h-8 shrink-0 items-center rounded-full px-3 text-sm font-semibold ${lang === l.code ? "badge-gold" : "bg-white/10 text-white ring-1 ring-white/25"}`}
                    >
                      {l.native}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <SectionTitle title={t(lang, "plans")} actionLabel={t(lang, "comparePlans")} onAction={() => goView("plans")} />
            <PlansSection lang={lang} subscription={subscription} freeAvailable={freeAvailable} reviewMode={reviewMode}
              token={reviewMode ? null : token} account={account} onLogin={() => setLoginOpen(true)}
              showToast={showToast} compact onViewPlans={() => goView("plans")} />

            {featured && <FeaturedAstrologer astro={featured} favorite={favorites.has(featured.id)} {...cardProps} />}

            {/* Privacy trust promise */}
            <button
              type="button" onClick={() => goView("privacy")}
              aria-label={`${t(lang, "privacy")}: ${t(lang, "trustPromise")}`}
              style={{ animationDelay: "160ms" }} className="rise mt-3 flex w-full items-center gap-4 rounded-[22px] border border-[var(--gold)]/45 bg-gradient-to-br from-[var(--gold-tint)] to-[var(--surface)] p-5 text-left shadow-[var(--shadow-card)]"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[var(--gold-soft)] ring-1 ring-[var(--gold)]/50">
                <ShieldCheck size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[19px] leading-snug font-bold text-[var(--text)]">{t(lang, "trustPromise")}</span>
                <span className="mt-0.5 block text-xs leading-snug text-[var(--dim)]">{t(lang, "trustPromiseSub")}</span>
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--gold-deep)] ring-1 ring-[var(--gold)]/35"><EyeOff size={11} /> {t(lang, "anonymousMode")}{state.profile.anonymous ? " ✓" : ""}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--gold-deep)] ring-1 ring-[var(--gold)]/35"><IndianRupee size={11} /> {t(lang, "inclGst")}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--gold-deep)] ring-1 ring-[var(--gold)]/35"><Trash2 size={11} /> {t(lang, "deleteData")}</span>
                </span>
              </span>
              <span className="shrink-0 font-display text-lg font-bold text-[var(--gold-deep)]" aria-hidden>→</span>
            </button>

            {/* Search */}
            <label style={{ animationDelay: "220ms" }} className="rise mt-4 flex h-[52px] items-center gap-2.5 rounded-full border border-[var(--gold)]/45 bg-[var(--surface)] px-5 shadow-[var(--shadow-card)]">
              <Search size={18} className="shrink-0 text-[var(--dim)]" />
              <input
                aria-label={t(lang, "searchAstro")} placeholder={t(lang, "searchAstro")}
                value={search} onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") goView("astrologers"); }}
                className="w-full bg-transparent py-1.5 text-base outline-none placeholder:text-[var(--dim)]"
              />
            </label>

            {/* Topics */}
            <div className="mt-3 flex flex-wrap gap-2">
              {["all", ...TOPICS].map((tp) => (
                <button
                  key={tp} type="button" aria-pressed={topic === tp}
                  onClick={() => { setTopic(tp); goView("astrologers"); }}
                  className={`flex h-9 shrink-0 items-center rounded-full px-4 text-sm font-semibold ${topic === tp ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--surface)]"}`}
                >
                  {tp === "all" ? t(lang, "all") : topicLabel(lang, tp)}
                </button>
              ))}
            </div>

            {/* Services */}
            <SectionTitle title={t(lang, "services")} />
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {services.map(({ key, label, icon: Icon }, i) => (
                <button
                  key={key} type="button"
                  onClick={() => key === "horoscope" ? goView("horoscope") : key === "shop" ? goView("shop") : goService(key)}
                  aria-label={label}
                  style={{ animationDelay: `${i * 65}ms` }} className="card rise flex flex-col items-center gap-2.5 px-1.5 py-4 text-center"
                >
                  <span style={{ animationDelay: `${i * 0.45}s` }} className="float-slow flex h-12 w-12 items-center justify-center rounded-full bg-[var(--ink)] text-[#e8c877] ring-1 ring-[var(--gold)]/50 shadow-[0_8px_18px_rgba(16,11,38,0.3)]">
                    <Icon size={20} />
                  </span>
                  <span className="flex min-h-7 items-start justify-center text-[11px] leading-tight font-semibold">{label}</span>
                </button>
              ))}
            </div>

            {/* Guruji speaks: chat + voice, only Malayalam */}
            <SectionTitle title={t(lang, "live")} />
            <div className="card flex flex-wrap items-center gap-4 p-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[#e8c877] ring-1 ring-[var(--gold)]/50">
                <Volume2 size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-extrabold">{lang === "ml" ? "ഗുരുജി" : "Guruji"} · {t(lang, "liveNow")}</p>
                <p className="text-sm text-[var(--dim)]">{t(lang, "gurujiOnlyMl")} — {t(lang, "chat")} + {t(lang, "voiceReply")} + {t(lang, "voiceInput")}. {t(lang, "demoProfile")}.</p>
              </div>
              {featured && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => startSession(featured, "chat")} aria-label={t(lang, "chatWithGuruji")}
                    className="flex h-11 items-center gap-2 rounded-full border-[1.5px] border-[var(--gold)] px-5 font-display font-bold text-[var(--gold-deep)]">
                    <MessageCircle size={17} /> {t(lang, "chat")}
                  </button>
                  <button type="button" onClick={() => startSession(featured, "call")} aria-label={t(lang, "callGuruji")}
                    className="btn-gold flex h-11 items-center gap-2 rounded-full px-5 font-display font-extrabold">
                    <Phone size={17} /> {t(lang, "call")}
                  </button>
                </div>
              )}
            </div>

            {/* Panchang + horoscope strip */}
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <PanchangCard lang={lang} compact place={placeFromProfile(state)} />
              <div className="card h-full p-4">
                <h3 className="flex items-center gap-2 font-display text-base font-bold">
                  <Sun size={18} className="text-[var(--gold-deep)]" /> {t(lang, "dailyHoroscope")}
                </h3>
                <div className="mt-3 grid grid-cols-6 gap-1">
                  {SIGNS.map((s) => (
                    <button
                      key={s.id} type="button" onClick={() => goView("horoscope")}
                      aria-label={`${t(lang, "dailyHoroscope")} ${s.vedic}`}
                      className="flex flex-col items-center rounded-xl py-1.5 hover:bg-[var(--surface2)]"
                    >
                      <span className="text-xl transition-transform duration-300 hover:scale-125" aria-hidden>{s.symbol}</span>
                      <span className="text-[10px] font-semibold text-[var(--dim)]">{lang === "ml" ? s.ml : s.vedic}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Kerala tradition: devaprashnam info + calm remedies */}
            <SectionTitle title={t(lang, "keralaJyotisham")} />
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="card p-5">
                <h3 className="font-display font-extrabold">🪔 {lang === "ml" ? DEVAPRASHNAM_INFO.titleMl : DEVAPRASHNAM_INFO.titleEn}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{lang === "ml" ? DEVAPRASHNAM_INFO.bodyMl : DEVAPRASHNAM_INFO.bodyEn}</p>
              </div>
              <div className="card p-5">
                <h3 className="font-display font-extrabold">🌴 {lang === "ml" ? KERALA_REMEDIES.titleMl : KERALA_REMEDIES.titleEn}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{lang === "ml" ? KERALA_REMEDIES.bodyMl : KERALA_REMEDIES.bodyEn}</p>
              </div>
            </div>
          </>
        )}

        {state && role === "user" && view === "astrologers" && (
          <>
            <h1 className="mt-6 font-display text-[30px] font-bold">{lang === "ml" ? "ഗുരുജി" : "Guruji"}</h1>
            <div className="gold-rule mt-2 w-16 !opacity-80" aria-hidden />
            <p className="mt-2 text-sm text-[var(--dim)]">{t(lang, "featuredSub")} · {t(lang, "demoProfile")}</p>
            <label className="mt-4 flex h-[52px] items-center gap-2.5 rounded-full border border-[var(--gold)]/45 bg-[var(--surface)] px-5 shadow-[var(--shadow-card)]">
              <Search size={18} className="shrink-0 text-[var(--dim)]" />
              <input aria-label={t(lang, "searchAstro")} placeholder={t(lang, "searchAstro")}
                value={search} onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-transparent py-1.5 text-base outline-none placeholder:text-[var(--dim)]" />
            </label>
            {search.trim() && featured && !`${featured.name} ${featured.expertise.join(" ")} ${featured.topics.join(" ")} ${featured.city}`.toLowerCase().includes(search.trim().toLowerCase()) && (
              <p className="mt-3 text-sm font-semibold text-[var(--dim)]" role="status">
                {lang === "ml" ? `“${search.trim()}” എന്നതിന് ഫലമില്ല — ഗുരുജി മാത്രമാണ് ഇവിടെയുള്ള ജ്യോതിഷി.` : `No match for “${search.trim()}” — Guruji is the only astrologer here.`}
              </p>
            )}
            {featured
              ? <FeaturedAstrologer astro={featured} favorite={favorites.has(featured.id)} {...cardProps} />
              : <p className="py-14 text-center text-[var(--dim)]">{t(lang, "loading")}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {TOPICS.map((tp) => (
                <button
                  key={tp} type="button"
                  onClick={() => featured && startSession(featured, "chat")}
                  aria-label={`${t(lang, "chatWithGuruji")} · ${topicLabel(lang, tp)}`}
                  className="flex h-9 shrink-0 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
                >
                  {topicLabel(lang, tp)}
                </button>
              ))}
            </div>
            <div className="card mt-4 p-5">
              <h2 className="font-display font-extrabold">🌴 {t(lang, "keralaJyotisham")}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                {lang === "ml"
                  ? "പാലക്കാട്ട് നിന്നുള്ള ഗുരുജി മലയാളത്തിൽ മാത്രം സംസാരിക്കും — ചാറ്റിലും ശബ്ദത്തിലും. മംഗ്ലീഷിൽ എഴുതിയാൽ മംഗ്ലീഷിൽ മറുപടി; ഇംഗ്ലീഷിലോ ഹിന്ദിയിലോ ചോദിച്ചാലും മറുപടി മലയാളത്തിൽ തന്നെ. നാട്ടിലെ സ്ലാങ് ഒക്കെ ചേർത്ത് കുറച്ച് കളിയാക്കും — 'കേൾക്കൂ മോനേ, തള്ളല്ലേ' എന്ന രീതിയിൽ — പക്ഷേ ജാതകക്കണക്ക് കൃത്യമായിരിക്കും."
                  : "Guruji from Palakkad speaks only Malayalam — in chat and voice. Write Manglish and he replies in Manglish; ask in English or Hindi and he still answers in Malayalam. Real Malayalam slang, witty and a little sarcastic — 'kelkku mone, thallalle' — always precise."}
              </p>
            </div>
          </>
        )}

        {state && role === "user" && view === "plans" && (
          <>
            <CurrentPlanCard lang={lang} subscription={subscription} showToast={showToast} />
            <PlansSection lang={lang} subscription={subscription} freeAvailable={freeAvailable} showToast={showToast} token={reviewMode ? null : token} account={account} reviewMode={reviewMode} onLogin={() => setLoginOpen(true)} />
            <div className="card mt-6 flex flex-wrap items-center gap-3 p-5">
              <Wallet size={22} className="text-[var(--gold-deep)]" />
              <p className="min-w-0 flex-1 text-sm leading-relaxed text-[var(--dim)]">
                <b className="text-[var(--text)]">{t(lang, "walletTopUp")} · ₹{wallet.toLocaleString("en-IN")}</b>
                <span className="block">{t(lang, "walletSecondary")}</span>
              </p>
              <button type="button" onClick={() => goView("wallet")} aria-label={`${t(lang, "topUp")} ${t(lang, "wallet")}`}
                className="flex h-11 items-center rounded-full border-[1.5px] border-[var(--gold)] px-5 font-display text-sm font-bold text-[var(--gold-deep)]">
                {t(lang, "topUp")}
              </button>
            </div>
          </>
        )}
        {state && role === "user" && view === "horoscope" && <HoroscopeView lang={lang} />}
        {state && role === "user" && view === "kundli" && (
          <ServicesView lang={lang} service={service} setService={setService} state={state} showToast={showToast} />
        )}
        {state && role === "user" && view === "shop" && (
          <ShopView lang={lang} cart={cart} setCart={setCart} subscription={subscription} onOpenCart={() => setCartOpen(true)} />
        )}
        {state && role === "user" && view === "wallet" && <WalletView lang={lang} state={state} subscription={subscription} showToast={showToast} onPlans={() => goView("plans")} />}
        {state && role === "user" && view === "privacy" && (
          <PrivacyView lang={lang} state={state} astrologers={astrologers} showToast={showToast} token={reviewMode ? null : token} onWallet={() => goView("wallet")} onDeleted={() => { setCart({}); goView("home"); }} />
        )}
        {state && role === "user" && view === "me" && (
          <MeView
            lang={lang} state={state} astrologers={astrologers} favorites={favorites} showToast={showToast}
            onChat={(a) => startSession(a, "chat")} onCall={(a) => startSession(a, "call")}
            onOpen={setProfileAstro} onFav={(a) => favMut.mutate(a.id)} freeAvailable={freeAvailable}
            onWallet={() => goView("wallet")} onPrivacy={() => goView("privacy")}
            subscription={subscription} onPlans={() => goView("plans")}
            token={token} account={account} onLogin={() => setLoginOpen(true)} onSignedOut={handleSignedOut} reviewMode={reviewMode} onFeedback={() => setFeedbackOpen(true)}
          />
        )}
        </div>

        {state && (
          <footer className="mt-14 flex flex-col items-center pb-4 text-center">
            <div className="gold-rule mb-7 w-40" aria-hidden />
            <LogoMark size={68} glow />
            <p className="mt-3.5 font-display text-[22px] font-extrabold tracking-tight text-[var(--text)]">Astro<span className="text-[var(--gold-deep)]">Mitra</span></p>
            <p className="font-serif-it mt-0.5 text-[15px] text-[var(--dim)]">{t(lang, "tagline")}</p>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-[var(--dim)]">{LANGUAGES.map((l) => l.native).join(" · ")}</p>
          </footer>
        )}
      </main>

      {/* Bottom nav (user app) */}
      {role === "user" && (
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#c9a227]/40 bg-[var(--indigo-deep)] pb-safe shadow-[0_-14px_36px_rgba(16,11,38,0.45)]" aria-label="Main">
        <div className="mx-auto grid max-w-xl grid-cols-6">
          {([
            ["home", t(lang, "home"), Home],
            ["astrologers", t(lang, "chat"), MessageCircle],
            ["plans", lang === "ml" ? "പ്ലാനുകൾ" : t(lang, "plans"), Crown],
            ["horoscope", t(lang, "horoscope"), Sun],
            ["kundli", t(lang, "kundli"), ScrollText],
            ["shop", t(lang, "shop"), ShoppingBag],
          ] as Array<[View, string, typeof Home]>).map(([v, label, Icon]) => (
            <button
              key={v} type="button" onClick={() => goView(v)} aria-label={label} aria-current={view === v ? "page" : undefined}
              className={`flex min-w-0 flex-col items-center gap-0.5 px-0.5 py-1.5 text-[10px] font-semibold ${view === v ? "text-[#e8c877]" : "text-[#a79cc9]"}`}
            >
              <span className={`flex h-8 w-11 items-center justify-center rounded-full ${view === v ? "bg-white/10 ring-1 ring-[#c9a227]/60" : ""}`}>
                <Icon size={21} />
              </span>
              <span className="max-w-full truncate">{label}</span>
            </button>
          ))}
        </div>
      </nav>
      )}

      {/* Language sheet */}
      {loginOpen && !reviewMode && (
        <LoginSheet lang={lang} onClose={() => setLoginOpen(false)}
          onSignedIn={handleSignedIn} showToast={showToast} />
      )}
      {feedbackOpen && (
        <FeedbackSheet lang={lang} onClose={() => setFeedbackOpen(false)} showToast={showToast} />
      )}
      {langSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center" role="dialog" aria-modal="true" aria-label={t(lang, "chooseLanguage")}>
          <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe sm:rounded-3xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-xl font-extrabold">{t(lang, "chooseLanguage")}</h2>
                <p className="text-sm text-[var(--dim)]">{t(lang, "chooseLanguageSub")}</p>
              </div>
              <button type="button" onClick={() => setLangSheet(false)} aria-label={at(lang, "close")} className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface2)]">
                <X size={18} />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code} type="button" onClick={() => chooseLang(l.code)}
                  aria-label={`${t(lang, "language")}: ${l.english}`} aria-pressed={lang === l.code}
                  className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left ${lang === l.code ? "border-[var(--gold)] bg-[var(--gold-tint)]" : "border-[var(--border)]"}`}
                >
                  <span>
                    <span className="block font-display text-lg leading-tight font-bold">{l.native}</span>
                    <span className="block text-xs text-[var(--dim)]">{l.english}</span>
                  </span>
                  {lang === l.code && <Check size={18} className="text-[var(--gold-deep)]" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Astrologer profile sheet */}
      {profileAstro && (
        <AstrologerSheet
          astro={profileAstro} lang={lang} favorite={favorites.has(profileAstro.id)} freeAvailable={freeAvailable} subscription={subscription}
          onClose={() => setProfileAstro(null)}
          onChat={() => startSession(profileAstro, "chat")}
          onCall={() => startSession(profileAstro, "call")}
          onFav={() => favMut.mutate(profileAstro.id)}
        />
      )}

      {/* Chat / Call session */}
      {session && session.kind === "chat" && (
        <ChatView
          session={session} lang={lang}
          greeting={chatSeed?.sessionId === session.id ? chatSeed.greeting : null}
          onEnd={() => setRatingFor(session)}
          showToast={showToast}
        />
      )}
      {session && session.kind === "call" && (
        <CallView session={session} lang={lang} onEnd={() => setRatingFor(session)} showToast={showToast} />
      )}

      {/* Rating + billing */}
      {ratingFor && (
        <RatingModal
          session={ratingFor} lang={lang}
          onDone={(msg) => { setRatingFor(null); setSession(null); setChatSeed(null); invalidate(); showToast(msg); }}
        />
      )}

      {/* Price transparency before chat/call */}
      {priceConfirm && state && (
        <PriceConfirm
          astro={priceConfirm.astro} kind={priceConfirm.kind} lang={lang}
          wallet={wallet} freeAvailable={freeAvailable} subscription={subscription}
          anonymous={state.profile.anonymous} displayName={state.profile.displayName || t(lang, "guest")}
          pending={startMut.isPending}
          onCancel={() => setPriceConfirm(null)}
          onConfirm={confirmStart}
          onRecharge={() => { setPriceConfirm(null); goView("wallet"); }}
          onPlans={() => { setPriceConfirm(null); goView("plans"); }}
          onPrivacy={() => { setPriceConfirm(null); goView("privacy"); }}
        />
      )}

      {/* Cart drawer */}
      {cartOpen && (
        <CartDrawer
          lang={lang} cart={cart} setCart={setCart} wallet={wallet} subscription={subscription}
          onClose={() => setCartOpen(false)}
          onRecharge={() => { setCartOpen(false); goView("wallet"); }}
          showToast={showToast}
        />
      )}

      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4">
          <p className="max-w-md rounded-full bg-[var(--indigo-deep)] px-5 py-2.5 text-center text-sm font-semibold text-white shadow-xl">{toast}</p>
        </div>
      )}
    </div>
  );
}

function AstrologerSheet({ astro, lang, favorite, freeAvailable, subscription, onClose, onChat, onCall, onFav }: {
  astro: Astrologer; lang: LangCode; favorite: boolean; freeAvailable: boolean; subscription: Subscription | null;
  onClose: () => void; onChat: () => void; onCall: () => void; onFav: () => void;
}) {
  const reviews = [0, 1, 2].map((i) => REVIEW_POOL[(astro.id.charCodeAt(1) + i) % REVIEW_POOL.length] ?? REVIEW_POOL[0]!);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center" role="dialog" aria-modal="true" aria-label={astro.name}>
      <div className="reveal max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe sm:rounded-3xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <Avatar astro={astro} size={68} />
            <div>
              <h2 className="flex items-center gap-1 font-display text-xl leading-tight font-extrabold">
                {astro.name} <span className="text-sm font-bold text-[var(--gold-deep)]">ഡിജിറ്റൽ ജ്യോതിഷി</span>
              </h2>
              <p className="text-sm text-[var(--dim)]">{astro.expertise.join(", ")} · {astro.city}</p>
              {astro.id === "a1" && (
                <p className="badge-gold mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.12em] uppercase">
                  <Sparkles size={10} /> {t(lang, "featuredAstrologer")}
                </p>
              )}
              
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={at(lang, "close")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)]">
            <X size={18} />
          </button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-[var(--surface2)] p-3">
            <p className="font-display text-lg font-extrabold">ഡിജിറ്റൽ</p>
            <p className="text-xs text-[var(--dim)]">ജ്യോതിഷി</p>
          </div>
          <div className="rounded-2xl bg-[var(--surface2)] p-3">
            <p className="font-display text-base font-extrabold">
              {freeAvailable ? "FREE" : subscription && subscription.minutesRemaining > 0 ? t(lang, "includedInPlan") : `${t(lang, "inPlansFrom")} ₹299`}
            </p>
            <p className="text-xs text-[var(--dim)]">
              {freeAvailable ? t(lang, "trialMinutes")
                : subscription && subscription.minutesRemaining > 0 ? `${subscription.minutesRemaining} ${t(lang, "minutesLeft")}`
                : `${t(lang, "perMonth")} · ${t(lang, "extraMinutes")} ₹${astro.price}${t(lang, "perMin")}`}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--surface2)] p-3">
            <p className={`font-display text-lg font-extrabold ${astro.online ? "text-[var(--gold-deep)]" : ""}`}>{astro.online ? t(lang, "online") : `~${astro.wait}m`}</p>
            <p className="text-xs text-[var(--dim)]">{astro.online ? t(lang, "talkNow") : t(lang, "wait")}</p>
          </div>
        </div>
        <h3 className="mt-5 font-display font-bold">{t(lang, "about")}</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{astro.about}</p>
        <p className="mt-3 text-sm"><b>{t(lang, "speaks")}:</b> {astro.languages.map(langNative).join(", ")}</p>
        <p className="mt-1 text-sm"><b>{t(lang, "expertise")}:</b> {astro.expertise.join(", ")} · {astro.topics.map((x) => topicLabel(lang, x)).join(", ")}</p>
        {freeAvailable && <p className="mt-3 rounded-xl bg-[var(--gold-tint)] px-3 py-2 text-sm font-semibold text-[var(--gold-deep)] ring-1 ring-[var(--gold)]/35">🎉 {t(lang, "firstFreeApplied")}</p>}
        {astro.id === "a1" && subscription?.planId !== "rajayoga" && (
          <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-[var(--gold-tint)] px-3 py-2 text-sm font-semibold text-[var(--gold-deep)] ring-1 ring-[var(--gold)]/35">
            <Crown size={15} /> {t(lang, "priorityGuruji")} · Mitra Rajayoga
          </p>
        )}
        
        <div className="sticky bottom-0 mt-5 flex gap-2 bg-[var(--surface)] pb-1 pt-2">
          <button type="button" onClick={onFav} aria-label={`${t(lang, "favorites")} ${astro.name}`} aria-pressed={favorite}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border)]">
            <Heart size={20} className={favorite ? "fill-rose-500 text-rose-500" : "text-[var(--dim)]"} />
          </button>
          <button type="button" disabled={!astro.online} onClick={onChat} aria-label={`${t(lang, "chat")} ${astro.name}`}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border-[1.5px] border-[var(--gold)] font-display font-bold text-[var(--gold-deep)] disabled:opacity-40">
            <MessageCircle size={18} /> {t(lang, "chat")}
          </button>
          <button type="button" disabled={!astro.online} onClick={onCall} aria-label={`${t(lang, "call")} ${astro.name}`}
            className="btn-gold flex h-12 flex-1 items-center justify-center gap-2 rounded-xl font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,0.4)] disabled:opacity-40">
            <Phone size={18} /> {t(lang, "call")}
          </button>
        </div>
      </div>
    </div>
  );
}

function useElapsed(startedAt: number) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 500);
    return () => window.clearInterval(id);
  }, [startedAt]);
  return elapsed;
}

function useBurn(session: SessionState, elapsed: number, onEnd: () => void) {
  const price = session.astro.price;
  const trialMinutes = session.isFree ? session.freeMinutes : 0;
  const capSeconds = (trialMinutes + session.planMinutesRemaining + Math.floor(session.walletAtStart / price)) * 60;
  const minutes = Math.max(1, Math.ceil(elapsed / 60));
  const afterTrial = Math.max(0, minutes - trialMinutes);
  const planUsed = Math.min(afterTrial, session.planMinutesRemaining);
  const topupMinutes = afterTrial - planUsed;
  const spent = Math.min(session.walletAtStart, topupMinutes * price);
  const remaining = Math.max(0, capSeconds - elapsed);
  const stoppedRef = useRef(false);
  useEffect(() => {
    if (capSeconds > 0 && elapsed >= capSeconds && !stoppedRef.current) {
      stoppedRef.current = true;
      onEnd();
    }
  }, [elapsed, capSeconds, onEnd]);
  return { spent, remaining, low: remaining <= 120, capSeconds, planUsed };
}

/** True once the voice list has loaded and has no Malayalam voice. */
function useMalayalamVoiceMissing(): boolean {
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const check = () => setMissing(hasMalayalamVoice() === false);
    check();
    const unsub = subscribeVoices(check);
    const id = window.setTimeout(check, 1500);
    return () => { unsub(); window.clearTimeout(id); };
  }, []);
  return missing;
}

/** "🔊 കേൾക്കൂ" — speaks this exact Guruji message, inside the tap. */
function ListenButton({ onSpeak, dark = false }: { onSpeak: () => void; dark?: boolean }) {
  return (
    <button type="button" aria-label="കേൾക്കൂ — ഗുരുജിയുടെ ശബ്ദത്തിൽ കേൾക്കൂ"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={onSpeak}
      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold ${
        dark
          ? "bg-[#c9a227] text-[#1a1206]"
          : "border border-[var(--gold)] bg-[var(--surface2)] text-[var(--gold-deep)]"
      }`}>
      🔊 കേൾക്കൂ
    </button>
  );
}


/** Tappable emergency numbers when a safety reply mentions them. */
function SafetyButtons({ text }: { text: string }) {
  const nums = ["14416", "112", "181"].filter((n) => new RegExp(`\\b${n}\\b`).test(text));
  if (!nums.length) return null;
  const label: Record<string,string> = { "14416": "📞 Tele-MANAS 14416", "112": "📞 112", "181": "📞 181" };
  return (
    <span className="flex flex-wrap gap-2">
      {nums.map((n) => (
        <a key={n} href={`tel:${n}`} aria-label={`Call ${n}`}
          className="inline-flex min-h-[44px] items-center rounded-full bg-red-600 px-4 py-2 text-sm font-extrabold text-white">
          {label[n]}
        </a>
      ))}
    </span>
  );
}

/** Help sheet when Guruji cannot be heard: real-audio voice, privacy
 * disclosure for the TTS endpoint, and the device-voice-only toggle. */
function VoiceHelpSheet({ onClose }: { onClose: () => void }) {
  const [deviceOnly, setDeviceOnly] = useState<boolean>(() => getDeviceVoiceOnly());
  const toggleDeviceOnly = () => {
    const next = !deviceOnly;
    setDeviceOnly(next);
    setDeviceVoiceOnly(next);
    if (next) stopSpeaking();
  };
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 px-3 pb-3 sm:items-center"
      role="dialog" aria-modal="true" aria-label="ഗുരുജിയുടെ ശബ്ദം">
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl bg-[var(--surface)] p-5 text-[var(--text)] shadow-[var(--shadow-lux)]">
        <h2 className="font-display text-lg font-extrabold">🔊 ഗുരുജിയെ കേൾക്കുന്നില്ലേ?</h2>
        <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed">
          <li>ഫോണിന്റെ ശബ്ദം കൂട്ടൂ. iPhone ആണെങ്കിൽ വശത്തെ silent switch ഓഫ് ആണെന്ന് ഉറപ്പാക്കൂ.</li>
          <li>ഏതെങ്കിലും മറുപടിയുടെ താഴെയുള്ള <b>🔊 കേൾക്കൂ</b> ബട്ടൺ അമർത്തൂ — ഗുരുജി ആ മറുപടി ഉറക്കെ പറയും. സ്ഥിരം വരികൾ വ്യക്തമായ റെക്കോർഡ് ചെയ്ത ശബ്ദത്തിലും, ബാക്കി മറുപടികൾ ഫോണിലെ മലയാളം ശബ്ദത്തിലുമാണ്.</li>
          <li>ഫോണിൽ മലയാളം ശബ്ദം ഇല്ലെങ്കിൽ താഴെ പറയുന്ന പോലെ അത് ഡൗൺലോഡ് ചെയ്യൂ — അപ്പോൾ എല്ലാ മറുപടിയും വ്യക്തമായി കേൾക്കാം.</li>
        </ol>
        <div className="mt-4 rounded-2xl bg-[var(--surface2)] px-3.5 py-3 text-sm leading-relaxed">
          <h3 className="font-display font-extrabold">🔒 ശബ്ദവും സ്വകാര്യതയും</h3>
          <p className="mt-1">
            ഡെമോയിൽ ഗുരുജിയുടെ ശബ്ദത്തിന് ഒന്നും പുറത്തേക്ക് അയക്കുന്നില്ല: സ്ഥിരം
            വരികൾ ആപ്പിൽ തന്നെയുള്ള വ്യക്തമായ റെക്കോർഡ് ചെയ്ത ശബ്ദവും, ബാക്കി
            മറുപടികൾ ഫോണിലെ മലയാളം ശബ്ദവുമാണ്. Production-ൽ Sarvam ശബ്ദം
            server വഴി വരും. താഴത്തെ ഓപ്ഷൻ ഓണാക്കിയാൽ റെക്കോർഡ് ചെയ്ത
            വരികളും ഒഴിവാക്കി ഫോണിലെ ശബ്ദം മാത്രം ഉപയോഗിക്കും.
          </p>
          <button type="button" role="switch" aria-checked={deviceOnly}
            aria-label="ഫോണിലെ ശബ്ദം മാത്രം ഉപയോഗിക്കൂ"
            onClick={toggleDeviceOnly}
            className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-left">
            <span className="font-bold">ഫോണിലെ ശബ്ദം മാത്രം
              <span className="block text-xs font-semibold text-[var(--dim)]">റെക്കോർഡ് ചെയ്ത വരികൾ ഒഴിവാക്കും</span>
            </span>
            <span className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${deviceOnly ? "bg-emerald-600" : "bg-[var(--border)]"}`} aria-hidden>
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${deviceOnly ? "left-7" : "left-1"}`} />
            </span>
          </button>
          <p className="mt-2 text-[13px] leading-relaxed">
            <b>iPhone:</b> Settings → Accessibility → Spoken Content → Voices → Malayalam → ഒരു ശബ്ദം ഡൗൺലോഡ് ചെയ്യൂ.
            <span className="mt-1 block"><b>Android:</b> Settings → Text-to-speech → Install voice data → Malayalam (ml-IN) ഡൗൺലോഡ് ചെയ്യൂ.</span>
          </p>
        </div>
        <button type="button" onClick={onClose}
          className="btn-gold mt-5 w-full rounded-2xl py-3 font-display font-extrabold">
          ശരി, കേൾക്കാം
        </button>
      </div>
    </div>
  );
}


/** Hidden voice test page (?voicetest=1): same 5 Guruji lines in the
 * pre-recorded neural voice vs device Malayalam voices. No third-party
 * TTS endpoint. Sarvam production voice arrives with keys. */
function VoiceTestPage() {
  const lines = [
    "നമസ്കാരം, വരൂ ഇരിക്കൂ. പറയൂ, എന്താണ് കാര്യം?",
    "ജോലിയുടെ കാര്യത്തിൽ പതുക്കെ ഉറപ്പായി മുന്നോട്ട് പോകാനുള്ള കാലമാണ്.",
    "ചായ കുടിച്ചോ? ടെൻഷൻ അടിക്കേണ്ട, സാരമില്ല.",
    "രാവിലെ എട്ടരയ്ക്ക് വിളിക്കൂ, അപ്പോൾ വിശദമായി പറയാം.",
    "ശരി, പോയി വരൂ. നല്ല ദിവസം ആകട്ടെ.",
  ];
  const [voices, setVoices] = useState<Array<{name:string;lang:string}>>([]);
  useEffect(() => {
    const load = () => setVoices((window.speechSynthesis?.getVoices() ?? []).map(v => ({name:v.name, lang:v.lang})));
    load(); window.speechSynthesis?.addEventListener?.("voiceschanged", load);
    return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", load);
  }, []);
  const playDevice = (line: string, voiceName?: string) => {
    unlockVoice();
    const u = new SpeechSynthesisUtterance(line);
    u.lang = "ml-IN"; u.rate = 0.95;
    const v = window.speechSynthesis.getVoices().find(x => x.name === voiceName);
    if (v) u.voice = v;
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
  };
  return (
    <main className="mx-auto max-w-2xl p-5 text-[var(--text)]">
      <h1 className="font-display text-2xl font-extrabold">🔊 Guruji voice test (demo)</h1>
      <p className="mt-2 text-sm text-[var(--dim)]">ഒരേ 5 വരികൾ ഓരോ ശബ്ദത്തിലും കേൾക്കൂ. Demo: വ്യക്തമായ റെക്കോർഡ് ചെയ്ത ന്യൂറൽ ശബ്ദവും ഫോണിലെ മലയാളം ശബ്ദങ്ങളും. Sarvam ശബ്ദം production-ൽ key വെച്ചാൽ ഇവിടെ വരും.</p>
      {lines.map((line, i) => (
        <section key={i} className="card mt-4 p-4">
          <p className="font-semibold">{line}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-gold min-h-[44px] rounded-full px-4 font-bold"
              onClick={() => { unlockVoice(); setDeviceVoiceOnly(false); speakMalayalam(line); }}>
              ▶ ഗുരുജിയുടെ ന്യൂറൽ ശബ്ദം
            </button>
            <button type="button" className="min-h-[44px] rounded-full border border-[var(--border)] px-4 font-bold"
              onClick={() => playDevice(line)}>▶ ഫോണിലെ ശബ്ദം</button>
            {voices.filter(v => /^ml/i.test(v.lang)).map(v => (
              <button key={v.name} type="button" className="min-h-[44px] rounded-full border border-[var(--border)] px-4 font-bold"
                onClick={() => playDevice(line, v.name)}>▶ {v.name}</button>
            ))}
          </div>
        </section>
      ))}
      <p className="mt-4 text-sm text-[var(--dim)]">ഫോണിലെ മലയാളം ശബ്ദങ്ങൾ: {voices.filter(v=>/^ml/i.test(v.lang)).length || "ഇല്ല"}</p>
    </main>
  );
}

function ChatView({ session, lang, greeting, onEnd, showToast }: {
  session: SessionState; lang: LangCode; greeting: string | null; onEnd: () => void; showToast: (m: string) => void;
}) {
  const [messages, setMessages] = useState<Array<{ role: string; text: string }>>(
    greeting ? [{ role: "astro", text: greeting }] : [],
  );
  const [input, setInput] = useState("");
  const elapsed = useElapsed(session.startedAt);
  const burn = useBurn(session, elapsed, onEnd);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [astroTyping, setAstroTyping] = useState(false);
  /* Typing rhythm must never outlive the chat view (0.9.7 black-screen
     regression guard): cancel pending bubbles on unmount/end. */
  const aliveRef = useRef(true);
  const [voiceOn, setVoiceOn] = useState<boolean>(() => getVoiceOn());
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceHelp, setVoiceHelp] = useState(false);
  const mlVoiceMissing = useMalayalamVoiceMissing();
  const greetingSpokenRef = useRef(false);
  const recRef = useRef<RecognitionHandle | null>(null);
  const voiceOnRef = useRef(voiceOn);
  voiceOnRef.current = voiceOn;
  const speak = (text: string) => {
    if (!voiceOnRef.current) return;
    speakMalayalam(text, {
      onStart: () => aliveRef.current && setSpeaking(true),
      onEnd: () => aliveRef.current && setSpeaking(false),
      onError: (m) => { if (aliveRef.current) { setSpeaking(false); showToast(m); } },
    });
  };
  /* Explicit 🔊 കേൾക്കൂ tap: unlock + speak synchronously inside the
     gesture, even if the voice toggle was off (turning it back on). */
  const speakNow = (text: string) => {
    unlockVoice();
    if (!voiceOnRef.current) { voiceOnRef.current = true; setVoiceOn(true); setVoiceOnPref(true); }
    if (text === greeting) greetingSpokenRef.current = true;
    speakMalayalam(text, {
      onStart: () => aliveRef.current && setSpeaking(true),
      onEnd: () => aliveRef.current && setSpeaking(false),
      onError: (m) => { if (aliveRef.current) { setSpeaking(false); showToast(m); } },
    });
  };
  const toggleVoice = () => {
    if (voiceOn) { stopSpeaking(); setSpeaking(false); voiceOnRef.current = false; setVoiceOn(false); setVoiceOnPref(false); return; }
    voiceOnRef.current = true; setVoiceOn(true); setVoiceOnPref(true);
    const last = [...messages].reverse().find((m) => m.role !== "user")?.text;
    speakNow(last ?? greeting ?? "കേൾക്കൂ മോനേ, ഗുരുജി ഇവിടെയുണ്ട്.");
  };
  /* First tap anywhere in the chat unlocks TTS and speaks a greeting
     that could not speak on mount (iOS blocks non-gesture speech). */
  const unlockAndGreet = () => {
    unlockVoice();
    if (greeting && !greetingSpokenRef.current && voiceOnRef.current) {
      greetingSpokenRef.current = true;
      speak(greeting);
    }
  };
  useEffect(() => {
    aliveRef.current = true;
    // Preload the greeting MP3 now (no autoplay attempt): the first
    // tap — or the start tap's unlock — then plays it instantly.
    if (greeting && voiceOnRef.current) preloadSpeech(greeting);
    // No timer: speak immediately if voice was unlocked by the start
    // tap; otherwise the greeting waits for the first tap in the chat.
    if (greeting && voiceOnRef.current && voiceUnlocked()) {
      greetingSpokenRef.current = true;
      speak(greeting);
    }
    return () => { aliveRef.current = false; stopSpeaking(); recRef.current?.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [messages, astroTyping]);
  const sendMut = useMutation({
    mutationFn: (text: string) => api.sendMessage({ sessionId: session.id, text, language: lang }),
    onSuccess: async (res) => {
      if (!res.ok || !res.reply.trim()) {
        if (aliveRef.current) setMessages((m) => [...m, { role: "astro", text: t(lang, "chatRetryBubble") }]);
        return;
      }
      /* Human rhythm: the astrologer "types", then replies in short
         chat bubbles one by one instead of one instant block. Delay
         scales with bubble length, with a natural pause between. */
      const bubbles = res.reply.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
      for (const bubble of bubbles.length ? bubbles : [res.reply]) {
        if (!aliveRef.current) return;
        setAstroTyping(true);
        await new Promise((r) => setTimeout(r, Math.min(2200, 520 + bubble.length * 11)));
        if (!aliveRef.current) return;
        setAstroTyping(false);
        setMessages((m) => [...m, { role: "astro", text: bubble }]);
        speak(bubble);
        await new Promise((r) => setTimeout(r, 220 + (bubble.length % 5) * 50));
      }
      if (aliveRef.current) setAstroTyping(false);
    },
    onError: () => {
      if (aliveRef.current) setMessages((m) => [...m, { role: "astro", text: t(lang, "chatRetryBubble") }]);
    },
  });
  const send = (text: string) => {
    unlockVoice(); // send tap is a gesture: replies may speak after it
    const value = text.trim();
    if (!value || sendMut.isPending) return;
    setMessages((m) => [...m, { role: "user", text: value }]);
    setInput("");
    sendMut.mutate(value);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[var(--bg)]" role="dialog" aria-modal="true" aria-label={`${t(lang, "chat")} ${session.astro.name}`}
      onPointerUp={unlockAndGreet}>
      <div className="bg-[var(--indigo-deep)] text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-3 pt-safe pb-3">
          <Avatar astro={session.astro} size={44} />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-display font-bold">{lang === "ml" ? "ഗുരുജി" : session.astro.name}
              {speaking && <span className="ml-2 text-xs font-semibold text-[#e8c877]">🔊 {t(lang, "speaking")}</span>}
            </p>
            <p className="text-xs text-[#cbbfe8]">
              {session.isFree ? t(lang, "freeSession")
                : session.planName && session.planMinutesRemaining > 0 ? `${t(lang, "coveredBy")} ${session.planName}`
                : `${t(lang, "extraMinutes")} ₹${session.astro.price}${t(lang, "perMin")}`} · {mmss(elapsed)}
              {burn.planUsed > 0 && <>{" · "}{t(lang, "planMinutesUsed")} {burn.planUsed}</>}
              {burn.spent > 0 && <>{" · "}{t(lang, "spentSoFar")} ₹{burn.spent}</>}
              {" · "}{Math.ceil(burn.remaining / 60)} {t(lang, "minutesLeft")}
            </p>
          </div>
          <button type="button" aria-label={t(lang, "voiceReply")} aria-pressed={voiceOn}
            onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}
            onClick={toggleVoice}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${voiceOn ? "bg-[#c9a227] text-[#1a1206]" : "bg-white/15 text-white"}`}>
            {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button type="button" onClick={() => { stopSpeaking(); recRef.current?.stop(); onEnd(); }} aria-label={t(lang, "endChat")}
            className="rounded-full bg-red-600 px-4 py-2 font-display text-sm font-bold text-white">
            {t(lang, "endChat")}
          </button>
        </div>
      </div>
      {session.anonymous && (
        <p className="flex items-center justify-center gap-1.5 bg-emerald-700 px-3 py-1.5 text-center text-xs font-semibold text-white">
          <EyeOff size={13} /> {t(lang, "youAreAnonymous")} {session.displayName} · {t(lang, "astroCantSee")}
        </p>
      )}
      {burn.low && (
        <p role="alert" className="flex items-center justify-center gap-1.5 bg-gradient-to-b from-[#e8c877] to-[#c9a227] px-3 py-1.5 text-center text-xs font-bold text-[#1a1206]">
          <AlertTriangle size={13} /> {t(lang, "coverageLow")} ({mmss(burn.remaining)})
        </p>
      )}
      {mlVoiceMissing && (
        <button type="button" onClick={() => setVoiceHelp(true)}
          className="bg-amber-100 px-3 py-2 text-center text-[13px] font-bold text-amber-900">
          🔊 ഈ ഫോണിൽ മലയാളം ശബ്ദം ഇല്ല — ഗുരുജിയെ വ്യക്തമായി കേൾക്കാൻ ഇവിടെ അമർത്തൂ
        </button>
      )}
      {voiceHelp && <VoiceHelpSheet onClose={() => setVoiceHelp(false)} />}
      <div ref={scrollRef} className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-3">
          {messages.map((m, i) => (
            <div key={i} className={`rise flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`flex max-w-[85%] flex-col gap-1.5 ${m.role === "user" ? "items-end" : "items-start"}`}>
                <p className={`rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-line shadow-sm ${
                  m.role === "user"
                    ? "rounded-br-md bg-[var(--accent)] text-white"
                    : "rounded-bl-md border border-[var(--border)] bg-[var(--surface)]"
                }`}>
                  {m.text}
                </p>
                {m.role !== "user" && <SafetyButtons text={m.text} />}
                {m.role !== "user" && <ListenButton onSpeak={() => speakNow(m.text)} />}
              </div>
            </div>
          ))}
          {(sendMut.isPending || astroTyping) && (
            <div className="flex justify-start" aria-label={t(lang, "astrologerTyping")}>
              <p className="flex items-center gap-1.5 rounded-3xl rounded-bl-md border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="typing-dot h-2 w-2 rounded-full bg-[var(--dim)]" style={{ animationDelay: `${i * 0.18}s` }} />
                ))}
                <span className="ml-1 text-xs text-[var(--dim)]">{session.astro.name.split(" ")[0]} · {t(lang, "astrologerTyping")}</span>
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
        <div className="mx-auto max-w-3xl px-3 py-2.5">
          <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto">
            {(["quickQ1", "quickQ2", "quickQ3", "quickQ4"] as I18nKey[]).map((k) => (
              <button key={k} type="button" disabled={sendMut.isPending || astroTyping} onClick={() => send(t(lang, k))} aria-label={t(lang, k)}
                className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface2)] px-3 py-1.5 text-sm disabled:opacity-40">
                {t(lang, k)}
              </button>
            ))}
          </div>
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input
              {...FIELDS.sendMessage.text}
              aria-label={t(lang, "typeMessage")} placeholder={listening ? t(lang, "listening") : t(lang, "typeMessage")}
              value={input} onChange={(e) => setInput(e.target.value)}
              className="w-full rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-base outline-none"
            />
            {recognitionSupported() && (
              <button type="button" aria-label={t(lang, "voiceInput")} aria-pressed={listening}
                onClick={() => {
                  if (listening) { recRef.current?.stop(); setListening(false); return; }
                  stopSpeaking();
                  const handle = listenMalayalam({
                    onResult: (transcript, isFinal) => {
                      setInput(transcript);
                      if (isFinal) { setListening(false); send(transcript); }
                    },
                    onEnd: () => setListening(false),
                    onError: () => { setListening(false); showToast(t(lang, "errorRetry")); },
                  });
                  if (handle) { recRef.current = handle; setListening(true); }
                  else showToast(t(lang, "errorRetry"));
                }}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${listening ? "animate-pulse bg-red-600 text-white" : "border border-[var(--gold)] text-[var(--gold-deep)]"}`}>
                <Mic size={19} />
              </button>
            )}
            <button type="submit" disabled={!input.trim() || sendMut.isPending} aria-label={t(lang, "send")}
              className="btn-gold flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-[0_8px_20px_rgba(201,162,39,.45)] disabled:opacity-40">
              <Send size={19} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function CallView({ session, lang, onEnd, showToast }: { session: SessionState; lang: LangCode; onEnd: () => void; showToast: (m: string) => void }) {
  const elapsed = useElapsed(session.startedAt);
  const burn = useBurn(session, elapsed, onEnd);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState<boolean>(() => getVoiceOn());
  const [voiceHelp, setVoiceHelp] = useState(false);
  const [greetingHeard, setGreetingHeard] = useState(false);
  const mlVoiceMissing = useMalayalamVoiceMissing();
  const greetingSpokenRef = useRef(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [lines, setLines] = useState<Array<{ role: string; text: string }>>([]);
  const [typed, setTyped] = useState("");
  const recRef = useRef<RecognitionHandle | null>(null);
  const aliveRef = useRef(true);
  const speakerRef = useRef(speaker);
  speakerRef.current = speaker;
  const greetingText = t(lang, "callGreeting").replace("{name}", session.astro.name);
  const speak = (text: string) => {
    if (!speakerRef.current) return;
    speakMalayalam(text, {
      onStart: () => aliveRef.current && setSpeaking(true),
      onEnd: () => aliveRef.current && setSpeaking(false),
      onError: (m) => { if (aliveRef.current) { setSpeaking(false); showToast(m); setVoiceHelp(true); } },
    });
  };
  const speakNow = (text: string) => {
    unlockVoice();
    if (!speakerRef.current) { speakerRef.current = true; setSpeaker(true); setVoiceOnPref(true); }
    if (text === greetingText) { greetingSpokenRef.current = true; setGreetingHeard(true); }
    speakMalayalam(text, {
      onStart: () => aliveRef.current && setSpeaking(true),
      onEnd: () => aliveRef.current && setSpeaking(false),
      onError: (m) => { if (aliveRef.current) { setSpeaking(false); showToast(m); setVoiceHelp(true); } },
    });
  };
  const toggleSpeaker = () => {
    if (speaker) { stopSpeaking(); setSpeaking(false); speakerRef.current = false; setSpeaker(false); setVoiceOnPref(false); return; }
    speakerRef.current = true; setSpeaker(true); setVoiceOnPref(true);
    const last = [...lines].reverse().find((l) => l.role !== "user")?.text;
    speakNow(last ?? greetingText);
  };
  /* First tap anywhere on the call screen = answering: unlock + greet. */
  const unlockAndGreet = () => {
    unlockVoice();
    if (!greetingSpokenRef.current && speakerRef.current) {
      greetingSpokenRef.current = true;
      setGreetingHeard(true);
      speak(greetingText);
    }
  };
  useEffect(() => {
    aliveRef.current = true;
    setLines([{ role: "astro", text: greetingText }]);
    if (speakerRef.current) preloadSpeech(greetingText); // warm MP3, no autoplay
    // Speak at once if the call/confirm tap already unlocked voice;
    // otherwise the 🔊 കേൾക്കൂ answer button (or any tap) speaks it.
    if (speakerRef.current && voiceUnlocked()) {
      greetingSpokenRef.current = true;
      setGreetingHeard(true);
      speak(greetingText);
    }
    return () => { aliveRef.current = false; stopSpeaking(); recRef.current?.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const askMut = useMutation({
    mutationFn: (text: string) => api.sendMessage({ sessionId: session.id, text, language: lang }),
    onSuccess: (res) => {
      setThinking(false);
      if (!aliveRef.current) return;
      const reply = res.ok && res.reply.trim() ? res.reply : t(lang, "chatRetryBubble");
      setLines((l) => [...l, { role: "astro", text: reply }]);
      speak(reply);
    },
    onError: () => {
      setThinking(false);
      if (aliveRef.current) setLines((l) => [...l, { role: "astro", text: t(lang, "chatRetryBubble") }]);
    },
  });
  const ask = (text: string) => {
    const value = text.trim();
    if (!value || askMut.isPending) return;
    stopSpeaking();
    unlockVoice();
    setLines((l) => [...l, { role: "user", text: value }]);
    setTyped("");
    setThinking(true);
    askMut.mutate(value);
  };
  const toggleMic = () => {
    if (listening) { recRef.current?.stop(); setListening(false); return; }
    if (muted) setMuted(false);
    stopSpeaking();
    const handle = listenMalayalam({
      onResult: (transcript, isFinal) => { if (isFinal) { setListening(false); ask(transcript); } },
      onEnd: () => setListening(false),
      onError: () => setListening(false),
    });
    if (handle) { recRef.current = handle; setListening(true); }
  };
  const endCall = () => { stopSpeaking(); recRef.current?.stop(); onEnd(); };
  return (
    <div className="lux-panel fixed inset-0 z-50 flex flex-col items-center overflow-y-auto px-6 pt-safe pb-safe text-white"
      role="dialog" aria-modal="true" aria-label={`${t(lang, "call")} ${session.astro.name}`}
      onPointerUp={unlockAndGreet}>
      <Starfield />
      <ZodiacRing size={420} className="absolute top-16 left-1/2 -translate-x-1/2 opacity-35" />
      <p className="relative mt-8 flex flex-wrap items-center justify-center gap-2 text-sm tracking-wide text-[#cbbfe8]">
        {t(lang, "callInProgress")}
        
      </p>
      {session.anonymous && (
        <p className="mt-2 flex items-center gap-1.5 rounded-full bg-emerald-700/90 px-3 py-1 text-xs font-semibold text-white">
          <EyeOff size={13} /> {t(lang, "youAreAnonymous")} {session.displayName} · {t(lang, "astroCantSee")}
        </p>
      )}
      <div className="relative mt-8">
        <span className={`absolute inset-0 rounded-full bg-[#c9a227]/40 ${speaking ? "animate-ping" : "pulse-ring"}`} aria-hidden />
        <span className="orbit absolute -inset-4 rounded-full border border-dashed border-[#c9a227]/50" aria-hidden>
          <span className="absolute top-0 left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e8c877] shadow-[0_0_12px_rgba(232,200,119,.95)]" />
        </span>
        <Avatar astro={session.astro} size={132} />
      </div>
      <h2 className="gold-text relative mt-6 text-center font-display text-[28px] font-extrabold">{lang === "ml" ? "ഗുരുജി" : session.astro.name}</h2>
      <p className="mt-1 text-[#cbbfe8]">{session.astro.expertise.join(", ")} · {session.astro.city} · {t(lang, "gurujiOnlyMl")}</p>
      <p className="mt-2 flex h-6 items-center gap-2 text-sm font-semibold text-[#e8c877]" role="status" aria-label={speaking ? t(lang, "speaking") : listening ? t(lang, "listening") : t(lang, "callInProgress")}>
        {speaking ? <>🔊 {t(lang, "speaking")}</>
          : listening ? <>🎙 {t(lang, "listening")}</>
          : thinking ? <>{t(lang, "astrologerTyping")}</>
          : <>{t(lang, "tapToSpeak")}</>}
      </p>
      {!greetingHeard && (
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}
          onClick={() => speakNow(greetingText)}
          className="btn-gold relative mt-2 min-h-[52px] rounded-full px-6 py-3 font-display text-base font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.45)]">
          🔊 കേൾക്കൂ — ഗുരുജി സംസാരിക്കട്ടെ
        </button>
      )}
      {mlVoiceMissing && (
        <button type="button" onClick={() => setVoiceHelp(true)}
          className="relative mt-2 rounded-full bg-amber-100 px-4 py-2 text-[13px] font-bold text-amber-900">
          🔊 ഈ ഫോണിൽ മലയാളം ശബ്ദം ഇല്ല — വ്യക്തമായി കേൾക്കാൻ ഇവിടെ അമർത്തൂ
        </button>
      )}
      {voiceHelp && <VoiceHelpSheet onClose={() => setVoiceHelp(false)} />}
      <div className="relative mt-3 max-h-44 w-full max-w-md space-y-2 overflow-y-auto rounded-3xl bg-black/25 p-3 ring-1 ring-white/15">
        {lines.map((l, i) => (
          <div key={i} className={l.role === "user" ? "text-right" : ""}>
            <p className={`text-sm leading-relaxed ${l.role === "user" ? "text-[#cbbfe8]" : "text-[#f3e5c0]"}`}>
              <b>{l.role === "user" ? (lang === "ml" ? "നിങ്ങൾ" : "You") : (lang === "ml" ? "ഗുരുജി" : "Guruji")}:</b> {l.text}
            </p>
            {l.role !== "user" && (
              <span className="mt-1 flex flex-wrap gap-2"><SafetyButtons text={l.text} /><ListenButton dark onSpeak={() => speakNow(l.text)} /></span>
            )}
          </div>
        ))}
      </div>
      <p className="mt-3 font-display text-3xl font-bold tabular-nums" aria-label={mmss(elapsed)}>{mmss(elapsed)}</p>
      <p className="mt-1 text-center text-sm text-[#cbbfe8]">
        {session.isFree ? t(lang, "firstFreeApplied")
          : session.planName && session.planMinutesRemaining > 0 ? `${t(lang, "coveredBy")} ${session.planName}`
          : `${t(lang, "extraMinutes")} ₹${session.astro.price}${t(lang, "perMin")} ${t(lang, "inclGst")}`}
        {burn.planUsed > 0 && <>{" · "}{t(lang, "planMinutesUsed")} {burn.planUsed}</>}
        {burn.spent > 0 && <>{" · "}{t(lang, "spentSoFar")} ₹{burn.spent}</>}
        {" · "}{Math.ceil(burn.remaining / 60)} {t(lang, "minutesLeft")}
      </p>
      {burn.low && (
        <p role="alert" className="mt-3 flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#e8c877] to-[#c9a227] px-3.5 py-1.5 text-xs font-bold text-[#1a1206]">
          <AlertTriangle size={13} /> {t(lang, "coverageLow")} ({mmss(burn.remaining)})
        </p>
      )}
      <p className="mt-3 max-w-sm text-center text-xs leading-relaxed text-indigo-300">
        <Lock size={11} className="mr-1 inline" />ഈ കോൾ റെക്കോർഡ് ചെയ്യുന്നില്ല.
        {!voiceSupported() && <> {lang === "ml" ? "ഈ ഉപകരണത്തിൽ ശബ്ദം ലഭ്യമല്ല — മറുപടികൾ എഴുത്തായി കാണാം." : "Voice is unavailable on this device — replies appear as text."}</>}
      </p>
      <form className="relative mt-4 flex w-full max-w-md items-center gap-2"
        onSubmit={(e) => { e.preventDefault(); ask(typed); }}>
        <input aria-label={t(lang, "typeMessage")} placeholder={t(lang, "typeMessage")}
          value={typed} onChange={(e) => setTyped(e.target.value)}
          className="w-full rounded-full border border-white/25 bg-black/30 px-4 py-2.5 text-base text-white outline-none placeholder:text-[#a79cc9]" />
        <button type="submit" disabled={!typed.trim() || askMut.isPending} aria-label={t(lang, "send")}
          className="btn-gold flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40">
          <Send size={18} />
        </button>
      </form>
      <div className="mt-auto flex items-center gap-5 pt-6 pb-10">
        <button type="button" onClick={() => { setMuted(!muted); if (!muted) { recRef.current?.stop(); setListening(false); } }}
          aria-label={t(lang, "mute")} aria-pressed={muted}
          className={`flex h-14 w-14 items-center justify-center rounded-full ${muted ? "bg-gradient-to-b from-[#e8c877] to-[#c9a227] text-[#1a1206]" : "bg-white/15"}`}>
          {muted ? <MicOff size={24} /> : <Mic size={24} />}
        </button>
        {recognitionSupported() && (
          <button type="button" onClick={toggleMic} aria-label={t(lang, "voiceInput")} aria-pressed={listening}
            className={`flex h-14 w-14 items-center justify-center rounded-full ${listening ? "animate-pulse bg-red-600 text-white" : "bg-[#c9a227] text-[#1a1206]"}`}>
            <Mic size={24} />
          </button>
        )}
        <button type="button" onClick={endCall} aria-label={t(lang, "endCall")}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 shadow-xl">
          <PhoneOff size={28} />
        </button>
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={toggleSpeaker}
          aria-label={t(lang, "speaker")} aria-pressed={speaker}
          className={`flex h-14 w-14 items-center justify-center rounded-full ${speaker ? "bg-gradient-to-b from-[#e8c877] to-[#c9a227] text-[#1a1206]" : "bg-white/15"}`}>
          {speaker ? <Volume2 size={24} /> : <VolumeX size={24} />}
        </button>
      </div>
    </div>
  );
}

function RatingModal({ session, lang, onDone }: {
  session: SessionState; lang: LangCode; onDone: (msg: string) => void;
}) {
  const [stars, setStars] = useState(5);
  const elapsed = Math.floor((Date.now() - session.startedAt) / 1000);
  const endMut = useMutation({
    mutationFn: () => api.endSession({ sessionId: session.id, elapsedSeconds: elapsed, rating: stars }),
    onSuccess: (res) => onDone(
      `${session.astro.name} · ${res.minutes} ${t(lang, "minutes")}` +
      (res.planMinutesUsed > 0 ? ` · ${t(lang, "planMinutesUsed")} ${res.planMinutesUsed}` : "") +
      (res.cost > 0 ? ` · ${t(lang, "totalCharged")} ₹${res.cost}` : ` · ${t(lang, "includedInPlan")}`),
    ),
    onError: () => onDone(t(lang, "errorRetry")),
  });
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 px-4" role="dialog" aria-modal="true" aria-label={t(lang, "rateExperience")}>
      <div className="reveal w-full max-w-sm rounded-3xl bg-[var(--surface)] p-6 text-center shadow-[var(--shadow-lux)]">
        <Avatar astro={session.astro} size={64} />
        <h2 className="mt-3 font-display text-lg font-extrabold">{session.astro.name}</h2>
        <p className="text-sm text-[var(--dim)]">{t(lang, "rateExperience")}</p>
        <p className="mt-2 text-sm leading-relaxed">{t(lang, "rateClosing").replace("{name}", session.astro.name)}</p>
        <div className="mt-4 flex justify-center gap-1.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" onClick={() => setStars(i)} aria-label={`${i} stars`} aria-pressed={stars === i}
              className="flex h-11 w-11 items-center justify-center">
              <Star size={32} className={i <= stars ? "fill-amber-400 text-amber-400" : "text-[var(--border)]"} />
            </button>
          ))}
        </div>
        <button type="button" disabled={endMut.isPending} onClick={() => endMut.mutate()}
          className="btn-gold mt-5 w-full rounded-2xl py-3 font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)] disabled:opacity-50">
          {endMut.isPending ? t(lang, "loading") : t(lang, "submit")}
        </button>
      </div>
    </div>
  );
}

function HoroscopeView({ lang }: { lang: LangCode }) {
  const [signIdx, setSignIdx] = useState(0);
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "yearly">("daily");
  const sign = SIGNS[signIdx] ?? SIGNS[0]!;
  const q = useQuery({
    queryKey: ["horoscope", signIdx, period, lang],
    queryFn: () => api.getHoroscope({ signIndex: signIdx, period, language: lang }),
    staleTime: 1000 * 60 * 30,
  });
  const sections: Array<[I18nKey, string | undefined, string]> = [
    ["love", q.data?.love, "💗"], ["career", q.data?.career, "💼"],
    ["health", q.data?.health, "🌿"], ["finance", q.data?.finance, "💰"],
  ];
  return (
    <>
      <h1 className="mt-5 font-display text-[22px] font-extrabold">{t(lang, "dailyHoroscope")}</h1>
      <p className="text-sm text-[var(--dim)]">
        {t(lang, "pickSign")} · {t(lang, "transitsToday")} · Lahiri sidereal
        {q.data?.basis === "natal" ? ` · ${q.data.moonSign} ☽${q.data.lagnaSign ? ` · ${t(lang, "lagna")} ${q.data.lagnaSign}` : ""}` : ""}
      </p>
      <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6">
        {SIGNS.map((s, i) => (
          <button key={s.id} type="button" onClick={() => setSignIdx(i)} aria-pressed={signIdx === i}
            aria-label={lang === "ml" ? `${s.ml} ${s.vedic}` : `${s.vedic} ${s.en}`}
            className={`flex flex-col items-center rounded-2xl border-2 px-1 py-2.5 ${signIdx === i ? "border-[var(--gold)] bg-[var(--gold-tint)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
            <span className={`text-2xl ${signIdx === i ? "moon-glow inline-block" : ""}`} aria-hidden>{s.symbol}</span>
            <span className="text-xs font-bold">{lang === "ml" ? s.ml : s.vedic}</span>
            <span className="text-[10px] text-[var(--dim)]">{lang === "ml" ? s.vedic : s.en}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-4 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1" role="tablist" aria-label={t(lang, "horoscope")}>
        {(["daily", "weekly", "monthly", "yearly"] as const).map((p) => (
          <button key={p} type="button" role="tab" aria-selected={period === p} onClick={() => setPeriod(p)}
            className={`rounded-full py-2 text-sm font-bold ${period === p ? "bg-[var(--accent)] text-white" : "text-[var(--dim)]"}`}>
            {t(lang, p)}
          </button>
        ))}
      </div>
      {q.isPending && <p className="py-14 text-center text-[var(--dim)]"><span className="spin-slow mr-2 inline-block text-xl text-[var(--gold-deep)]" aria-hidden>☸</span>{t(lang, "generating")}</p>}
      {q.isError && (
        <div className="py-14 text-center">
          <p className="text-[var(--dim)]">{t(lang, "errorRetry")}</p>
          <button type="button" onClick={() => q.refetch()} className="mt-3 h-11 rounded-xl bg-[var(--accent)] px-5 font-bold text-white">{t(lang, "submit")}</button>
        </div>
      )}
      {q.data && (
        <article key={`${signIdx}-${period}-${lang}`} className="card reveal mt-4 p-5">
          <header className="flex items-center gap-3">
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#1a1240] to-[#2b1e0e] text-3xl text-[#e8c877] ring-1 ring-[#c9a227]/50" aria-hidden>
              <span className="orbit absolute -inset-1.5 rounded-full border border-dashed border-[#c9a227]/50"><span className="absolute top-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e8c877]" /></span>
              <span className="moon-glow">{sign.symbol}</span>
            </span>
            <div>
              <h2 className="font-display text-xl font-extrabold">{q.data.moonSign} · {sign.en}</h2>
              <p className="text-xs text-[var(--dim)]">
                {t(lang, period)} · ☽ {t(lang, "nakshatra")}: {q.data.moonToday.nakshatra} {t(lang, "pada")} {q.data.moonToday.pada} ({q.data.moonToday.sign})
                {" "}· ayanamsa {formatDeg(q.data.ayanamsa)}
              </p>
            </div>
          </header>
          {(q.data.sadeSati || q.data.dasha) && (
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {q.data.sadeSati && (
                <span className="rounded-full bg-indigo-100 px-3 py-1.5 font-semibold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                  ♄ {q.data.sadeSati}
                </span>
              )}
              {q.data.dasha && (
                <span className="rounded-full bg-amber-100 px-3 py-1.5 font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                  ☸ {t(lang, "currentDasha")}: {q.data.dasha}
                </span>
              )}
            </div>
          )}
          <p className="mt-4 leading-relaxed">{q.data.summary}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {sections.map(([key, text, emoji], i) => (
              <div key={key} style={{ animationDelay: `${150 + i * 110}ms` }} className="rise rounded-2xl bg-[var(--surface2)] p-3.5">
                <h3 className="font-display font-bold">{emoji} {t(lang, key)}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{text}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm dark:border-amber-900 dark:bg-amber-950">
            <b>🪔 {t(lang, "remedy")}:</b> {q.data.remedy}
          </p>
          <h3 className="mt-5 font-display font-extrabold">{t(lang, "transitsToday")}</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-[13px] sm:text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--dim)]">
                  <th className="py-1.5 pr-2 font-semibold">Graha</th>
                  <th className="py-1.5 pr-2 font-semibold">{t(lang, "rashi")}</th>
                  <th className="py-1.5 pr-2 font-semibold">{t(lang, "degree")}</th>
                  <th className="py-1.5 pr-2 font-semibold">{t(lang, "nakshatra")}</th>
                  <th className="py-1.5 font-semibold">{t(lang, "houseFromMoon")}</th>
                </tr>
              </thead>
              <tbody>
                {q.data.transits.map((g) => (
                  <tr key={g.graha} className="border-t border-[var(--border)]">
                    <td className="py-1.5 pr-2 font-semibold">{g.sanskrit} <span className="font-normal text-[var(--dim)]">({g.graha})</span>{g.retrograde && g.graha !== "Rahu" && g.graha !== "Ketu" ? " ℞" : ""}</td>
                    <td className="py-1.5 pr-2">{g.sign}</td>
                    <td className="py-1.5 pr-2 tabular-nums">{formatDeg(g.degreeInSign)}</td>
                    <td className="py-1.5 pr-2">{g.nakshatra}</td>
                    <td className="py-1.5 tabular-nums">{g.houseFromMoon}{g.houseFromLagna !== null ? <span className="text-[var(--dim)]"> · {t(lang, "lagna")} {g.houseFromLagna}</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">
            {new Date(q.data.asOf).toLocaleString(lang === "en" ? "en-IN" : `${lang}-IN`)} · {t(lang, "calculationMethod")}: Lahiri sidereal, whole-sign houses
            {q.data.basis === "sign" ? " · Save birth details in Profile for dasha-personalised readings" : ""}
          </p>
        </article>
      )}
    </>
  );
}

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-base outline-none focus:border-[var(--accent)]";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
    </label>
  );
}

const GRAHA_ML_SHORT: Record<string, string> = {
  Surya: "സൂര്യൻ", Chandra: "ചന്ദ്രൻ", Mangal: "ചൊവ്വ", Budh: "ബുധൻ", Guru: "വ്യാഴം",
  Shukra: "ശുക്രൻ", Shani: "ശനി", Rahu: "രാഹു", Ketu: "കേതു",
};
const planetMl = (p: string) => {
  const m = /^([^ ]+) (\w+)(.*)$/.exec(p);
  return m ? `${m[1]} ${GRAHA_ML_SHORT[m[2] ?? ""] ?? m[2]}${m[3] ?? ""}` : p;
};

/* South Indian (Kerala) chart — fixed rashi cells, Lagna marked.
   Cell order (row-major): Meena Mesha Vrishabha Mithuna / Kumbha ·
   Karka / Makara · Simha / Dhanu Vrishchika Tula Kanya. */
function SouthKundliChart({ houses, lang }: {
  houses: Array<{ house: number; sign: string; planets: string[] }>; lang: LangCode;
}) {
  const signOrder = [11, 0, 1, 2, 10, null, null, 3, 9, null, null, 4, 8, 7, 6, 5];
  const signNames = ["Mesha","Vrishabha","Mithuna","Karka","Simha","Kanya","Tula","Vrishchika","Dhanu","Makara","Kumbha","Meena"];
  const bySign = new Map(houses.map((h) => [h.sign, h]));
  return (
    <div className="mx-auto grid w-full max-w-sm grid-cols-4 overflow-hidden rounded-lg border-2 border-[var(--gold)] bg-[var(--surface2)]"
      role="img" aria-label={t(lang, "southChart")}>
      {signOrder.map((signIdx, i) => {
        if (signIdx === null) {
          return i === 5 ? (
            <div key={i} className="col-span-2 row-span-2 flex flex-col items-center justify-center border border-[var(--gold)]/50 p-2 text-center">
              <span className="text-2xl text-[var(--gold-deep)]" aria-hidden>☸</span>
              <span className="font-display text-sm font-extrabold">{lang === "ml" ? "ജാതകചക്രം" : "Jathaka Chakram"}</span>
              <span className="text-[11px] text-[var(--dim)]">{t(lang, "keralaJyotisham")}</span>
            </div>
          ) : null;
        }
        const sign = signNames[signIdx] ?? "Mesha";
        const h = bySign.get(sign);
        const isLagna = h?.house === 1;
        return (
          <div key={i} className={`min-h-20 border border-[var(--gold)]/50 p-1.5 ${isLagna ? "bg-[var(--gold-tint)]" : ""}`}>
            <p className="text-[10px] font-bold text-[var(--dim)]">
              {lang === "ml" ? RASHI_ML[signIdx] : sign}
              {isLagna ? <span className="ml-1 rounded bg-[var(--gold)] px-1 text-[9px] font-extrabold text-[#1a1206]">{lang === "ml" ? "ലഗ്നം" : "Lagna"}</span> : null}
              {h ? <span className="float-right">{h.house}</span> : null}
            </p>
            {(h?.planets ?? []).map((pl) => (
              <p key={pl} className="text-[11px] leading-tight font-semibold">{lang === "ml" ? planetMl(pl) : pl}</p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function KundliChart({ houses, lang = "ml", style = "south" }: {
  houses: Array<{ house: number; sign: string; planets: string[] }>;
  lang?: LangCode; style?: "south" | "north";
}) {
  if (style === "south") return <SouthKundliChart houses={houses} lang={lang} />;
  // North-Indian diamond chart house centres in a 300x300 box.
  const pos: Array<[number, number]> = [
    [150, 78], [78, 38], [38, 78], [78, 150], [38, 222], [78, 262],
    [150, 222], [222, 262], [262, 222], [222, 150], [262, 78], [222, 38],
  ];
  return (
    <svg viewBox="0 0 300 300" className="kundli-draw mx-auto w-full max-w-sm" role="img" aria-label={t(lang, "northChart")}>
      <rect className="kd-line" x="4" y="4" width="292" height="292" fill="var(--surface2)" stroke="var(--gold)" strokeWidth="2.5" rx="6" />
      <path className="kd-line kd-line-2" d="M4 4 L296 296 M296 4 L4 296 M150 4 L296 150 L150 296 L4 150 Z" fill="none" stroke="var(--gold)" strokeWidth="1.6" />
      {houses.map((h, i) => {
        const [x, y] = pos[i] ?? [150, 150];
        return (
          <g key={h.house}>
            <text className="kd-planet" style={{ animationDelay: `${0.5 + i * 0.12}s` }} x={x} y={y - 12} textAnchor="middle" fontSize="10" fill="var(--dim)" fontWeight="700">
              {h.house} · {h.sign.slice(0, 4)}
            </text>
            {h.planets.map((pl, j) => (
              <text key={pl} className="kd-planet" style={{ animationDelay: `${0.9 + i * 0.12 + j * 0.08}s` }} x={x} y={y + 2 + j * 13} textAnchor="middle" fontSize="11.5" fill="var(--text)" fontWeight="600">
                {pl}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

function MethodView({ lang }: { lang: LangCode }) {
  const q = useQuery({
    queryKey: ["astro-method"],
    queryFn: () => api.getAstroMethod({}),
    staleTime: 1000 * 60 * 60,
  });
  const rows: Array<[string, string]> = [
    ["Ephemeris", "Astronomy Engine (open-source, MIT; VSOP87/ELP-based planetary theory). Geocentric apparent ecliptic longitudes of date, aberration included. Validated against Swiss Ephemeris 2.10.03: maximum difference 0.35 arcminutes for Sun–Saturn across 408 sample dates, 1950–2050; sunrise/sunset within ~2 seconds."],
    ["Why not Swiss Ephemeris in the app?", "Its WebAssembly data files do not survive this app's single-file server bundle, and Swiss Ephemeris is AGPL/commercial-licensed. It was used as the validation reference instead."],
    ["Ayanamsa", `Lahiri (Chitrapaksha), true ayanamsa including nutation in longitude. Mean ayanamsa on 1 Jan 2026: ${q.data ? formatDeg(q.data.ayanamsaMean2026) : "24°13′13″"}. Today (${q.data?.today ?? ""}): mean ${q.data ? formatDeg(q.data.ayanamsaMeanToday) : "—"}, true ${q.data ? formatDeg(q.data.ayanamsaTrueToday) : "—"}. Sidereal longitude = tropical longitude − ayanamsa.`],
    ["Birth time conversion", "Local birth time is converted to UT with the IANA timezone database, including historical offsets (for example India was UTC+6:30 during 1942–45 war time, and local mean time before 1906). Julian Day is shown with every chart."],
    ["Lagna & houses", "Ascendant from local sidereal time, birth latitude/longitude and true obliquity of date. Houses are whole-sign counted from Lagna. Navamsa (D9) uses 3°20′ divisions."],
    ["Rahu & Ketu", "Rahu is the mean lunar node; Ketu is exactly opposite (Rahu + 180°)."],
    ["Vimshottari dasha", "120-year cycle (Ketu 7, Venus 20, Sun 6, Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17). Balance at birth from the Moon's fraction through its nakshatra; 365.25-day year. Mahadasha and Antardasha dates are shown."],
    ["Panchang", "Sunrise/sunset: upper limb of the Sun with standard refraction, for your place. Tithi = 12° steps of Moon–Sun elongation; nakshatra = 13°20′ of Moon's sidereal longitude; yoga = 13°20′ of Sun+Moon sidereal sum; karana = 6° half-tithi; vara runs sunrise to sunrise. End times are found by bisection to about a second. Rahu Kaal, Yamaganda and Gulika are the traditional eighths of daylight; Abhijit is the 8th of 15 daytime muhurtas."],
    ["Kerala Jyotisham", "Malayalam rashi/nakshatra names, South Indian (Kerala) fixed-rashi chart by default, Kollavarsham solar calendar (month from the sidereal Sun's rashi; Chingam 1 opens the year, Medam 1 is Vishu), njattuvela (the nakshatra the Sun transits), Malayalam panchangam, thalakkuri chart summary, and Dasa Porutham marriage matching with papa samyam and chovva dosham. Devaprashnam/prashnam are explained honestly as belief traditions; AstroMitra does not perform them."],
    ["Porutham rules", "Counts run from the girl's birth star to the boy's (her star = 1). Dinam: count mod 9 in 2/4/6/8/0. Mahendram at 4/7/10/13/16/19/22/25. Sthree Deergham beyond 13 (8–13 middling). Ganam, Yoni (enemy pairs fail), Rashi (6/8 and 2/12 avoided), Rashi Adhipathi (lord friendship), Vasyam, Rajju (same group = dosham, decisive) and Vedha pairs (incl. Mrigashira–Chitra–Dhanishta). Papa samyam: papagrahas in houses 1/2/4/7/8/12 from Lagna (Mars 1, Sun/Saturn/Rahu/Ketu 0.5); balanced when the boy's total is equal or greater. Chovva dosham: Mars in 1/2/4/7/8/12 from Lagna with classical cancellations. Traditions differ in details; every basis is shown."],
    ["Kundli matching", "Ashtakoota 36-guna from both Moons (Muhurta Chintamani ch. 6 tables): Varna 1, Vashya 2, Tara 3, Yoni 4, Graha Maitri 5, Gana 6, Bhakoot 7, Nadi 8 — with the basis of every koota, dosha flags and classical cancellations (parihara). Mangal dosha is checked from Lagna and from Moon."],
    ["Horoscope & chat", "Readings are derived from the actual current transits (gochara houses from your Moon sign), Sade Sati phase and your current dasha. The underlying placements are shown beside the interpretation, and astrologer replies must cite your computed chart — or ask for birth details instead of inventing."],
    ["Accuracy limits", "Planetary longitudes are typically within a fraction of an arcminute of Swiss Ephemeris; Lagna depends most on birth-time accuracy (4 minutes ≈ 1°). City coordinates are city-centre; use manual coordinates for a village birthplace. Different almanacs can differ by about a minute on tithi end times."],
    ["Honest note", "Positions, dasha dates and panchang times are astronomically precise and reproducible — verify them against any standard kundli software. Interpretations follow traditional Jyotish rules; astrology itself is a belief tradition, not a science, and no reading guarantees outcomes. Tarot and numerology are symbolic systems, not ephemeris calculations."],
  ];
  return (
    <section className="card mt-4 p-5">
      <h2 className="font-display text-lg font-extrabold">☸ {t(lang, "calculationMethod")}</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {lang === "ml"
          ? "ഊഹമല്ല, കണക്കാണ്: രാശിയും നക്ഷത്രവും ദശാതീയതിയും പഞ്ചാംഗസമയവും ജനനതീയതി, കൃത്യമായ സമയം, സ്ഥലത്തിന്റെ അക്ഷാംശ-രേഖാംശങ്ങൾ എന്നിവ വെച്ച് ലാഹിരി സിദ്ധാന്തപ്രകാരം കണക്കാക്കുന്നു. വിശദാംശങ്ങൾ താഴെ (ഇംഗ്ലീഷിൽ)."
          : "No random guesses: every rashi, nakshatra, dasha date and panchang time in AstroMitra is calculated from the birth date, exact time and place coordinates."}
      </p>
      <dl className="mt-4 space-y-4">
        {rows.map(([term, def]) => (
          <div key={term} className="border-t border-[var(--border)] pt-3">
            <dt className="font-display font-bold">{term}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{def}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ServicesView({ lang, service, setService, state, showToast }: {
  lang: LangCode; service: Service; setService: (s: Service) => void; state: State; showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const tabs: Array<[Service, string, typeof ScrollText]> = [
    ["kundli", t(lang, "kundli"), ScrollText],
    ["matching", t(lang, "kundliMatching"), Heart],
    ["panchang", t(lang, "panchang"), CalendarDays],
    ["tarot", t(lang, "tarot"), Layers],
    ["numerology", t(lang, "numerology"), Calculator],
    ["method", t(lang, "calculationMethod"), Sparkles],
  ];
  // Kundli
  const [kName, setKName] = useState(state.profile.name);
  const [kDob, setKDob] = useState(state.profile.dob);
  const [kTob, setKTob] = useState(state.profile.tob || "06:30:00");
  const [kPlace, setKPlace] = useState<PlaceValue>(() => placeFromProfile(state));
  const [chartTab, setChartTab] = useState<"D1" | "D9">("D1");
  const [chartStyle, setChartStyle] = useState<"south" | "north">("south");
  const kundliMut = useMutation({
    mutationFn: () => api.generateKundli({
      name: kName.trim(), dob: kDob, tob: kTob, pob: kPlace.label,
      lat: kPlace.lat, lon: kPlace.lon, timezone: kPlace.tz, language: lang,
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const [kundliToDelete, setKundliToDelete] = useState<State["kundlis"][number] | null>(null);
  const deleteKundliMut = useMutation({
    mutationFn: (id: number) => api.deleteKundli({ id }),
    onSuccess: () => {
      setKundliToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["state"] });
      showToast(t(lang, "kundliDeleted"));
    },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  // Matching
  const [boyName, setBoyName] = useState(""); const [boyDob, setBoyDob] = useState("");
  const [boyTob, setBoyTob] = useState("07:10:00"); const [boyPlace, setBoyPlace] = useState<PlaceValue>(DEFAULT_PLACE);
  const [girlName, setGirlName] = useState(""); const [girlDob, setGirlDob] = useState("");
  const [girlTob, setGirlTob] = useState("20:10:00"); const [girlPlace, setGirlPlace] = useState<PlaceValue>(DEFAULT_PLACE);
  const matchMut = useMutation({
    mutationFn: () => api.matchKundli({
      boyName: boyName.trim(), boyDob, boyTob, boyPob: boyPlace.label,
      boyLat: boyPlace.lat, boyLon: boyPlace.lon, boyTimezone: boyPlace.tz,
      girlName: girlName.trim(), girlDob, girlTob, girlPob: girlPlace.label,
      girlLat: girlPlace.lat, girlLon: girlPlace.lon, girlTimezone: girlPlace.tz,
      language: lang,
    }),
    onError: () => showToast(t(lang, "errorRetry")),
  });
  // Panchang
  const [pDate, setPDate] = useState(todayLocal());
  const [pPlace, setPPlace] = useState<PlaceValue>(() => placeFromProfile(state));
  // Tarot
  const [question, setQuestion] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const deck = useMemo(() => [...TAROT_DECK].sort(() => 0.5 - Math.random()).slice(0, 12), []);
  const tarotMut = useMutation({
    mutationFn: () => api.tarotReading({
      question: question.trim(),
      cards: picked.map((i) => deck[i] ?? "The Star") as [string, string, string],
      language: lang,
    }),
    onError: () => showToast(t(lang, "errorRetry")),
  });
  // Numerology
  const [nName, setNName] = useState(state.profile.name);
  const [nDob, setNDob] = useState(state.profile.dob);
  const [numResult, setNumResult] = useState<{ lifePath: number; destiny: number; lucky: number[] } | null>(null);
  const reduce = (n: number): number => (n > 9 && n !== 11 && n !== 22 ? reduce(String(n).split("").reduce((a, c) => a + Number(c), 0)) : n);
  const calcNumerology = () => {
    const dobSum = nDob.replace(/\D/g, "").split("").reduce((a, c) => a + Number(c), 0);
    const nameSum = nName.toUpperCase().replace(/[^A-Z]/g, "").split("")
      .reduce((a, c) => a + ((c.charCodeAt(0) - 65) % 9) + 1, 0);
    const lifePath = reduce(dobSum);
    const destiny = reduce(nameSum);
    setNumResult({ lifePath, destiny, lucky: [lifePath, destiny, reduce(lifePath + destiny)] });
  };

  const k = kundliMut.data;
  return (
    <>
      <h1 className="mt-5 font-display text-[22px] font-extrabold">{t(lang, "services")}</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        {tabs.map(([key, label, Icon]) => (
          <button key={key} type="button" onClick={() => setService(key)} aria-pressed={service === key} aria-label={label}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold ${service === key ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--surface)]"}`}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {service === "kundli" && (
        <section className="card mt-4 p-5">
          <h2 className="font-display text-lg font-extrabold">☸ {t(lang, "freeKundli")}</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">{t(lang, "exactBirthNote")}</p>
          <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); kundliMut.mutate(); }}>
            <Field label={t(lang, "yourName")}>
              <input {...FIELDS.generateKundli.name} aria-label={t(lang, "yourName")} required value={kName} onChange={(e) => setKName(e.target.value)} className={inputCls} />
            </Field>
            <Field label={t(lang, "dob")}>
              <input aria-label={t(lang, "dob")} type="date" required max={todayLocal()} value={kDob} onChange={(e) => setKDob(e.target.value)} className={inputCls} />
            </Field>
            <Field label={`${t(lang, "tob")} (HH:MM:SS)`}>
              <input aria-label={t(lang, "tob")} type="time" step={1} required value={kTob} onChange={(e) => setKTob(e.target.value)} className={inputCls} />
            </Field>
            <PlaceField lang={lang} label={t(lang, "pob")} value={kPlace} onChange={setKPlace} />
            <button type="submit" disabled={kundliMut.isPending}
              className="btn-gold rounded-2xl py-3 font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)] disabled:opacity-50 sm:col-span-2">
              {kundliMut.isPending ? t(lang, "generating") : t(lang, "generateKundli")}
            </button>
          </form>
          {k && (
            <div className="reveal mt-6">
              <div className="grid grid-cols-3 gap-2 text-center">
                {([
                  [`${t(lang, "lagna")} · ${formatDeg(k.lagnaDegree)}`, lang === "ml" ? k.lagnaMl : k.lagna],
                  [`${t(lang, "rashi")} (☽)`, lang === "ml" ? k.rashiMl : k.rashi],
                  [`${t(lang, "nakshatra")} ${t(lang, "pada")} ${k.pada}`, lang === "ml" ? k.nakshatraMl : k.nakshatra],
                ] as const).map(([label, value]) => (
                  <div key={label} className="rounded-2xl bg-[var(--surface2)] p-3">
                    <p className="font-display font-extrabold">{value}</p>
                    <p className="text-xs text-[var(--dim)]">{label}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-[var(--dim)]">
                {kPlace.label} {kPlace.lat.toFixed(4)}°, {kPlace.lon.toFixed(4)}° · {kDob} {kTob} {kPlace.tz} ({k.utcOffset})
                {" "}= {k.utcIso.replace("T", " ").slice(0, 19)} UT · JD {k.julianDay.toFixed(4)} · Lahiri ayanamsa {formatDeg(k.ayanamsa)}
                {" "}· {t(lang, "navamsa")} {t(lang, "lagna")}: {k.lagnaNavamsa}
              </p>
              <div className="mt-4 flex justify-center gap-2" role="tablist" aria-label={`${t(lang, "lagnaChart")} / ${t(lang, "navamsa")}`}>
                {(["D1", "D9"] as const).map((tab) => (
                  <button key={tab} type="button" role="tab" aria-selected={chartTab === tab} onClick={() => setChartTab(tab)}
                    className={`rounded-full px-4 py-2 text-sm font-bold ${chartTab === tab ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--surface)]"}`}>
                    {tab === "D1" ? t(lang, "lagnaChart") : t(lang, "navamsa")}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex justify-center gap-2" role="tablist" aria-label={t(lang, "southChart")}>
                {(["south", "north"] as const).map((st) => (
                  <button key={st} type="button" role="tab" aria-selected={chartStyle === st} onClick={() => setChartStyle(st)}
                    className={`rounded-full px-4 py-2 text-sm font-bold ${chartStyle === st ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] bg-[var(--surface)]"}`}>
                    {st === "south" ? t(lang, "southChart") : t(lang, "northChart")}
                  </button>
                ))}
              </div>
              <div className="mt-3"><KundliChart key={`${chartTab}-${chartStyle}`} lang={lang} style={chartStyle} houses={chartTab === "D1" ? k.houses : k.housesD9} /></div>

              <div className="mt-5 rounded-3xl border border-[var(--gold)]/45 bg-[var(--gold-tint)] p-4">
                <h3 className="font-display font-extrabold">🌴 {t(lang, "thalakkuri")}</h3>
                <p className="mt-1 text-xs font-semibold text-[var(--dim)]">{k.kollavarshamBirth}</p>
                <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
                  {(lang === "ml" ? k.thalakkuri.linesMl : k.thalakkuri.linesEn).map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                  <li>• {lang === "ml" ? k.thalakkuri.dashaBalanceMl : k.thalakkuri.dashaBalanceEn}</li>
                  <li>• {lang === "ml" ? k.thalakkuri.currentDashaMl : k.thalakkuri.currentDashaEn}</li>
                </ul>
              </div>

              <h3 className="mt-6 font-display font-extrabold">{t(lang, "planetaryPositions")}</h3>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-[13px] sm:text-sm">
                  <thead>
                    <tr className="text-left text-xs text-[var(--dim)]">
                      <th className="py-1.5 pr-2 font-semibold">Graha</th>
                      <th className="py-1.5 pr-2 font-semibold">{t(lang, "rashi")}</th>
                      <th className="py-1.5 pr-2 font-semibold">{t(lang, "degree")}</th>
                      <th className="py-1.5 pr-2 font-semibold">{t(lang, "nakshatra")}</th>
                      <th className="py-1.5 pr-2 font-semibold">{t(lang, "house")}</th>
                      <th className="py-1.5 pr-2 font-semibold">{t(lang, "dignity")}</th>
                      <th className="hidden py-1.5 font-semibold sm:table-cell">D9</th>
                    </tr>
                  </thead>
                  <tbody>
                    {k.grahas.map((g) => (
                      <tr key={g.graha} className="border-t border-[var(--border)]">
                        <td className="py-1.5 pr-2 font-semibold">
                          {g.sanskrit} {g.symbol} <span className="font-normal text-[var(--dim)]">({g.graha})</span>
                          {g.retrograde && g.graha !== "Rahu" && g.graha !== "Ketu" ? ` ℞ ${t(lang, "retrograde")}` : ""}
                          {g.combust ? " · combust" : ""}
                        </td>
                        <td className="py-1.5 pr-2">{g.sign}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{formatDeg(g.degreeInSign)}</td>
                        <td className="py-1.5 pr-2">{g.nakshatra} {g.pada}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{g.house}</td>
                        <td className="py-1.5 pr-2">{g.dignity}</td>
                        <td className="hidden py-1.5 sm:table-cell">{g.navamsaSign}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 className="mt-6 font-display font-extrabold">
                {t(lang, "dasha")} · {k.dasha.birthNakshatra} ({k.dasha.birthLord}, balance {k.dasha.balanceYearsAtBirth.toFixed(2)} yrs at birth)
              </h3>
              {k.dasha.currentMaha && (
                <p className="mt-1 text-sm font-semibold">
                  {t(lang, "currentDasha")}: {k.dasha.currentMaha.lord} Mahadasha
                  {k.dasha.currentAntar ? ` · ${k.dasha.currentAntar.lord} Antardasha (${k.dasha.currentAntar.start} → ${k.dasha.currentAntar.end})` : ""}
                </p>
              )}
              <ul className="mt-3 space-y-1.5">
                {k.dasha.mahadashas.map((m) => {
                  const current = k.dasha.currentMaha?.lord === m.lord && k.dasha.currentMaha?.start === m.start;
                  return (
                    <li key={`${m.lord}-${m.start}`}
                      className={`flex flex-wrap items-center gap-x-3 rounded-xl px-3 py-2 text-sm ${current ? "bg-[var(--gold-tint)] font-bold ring-1 ring-[var(--gold)]/60" : "bg-[var(--surface2)]"}`}>
                      <span className="w-24 shrink-0 font-display">{m.lord}</span>
                      <span className="tabular-nums text-[var(--dim)]">{m.start} → {m.end}</span>
                      <span className="ml-auto tabular-nums text-[var(--dim)]">{m.years} yrs{current ? " · ●" : ""}</span>
                    </li>
                  );
                })}
              </ul>
              {k.dasha.antardashasOfCurrent.length > 0 && (
                <>
                  <h4 className="mt-4 font-display font-bold">Antardashas · {k.dasha.currentMaha?.lord} Mahadasha</h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {k.dasha.antardashasOfCurrent.map((a) => {
                      const current = k.dasha.currentAntar?.lord === a.lord && k.dasha.currentAntar?.start === a.start;
                      return (
                        <span key={`${a.lord}-${a.start}`}
                          className={`rounded-full px-3 py-1.5 text-xs ${current ? "badge-gold font-extrabold" : "bg-[var(--surface2)]"}`}>
                          {a.lord} · {a.start} → {a.end}
                        </span>
                      );
                    })}
                  </div>
                </>
              )}
              <p className="mt-4 text-sm">
                ♂ Mangal: house {k.mangal.marsHouseFromLagna} from Lagna, house {k.mangal.marsHouseFromMoon} from Moon —{" "}
                {k.mangal.fromLagna ? "Mangal dosha present" : "no Mangal dosha from Lagna"}
                {k.mangal.cancelled ? `; ${k.mangal.cancelled}` : ""}
              </p>
              {k.reading && <p className="mt-3 leading-relaxed whitespace-pre-line">{k.reading}</p>}
              <button type="button" onClick={() => setService("method")} aria-label={t(lang, "calculationMethod")}
                className="mt-3 text-sm font-semibold text-[var(--gold-deep)]">
                {t(lang, "calculationMethod")} →
              </button>
            </div>
          )}
          {state.kundlis.length > 0 && (
            <>
              <h3 className="mt-6 font-display font-bold">{t(lang, "savedKundlis")}</h3>
              <ul className="mt-2 space-y-2">
                {state.kundlis.map((saved) => (
                  <li key={saved.id} className="rounded-2xl border border-[var(--border)] p-3.5">
                    <div className="flex items-start gap-2">
                      <p className="min-w-0 flex-1 font-display font-bold">{saved.name} <span className="text-sm font-normal text-[var(--dim)]">· {saved.dob} {saved.tob} · {saved.pob}{saved.lat !== null && saved.lon !== null ? ` (${saved.lat.toFixed(2)}°, ${saved.lon.toFixed(2)}°)` : ""}</span></p>
                      <button type="button" onClick={() => setKundliToDelete(saved)}
                        aria-label={`${t(lang, "delete")} · ${saved.name} · ${saved.dob}`}
                        className="flex shrink-0 items-center gap-1 rounded-full border border-red-500/50 px-3 py-1.5 text-xs font-bold text-red-600">
                        <Trash2 size={14} /> {t(lang, "delete")}
                      </button>
                    </div>
                    <p className="text-sm text-[var(--dim)]">{t(lang, "lagna")}: {saved.lagna} · {t(lang, "rashi")}: {saved.rashi} · {t(lang, "nakshatra")}: {saved.nakshatra}</p>
                    {saved.reading && <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line">{saved.reading}</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {kundliToDelete && createPortal(
            <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 px-4" role="dialog" aria-modal="true" aria-label={t(lang, "deleteKundliTitle")}>
              <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950">
                  <AlertTriangle size={24} />
                </span>
                <h2 className="mt-3 font-display text-lg font-extrabold">{t(lang, "deleteKundliTitle")}</h2>
                <p className="mt-1 text-sm font-semibold">
                  {kundliToDelete.name} · {kundliToDelete.dob} {kundliToDelete.tob} · {kundliToDelete.pob}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{t(lang, "deleteKundliBody")}</p>
                <div className="mt-5 flex gap-2">
                  <button type="button" onClick={() => setKundliToDelete(null)} aria-label={t(lang, "cancel")}
                    className="h-12 flex-1 rounded-xl border border-[var(--border)] font-display font-bold">
                    {t(lang, "cancel")}
                  </button>
                  <button type="button" disabled={deleteKundliMut.isPending}
                    onClick={() => deleteKundliMut.mutate(kundliToDelete.id)}
                    aria-label={t(lang, "deleteKundliTitle")}
                    className="h-12 flex-1 rounded-xl bg-red-600 font-display font-bold text-white disabled:opacity-50">
                    {deleteKundliMut.isPending ? t(lang, "loading") : t(lang, "delete")}
                  </button>
                </div>
              </div>
            </div>
          , document.body)}
        </section>
      )}

      {service === "matching" && (
        <section className="card mt-4 p-5">
          <h2 className="font-display text-lg font-extrabold">💞 {t(lang, "kundliMatching")}</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {lang === "ml"
              ? "കേരള ദശപ്പൊരുത്തം (10 പൊരുത്തം) + പാപസാമ്യം + ചൊവ്വാദോഷം, ഒപ്പം അഷ്ടകൂടം 36 ഗുണവും — രണ്ട് ജാതകങ്ങളും കൃത്യമായി കണക്കാക്കി."
              : "Kerala Dasa Porutham (10 porutham) + papa samyam + chovva dosham, alongside Ashtakoota 36 guna — both charts calculated precisely."}
            {" "}{t(lang, "exactBirthNote")}
          </p>
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); matchMut.mutate(); }}>
            <fieldset className="grid content-start gap-3">
              <legend className="mb-1 font-display font-bold">{t(lang, "boyDetails")}</legend>
              <Field label={t(lang, "yourName")}>
                <input {...FIELDS.matchKundli.boyName} aria-label={`${t(lang, "boyDetails")} ${t(lang, "yourName")}`} required value={boyName} onChange={(e) => setBoyName(e.target.value)} className={inputCls} />
              </Field>
              <Field label={t(lang, "dob")}>
                <input aria-label={`${t(lang, "boyDetails")} ${t(lang, "dob")}`} type="date" required max={todayLocal()} value={boyDob} onChange={(e) => setBoyDob(e.target.value)} className={inputCls} />
              </Field>
              <Field label={t(lang, "tob")}>
                <input aria-label={`${t(lang, "boyDetails")} ${t(lang, "tob")}`} type="time" step={1} required value={boyTob} onChange={(e) => setBoyTob(e.target.value)} className={inputCls} />
              </Field>
              <PlaceField lang={lang} label={`${t(lang, "boyDetails")} ${t(lang, "pob")}`} value={boyPlace} onChange={setBoyPlace} />
            </fieldset>
            <fieldset className="grid content-start gap-3">
              <legend className="mb-1 font-display font-bold">{t(lang, "girlDetails")}</legend>
              <Field label={t(lang, "yourName")}>
                <input {...FIELDS.matchKundli.girlName} aria-label={`${t(lang, "girlDetails")} ${t(lang, "yourName")}`} required value={girlName} onChange={(e) => setGirlName(e.target.value)} className={inputCls} />
              </Field>
              <Field label={t(lang, "dob")}>
                <input aria-label={`${t(lang, "girlDetails")} ${t(lang, "dob")}`} type="date" required max={todayLocal()} value={girlDob} onChange={(e) => setGirlDob(e.target.value)} className={inputCls} />
              </Field>
              <Field label={t(lang, "tob")}>
                <input aria-label={`${t(lang, "girlDetails")} ${t(lang, "tob")}`} type="time" step={1} required value={girlTob} onChange={(e) => setGirlTob(e.target.value)} className={inputCls} />
              </Field>
              <PlaceField lang={lang} label={`${t(lang, "girlDetails")} ${t(lang, "pob")}`} value={girlPlace} onChange={setGirlPlace} />
            </fieldset>
            <button type="submit" disabled={matchMut.isPending}
              className="rounded-2xl btn-gold py-3 font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)] disabled:opacity-50 sm:col-span-2">
              {matchMut.isPending ? t(lang, "generating") : t(lang, "matchNow")}
            </button>
          </form>
          {matchMut.data && (
            <div className="mt-6">
              <div className="text-center">
                <p className="pop-in font-display text-5xl font-extrabold text-rose-600">{matchMut.data.total}<span className="text-xl text-[var(--dim)]">/36</span></p>
                <p className="text-sm text-[var(--dim)]">
                  {t(lang, "gunaScore")} · {boyName} ☽ {matchMut.data.boyRashi}, {matchMut.data.boyNakshatra} ({t(lang, "lagna")} {matchMut.data.boyLagna})
                  {" "}❤ {girlName} ☽ {matchMut.data.girlRashi}, {matchMut.data.girlNakshatra} ({t(lang, "lagna")} {matchMut.data.girlLagna})
                </p>
                <div className="mx-auto mt-3 h-3 max-w-sm overflow-hidden rounded-full bg-[var(--surface2)]">
                  <div className="bar-fill h-full rounded-full bg-gradient-to-r from-[#8a6a1c] via-[#c9a227] to-[#e8c877]" style={{ width: `${(matchMut.data.total / 36) * 100}%` }} />
                </div>
                <p className="mt-1 text-xs text-[var(--dim)]">18 = usual minimum · 25+ = good</p>
              </div>
              {/* Kerala Dasa Porutham */}
              <div className="mt-6 rounded-3xl border border-[var(--gold)]/45 bg-[var(--gold-tint)] p-4">
                <h3 className="text-center font-display text-lg font-extrabold">🌴 {t(lang, "porutham")}</h3>
                <p className="pop-in mt-1 text-center font-display text-4xl font-extrabold text-[var(--gold-deep)]">
                  {matchMut.data.porutham.score}<span className="text-lg text-[var(--dim)]">/10</span>
                </p>
                <p className="text-center text-xs text-[var(--dim)]">
                  {lang === "ml" ? "7+ നല്ലത് · 5–6 ശരാശരി · രജ്ജുവും വേധവും നിർണ്ണായകം" : "7+ good · 5–6 average · Rajju & Vedha decisive"}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {matchMut.data.porutham.items.map((item) => (
                    <li key={item.key} className="rounded-2xl bg-[var(--surface)] p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <b>{lang === "ml" ? item.nameMl : item.nameEn}</b>
                        {item.essential && <span className="rounded-full bg-[var(--ink)] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[var(--gold-soft)] uppercase">{lang === "ml" ? "പ്രധാനം" : "Essential"}</span>}
                        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          item.status === "good" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                          : item.status === "medium" ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200"}`}>
                          {item.status === "good" ? `✓ ${t(lang, "poruthamGood")}` : item.status === "medium" ? `◐ ${t(lang, "poruthamMedium")}` : `✕ ${t(lang, "poruthamBad")}`}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{lang === "ml" ? item.basisMl : item.basisEn}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm leading-relaxed">{lang === "ml" ? matchMut.data.porutham.verdictMl : matchMut.data.porutham.verdictEn}</p>
                <div className="mt-3 rounded-2xl bg-[var(--surface)] p-3.5 text-sm">
                  <h4 className="font-display font-extrabold">{t(lang, "papaSamyam")} · {t(lang, "chovvaDosham")}</h4>
                  <p className="mt-1 leading-relaxed">{lang === "ml" ? matchMut.data.papa.verdictMl : matchMut.data.papa.verdictEn}</p>
                  <p className="mt-1.5 text-xs text-[var(--dim)]">
                    {boyName}: {matchMut.data.papa.boyDetail.map((d) => `${lang === "ml" ? d.grahaMl : d.graha} (${d.house}, ${d.points})`).join(", ") || "—"}
                    {" · "}{girlName}: {matchMut.data.papa.girlDetail.map((d) => `${lang === "ml" ? d.grahaMl : d.graha} (${d.house}, ${d.points})`).join(", ") || "—"}
                  </p>
                  <p className="mt-1.5">♂ {boyName}: {lang === "ml" ? matchMut.data.papa.boyChovvaMl : matchMut.data.papa.boyChovvaEn}</p>
                  <p>♂ {girlName}: {lang === "ml" ? matchMut.data.papa.girlChovvaMl : matchMut.data.papa.girlChovvaEn}</p>
                </div>
              </div>
              <h3 className="mt-6 text-center font-display font-extrabold">{t(lang, "ashtakoota")}</h3>
              <ul className="mt-5 space-y-3">
                {matchMut.data.kootas.map((koota, i) => (
                  <li key={koota.name} style={{ animationDelay: `${i * 80}ms` }} className="rise text-sm">
                    <div className="flex items-center gap-3">
                      <span className="w-28 shrink-0 font-semibold">{koota.name}</span>
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--surface2)]">
                        <span className="bar-fill block h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--gold)]" style={{ width: `${(koota.got / koota.max) * 100}%`, animationDelay: `${i * 80}ms` }} />
                      </span>
                      <span className="w-14 text-right tabular-nums">{koota.got}/{koota.max}</span>
                    </div>
                    <p className="mt-0.5 pl-28 text-xs text-[var(--dim)]">{koota.basis}</p>
                  </li>
                ))}
              </ul>
              {matchMut.data.doshas.length > 0 && (
                <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm dark:border-rose-900 dark:bg-rose-950/60">
                  <b>⚠ Dosha:</b> {matchMut.data.doshas.join("; ")}
                </p>
              )}
              {matchMut.data.cancellations.length > 0 && (
                <p className="mt-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm dark:border-emerald-900 dark:bg-emerald-950/60">
                  <b>✓ Parihara:</b> {matchMut.data.cancellations.join("; ")}
                </p>
              )}
              <p className="mt-4 text-sm">♂ {matchMut.data.mangalDosha}</p>
              {matchMut.data.verdict && <p className="mt-2 leading-relaxed">{matchMut.data.verdict}</p>}
            </div>
          )}
        </section>
      )}

      {service === "panchang" && (
        <section className="mt-4">
          <div className="card mb-3 grid gap-3 p-5 sm:grid-cols-2">
            <Field label={lang === "ml" ? "തീയതി" : "Date"}>
              <input aria-label={lang === "ml" ? "പഞ്ചാംഗ തീയതി" : "Panchang date"} type="date" required value={pDate} onChange={(e) => setPDate(e.target.value)} className={inputCls} />
            </Field>
            <PlaceField lang={lang} label={t(lang, "pob")} value={pPlace} onChange={setPPlace} />
          </div>
          <PanchangCard lang={lang} place={pPlace} date={pDate} />
          <div className="mt-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="font-display font-extrabold">🕉 Drik Panchang</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
              Calculated for {pPlace.label} ({pPlace.lat.toFixed(4)}°, {pPlace.lon.toFixed(4)}°, {pPlace.tz}):
              tithi, nakshatra, yoga and karana with exact end times, sunrise/sunset for the place,
              Rahu Kaal, Yamaganda, Gulika and Abhijit Muhurat. Plan griha pravesh, vehicle purchase,
              weddings and new ventures in shubh muhurat, and avoid beginning important work during Rahu Kaal.
            </p>
            <button type="button" onClick={() => setService("method")} aria-label={t(lang, "calculationMethod")}
              className="mt-2 text-sm font-semibold text-[var(--gold-deep)]">
              {t(lang, "calculationMethod")} →
            </button>
          </div>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <div className="card p-5">
              <h2 className="font-display font-extrabold">🪔 {lang === "ml" ? DEVAPRASHNAM_INFO.titleMl : DEVAPRASHNAM_INFO.titleEn}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{lang === "ml" ? DEVAPRASHNAM_INFO.bodyMl : DEVAPRASHNAM_INFO.bodyEn}</p>
            </div>
            <div className="card p-5">
              <h2 className="font-display font-extrabold">🌴 {lang === "ml" ? KERALA_REMEDIES.titleMl : KERALA_REMEDIES.titleEn}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{lang === "ml" ? KERALA_REMEDIES.bodyMl : KERALA_REMEDIES.bodyEn}</p>
            </div>
          </div>
        </section>
      )}

      {service === "method" && <MethodView lang={lang} />}

      {service === "tarot" && (
        <section className="card mt-4 p-5">
          <h2 className="font-display text-lg font-extrabold">🔮 {t(lang, "tarot")}</h2>
          <div className="mt-4">
            <Field label={t(lang, "askTarot")}>
              <input {...FIELDS.tarotReading.question} aria-label={t(lang, "askTarot")} value={question}
                onChange={(e) => setQuestion(e.target.value)} className={inputCls} placeholder={t(lang, "quickQ2")} />
            </Field>
          </div>
          <p className="mt-4 text-sm font-semibold">{t(lang, "pickCards")} ({picked.length}/3)</p>
          <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {deck.map((card, i) => {
              const order = picked.indexOf(i);
              const isPicked = order >= 0;
              return (
                <button key={card} type="button" aria-pressed={isPicked}
                  aria-label={isPicked ? card : lang === "ml" ? `ടാരോ കാർഡ് ${i + 1}` : `${t(lang, "tarot")} card ${i + 1}`}
                  onClick={() => setPicked(isPicked ? picked.filter((x) => x !== i) : picked.length < 3 ? [...picked, i] : picked)}
                  style={{ animationDelay: `${(i % 6) * 60}ms` }}
                  className={`rise flex aspect-[2/3] flex-col items-center justify-center rounded-xl border-2 p-1 text-center transition ${
                    isPicked
                      ? "card-flip border-[#c9a227] bg-gradient-to-b from-[#241a4d] to-[#0d0a24] text-[#f3e5c0] shadow-[0_14px_30px_rgba(201,162,39,.35)]"
                      : "border-violet-300 bg-gradient-to-b from-indigo-900 to-violet-950 text-amber-200"
                  }`}>
                  {isPicked ? (
                    <>
                      <span className="text-[10px] font-extrabold tracking-wide text-[#e8c877] uppercase">
                        {t(lang, (["past", "present", "future"] as const)[order] ?? "past")}
                      </span>
                      <span className="mt-1 text-xs leading-tight font-bold">{card}</span>
                    </>
                  ) : (
                    <span className="float-slow text-2xl text-[#e8c877]" style={{ animationDelay: `${(i % 5) * 0.5}s` }} aria-hidden>☾</span>
                  )}
                </button>
              );
            })}
          </div>
          <button type="button" disabled={picked.length !== 3 || !question.trim() || tarotMut.isPending}
            onClick={() => tarotMut.mutate()}
            className="mt-4 w-full rounded-2xl btn-gold py-3 font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)] disabled:opacity-40">
            {tarotMut.isPending ? t(lang, "generating") : t(lang, "getReading")}
          </button>
          {tarotMut.data && <p className="reveal mt-4 leading-relaxed">{tarotMut.data.reading}</p>}
        </section>
      )}

      {service === "numerology" && (
        <section className="card mt-4 p-5">
          <h2 className="font-display text-lg font-extrabold">🔢 {t(lang, "numerology")}</h2>
          <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); calcNumerology(); }}>
            <Field label={t(lang, "yourName")}>
              <input aria-label={t(lang, "yourName")} required value={nName} onChange={(e) => setNName(e.target.value)} className={inputCls} />
            </Field>
            <Field label={t(lang, "dob")}>
              <input aria-label={t(lang, "dob")} type="date" required max={todayLocal()} value={nDob} onChange={(e) => setNDob(e.target.value)} className={inputCls} />
            </Field>
            <button type="submit" className="rounded-2xl btn-gold py-3 font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)] sm:col-span-2">
              {t(lang, "calculate")}
            </button>
          </form>
          {numResult && (
            <div className="mt-6 grid grid-cols-3 gap-2 text-center">
              <div className="pop-in rounded-2xl bg-[var(--surface2)] p-4">
                <p className="font-display text-4xl font-extrabold text-blue-700 dark:text-blue-300">{numResult.lifePath}</p>
                <p className="mt-1 text-xs text-[var(--dim)]">{t(lang, "lifePath")}</p>
              </div>
              <div className="pop-in rounded-2xl bg-[var(--surface2)] p-4" style={{ animationDelay: "120ms" }}>
                <p className="font-display text-4xl font-extrabold text-violet-700 dark:text-violet-300">{numResult.destiny}</p>
                <p className="mt-1 text-xs text-[var(--dim)]">{t(lang, "destiny")}</p>
              </div>
              <div className="pop-in rounded-2xl bg-[var(--surface2)] p-4" style={{ animationDelay: "240ms" }}>
                <p className="font-display text-2xl font-extrabold text-amber-600">{numResult.lucky.join(" · ")}</p>
                <p className="mt-1 text-xs text-[var(--dim)]">{t(lang, "luckyNumbers")}</p>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}

function ShopView({ lang, cart, setCart, subscription, onOpenCart }: {
  lang: LangCode; cart: Record<string, number>;
  setCart: (c: Record<string, number>) => void; subscription: Subscription | null; onOpenCart: () => void;
}) {
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const subtotal = PRODUCTS.reduce((a, p) => a + p.price * (cart[p.id] ?? 0), 0);
  const discountPct = subscription?.storeDiscountPct ?? 0;
  const total = subtotal - Math.round((subtotal * discountPct) / 100);
  return (
    <>
      <h1 className="mt-5 font-display text-[22px] font-extrabold">🪔 {t(lang, "remedies")}</h1>
      <p className="text-sm text-[var(--dim)]">Rudraksha · Gemstones · Yantras · Bracelets</p>
      <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-[var(--surface2)] px-3 py-2 text-xs leading-snug text-[var(--dim)]">
        <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" /> {t(lang, "sponsoredNote")}
      </p>
      {discountPct > 0 && subscription && (
        <p className="badge-gold mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold shadow-[0_8px_20px_rgba(201,162,39,.35)]">
          <Crown size={13} /> {subscription.planName} · {discountPct}% {t(lang, "memberDiscount")}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PRODUCTS.map((p, i) => (
          <article key={p.id} style={{ animationDelay: `${i * 70}ms` }} className="card rise flex flex-col p-3.5">
            <div className="relative flex h-28 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-50 to-violet-100 text-6xl dark:from-amber-950 dark:to-violet-950" aria-hidden>
              {p.emoji}
              <span className="absolute top-2 left-2 rounded-full bg-[var(--saffron)] px-2 py-0.5 text-[10px] font-extrabold text-white">{p.tag}</span>
              {p.sponsored && (
                <span className="absolute right-2 bottom-2 rounded-full bg-[var(--indigo-deep)] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase">{t(lang, "sponsored")}</span>
              )}
            </div>
            <h2 className="mt-2.5 text-sm leading-snug font-bold">{p.name}</h2>
            <p className="text-xs text-[var(--dim)]">{p.hindi} · {p.desc}</p>
            <p className="mt-1 flex items-center gap-1 text-xs"><Star size={12} className="fill-amber-400 text-amber-400" /> {p.rating}</p>
            <p className="mt-1.5">
              <span className="font-display text-lg font-extrabold">₹{p.price.toLocaleString("en-IN")}</span>{" "}
              <span className="text-xs text-[var(--dim)] line-through">₹{p.oldPrice.toLocaleString("en-IN")}</span>{" "}
              <span className="text-xs font-bold text-[var(--gold-deep)]">{Math.round((1 - p.price / p.oldPrice) * 100)}% off</span>
            </p>
            {(cart[p.id] ?? 0) === 0 ? (
              <button type="button" onClick={() => setCart({ ...cart, [p.id]: 1 })}
                aria-label={`${t(lang, "addToCart")} ${p.name}`}
                className="mt-auto flex items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] py-2 pt-2 font-display text-sm font-bold text-white [margin-top:auto]">
                <Plus size={15} /> {t(lang, "addToCart")}
              </button>
            ) : (
              <div className="mt-auto flex items-center justify-between rounded-full border-2 border-[var(--accent)] px-1 py-0.5 [margin-top:auto]">
                <button type="button" aria-label={lang === "ml" ? `${p.name} ഒന്ന് കുറയ്ക്കൂ` : `Remove one ${p.name}`}
                  onClick={() => setCart({ ...cart, [p.id]: Math.max(0, (cart[p.id] ?? 0) - 1) })}
                  className="flex h-11 w-11 items-center justify-center font-bold">−</button>
                <span className="font-display font-extrabold" aria-label={`${cart[p.id]} in cart`}>{cart[p.id]}</span>
                <button type="button" aria-label={lang === "ml" ? `${p.name} ഒന്ന് കൂടി ചേർക്കൂ` : `Add one more ${p.name}`}
                  onClick={() => setCart({ ...cart, [p.id]: (cart[p.id] ?? 0) + 1 })}
                  className="flex h-11 w-11 items-center justify-center font-bold">+</button>
              </div>
            )}
          </article>
        ))}
      </div>
      {count > 0 && (
        <button type="button" onClick={onOpenCart} aria-label={`${t(lang, "cart")} ${count} items ₹${total}`}
          className="btn-gold fixed right-4 bottom-24 z-40 flex items-center gap-2 rounded-full px-5 py-3.5 font-display font-extrabold shadow-[0_16px_36px_rgba(201,162,39,.5)]">
          <ShoppingBag size={19} /> {t(lang, "cart")} · {count} · ₹{total.toLocaleString("en-IN")}
        </button>
      )}
    </>
  );
}

function CartDrawer({ lang, cart, setCart, wallet, subscription, onClose, onRecharge, showToast }: {
  lang: LangCode; cart: Record<string, number>; setCart: (c: Record<string, number>) => void;
  wallet: number; subscription: Subscription | null; onClose: () => void; onRecharge: () => void; showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const items = PRODUCTS.filter((p) => (cart[p.id] ?? 0) > 0);
  const subtotal = items.reduce((a, p) => a + p.price * (cart[p.id] ?? 0), 0);
  const discountPct = subscription?.storeDiscountPct ?? 0;
  const discount = Math.round((subtotal * discountPct) / 100);
  const total = subtotal - discount;
  const orderMut = useMutation({
    mutationFn: () => api.placeOrder({ items: items.map((p) => ({ productId: p.id, qty: cart[p.id] ?? 0 })) }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["state"] });
      if (res.ok) {
        setCart({});
        onClose();
        showToast(`🎉 ${t(lang, "orderPlaced")} ₹${res.total.toLocaleString("en-IN")}`);
      } else {
        showToast(t(lang, "insufficient"));
      }
    },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center" role="dialog" aria-modal="true" aria-label={t(lang, "cart")}>
      <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold">🛒 {t(lang, "cart")}</h2>
          <button type="button" onClick={onClose} aria-label={at(lang, "close")} className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface2)]">
            <X size={18} />
          </button>
        </div>
        {items.length === 0 ? (
          <p className="py-10 text-center text-[var(--dim)]">{t(lang, "cart")} · 0</p>
        ) : (
          <>
            <ul className="mt-4 space-y-3">
              {items.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface2)] text-2xl" aria-hidden>{p.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{p.name}</span>
                    <span className="text-sm text-[var(--dim)]">₹{p.price.toLocaleString("en-IN")} × {cart[p.id]}</span>
                  </span>
                  <span className="font-display font-extrabold">₹{(p.price * (cart[p.id] ?? 0)).toLocaleString("en-IN")}</span>
                  <button type="button" onClick={() => setCart({ ...cart, [p.id]: 0 })}
                    aria-label={lang === "ml" ? `${p.name} കാർട്ടിൽ നിന്ന് നീക്കൂ` : `Remove ${p.name} from cart`}
                    className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface2)] text-red-500">
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-5 space-y-1 border-t border-[var(--border)] pt-4 text-sm">
              <p className="flex justify-between"><span>{t(lang, "subtotal")}</span><b>₹{subtotal.toLocaleString("en-IN")}</b></p>
              {discount > 0 && subscription && (
                <p className="flex justify-between font-semibold text-[var(--gold-deep)]">
                  <span>{subscription.planName} · {discountPct}% {t(lang, "discount")}</span>
                  <b>−₹{discount.toLocaleString("en-IN")}</b>
                </p>
              )}
              <p className="flex justify-between"><span>{t(lang, "walletTopUp")} {t(lang, "balance")}</span><b>₹{wallet.toLocaleString("en-IN")}</b></p>
              <p className="flex justify-between text-base"><span>{t(lang, "totalCharged")}</span><b className="font-display text-lg">₹{total.toLocaleString("en-IN")}</b></p>
            </div>
            {wallet < total ? (
              <button type="button" onClick={onRecharge}
                className="mt-4 w-full rounded-2xl bg-[var(--saffron)] py-3 font-display font-bold text-white">
                {t(lang, "insufficient")} {t(lang, "rechargeNow")}
              </button>
            ) : (
              <button type="button" disabled={orderMut.isPending} onClick={() => orderMut.mutate()}
                className="mt-4 w-full rounded-full bg-[var(--ink)] py-3 font-display font-bold text-[var(--gold-soft)] shadow-[0_8px_20px_rgba(16,11,38,0.3)] disabled:opacity-50">
                {orderMut.isPending ? t(lang, "loading") : `${t(lang, "checkout")} · ₹${total.toLocaleString("en-IN")}`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function WalletView({ lang, state, subscription, showToast, onPlans }: {
  lang: LangCode; state: State; subscription: Subscription | null;
  showToast: (m: string) => void; onPlans: () => void;
}) {
  const queryClient = useQueryClient();
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const packs = [
    { amount: 99, bonus: 10 }, { amount: 199, bonus: 30 }, { amount: 499, bonus: 100 },
    { amount: 999, bonus: 250 }, { amount: 1999, bonus: 600 },
  ];
  const rechargeMut = useMutation({
    mutationFn: (amount: number) => api.recharge({ amount }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["state"] });
      showToast(res.ok ? `✅ ₹${res.credited} · ${t(lang, "wallet")} ₹${res.wallet}` : t(lang, "errorRetry"));
    },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  return (
    <>
      <CurrentPlanCard lang={lang} subscription={subscription} showToast={showToast} onViewPlans={onPlans} />
      <section className="lux-panel rise relative mt-4 overflow-hidden rounded-[28px] p-6 text-white sm:p-8">
        <Starfield />
        <ZodiacRing size={240} className="absolute -top-20 -right-20 opacity-50" />
        <p className="relative flex items-center gap-2 text-sm tracking-wide text-[#cbbfe8] uppercase"><Wallet size={16} className="text-[#e8c877]" /> {t(lang, "walletTopUp")} {t(lang, "balance")}</p>
        <p className="relative mt-1 max-w-md text-sm text-[#d8cff2]">{t(lang, "walletSecondary")}</p>
        <p className="gold-text relative mt-2 font-display text-5xl font-extrabold">₹{state.profile.wallet.toLocaleString("en-IN")}</p>
        {!state.profile.freeUsed && <p className="mt-2 text-sm font-semibold text-[#e8c877]">🎉 {t(lang, "firstFreeApplied")}</p>}
      </section>
      <SectionTitle title={`${t(lang, "topUp")} · ${t(lang, "addMoney")}`} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {packs.map((pack, i) => (
          <button key={pack.amount} type="button" disabled={rechargeMut.isPending}
            onClick={() => rechargeMut.mutate(pack.amount)}
            aria-label={`${t(lang, "recharge")} ₹${pack.amount} plus ₹${pack.bonus} ${t(lang, "bonus")}`}
            style={{ animationDelay: `${i * 70}ms` }} className={`card rise relative rounded-3xl border-2 p-4 text-left disabled:opacity-50 ${pack.amount === 499 ? "border-[var(--gold)]" : "border-[var(--border)]"}`}>
            {pack.amount === 499 && (
              <span className="badge-gold absolute -top-2.5 left-3 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide uppercase">
                {t(lang, "popularPack")}
              </span>
            )}
            <span className="flex items-center font-display text-2xl font-extrabold"><IndianRupee size={20} />{pack.amount}</span>
            <span className="mt-0.5 block text-sm font-semibold text-[var(--gold-deep)]">+ ₹{pack.bonus} {t(lang, "bonus")}</span>
            <span className="block text-xs text-[var(--dim)]">= ₹{pack.amount + pack.bonus} {t(lang, "balance")}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-xs text-[var(--dim)]">{t(lang, "demoCheckout")}</p>
      <div className="card mt-3 p-4">
        <h2 className="flex items-center gap-2 font-display font-bold"><ShieldCheck size={17} className="text-emerald-600" /> {t(lang, "priceTransparency")}</h2>
        <p className="mt-1.5 text-sm text-[var(--dim)]">{t(lang, "gstNote")}</p>
        <p className="mt-1 text-sm text-[var(--dim)]">{t(lang, "hardStop")}</p>
      </div>
      <SectionTitle title={t(lang, "transactions")} />
      {state.transactions.length === 0 ? (
        <p className="py-8 text-center text-[var(--dim)]">{t(lang, "emptyTxns")}</p>
      ) : (
        <ul className="space-y-2">
          {state.transactions.map((txn) => (
            <li key={txn.id} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${txn.amount >= 0 ? "bg-[var(--gold-tint)] text-[var(--gold-deep)]" : "bg-rose-100 text-rose-600 dark:bg-rose-950"}`}>
                {txn.kind === "subscription" ? <Crown size={18} /> : txn.kind === "recharge" ? <Wallet size={18} /> : txn.kind === "order" ? <ShoppingBag size={18} /> : txn.kind === "call" ? <Phone size={18} /> : <MessageCircle size={18} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{txn.note}</span>
                <span className="text-xs text-[var(--dim)]">{new Date(txn.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
              </span>
              <b className={txn.amount >= 0 ? "text-[var(--gold-deep)]" : "text-rose-500"}>
                {txn.amount >= 0 ? "+" : "−"}₹{Math.abs(txn.amount).toLocaleString("en-IN")}
              </b>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function MeView({ lang, state, astrologers, favorites, showToast, onChat, onCall, onOpen, onFav, freeAvailable, onWallet, onPrivacy, subscription, onPlans, token, account, onLogin, onSignedOut, reviewMode = false, onFeedback }: {
  lang: LangCode; state: State; astrologers: Astrologer[]; favorites: Set<string>; showToast: (m: string) => void;
  onChat: (a: Astrologer) => void; onCall: (a: Astrologer) => void;
  onOpen: (a: Astrologer) => void; onFav: (a: Astrologer) => void;
  freeAvailable: boolean; onWallet: () => void; onPrivacy: () => void;
  subscription: Subscription | null; onPlans: () => void;
  reviewMode?: boolean; onFeedback?: () => void;
  token: string | null; account: Account | null; onLogin: () => void; onSignedOut: () => void;
}) {
  const queryClient = useQueryClient();
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const [name, setName] = useState(state.profile.name);
  const [dob, setDob] = useState(state.profile.dob);
  const [tob, setTob] = useState(state.profile.tob);
  const [place, setPlace] = useState<PlaceValue>(() => placeFromProfile(state));
  const saveMut = useMutation({
    mutationFn: () => api.saveProfile({
      name: name.trim(), dob, tob, pob: place.label,
      lat: place.lat, lon: place.lon, timezone: place.tz,
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["state"] }); showToast(`✅ ${t(lang, "saved")}`); },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const favAstros = astrologers.filter((a) => favorites.has(a.id));
  return (
    <>
      <CurrentPlanCard lang={lang} subscription={subscription} showToast={showToast} onViewPlans={onPlans} />
      {reviewMode ? (
        <>
          <DemoNoteCard lang={lang} onFeedback={() => onFeedback?.()} />
          <PaymentOrdersCard lang={lang} token={null} account={null} />
        </>
      ) : (
        <>
          <AccountCard lang={lang} token={token} account={account} onLogin={onLogin} onSignedOut={onSignedOut} showToast={showToast} />
          <PaymentOrdersCard lang={lang} token={token} account={account} />
          <GoLiveCard lang={lang} />
        </>
      )}
      <h1 className="mt-7 flex items-center gap-2 font-display text-[22px] font-extrabold"><User /> {t(lang, "profile")}</h1>
      <p className="text-sm text-[var(--dim)]">{t(lang, "profileSub")}</p>
      <form className="card mt-4 grid gap-3 p-5 sm:grid-cols-2"
        onSubmit={(e) => { e.preventDefault(); saveMut.mutate(); }}>
        <Field label={t(lang, "yourName")}>
          <input {...FIELDS.saveProfile.name} aria-label={t(lang, "yourName")} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </Field>
        <Field label={t(lang, "dob")}>
          <input aria-label={t(lang, "dob")} type="date" max={todayLocal()} value={dob} onChange={(e) => setDob(e.target.value)} className={inputCls} />
        </Field>
        <Field label={`${t(lang, "tob")} (HH:MM:SS)`}>
          <input aria-label={t(lang, "tob")} type="time" step={1} value={tob} onChange={(e) => setTob(e.target.value)} className={inputCls} />
        </Field>
        <PlaceField lang={lang} label={t(lang, "pob")} value={place} onChange={setPlace} />
        <p className="text-xs text-[var(--dim)] sm:col-span-2">{t(lang, "exactBirthNote")}</p>
        <button type="submit" disabled={saveMut.isPending}
          className="rounded-2xl bg-[var(--accent)] py-3 font-display font-bold text-white disabled:opacity-50 sm:col-span-2">
          {saveMut.isPending ? t(lang, "loading") : t(lang, "save")}
        </button>
      </form>

      <button type="button" onClick={onWallet} aria-label={`${t(lang, "wallet")} ₹${state.profile.wallet}`}
        className="lux-panel relative mt-4 flex w-full items-center gap-3 overflow-hidden rounded-[24px] p-5 text-left text-white">
        <Wallet size={26} />
        <span className="flex-1">
          <span className="block text-sm text-[#cbbfe8]">{t(lang, "walletTopUp")} {t(lang, "balance")}</span>
          <span className="font-display text-2xl font-extrabold">₹{state.profile.wallet.toLocaleString("en-IN")}</span>
        </span>
        <span className="badge-gold relative rounded-full px-4 py-2 font-display text-sm font-extrabold">{t(lang, "topUp")}</span>
      </button>

      <button type="button" onClick={onPrivacy} aria-label={`${t(lang, "privacy")}: ${t(lang, "trustPromise")}`}
        className="mt-4 flex w-full items-center gap-3 rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-left dark:border-emerald-900 dark:bg-emerald-950/60">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[var(--gold-soft)] ring-1 ring-[var(--gold)]/50"><ShieldCheck size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-display font-extrabold text-[var(--text)]">{t(lang, "privacy")} · {t(lang, "permissionReceipt")}</span>
          <span className="block text-sm text-[var(--dim)]">
            {t(lang, "trustPromise")} {state.profile.anonymous ? `${t(lang, "anonymousMode")} ✓` : t(lang, "anonymousMode")}
          </span>
        </span>
        <span className="font-display text-lg font-bold text-[var(--gold-deep)]" aria-hidden>→</span>
      </button>

      <SectionTitle title={`❤️ ${t(lang, "favorites")}`} />
      {favAstros.length === 0 ? (
        <p className="py-6 text-center text-[var(--dim)]">{t(lang, "emptyFavorites")}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {favAstros.map((a) => (
            <AstrologerCard key={a.id} astro={a} lang={lang} favorite freeAvailable={freeAvailable} subscription={subscription}
              onChat={onChat} onCall={onCall} onOpen={onOpen} onFav={onFav} />
          ))}
        </div>
      )}

      <SectionTitle title={t(lang, "history")} />
      {state.sessions.length === 0 ? (
        <p className="flex items-center justify-center gap-2 py-6 text-[var(--dim)]"><History size={17} /> {t(lang, "emptyHistory")}</p>
      ) : (
        <ul className="space-y-2">
          {state.sessions.map((s) => {
            const astro = astrologers.find((a) => a.id === s.astrologerId);
            if (!astro) return null;
            return (
              <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <Avatar astro={astro} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display font-bold">{astro.name}</span>
                  <span className="text-xs text-[var(--dim)]">
                    {s.kind === "chat" ? t(lang, "chat") : t(lang, "call")} · {new Date(s.startedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    {s.minutes > 0 && ` · ${s.minutes} ${t(lang, "minutes")}`}
                    {s.rating ? ` · ★${s.rating}` : ""}
                  </span>
                </span>
                <b className={s.cost === 0 ? "text-[var(--gold-deep)]" : ""}>
                  {s.cost > 0 ? `₹${s.cost}` : s.planMinutes > 0 ? `${s.planMinutes}m · ${t(lang, "includedInPlan")}` : "FREE"}
                </b>
                <button type="button" onClick={() => (s.kind === "chat" ? onChat(astro) : onCall(astro))}
                  aria-label={`${s.kind === "chat" ? t(lang, "chat") : t(lang, "call")} ${astro.name}`}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--ink)] text-[var(--gold-soft)]">
                  {s.kind === "chat" ? <MessageCircle size={18} /> : <Phone size={18} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {state.orders.length > 0 && (
        <>
          <SectionTitle title={t(lang, "myOrders")} />
          <ul className="space-y-2">
            {state.orders.map((o) => (
              <li key={o.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <p className="flex justify-between gap-3 text-sm">
                  <span className="font-semibold">{o.items}</span>
                  <b>₹{o.total.toLocaleString("en-IN")}</b>
                </p>
                <p className="mt-0.5 text-xs text-[var(--dim)]">
                  {new Date(o.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Install (Android/PWA), current version, manual update check —
          shown to owner and friend-review guests alike. */}
      <AppAboutCard lang={lang} />
    </>
  );
}

function PriceConfirm({ astro, kind, lang, wallet, freeAvailable, subscription, anonymous, displayName, pending, onCancel, onConfirm, onRecharge, onPlans, onPrivacy }: {
  astro: Astrologer; kind: "chat" | "call"; lang: LangCode; wallet: number; freeAvailable: boolean;
  subscription: Subscription | null;
  anonymous: boolean; displayName: string; pending: boolean;
  onCancel: () => void; onConfirm: () => void; onRecharge: () => void; onPlans: () => void; onPrivacy: () => void;
}) {
  const trialMinutes = freeAvailable ? 5 : 0;
  const planMinutes = subscription?.minutesRemaining ?? 0;
  const affordable = Math.floor(wallet / astro.price);
  const totalMinutes = trialMinutes + planMinutes + affordable;
  const enough = trialMinutes > 0 || planMinutes > 0 || affordable >= 2;
  return (
    <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/55 sm:items-center" role="dialog" aria-modal="true" aria-label={t(lang, "priceBeforeStart")}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <Avatar astro={astro} size={52} />
            <div>
              <h2 className="font-display text-lg leading-tight font-extrabold">{astro.name}</h2>
              <p className="text-sm text-[var(--dim)]">{t(lang, "priceBeforeStart")} · {kind === "chat" ? t(lang, "chat") : t(lang, "call")}</p>
            </div>
          </div>
          <button type="button" onClick={onCancel} aria-label={t(lang, "cancel")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)]">
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 rounded-2xl bg-[var(--surface2)] p-4">
          {trialMinutes > 0 ? (
            <p className="font-display text-xl font-extrabold text-[var(--gold-deep)]">
              {t(lang, "freeThenPrice")} {subscription ? `${subscription.planName}` : `${t(lang, "inPlansFrom")} ₹299${t(lang, "perMonth")}`}
            </p>
          ) : planMinutes > 0 && subscription ? (
            <p className="font-display text-xl font-extrabold text-[var(--gold-deep)]">
              {t(lang, "coveredBy")} {subscription.planName}
            </p>
          ) : (
            <p className="font-display text-xl font-extrabold">
              {subscription ? `${t(lang, "extraMinutes")} ₹${astro.price}${t(lang, "perMin")}` : `${t(lang, "inPlansFrom")} ₹299${t(lang, "perMonth")}`}
              <span className="text-sm font-bold text-[var(--gold-deep)]"> {t(lang, "inclGst")}</span>
            </p>
          )}
          <dl className="mt-3 space-y-1.5 text-sm">
            {trialMinutes > 0 && (
              <div className="flex justify-between"><dt className="text-[var(--dim)]">{t(lang, "trialMinutes")}</dt><dd className="font-semibold">{trialMinutes} {t(lang, "minutes")}</dd></div>
            )}
            {subscription && (
              <div className="flex justify-between">
                <dt className="text-[var(--dim)]">{subscription.planName} · {t(lang, "includedMinutes")}</dt>
                <dd className="font-semibold">{planMinutes} {t(lang, "minutesLeft")}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[var(--dim)]">{t(lang, "extraMinutes")} · {t(lang, "walletTopUp")}</dt>
              <dd className="font-semibold">₹{astro.price}{t(lang, "perMin")} (GST ₹{gstOf(astro.price).toFixed(2)})</dd>
            </div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">{t(lang, "walletTopUp")} {t(lang, "balance")}</dt><dd className="font-semibold">₹{wallet.toLocaleString("en-IN")}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--dim)]">{t(lang, "minutesLeft")}</dt><dd className="font-semibold">~{totalMinutes} {t(lang, "minutes")}</dd></div>
          </dl>
          <p className="mt-3 flex items-start gap-1.5 text-xs leading-snug text-[var(--dim)]">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
            <span>{t(lang, "gstNote")} {t(lang, "hardStop")}</span>
          </p>
          {kind === "call" && (
            <p className="mt-2 flex items-start gap-1.5 text-xs leading-snug text-[var(--dim)]">
              <span className="mt-0.5 flex shrink-0 items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white uppercase"><span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden />REC</span>
              <span>ഈ കോൾ റെക്കോർഡ് ചെയ്യുന്നില്ല.</span>
            </p>
          )}
        </div>

        {!subscription && (
          <button type="button" onClick={onPlans} aria-label={t(lang, "viewPlans")}
            className="mt-3 flex w-full items-center gap-2.5 rounded-2xl border border-[var(--gold)]/50 bg-[var(--gold-tint)] p-3.5 text-left text-sm">
            <Crown size={18} className="shrink-0 text-[var(--gold-deep)]" />
            <span className="min-w-0 flex-1">
              <span className="block font-display font-bold">{t(lang, "plansTitle")}</span>
              <span className="block text-xs text-[var(--dim)]">Mitra Jyoti ₹299 · Mitra Nakshatra ₹699 · Mitra Rajayoga ₹1,299 {t(lang, "perMonth")}</span>
            </span>
            <span aria-hidden>→</span>
          </button>
        )}

        <button type="button" onClick={onPrivacy} aria-label={`${t(lang, "anonymousMode")} · ${t(lang, "privacy")}`}
          className={`mt-3 flex w-full items-center gap-2.5 rounded-2xl border p-3.5 text-left text-sm ${anonymous ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/60" : "border-[var(--border)]"}`}>
          <EyeOff size={18} className={anonymous ? "shrink-0 text-emerald-600" : "shrink-0 text-[var(--dim)]"} />
          <span className="min-w-0 flex-1">
            <span className="block font-display font-bold">{t(lang, "anonymousMode")}{anonymous ? ` ✓ · ${displayName}` : ""}</span>
            <span className="block text-xs text-[var(--dim)]">{t(lang, "astroCantSee")}</span>
          </span>
          <span aria-hidden>→</span>
        </button>

        {!enough && (
          <p role="alert" className="mt-3 flex items-center gap-1.5 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <AlertTriangle size={15} /> {subscription ? t(lang, "insufficient") : t(lang, "planNeeded")}
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onCancel} aria-label={t(lang, "cancel")}
            className="h-12 flex-1 rounded-xl border border-[var(--border)] font-display font-bold">
            {t(lang, "cancel")}
          </button>
          {enough ? (
            <button type="button" disabled={pending} onClick={onConfirm}
              aria-label={`${kind === "chat" ? t(lang, "startChat") : t(lang, "startCall")} ${astro.name}`}
              className="flex h-12 flex-[2] items-center justify-center gap-2 rounded-xl bg-[var(--ink)] font-display font-bold text-[var(--gold-soft)] shadow-[0_8px_20px_rgba(16,11,38,0.3)] disabled:opacity-50">
              {kind === "chat" ? <MessageCircle size={18} /> : <Phone size={18} />}
              {pending ? t(lang, "connecting") : kind === "chat" ? t(lang, "startChat") : t(lang, "startCall")}
            </button>
          ) : (
            <>
              <button type="button" onClick={onRecharge} aria-label={t(lang, "topUp")}
                className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[var(--gold)] font-display font-bold text-[var(--gold-deep)]">
                <Wallet size={17} /> {t(lang, "topUp")}
              </button>
              <button type="button" onClick={onPlans} aria-label={t(lang, "viewPlans")}
                className="btn-gold flex h-12 flex-[2] items-center justify-center gap-1.5 rounded-xl font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)]">
                <Crown size={17} /> {t(lang, "viewPlans")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PrivacyView({ lang, state, astrologers, showToast, onWallet, onDeleted, token }: {
  lang: LangCode; state: State; astrologers: Astrologer[]; showToast: (m: string) => void; onWallet: () => void; onDeleted: () => void;
  token: string | null;
}) {
  const queryClient = useQueryClient();
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const [anonymous, setAnonymous] = useState(state.profile.anonymous);
  const [displayName, setDisplayName] = useState(state.profile.displayName);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deviceVoiceOnly, setDeviceVoiceOnlyState] = useState<boolean>(() => getDeviceVoiceOnly());
  useEffect(() => { setAnonymous(state.profile.anonymous); }, [state.profile.anonymous]);
  useEffect(() => { setDisplayName(state.profile.displayName); }, [state.profile.displayName]);

  const privacyMut = useMutation({
    mutationFn: (args: { anonymous: boolean; displayName: string }) => api.setPrivacy(args),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["state"] }); showToast(`✅ ${t(lang, "saved")}`); },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const exportMut = useMutation({
    mutationFn: () => api.exportMyData(token ? { token } : {}),
    onSuccess: (res) => downloadFile(res.filename, res.content, "application/json"),
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const deleteMut = useMutation({
    mutationFn: () => api.deleteMyData({ confirm: true, ...(token ? { token } : {}) }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["state"] });
      setConfirmDelete(false);
      if (!res.ok) { showToast(t(lang, "errorRetry")); return; }
      showToast(t(lang, "dataDeleted"));
      onDeleted();
    },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const recordingMut = useMutation({
    mutationFn: (sessionId: number) => api.getRecording({ sessionId }),
    onSuccess: (res) => {
      if (res.ok) downloadFile(res.filename, res.content);
      else showToast(t(lang, "deleted"));
    },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const deleteRecordingMut = useMutation({
    mutationFn: (sessionId: number) => api.deleteRecording({ sessionId }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["state"] }); showToast(`🗑 ${t(lang, "deleted")}`); },
    onError: () => showToast(t(lang, "errorRetry")),
  });

  const receipt: Array<[string, string]> = [
    [t(lang, "birthDetails"), t(lang, "birthWhy")],
    [t(lang, "chatCallData"), t(lang, "chatCallWhy")],
    [t(lang, "walletOrders"), t(lang, "walletWhy")],
    [t(lang, "langPrefs"), t(lang, "langWhy")],
  ];
  const calls = state.sessions.filter((s) => s.kind === "call");

  return (
    <>
      <section className="mt-4 overflow-hidden rounded-[20px] bg-gradient-to-br from-emerald-700 to-teal-900 p-5 text-white shadow-[0_12px_32px_rgba(4,120,87,0.3)] sm:p-6">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold tracking-wide uppercase ring-1 ring-white/30">
          <ShieldCheck size={13} /> {t(lang, "privacy")}
        </p>
        <h1 className="mt-4 font-display text-[34px] leading-[1.12] font-bold sm:text-[42px]">{t(lang, "trustPromise")}</h1>
        <p className="mt-1.5 max-w-xl text-sm text-emerald-100">{t(lang, "trustPromiseSub")}</p>
      </section>

      {/* Anonymous mode */}
      <section className="card mt-4 p-5" aria-label={t(lang, "anonymousMode")}>
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-[#e8c877]">
            <EyeOff size={21} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-extrabold">{t(lang, "anonymousMode")}</h2>
            <p className="text-sm leading-snug text-[var(--dim)]">{t(lang, "anonymousSub")}</p>
          </div>
          <button
            type="button" role="switch" aria-checked={anonymous}
            aria-label={t(lang, "anonymousMode")}
            onClick={() => { const next = !anonymous; setAnonymous(next); privacyMut.mutate({ anonymous: next, displayName: displayName.trim() }); }}
            className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${anonymous ? "bg-emerald-600" : "bg-[var(--border)]"}`}
          >
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${anonymous ? "left-7" : "left-1"}`} aria-hidden />
          </button>
        </div>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); privacyMut.mutate({ anonymous, displayName: displayName.trim() }); }}>
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-sm font-semibold">{t(lang, "displayName")}</span>
            <input
              {...FIELDS.setPrivacy.displayName}
              aria-label={t(lang, "displayName")} placeholder={t(lang, "displayNamePh")}
              value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={inputCls}
            />
          </label>
          <button type="submit" disabled={privacyMut.isPending} aria-label={`${t(lang, "save")} ${t(lang, "displayName")}`}
            className="mt-6 h-11 shrink-0 self-start rounded-xl bg-emerald-600 px-5 font-display font-bold text-white disabled:opacity-50">
            {privacyMut.isPending ? t(lang, "loading") : t(lang, "save")}
          </button>
        </form>
        {anonymous && (
          <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            <Check size={15} /> {t(lang, "youAreAnonymous")} {displayName.trim() || t(lang, "guest")} · {t(lang, "astroCantSee")}
          </p>
        )}
      </section>

      {/* Guruji voice + TTS disclosure */}
      <section className="card mt-4 p-5" aria-label="ഗുരുജിയുടെ ശബ്ദവും സ്വകാര്യതയും">
        <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
          <Volume2 size={19} className="text-[var(--accent)]" /> ഗുരുജിയുടെ ശബ്ദവും സ്വകാര്യതയും
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
          ഡെമോ: ഗുരുജിയുടെ തലച്ചോറ് ഇപ്പോൾ ആപ്പിനുള്ളിലെ ഡെമോ എഞ്ചിനാണ്. ശബ്ദത്തിന്
          ഒന്നും പുറത്തേക്ക് അയക്കുന്നില്ല — സ്ഥിരം വരികൾ ആപ്പിൽ തന്നെയുള്ള വ്യക്തമായ
          റെക്കോർഡ് ചെയ്ത ന്യൂറൽ ശബ്ദവും, ബാക്കി മറുപടികൾ ഫോണിലെ മലയാളം
          ശബ്ദവുമാണ്. Production-ൽ Sarvam ശബ്ദവും AI-യും server വഴി വരും.
          ഫോണിലെ ശബ്ദം മാത്രം വേണമെങ്കിൽ താഴത്തെ ഓപ്ഷൻ ഓണാക്കാം.
        </p>
        <button type="button" role="switch" aria-checked={deviceVoiceOnly}
          aria-label="ഫോണിലെ ശബ്ദം മാത്രം ഉപയോഗിക്കൂ"
          onClick={() => {
            const next = !deviceVoiceOnly;
            setDeviceVoiceOnlyState(next);
            setDeviceVoiceOnly(next);
            if (next) stopSpeaking();
            showToast(next ? "ഫോണിലെ ശബ്ദം മാത്രം — മറുപടി പുറത്തേക്ക് പോകില്ല" : "ഗുരുജിയുടെ ഓഡിയോ ശബ്ദം ഓണായി");
          }}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface2)] px-3.5 py-3 text-left">
          <span className="font-bold">ഫോണിലെ ശബ്ദം മാത്രം
            <span className="block text-xs font-semibold text-[var(--dim)]">റെക്കോർഡ് ചെയ്ത വരികൾ ഒഴിവാക്കും</span>
          </span>
          <span className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${deviceVoiceOnly ? "bg-emerald-600" : "bg-[var(--border)]"}`} aria-hidden>
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${deviceVoiceOnly ? "left-7" : "left-1"}`} />
          </span>
        </button>
      </section>

      {/* Permission receipt */}
      <section className="card mt-4 p-5" aria-label={t(lang, "permissionReceipt")}>
        <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
          <ScrollText size={19} className="text-[var(--accent)]" /> {t(lang, "permissionReceipt")}
        </h2>
        <p className="mt-0.5 text-sm text-[var(--dim)]">{t(lang, "permissionReceiptSub")}</p>
        <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--border)]">
          <div className="grid grid-cols-[1.2fr_1fr] gap-2 bg-[var(--surface2)] px-3.5 py-2 text-xs font-extrabold tracking-wide uppercase sm:grid-cols-[1.3fr_1fr_0.9fr]">
            <span>{t(lang, "collected")}</span>
            <span>{t(lang, "why")}</span>
            <span className="hidden sm:block">{t(lang, "retention")}</span>
          </div>
          {receipt.map(([what, why]) => (
            <div key={what} className="grid grid-cols-[1.2fr_1fr] gap-2 border-t border-[var(--border)] px-3.5 py-3 text-sm sm:grid-cols-[1.3fr_1fr_0.9fr]">
              <span className="font-semibold">{what}</span>
              <span className="text-[var(--dim)]">{why}</span>
              <span className="col-span-2 text-xs font-semibold text-emerald-700 sm:col-span-1 sm:text-sm dark:text-emerald-400">{t(lang, "untilYouDelete")}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 dark:border-emerald-900 dark:bg-emerald-950/60">
          <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-[var(--text)]">
            <Lock size={15} /> {t(lang, "neverCollect")}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-emerald-800 dark:text-emerald-200">{t(lang, "neverCollectList")}</p>
        </div>
      </section>

      {/* Price transparency */}
      <section className="card mt-4 p-5" aria-label={t(lang, "priceTransparency")}>
        <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
          <IndianRupee size={19} className="text-[var(--gold-deep)]" /> {t(lang, "priceTransparency")}
        </h2>
        <ul className="mt-2.5 space-y-2 text-sm leading-relaxed text-[var(--dim)]">
          <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />{t(lang, "plans")}: Mitra Jyoti ₹299 · Mitra Nakshatra ₹699 · Mitra Rajayoga ₹1,299 {t(lang, "perMonth")} · {t(lang, "cancelAnytime")}</li>
          <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />{t(lang, "gstNote")}</li>
          <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />{t(lang, "hardStop")}</li>
          <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" />{t(lang, "sponsoredNote")}</li>
        </ul>
        <button type="button" onClick={onWallet} aria-label={`${t(lang, "wallet")} ₹${state.profile.wallet}`}
          className="mt-3.5 flex h-11 items-center gap-2 rounded-xl bg-[var(--surface2)] px-4 font-display text-sm font-bold">
          <Wallet size={16} /> {t(lang, "walletTopUp")}: ₹{state.profile.wallet.toLocaleString("en-IN")} →
        </button>
      </section>

      {/* Recordings */}
      <section className="card mt-4 p-5" aria-label={t(lang, "recordings")}>
        <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
          <span className="flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white uppercase"><span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden />REC</span>
          {t(lang, "recordings")}
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">ഈ കോൾ റെക്കോർഡ് ചെയ്യുന്നില്ല.</p>
        {calls.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--dim)]">{t(lang, "recordingsEmpty")}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {calls.map((s) => {
              const astro = astrologers.find((a) => a.id === s.astrologerId);
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] p-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-sm font-bold">{astro?.name ?? s.astrologerId}</span>
                    <span className="text-xs text-[var(--dim)]">
                      {new Date(s.startedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                      {s.minutes > 0 && ` · ${s.minutes} ${t(lang, "minutes")}`} · {s.cost > 0 ? `₹${s.cost}` : s.planMinutes > 0 ? t(lang, "includedInPlan") : "FREE"}
                    </span>
                  </span>
                  {s.recordingDeleted ? (
                    <span className="rounded-full bg-[var(--surface2)] px-3 py-1.5 text-xs font-bold text-[var(--dim)]">{t(lang, "deleted")}</span>
                  ) : (
                    <>
                      <button type="button" disabled={recordingMut.isPending} onClick={() => recordingMut.mutate(s.id)}
                        aria-label={`${t(lang, "download")} ${t(lang, "recording")} ${astro?.name ?? ""}`}
                        className="flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-sm font-bold text-white disabled:opacity-50">
                        <Download size={15} /> {t(lang, "download")}
                      </button>
                      <button type="button" disabled={deleteRecordingMut.isPending} onClick={() => deleteRecordingMut.mutate(s.id)}
                        aria-label={`${t(lang, "delete")} ${t(lang, "recording")} ${astro?.name ?? ""}`}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-red-300 px-3.5 text-sm font-bold text-red-600 disabled:opacity-50 dark:border-red-800">
                        <Trash2 size={15} /> {t(lang, "delete")}
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Export / delete */}
      <section className="card mt-4 p-5" aria-label={t(lang, "exportData")}>
        <button type="button" disabled={exportMut.isPending} onClick={() => exportMut.mutate()}
          aria-label={t(lang, "exportData")}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] font-display font-bold text-white disabled:opacity-50">
          <Download size={18} /> {exportMut.isPending ? t(lang, "loading") : t(lang, "exportData")} (JSON)
        </button>
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <h2 className="font-display font-extrabold text-red-600">{t(lang, "deleteData")}</h2>
          <p className="mt-0.5 text-sm text-[var(--dim)]">{t(lang, "deleteDataSub")}</p>
          <button type="button" onClick={() => setConfirmDelete(true)} aria-label={t(lang, "deleteData")}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-red-500 font-display font-bold text-red-600">
            <Trash2 size={18} /> {t(lang, "deleteData")}
          </button>
        </div>
      </section>

      {confirmDelete && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 px-4" role="dialog" aria-modal="true" aria-label={t(lang, "deleteConfirmTitle")}>
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-6">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950">
              <AlertTriangle size={24} />
            </span>
            <h2 className="mt-3 font-display text-lg font-extrabold">{t(lang, "deleteConfirmTitle")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{t(lang, "deleteConfirmBody")}</p>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} aria-label={t(lang, "cancel")}
                className="h-12 flex-1 rounded-xl border border-[var(--border)] font-display font-bold">
                {t(lang, "cancel")}
              </button>
              <button type="button" disabled={deleteMut.isPending} onClick={() => deleteMut.mutate()}
                aria-label={t(lang, "deleteData")}
                className="h-12 flex-1 rounded-xl bg-red-600 font-display font-bold text-white disabled:opacity-50">
                {deleteMut.isPending ? t(lang, "loading") : t(lang, "delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
