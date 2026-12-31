import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, BadgeCheck, Check, Download, FileText, KeyRound, LogOut,
  Phone, ReceiptText, ShieldCheck, Trash2, X,
} from "lucide-react";
import { actionFields } from "./local/fields";
import type { Actions } from "../server/actions";
import type { LangCode } from "../server/catalog";
import { api, type ApiResponse } from "./api";
import { t } from "./i18n";

/* Account UI: phone-OTP login (sandbox delivery, clearly labelled),
   session persistence, account card, GST payment orders/invoices,
   terms & privacy, and the go-live credentials checklist.
   Strings: English + Malayalam complete; other languages fall back to
   English for these production screens (core app stays fully localized). */

const FIELDS = actionFields<typeof Actions>();

export type Account = NonNullable<ApiResponse<typeof api, "getSession">["account"]>;
export type PaymentOrder = ApiResponse<typeof api, "getPaymentOrders">["orders"][number];

const TOKEN_KEY = "astromitra_session_token";
let memoryToken: string | null = null;
export function loadToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY) ?? memoryToken;
  } catch {
    return memoryToken;
  }
}
export function saveToken(token: string | null) {
  memoryToken = token;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable in this webview; memory token still works */
  }
}

const en = {
  login: "Log in", loginTitle: "Log in with mobile OTP",
  loginSub: "Enter your Indian mobile number. We never share it with astrologers.",
  mobile: "Mobile number", sendOtp: "Send OTP", enterOtp: "Enter the 6-digit OTP",
  verify: "Verify & log in", resend: "Resend OTP", resendIn: "Resend in",
  yourNameOptional: "Your name (for a new account)",
  consent: "I agree to the Terms and Privacy Policy, and consent to AstroMitra storing my account, birth details and consultations as described.",
  terms: "Terms", privacyPolicy: "Privacy Policy",
  sandboxOtp: "Sandbox mode: no SMS provider is connected yet, so no SMS was sent. Your demo OTP is",
  sandboxOtpNote: "Connect MSG91, Twilio or Firebase (see Go-live checklist) to send real OTPs.",
  signedInAs: "Signed in", role: "Role", logout: "Log out",
  account: "My account", notSignedIn: "You are browsing as a guest. Log in to keep your plan, kundlis and invoices with your account.",
  deleteAccount: "Delete my account",
  deleteAccountBody: "This permanently deletes your account, sessions and payment orders. If this account is linked to your profile, your profile, chats, kundlis, orders and wallet history are also deleted. This cannot be undone.",
  invalidPhone: "Enter a valid 10-digit Indian mobile number.",
  consentRequired: "Please accept the Terms and Privacy Policy to continue.",
  otpWrong: "That OTP is incorrect. Please check and try again.",
  otpExpired: "That OTP has expired. Request a new one.",
  otpLocked: "Too many wrong attempts. Request a new OTP.",
  otpNotRequested: "Request an OTP first.",
  resendTooSoon: "Please wait before requesting another OTP.",
  accountDisabled: "This account is disabled. Please contact support.",
  welcome: "Welcome to AstroMitra",
  payments: "Payments & invoices",
  paymentsEmpty: "No payment orders yet. Plan purchases and GST invoices will appear here.",
  invoice: "Invoice", downloadInvoice: "Download invoice",
  sandboxPayment: "Sandbox payment — no real money moved",
  paid: "Paid", pending: "Pending", failed: "Failed", refunded: "Refunded", created: "Created",
  goLive: "Go-live checklist",
  goLiveSub: "Login and payments run in sandbox until these provider accounts and credentials are connected. Nothing here is faked: no SMS is sent and no money moves in sandbox.",
  termsTitle: "Terms of use",
  privacyTitle: "Privacy policy",
  close: "Close",
};
type AuthKey = keyof typeof en;
const ml: Record<AuthKey, string> = {
  login: "ലോഗിൻ", loginTitle: "മൊബൈൽ OTP ഉപയോഗിച്ച് ലോഗിൻ ചെയ്യൂ",
  loginSub: "നിങ്ങളുടെ ഇന്ത്യൻ മൊബൈൽ നമ്പർ നൽകൂ. ജ്യോതിഷികളുമായി ഞങ്ങൾ അത് ഒരിക്കലും പങ്കിടില്ല.",
  mobile: "മൊബൈൽ നമ്പർ", sendOtp: "OTP അയയ്ക്കൂ", enterOtp: "6 അക്ക OTP നൽകൂ",
  verify: "സ്ഥിരീകരിച്ച് ലോഗിൻ ചെയ്യൂ", resend: "OTP വീണ്ടും അയയ്ക്കൂ", resendIn: "വീണ്ടും അയയ്ക്കാൻ",
  yourNameOptional: "നിങ്ങളുടെ പേര് (പുതിയ അക്കൗണ്ടിന്)",
  consent: "നിബന്ധനകളും സ്വകാര്യതാ നയവും ഞാൻ അംഗീകരിക്കുന്നു; എന്റെ അക്കൗണ്ട്, ജനനവിവരങ്ങൾ, കൺസൾട്ടേഷനുകൾ എന്നിവ വിവരിച്ചതുപോലെ സൂക്ഷിക്കാൻ AstroMitra-യ്ക്ക് സമ്മതം നൽകുന്നു.",
  terms: "നിബന്ധനകൾ", privacyPolicy: "സ്വകാര്യതാ നയം",
  sandboxOtp: "സാൻഡ്‌ബോക്സ് മോഡ്: SMS ദാതാവ് ഇതുവരെ ബന്ധിപ്പിച്ചിട്ടില്ല, അതിനാൽ SMS അയച്ചിട്ടില്ല. നിങ്ങളുടെ ഡെമോ OTP:",
  sandboxOtpNote: "യഥാർത്ഥ OTP അയയ്ക്കാൻ MSG91, Twilio അല്ലെങ്കിൽ Firebase ബന്ധിപ്പിക്കൂ (ഗോ-ലൈവ് ചെക്ക്‌ലിസ്റ്റ് കാണൂ).",
  signedInAs: "ലോഗിൻ ചെയ്തിരിക്കുന്നു", role: "റോൾ", logout: "ലോഗ് ഔട്ട്",
  account: "എന്റെ അക്കൗണ്ട്", notSignedIn: "നിങ്ങൾ അതിഥിയായി ബ്രൗസ് ചെയ്യുന്നു. പ്ലാൻ, ജാതകങ്ങൾ, ഇൻവോയ്‌സുകൾ എന്നിവ അക്കൗണ്ടിനൊപ്പം സൂക്ഷിക്കാൻ ലോഗിൻ ചെയ്യൂ.",
  deleteAccount: "എന്റെ അക്കൗണ്ട് ഡിലീറ്റ് ചെയ്യൂ",
  deleteAccountBody: "നിങ്ങളുടെ അക്കൗണ്ട്, സെഷനുകൾ, പേയ്‌മെന്റ് ഓർഡറുകൾ എന്നിവ സ്ഥിരമായി ഡിലീറ്റ് ചെയ്യും. ഈ അക്കൗണ്ട് പ്രൊഫൈലുമായി ബന്ധിപ്പിച്ചിട്ടുണ്ടെങ്കിൽ പ്രൊഫൈൽ, ചാറ്റുകൾ, ജാതകങ്ങൾ, ഓർഡറുകൾ, വാലറ്റ് ചരിത്രം എന്നിവയും ഡിലീറ്റ് ചെയ്യും. ഇത് തിരിച്ചെടുക്കാനാവില്ല.",
  invalidPhone: "സാധുവായ 10 അക്ക ഇന്ത്യൻ മൊബൈൽ നമ്പർ നൽകൂ.",
  consentRequired: "തുടരാൻ നിബന്ധനകളും സ്വകാര്യതാ നയവും അംഗീകരിക്കൂ.",
  otpWrong: "ആ OTP തെറ്റാണ്. പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കൂ.",
  otpExpired: "ആ OTP കാലഹരണപ്പെട്ടു. പുതിയത് ആവശ്യപ്പെടൂ.",
  otpLocked: "വളരെയധികം തെറ്റായ ശ്രമങ്ങൾ. പുതിയ OTP ആവശ്യപ്പെടൂ.",
  otpNotRequested: "ആദ്യം OTP ആവശ്യപ്പെടൂ.",
  resendTooSoon: "മറ്റൊരു OTP ആവശ്യപ്പെടുന്നതിന് മുമ്പ് കാത്തിരിക്കൂ.",
  accountDisabled: "ഈ അക്കൗണ്ട് പ്രവർത്തനരഹിതമാണ്. സപ്പോർട്ടുമായി ബന്ധപ്പെടൂ.",
  welcome: "AstroMitra-യിലേക്ക് സ്വാഗതം",
  payments: "പേയ്‌മെന്റുകളും ഇൻവോയ്‌സുകളും",
  paymentsEmpty: "ഇതുവരെ പേയ്‌മെന്റ് ഓർഡറുകളില്ല. പ്ലാൻ വാങ്ങലുകളും GST ഇൻവോയ്‌സുകളും ഇവിടെ കാണാം.",
  invoice: "ഇൻവോയ്‌സ്", downloadInvoice: "ഇൻവോയ്‌സ് ഡൗൺലോഡ് ചെയ്യൂ",
  sandboxPayment: "സാൻഡ്‌ബോക്സ് പേയ്‌മെന്റ് — യഥാർത്ഥ പണം നീങ്ങിയിട്ടില്ല",
  paid: "നൽകി", pending: "തീർപ്പാക്കാനുണ്ട്", failed: "പരാജയപ്പെട്ടു", refunded: "റീഫണ്ട് ചെയ്തു", created: "ഉണ്ടാക്കി",
  goLive: "ഗോ-ലൈവ് ചെക്ക്‌ലിസ്റ്റ്",
  goLiveSub: "ഈ ദാതൃ അക്കൗണ്ടുകളും ക്രെഡൻഷ്യലുകളും ബന്ധിപ്പിക്കുന്നതുവരെ ലോഗിനും പേയ്‌മെന്റുകളും സാൻഡ്‌ബോക്സിൽ പ്രവർത്തിക്കും. ഇവിടെ ഒന്നും വ്യാജമല്ല: സാൻഡ്‌ബോക്സിൽ SMS അയയ്ക്കില്ല, പണം നീങ്ങില്ല.",
  termsTitle: "ഉപയോഗ നിബന്ധനകൾ",
  privacyTitle: "സ്വകാര്യതാ നയം",
  close: "അടയ്ക്കൂ",
};
export const at = (lang: LangCode, key: AuthKey): string =>
  lang === "ml" ? ml[key] : en[key];

const errorText = (lang: LangCode, error: string | null): string => {
  switch (error) {
    case "invalid_phone": return at(lang, "invalidPhone");
    case "consent_required": return at(lang, "consentRequired");
    case "otp_wrong": return at(lang, "otpWrong");
    case "otp_expired": return at(lang, "otpExpired");
    case "otp_locked": return at(lang, "otpLocked");
    case "otp_not_requested": return at(lang, "otpNotRequested");
    case "resend_too_soon": return at(lang, "resendTooSoon");
    case "account_disabled": return at(lang, "accountDisabled");
    case "privileged_login_requires_sms":
      return lang === "ml"
        ? "ജ്യോതിഷി/അഡ്മിൻ അക്കൗണ്ടുകൾക്ക് സാൻഡ്‌ബോക്സ് OTP ഉപയോഗിക്കാനാവില്ല. യഥാർത്ഥ SMS OTP ബന്ധിപ്പിക്കുന്നതുവരെ ഡെമോ പ്രിവ്യൂ ഉപയോഗിക്കൂ."
        : "Astrologer/admin accounts cannot use the sandbox OTP. Use demo preview until real SMS OTP is connected.";
    default: return t(lang, "errorRetry");
  }
};

const inputCls = "h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-base outline-none focus:border-[var(--gold)]";

export function useSession(token: string | null) {
  return useQuery({
    queryKey: ["session", token],
    queryFn: () => api.getSession({ token: token ?? "" }),
    enabled: Boolean(token),
  });
}

function LegalModal({ lang, kind, onClose }: { lang: LangCode; kind: "terms" | "privacy"; onClose: () => void }) {
  const terms = [
    "AstroMitra provides astrology consultations and calculated chart information for guidance and entertainment. Planetary positions are computed precisely (Lahiri sidereal); interpretations follow traditional Jyotish and do not guarantee outcomes, and are not a substitute for medical, legal or financial advice.",
    "Subscriptions (Mitra Jyoti, Mitra Nakshatra, Mitra Rajayoga) include monthly chat/call minutes as shown on the plan. Prices include 18% GST. You may cancel anytime; access continues until the period ends. Refunds for failed or duplicate payments are processed to the original payment method once live payments are enabled.",
    "Astrologers see only your display name (or anonymous name) and what you share in a session. Abusive behaviour, fraud or attempts to move payments off-platform may lead to account suspension.",
    "Sandbox notice: until live payment and SMS providers are connected, checkout and OTP are sandbox flows. No real money is charged and no SMS is sent in sandbox mode.",
  ];
  const privacy = [
    "We collect: your mobile number and name for your account; birth details you provide for kundli and readings; chats, call duration and recordings for your consultation, history and disputes; wallet, subscription and payment order records for billing; language and favourites for your preferences.",
    "We never collect: installed apps, contacts, precise location, or anything from other apps. Your phone number is never shown to astrologers.",
    "Data is kept until you delete it. You can export everything we store about you, delete individual kundlis and recordings, delete all your data, or delete your account from the Privacy and Profile screens.",
    "Payment card details are never stored by AstroMitra; live payments will be processed by Razorpay. OTPs are stored only as hashes and expire in 5 minutes; session tokens are stored only as hashes.",
  ];
  const lines = kind === "terms" ? terms : privacy;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 sm:items-center" role="dialog" aria-modal="true"
      aria-label={kind === "terms" ? at(lang, "termsTitle") : at(lang, "privacyTitle")}>
      <div className="reveal max-h-[86vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-6 pb-safe sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-xl font-extrabold">{kind === "terms" ? at(lang, "termsTitle") : at(lang, "privacyTitle")}</h2>
          <button type="button" onClick={onClose} aria-label={at(lang, "close")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)]">
            <X size={18} />
          </button>
        </div>
        <div className="mt-3 space-y-3 text-sm leading-relaxed text-[var(--dim)]">
          {lines.map((line) => <p key={line.slice(0, 24)}>{line}</p>)}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function LoginSheet({ lang, onClose, onSignedIn, showToast }: {
  lang: LangCode;
  onClose: () => void;
  onSignedIn: (token: string, account: Account) => void;
  showToast: (m: string) => void;
}) {
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [legal, setLegal] = useState<"terms" | "privacy" | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = window.setTimeout(() => setResendIn((v) => Math.max(0, v - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [resendIn]);

  const requestMut = useMutation({
    mutationFn: () => api.requestOtp({ phone: phone.trim(), consent }),
    onSuccess: (res) => {
      if (!res.ok) {
        setError(errorText(lang, res.error));
        if (res.resendAfterSec > 0) setResendIn(res.resendAfterSec);
        return;
      }
      setError("");
      setDemoCode(res.demoCode);
      setStep("otp");
      setResendIn(res.resendAfterSec);
    },
    onError: () => setError(t(lang, "errorRetry")),
  });
  const verifyMut = useMutation({
    mutationFn: () => api.verifyOtp({ phone: phone.trim(), code: code.trim(), name: name.trim(), consent }),
    onSuccess: (res) => {
      if (!res.ok || !res.token || !res.account) {
        setError(errorText(lang, res.error));
        return;
      }
      showToast(`🙏 ${at(lang, "welcome")}${res.account.name ? `, ${res.account.name}` : ""}`);
      onSignedIn(res.token, res.account);
    },
    onError: () => setError(t(lang, "errorRetry")),
  });

  return createPortal(
    <div className="fixed inset-0 z-[75] flex items-end justify-center bg-black/60 sm:items-center" role="dialog" aria-modal="true" aria-label={at(lang, "loginTitle")}>
      <div className="reveal w-full max-w-md rounded-t-3xl bg-[var(--surface)] p-6 pb-safe sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[22px] font-extrabold">{at(lang, "loginTitle")}</h2>
            <p className="mt-0.5 text-sm text-[var(--dim)]">{at(lang, "loginSub")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={at(lang, "close")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)]">
            <X size={18} />
          </button>
        </div>

        {step === "phone" ? (
          <form className="mt-5 grid gap-3" onSubmit={(e) => { e.preventDefault(); requestMut.mutate(); }}>
            <label className="grid gap-1.5 text-sm font-semibold">
              {at(lang, "mobile")}
              <span className="relative">
                <Phone size={17} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--gold-deep)]" aria-hidden />
                <input {...FIELDS.requestOtp.phone} aria-label={at(lang, "mobile")} inputMode="tel" autoComplete="tel" required
                  placeholder="+91 98765 43210" value={phone}
                  onChange={(e) => setPhone(e.target.value)} className={`${inputCls} pl-11`} />
              </span>
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">
              {at(lang, "yourNameOptional")}
              <input {...FIELDS.verifyOtp.name} aria-label={at(lang, "yourNameOptional")} autoComplete="name"
                value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </label>
            <label className="flex items-start gap-2.5 text-sm leading-snug">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}
                aria-label={at(lang, "consent")} className="mt-0.5 h-5 w-5 shrink-0 accent-[#9a7414]" />
              <span>{at(lang, "consent")}</span>
            </label>
            <p className="flex gap-3 text-sm font-bold">
              <button type="button" onClick={() => setLegal("terms")} aria-label={at(lang, "termsTitle")} className="text-[var(--gold-deep)] underline">
                {at(lang, "terms")}
              </button>
              <button type="button" onClick={() => setLegal("privacy")} aria-label={at(lang, "privacyTitle")} className="text-[var(--gold-deep)] underline">
                {at(lang, "privacyPolicy")}
              </button>
            </p>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
            <button type="submit" disabled={requestMut.isPending} aria-label={at(lang, "sendOtp")}
              className="btn-gold flex h-12 items-center justify-center gap-2 rounded-xl font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)] disabled:opacity-50">
              <KeyRound size={18} /> {requestMut.isPending ? t(lang, "loading") : at(lang, "sendOtp")}
            </button>
          </form>
        ) : (
          <form className="mt-5 grid gap-3" onSubmit={(e) => { e.preventDefault(); verifyMut.mutate(); }}>
            {demoCode && (
              <p role="status" className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm leading-snug text-amber-900 ring-1 ring-amber-300 dark:bg-amber-950 dark:text-amber-200">
                {at(lang, "sandboxOtp")} <b className="font-display text-lg tracking-[0.2em]">{demoCode}</b>
                <span className="mt-1 block text-xs">{at(lang, "sandboxOtpNote")}</span>
              </p>
            )}
            <label className="grid gap-1.5 text-sm font-semibold">
              {at(lang, "enterOtp")} · {phone}
              <input {...FIELDS.verifyOtp.code} aria-label={at(lang, "enterOtp")} inputMode="numeric" autoComplete="one-time-code"
                required placeholder="••••••" value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={`${inputCls} text-center font-display text-xl font-extrabold tracking-[0.35em]`} />
            </label>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
            <button type="submit" disabled={verifyMut.isPending || code.length !== 6} aria-label={at(lang, "verify")}
              className="btn-gold flex h-12 items-center justify-center gap-2 rounded-xl font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)] disabled:opacity-50">
              <BadgeCheck size={18} /> {verifyMut.isPending ? t(lang, "loading") : at(lang, "verify")}
            </button>
            <button type="button" disabled={resendIn > 0 || requestMut.isPending}
              onClick={() => requestMut.mutate()} aria-label={at(lang, "resend")}
              className="h-11 rounded-xl border border-[var(--border)] font-display text-sm font-bold disabled:opacity-50">
              {resendIn > 0 ? `${at(lang, "resendIn")} ${resendIn}s` : at(lang, "resend")}
            </button>
          </form>
        )}
      </div>
      {legal && <LegalModal lang={lang} kind={legal} onClose={() => setLegal(null)} />}
    </div>,
    document.body,
  );
}

export function AccountCard({ lang, token, account, onLogin, onSignedOut, showToast }: {
  lang: LangCode;
  token: string | null;
  account: Account | null;
  onLogin: () => void;
  onSignedOut: () => void;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [legal, setLegal] = useState<"terms" | "privacy" | null>(null);
  const logoutMut = useMutation({
    mutationFn: () => api.logout({ token: token ?? "" }),
    onSuccess: () => {
      onSignedOut();
      queryClient.invalidateQueries({ queryKey: ["state"] });
      showToast(at(lang, "logout"));
    },
    onError: () => showToast(t(lang, "errorRetry")),
  });
  const deleteMut = useMutation({
    mutationFn: () => api.deleteAccount({ token: token ?? "", confirm: true }),
    onSuccess: (res) => {
      if (!res.ok) { showToast(t(lang, "errorRetry")); return; }
      setConfirmDelete(false);
      onSignedOut();
      queryClient.invalidateQueries({ queryKey: ["state"] });
      showToast(t(lang, "dataDeleted"));
    },
    onError: () => showToast(t(lang, "errorRetry")),
  });

  return (
    <section className="card mt-4 p-5" aria-label={at(lang, "account")}>
      <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
        <ShieldCheck size={20} className="text-[var(--gold-deep)]" /> {at(lang, "account")}
      </h2>
      {account ? (
        <>
          <p className="mt-2 font-display text-xl font-extrabold">{account.name || at(lang, "signedInAs")}</p>
          <p className="text-sm text-[var(--dim)]">
            {account.phoneMasked} · {at(lang, "role")}: <b className="text-[var(--text)]">{account.role}</b>
            {account.astrologerId ? ` · ${account.astrologerId}` : ""}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={logoutMut.isPending} onClick={() => logoutMut.mutate()}
              aria-label={at(lang, "logout")}
              className="flex h-11 items-center gap-2 rounded-full border border-[var(--border)] px-5 font-display text-sm font-bold disabled:opacity-50">
              <LogOut size={16} /> {at(lang, "logout")}
            </button>
            <button type="button" onClick={() => setLegal("terms")} aria-label={at(lang, "termsTitle")}
              className="flex h-11 items-center gap-2 rounded-full border border-[var(--border)] px-5 font-display text-sm font-bold">
              <FileText size={16} /> {at(lang, "terms")}
            </button>
            <button type="button" onClick={() => setLegal("privacy")} aria-label={at(lang, "privacyTitle")}
              className="flex h-11 items-center gap-2 rounded-full border border-[var(--border)] px-5 font-display text-sm font-bold">
              <ShieldCheck size={16} /> {at(lang, "privacyPolicy")}
            </button>
            <button type="button" onClick={() => setConfirmDelete(true)} aria-label={at(lang, "deleteAccount")}
              className="flex h-11 items-center gap-2 rounded-full border border-red-500/60 px-5 font-display text-sm font-bold text-red-600">
              <Trash2 size={16} /> {at(lang, "deleteAccount")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{at(lang, "notSignedIn")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={onLogin} aria-label={at(lang, "loginTitle")}
              className="btn-gold flex h-11 items-center gap-2 rounded-full px-6 font-display text-sm font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)]">
              <Phone size={16} /> {at(lang, "login")}
            </button>
            <button type="button" onClick={() => setLegal("terms")} aria-label={at(lang, "termsTitle")}
              className="flex h-11 items-center gap-2 rounded-full border border-[var(--border)] px-5 font-display text-sm font-bold">
              <FileText size={16} /> {at(lang, "terms")}
            </button>
            <button type="button" onClick={() => setLegal("privacy")} aria-label={at(lang, "privacyTitle")}
              className="flex h-11 items-center gap-2 rounded-full border border-[var(--border)] px-5 font-display text-sm font-bold">
              <ShieldCheck size={16} /> {at(lang, "privacyPolicy")}
            </button>
          </div>
        </>
      )}
      {confirmDelete && createPortal(
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 px-4" role="dialog" aria-modal="true" aria-label={at(lang, "deleteAccount")}>
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-6">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950">
              <AlertTriangle size={24} />
            </span>
            <h2 className="mt-3 font-display text-lg font-extrabold">{at(lang, "deleteAccount")}</h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{at(lang, "deleteAccountBody")}</p>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} aria-label={t(lang, "cancel")}
                className="h-12 flex-1 rounded-xl border border-[var(--border)] font-display font-bold">
                {t(lang, "cancel")}
              </button>
              <button type="button" disabled={deleteMut.isPending} onClick={() => deleteMut.mutate()}
                aria-label={at(lang, "deleteAccount")}
                className="h-12 flex-1 rounded-xl bg-red-600 font-display font-bold text-white disabled:opacity-50">
                {deleteMut.isPending ? t(lang, "loading") : t(lang, "delete")}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
      {legal && <LegalModal lang={lang} kind={legal} onClose={() => setLegal(null)} />}
    </section>
  );
}

const inrPaise = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function invoiceText(order: PaymentOrder, account: Account | null): string {
  return [
    "AstroMitra — Tax Invoice (sandbox)",
    `Invoice: ${order.invoiceNo || `order ${order.id}`}`,
    `Date: ${new Date(order.paidAt ?? order.createdAt).toLocaleString("en-IN")}`,
    account ? `Billed to: ${account.name || "AstroMitra user"} (${account.phoneMasked})` : "Billed to: AstroMitra user",
    "",
    `${order.planName} · ${order.cycle} subscription`,
    `Base amount: ${inrPaise(order.basePaise)}`,
    `GST (18%): ${inrPaise(order.gstPaise)}`,
    `Total paid: ${inrPaise(order.amountPaise)}`,
    `Method: ${order.method.toUpperCase()} ${order.methodDetail}`,
    `Status: ${order.status} · Provider: ${order.provider}`,
    order.provider === "sandbox" ? "Sandbox payment — no real money moved. GSTIN to be added when the merchant account goes live." : "",
  ].filter(Boolean).join("\n");
}

export function PaymentOrdersCard({ lang, token, account }: {
  lang: LangCode; token: string | null; account: Account | null;
}) {
  const q = useQuery({
    queryKey: ["paymentOrders", token],
    queryFn: () => api.getPaymentOrders(token ? { token } : {}),
  });
  const orders = q.data?.orders ?? [];
  const statusLabel = (status: string) =>
    status === "paid" ? at(lang, "paid")
      : status === "pending" ? at(lang, "pending")
        : status === "failed" ? at(lang, "failed")
          : status === "refunded" ? at(lang, "refunded")
            : at(lang, "created");
  const download = (order: PaymentOrder) => {
    const url = URL.createObjectURL(new Blob([invoiceText(order, account)], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `astromitra-invoice-${order.invoiceNo || order.id}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  return (
    <section className="card mt-4 p-5" aria-label={at(lang, "payments")}>
      <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
        <ReceiptText size={20} className="text-[var(--gold-deep)]" /> {at(lang, "payments")}
      </h2>
      {q.isPending ? (
        <p className="mt-2 text-sm text-[var(--dim)]">{t(lang, "loading")}</p>
      ) : orders.length === 0 ? (
        <p className="mt-1.5 text-sm text-[var(--dim)]">{at(lang, "paymentsEmpty")}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {orders.map((order) => (
            <li key={order.id} className="rounded-2xl border border-[var(--border)] p-3.5">
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold">
                    {order.planName} <span className="text-sm font-normal text-[var(--dim)]">· {order.cycle}</span>
                  </p>
                  <p className="text-xs text-[var(--dim)]">
                    {order.invoiceNo ? `${at(lang, "invoice")} ${order.invoiceNo} · ` : ""}
                    {new Date(order.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                    {" · "}{order.method.toUpperCase()} {order.methodDetail}
                  </p>
                  <p className="mt-1 text-xs text-[var(--dim)]">
                    {inrPaise(order.basePaise)} + GST {inrPaise(order.gstPaise)} = <b className="text-[var(--text)]">{inrPaise(order.amountPaise)}</b>
                    {order.provider === "sandbox" ? ` · ${at(lang, "sandboxPayment")}` : ""}
                  </p>
                  {order.failureReason && <p className="mt-1 text-xs text-red-600">{order.failureReason}</p>}
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                  order.status === "paid" ? "bg-emerald-600 text-white"
                    : order.status === "pending" ? "bg-amber-500 text-white"
                      : order.status === "refunded" ? "bg-sky-600 text-white"
                        : order.status === "failed" ? "bg-red-600 text-white"
                          : "bg-[var(--surface2)]"
                }`}>
                  {statusLabel(order.status)}
                </span>
              </div>
              {order.status === "paid" || order.status === "refunded" ? (
                <button type="button" onClick={() => download(order)}
                  aria-label={`${at(lang, "downloadInvoice")} ${order.invoiceNo || order.id}`}
                  className="mt-2.5 flex h-10 items-center gap-2 rounded-full border border-[var(--gold)] px-4 font-display text-sm font-bold text-[var(--gold-deep)]">
                  <Download size={15} /> {at(lang, "downloadInvoice")}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function GoLiveCard({ lang }: { lang: LangCode }) {
  const items: Array<[string, string[]]> = [
    ["1 · OTP / SMS login", [
      "MSG91 account (or Twilio / Firebase Auth): auth key, sender ID, DLT-approved OTP template ID (India DLT registration required).",
      "Then requestOtp sends the code by SMS and stops returning the demo code; expiry, attempts and hashed sessions already work.",
    ]],
    ["2 · Payments (Razorpay)", [
      "Razorpay merchant account with KYC, GSTIN and settlement bank account.",
      "Credentials needed: Razorpay Key ID, Key Secret, and Webhook Secret (server-side only, never in the app).",
      "Enable UPI, cards and netbanking on the merchant account; set the webhook URL to the paymentWebhook endpoint and verify signatures before activating plans.",
      "Add GSTIN + registered address to invoices; enable auto-renewal mandates (UPI Autopay / cards) for subscriptions.",
    ]],
    ["3 · Accounts & data", [
      "Assign astrologer/admin roles from Admin → Accounts & payments after each person signs in once with their mobile.",
      "Move to a production backend with per-account data partitioning (profile, kundlis, wallet per account) before public launch; this Space keeps one owner profile dataset.",
      "Privacy policy + terms URLs on a public domain, grievance officer contact (IT Rules), and a support email.",
    ]],
    ["4 · App stores", [
      "Google Play Console account (₹/$ one-time) and Apple Developer Program (annual) for store release.",
      "Play Data Safety + App Privacy declarations matching the in-app Permission Receipt.",
    ]],
  ];
  return (
    <section className="card mt-4 p-5" aria-label={at(lang, "goLive")}>
      <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
        <Check size={20} className="text-emerald-600" /> {at(lang, "goLive")}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{at(lang, "goLiveSub")}</p>
      <div className="mt-4 space-y-4">
        {items.map(([title, lines]) => (
          <div key={title}>
            <h3 className="font-display font-bold">{title}</h3>
            <ul className="mt-1.5 space-y-1.5 text-sm leading-snug text-[var(--dim)]">
              {lines.map((line) => (
                <li key={line.slice(0, 32)} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--gold)]" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
