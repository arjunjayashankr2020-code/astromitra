import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, BadgeCheck, Banknote, BarChart3, Check, ClipboardCheck, EyeOff,
  Crown, FileText, IndianRupee, Languages, LayoutDashboard, MessageCircle, Phone, Target, TrendingUp,
  ScrollText, Settings2, ShieldCheck, Sparkles, Star, Trash2, UserCheck, Users, X,
} from "lucide-react";
import { actionFields } from "./local/fields";
import type { Actions } from "../server/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
import {
  LANGUAGES, PLANS, REVENUE_TARGET, mrrNeededCr, subscribersNeeded, weightedArpu,
  type Astrologer, type LangCode,
} from "../server/catalog";
import { t } from "./i18n";

type PanelState = ApiResponse<typeof api, "getPanelState">;
export type Role = "user" | "astrologer" | "admin";

const en = {
  user: "User", astrologer: "Astrologer", admin: "Admin", demoMode: "Demo mode",
  dashboard: "Dashboard", overview: "Overview", requests: "Requests", sessions: "Sessions",
  reviews: "Reviews", earnings: "Earnings", payouts: "Payouts", profilePricing: "Profile & top-up rate",
  approvals: "Approvals", disputes: "Disputes", moderation: "Moderation",
  settingsContent: "Settings & content", privacyAudit: "Privacy audit", supply: "Language supply",
  youAreOnline: "You are online", youAreOffline: "You are offline",
  onlineSub: "Seekers can start chat & call with you now.", offlineSub: "You are hidden from chat & call. Go online to receive requests.",
  goOnline: "Go online", goOffline: "Go offline",
  todayEarnings: "Today's earnings", pendingPayout: "Pending payout", paidOut: "Paid out",
  accept: "Accept", reject: "Reject", approve: "Approve", refund: "Refund",
  dismiss: "Dismiss", takeAction: "Take action", payNow: "Pay now",
  pending: "Pending", paid: "Paid", open: "Open", published: "Published", draft: "Draft",
  save: "Save", pricePerMin: "Extra-minute top-up rate", languages: "Languages",
  specialisations: "Specialisations", verification: "Verification", verified: "Verified",
  commission: "Platform share of subscription pool", freeMinutes: "Free trial minutes",
  minPrice: "Min top-up rate ₹/min", maxPrice: "Max top-up rate ₹/min", content: "Content",
  addContent: "Add content", title: "Title", body: "Body", sponsored: "Sponsored (labelled)",
  idProof: "Government ID verified", credentials: "Credentials / lineage checked",
  interview: "Live interview passed", bank: "Bank & PAN verified",
  privacyTraining: "Privacy training completed",
  privacyNoteAstro: "You see only the seeker's display name and what they share in this session. Phone numbers, installed apps and past chats are never shown to astrologers.",
  noRequests: "No pending requests. New chat/call requests appear here instantly.",
  waiting: "waiting", sharedInSession: "Shared in session", nothingShared: "Nothing shared yet",
  gross: "Session value", net: "Pool share", afterCommission: "subscription-pool share",
  activeAstrologers: "Guruji (only astrologer)", revenue: "Revenue (this app)", refunds: "Refunds issued",
  totalSessions: "Sessions (this app)", orders: "Store orders", walletLiability: "Top-up wallet held",
  checklistIncomplete: "Complete every verification item before approving.",
  savedMsg: "Saved", actingAs: "Acting as (demo)", newAstrologers: "Applications (not customer-facing)",
  supplySub: "Kerala Malayalam edition: Guruji is the only customer-facing astrologer and speaks only Malayalam.",
  auditSub: "Every data export, delete, recording access and admin action is logged here. Entries carry no personal details.",
  contentSub: "Horoscope and remedy content. Sponsored items are always labelled in the user app and never change rankings.",
  settingsSub: "These settings drive the subscription pool split, trial minutes, top-up rates and payouts.",
  disputeSub: "Refunding credits the seeker's wallet instantly and is written to the audit log.",
  moderationSub: "Fraud and safety flags from chats and live sessions.",
  approvalsSub: "Applications are reviewed here; customers see and speak only with Guruji. Plan sessions pay from the subscription pool, extra minutes at the top-up rate.",
  earningsSub: "Your share of the subscription pool, by session minutes and ratings, plus top-up share and quality bonuses. Payouts settle to the verified bank account.",
  profileSub: "Top-up rate, languages and specialisations update your user-app card instantly. Included plan minutes pay from the subscription pool.",
  avgRating: "Avg rating", sessionsToday: "Sessions today", rating: "Rating",
  horoscope: "Horoscope", remedy: "Remedy", delete: "Delete", edit: "Edit",
  severity: "Severity", decided: "Decided", checklist: "Verification checklist",
  priceRange: "Allowed range", yourShare: "Your pool share",
  subscriptions: "Subscriptions", subscribers: "Paying subscribers", mrr: "MRR", arr: "ARR run-rate",
  arpu: "ARPU / month", churn: "Churn", targetTracker: "₹1,300 Cr target tracker",
  targetSub: "Planning model at 50% Jyoti / 35% Nakshatra / 15% Rajayoga mix. Monthly billing, before churn, refunds and GST; store and top-up revenue extra.",
  mrrNeeded: "MRR needed", subsNeeded: "Subscribers needed", weightedArpu: "Weighted ARPU",
  liveInApp: "Live in this app", scenario: "Scenario: paying subscribers",
  projectedArr: "Projected annual revenue", ofTarget: "of ₹1,300 Cr target",
  poolShare: "Subscription-pool share", poolSub: "Plan sessions are paid from the subscription pool by minutes and ratings; extra minutes add top-up share. Monthly quality bonuses reward 5-star sessions.",
  subscriptionRevenue: "Subscription revenue", topupRevenue: "Top-up revenue",
  accountsPayments: "Accounts & payments",
  accountsSub: "People sign in with mobile OTP as users. Assign astrologer/admin roles here; panel access is then enforced server-side by the signed-in account's role.",
  paymentsSub: "Subscription payment orders (sandbox until Razorpay is connected). Refunding marks the order refunded and cancels the linked plan.",
  noAccounts: "No accounts yet. Ask the person to log in once with their mobile number, then assign their role here.",
  noPayments: "No payment orders yet.",
  roleUser: "User", roleAstrologer: "Astrologer", roleAdmin: "Admin",
  feedbackInbox: "Friend feedback",
  feedbackSub: "Reviews from friends who opened the shared demo link. Guests see a clean demo partition only — no panels, no login, sandbox payments — and their activity never touches your data or these KPIs.",
  feedbackEmpty: "No friend feedback yet. Share the demo link and reviews will land here.",
  feedbackAvg: "Average rating", feedbackTotal: "Reviews",
  wouldPay: "Would pay", likedLabel: "Liked", confusedLabel: "Confused by",
  tierInterest: "Plan interest",
};
export type PanelKey = keyof typeof en;
type PanelDict = Partial<Record<PanelKey, string>>;

const hi: PanelDict = {
  user: "उपयोगकर्ता", astrologer: "ज्योतिषी", admin: "एडमिन", demoMode: "डेमो मोड",
  dashboard: "डैशबोर्ड", overview: "अवलोकन", requests: "अनुरोध", sessions: "सत्र", reviews: "समीक्षाएँ",
  earnings: "कमाई", payouts: "भुगतान", profilePricing: "प्रोफ़ाइल व कीमत", approvals: "स्वीकृतियाँ",
  disputes: "विवाद", moderation: "मॉडरेशन", settingsContent: "सेटिंग व सामग्री", privacyAudit: "गोपनीयता ऑडिट",
  supply: "भाषा आपूर्ति", youAreOnline: "आप ऑनलाइन हैं", youAreOffline: "आप ऑफ़लाइन हैं",
  goOnline: "ऑनलाइन जाएँ", goOffline: "ऑफ़लाइन जाएँ", todayEarnings: "आज की कमाई",
  pendingPayout: "लंबित भुगतान", paidOut: "भुगतान हुआ", accept: "स्वीकार करें", reject: "अस्वीकार करें",
  approve: "मंज़ूर करें", refund: "रिफ़ंड", dismiss: "ख़ारिज करें", takeAction: "कार्रवाई करें",
  payNow: "अभी भुगतान करें", pending: "लंबित", paid: "भुगतान हुआ", open: "खुला",
  published: "प्रकाशित", draft: "ड्राफ़्ट", save: "सहेजें", pricePerMin: "प्रति मिनट कीमत",
  languages: "भाषाएँ", specialisations: "विशेषज्ञता", verification: "सत्यापन", verified: "सत्यापित",
  commission: "प्लेटफ़ॉर्म कमीशन", freeMinutes: "पहले सत्र के मुफ़्त मिनट", content: "सामग्री",
  addContent: "सामग्री जोड़ें", title: "शीर्षक", body: "विवरण", sponsored: "प्रायोजित (चिह्नित)",
  savedMsg: "सहेजा गया", actingAs: "इस रूप में (डेमो)", avgRating: "औसत रेटिंग",
  sessionsToday: "आज के सत्र", rating: "रेटिंग", delete: "डिलीट", edit: "बदलें",
};
const ml: PanelDict = {
  user: "ഉപയോക്താവ്", astrologer: "ജ്യോതിഷി", admin: "അഡ്മിൻ", demoMode: "ഡെമോ മോഡ്",
  dashboard: "ഡാഷ്‌ബോർഡ്", overview: "അവലോകനം", requests: "അഭ്യർത്ഥനകൾ", sessions: "സെഷനുകൾ",
  reviews: "അവലോകനങ്ങൾ", earnings: "വരുമാനം", payouts: "പേയ്‌മെന്റുകൾ", profilePricing: "പ്രൊഫൈലും വിലയും",
  approvals: "അംഗീകാരങ്ങൾ", disputes: "തർക്കങ്ങൾ", moderation: "മോഡറേഷൻ",
  settingsContent: "ക്രമീകരണങ്ങളും ഉള്ളടക്കവും", privacyAudit: "സ്വകാര്യതാ ഓഡിറ്റ്", supply: "ഭാഷാ ലഭ്യത",
  youAreOnline: "നിങ്ങൾ ഓൺലൈനാണ്", youAreOffline: "നിങ്ങൾ ഓഫ്‌ലൈനാണ്",
  goOnline: "ഓൺലൈൻ പോകുക", goOffline: "ഓഫ്‌ലൈൻ പോകുക", todayEarnings: "ഇന്നത്തെ വരുമാനം",
  pendingPayout: "തീർപ്പാക്കാത്ത പേയ്‌മെന്റ്", accept: "സ്വീകരിക്കുക", reject: "നിരസിക്കുക",
  approve: "അംഗീകരിക്കുക", refund: "റീഫണ്ട്", dismiss: "ഒഴിവാക്കുക", takeAction: "നടപടിയെടുക്കുക",
  payNow: "ഇപ്പോൾ നൽകുക", pending: "തീർപ്പാക്കാനുണ്ട്", paid: "നൽകി", open: "തുറന്നത്",
  published: "പ്രസിദ്ധീകരിച്ചു", draft: "ഡ്രാഫ്റ്റ്", save: "സംരക്ഷിക്കുക", pricePerMin: "മിനിറ്റിന് വില",
  languages: "ഭാഷകൾ", specialisations: "പ്രത്യേകതകൾ", verification: "സ്ഥിരീകരണം", verified: "സ്ഥിരീകരിച്ചു",
  savedMsg: "സംരക്ഷിച്ചു", actingAs: "ആയി പ്രവർത്തിക്കുന്നു (ഡെമോ)", avgRating: "ശരാശരി റേറ്റിംഗ്",
  accountsPayments: "അക്കൗണ്ടുകളും പേയ്‌മെന്റുകളും",
  accountsSub: "ആളുകൾ മൊബൈൽ OTP ഉപയോഗിച്ച് ഉപയോക്താക്കളായി ലോഗിൻ ചെയ്യുന്നു. ജ്യോതിഷി/അഡ്മിൻ റോളുകൾ ഇവിടെ നൽകൂ; പാനൽ പ്രവേശനം ലോഗിൻ ചെയ്ത അക്കൗണ്ടിന്റെ റോൾ അനുസരിച്ച് സെർവറിൽ നടപ്പാക്കും.",
  paymentsSub: "സബ്‌സ്‌ക്രിപ്ഷൻ പേയ്‌മെന്റ് ഓർഡറുകൾ (Razorpay ബന്ധിപ്പിക്കുന്നതുവരെ സാൻഡ്‌ബോക്സ്). റീഫണ്ട് ചെയ്താൽ ഓർഡർ റീഫണ്ട് ആയി അടയാളപ്പെടുത്തി പ്ലാൻ റദ്ദാക്കും.",
  noAccounts: "ഇതുവരെ അക്കൗണ്ടുകളില്ല. ആ വ്യക്തിയോട് മൊബൈൽ നമ്പർ ഉപയോഗിച്ച് ഒരിക്കൽ ലോഗിൻ ചെയ്യാൻ പറയൂ, പിന്നെ റോൾ നൽകൂ.",
  noPayments: "ഇതുവരെ പേയ്‌മെന്റ് ഓർഡറുകളില്ല.",
  roleUser: "ഉപയോക്താവ്", roleAstrologer: "ജ്യോതിഷി", roleAdmin: "അഡ്മിൻ",
  sessionsToday: "ഇന്നത്തെ സെഷനുകൾ", rating: "റേറ്റിംഗ്", delete: "ഇല്ലാതാക്കുക", edit: "തിരുത്തുക",
};
const ta: PanelDict = {
  user: "பயனர்", astrologer: "ஜோதிடர்", admin: "நிர்வாகி", demoMode: "டெமோ பயன்முறை",
  dashboard: "டாஷ்போர்டு", overview: "கண்ணோட்டம்", requests: "கோரிக்கைகள்", sessions: "அமர்வுகள்",
  reviews: "மதிப்புரைகள்", earnings: "வருவாய்", payouts: "கொடுப்பனவுகள்", profilePricing: "சுயவிவரம் & விலை",
  approvals: "ஒப்புதல்கள்", disputes: "சர்ச்சைகள்", moderation: "மதிப்பீடு",
  settingsContent: "அமைப்புகள் & உள்ளடக்கம்", privacyAudit: "தனியுரிமை தணிக்கை", supply: "மொழி வழங்கல்",
  youAreOnline: "நீங்கள் ஆன்லைனில் உள்ளீர்கள்", youAreOffline: "நீங்கள் ஆஃப்லைனில் உள்ளீர்கள்",
  goOnline: "ஆன்லைன் செல்க", goOffline: "ஆஃப்லைன் செல்க", todayEarnings: "இன்றைய வருவாய்",
  pendingPayout: "நிலுவை கொடுப்பனவு", accept: "ஏற்கவும்", reject: "நிராகரிக்கவும்",
  approve: "ஒப்புதல்", refund: "பணத்தைத் திருப்பு", dismiss: "நிராகரி", takeAction: "நடவடிக்கை எடு",
  payNow: "இப்போது செலுத்து", pending: "நிலுவையில்", paid: "செலுத்தப்பட்டது", open: "திறந்தது",
  published: "வெளியிடப்பட்டது", draft: "வரைவு", save: "சேமி", pricePerMin: "நிமிட விலை",
  languages: "மொழிகள்", specialisations: "சிறப்புகள்", verification: "சரிபார்ப்பு", verified: "சரிபார்க்கப்பட்டது",
  savedMsg: "சேமிக்கப்பட்டது", actingAs: "ஆக செயல்படுகிறீர்கள் (டெமோ)", avgRating: "சராசரி மதிப்பீடு",
  sessionsToday: "இன்றைய அமர்வுகள்", rating: "மதிப்பீடு", delete: "நீக்கு", edit: "திருத்து",
};
const te: PanelDict = {
  user: "వినియోగదారు", astrologer: "జ్యోతిష్కుడు", admin: "అడ్మిన్", demoMode: "డెమో మోడ్",
  dashboard: "డాష్‌బోర్డ్", overview: "అవలోకనం", requests: "అభ్యర్థనలు", sessions: "సెషన్లు",
  reviews: "సమీక్షలు", earnings: "ఆదాయం", payouts: "చెల్లింపులు", profilePricing: "ప్రొఫైల్ & ధర",
  approvals: "ఆమోదాలు", disputes: "వివాదాలు", moderation: "మోడరేషన్",
  settingsContent: "సెట్టింగ్‌లు & కంటెంట్", privacyAudit: "గోప్యతా ఆడిట్", supply: "భాషా సరఫరా",
  youAreOnline: "మీరు ఆన్‌లైన్‌లో ఉన్నారు", youAreOffline: "మీరు ఆఫ్‌లైన్‌లో ఉన్నారు",
  goOnline: "ఆన్‌లైన్ వెళ్లండి", goOffline: "ఆఫ్‌లైన్ వెళ్లండి", todayEarnings: "నేటి ఆదాయం",
  pendingPayout: "పెండింగ్ చెల్లింపు", accept: "అంగీకరించండి", reject: "తిరస్కరించండి",
  approve: "ఆమోదించండి", refund: "రీఫండ్", dismiss: "కొట్టివేయండి", takeAction: "చర్య తీసుకోండి",
  payNow: "ఇప్పుడే చెల్లించండి", pending: "పెండింగ్", paid: "చెల్లించబడింది", open: "తెరిచి ఉంది",
  published: "ప్రచురించబడింది", draft: "డ్రాఫ్ట్", save: "సేవ్ చేయండి", pricePerMin: "నిమిషానికి ధర",
  languages: "భాషలు", specialisations: "ప్రత్యేకతలు", verification: "ధృవీకరణ", verified: "ధృవీకరించబడింది",
  savedMsg: "సేవ్ అయింది", actingAs: "గా వ్యవహరిస్తున్నారు (డెమో)", avgRating: "సగటు రేటింగ్",
  sessionsToday: "నేటి సెషన్లు", rating: "రేటింగ్", delete: "తొలగించండి", edit: "మార్చండి",
};
const kn: PanelDict = {
  user: "ಬಳಕೆದಾರ", astrologer: "ಜ್ಯೋತಿಷಿ", admin: "ಅಡ್ಮಿನ್", demoMode: "ಡೆಮೊ ಮೋಡ್",
  dashboard: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್", overview: "ಅವಲೋಕನ", requests: "ವಿನಂತಿಗಳು", sessions: "ಅಧಿವೇಶನಗಳು",
  reviews: "ವಿಮರ್ಶೆಗಳು", earnings: "ಗಳಿಕೆ", payouts: "ಪಾವತಿಗಳು", profilePricing: "ಪ್ರೊಫೈಲ್ & ಬೆಲೆ",
  approvals: "ಅನುಮೋದನೆಗಳು", disputes: "ವಿವಾದಗಳು", moderation: "ಮಾಡರೇಶನ್",
  settingsContent: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು & ವಿಷಯ", privacyAudit: "ಗೌಪ್ಯತೆ ಆಡಿಟ್", supply: "ಭಾಷಾ ಪೂರೈಕೆ",
  youAreOnline: "ನೀವು ಆನ್‌ಲೈನ್‌ನಲ್ಲಿದ್ದೀರಿ", youAreOffline: "ನೀವು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದ್ದೀರಿ",
  goOnline: "ಆನ್‌ಲೈನ್ ಹೋಗಿ", goOffline: "ಆಫ್‌ಲೈನ್ ಹೋಗಿ", todayEarnings: "ಇಂದಿನ ಗಳಿಕೆ",
  pendingPayout: "ಬಾಕಿ ಪಾವತಿ", accept: "ಸ್ವೀಕರಿಸಿ", reject: "ತಿರಸ್ಕರಿಸಿ",
  approve: "ಅನುಮೋದಿಸಿ", refund: "ಮರುಪಾವತಿ", dismiss: "ವಜಾಗೊಳಿಸಿ", takeAction: "ಕ್ರಮ ತೆಗೆದುಕೊಳ್ಳಿ",
  payNow: "ಈಗ ಪಾವತಿಸಿ", pending: "ಬಾಕಿ", paid: "ಪಾವತಿಸಲಾಗಿದೆ", open: "ತೆರೆದಿದೆ",
  published: "ಪ್ರಕಟಿಸಲಾಗಿದೆ", draft: "ಕರಡು", save: "ಉಳಿಸಿ", pricePerMin: "ನಿಮಿಷಕ್ಕೆ ಬೆಲೆ",
  languages: "ಭಾಷೆಗಳು", specialisations: "ವಿಶೇಷತೆಗಳು", verification: "ಪರಿಶೀಲನೆ", verified: "ಪರಿಶೀಲಿಸಲಾಗಿದೆ",
  savedMsg: "ಉಳಿಸಲಾಗಿದೆ", actingAs: "ಆಗಿ ವರ್ತಿಸುತ್ತಿದ್ದೀರಿ (ಡೆಮೊ)", avgRating: "ಸರಾಸರಿ ರೇಟಿಂಗ್",
  sessionsToday: "ಇಂದಿನ ಅಧಿವೇಶನಗಳು", rating: "ರೇಟಿಂಗ್", delete: "ಅಳಿಸಿ", edit: "ತಿದ್ದು",
};
const bn: PanelDict = {
  user: "ব্যবহারকারী", astrologer: "জ্যোতিষী", admin: "অ্যাডমিন", demoMode: "ডেমো মোড",
  dashboard: "ড্যাশবোর্ড", overview: "সারসংক্ষেপ", requests: "অনুরোধ", sessions: "সেশন",
  reviews: "পর্যালোচনা", earnings: "আয়", payouts: "পেমেন্ট", profilePricing: "প্রোফাইল ও মূল্য",
  approvals: "অনুমোদন", disputes: "বিরোধ", moderation: "মডারেশন",
  settingsContent: "সেটিংস ও বিষয়বস্তু", privacyAudit: "গোপনীয়তা অডিট", supply: "ভাষা সরবরাহ",
  youAreOnline: "আপনি অনলাইনে আছেন", youAreOffline: "আপনি অফলাইনে আছেন",
  goOnline: "অনলাইনে যান", goOffline: "অফলাইনে যান", todayEarnings: "আজকের আয়",
  pendingPayout: "বকেয়া পেমেন্ট", accept: "গ্রহণ করুন", reject: "প্রত্যাখ্যান করুন",
  approve: "অনুমোদন করুন", refund: "ফেরত দিন", dismiss: "খারিজ করুন", takeAction: "ব্যবস্থা নিন",
  payNow: "এখনই দিন", pending: "বকেয়া", paid: "দেওয়া হয়েছে", open: "খোলা",
  published: "প্রকাশিত", draft: "খসড়া", save: "সংরক্ষণ করুন", pricePerMin: "প্রতি মিনিটের মূল্য",
  languages: "ভাষা", specialisations: "বিশেষত্ব", verification: "যাচাইকরণ", verified: "যাচাইকৃত",
  savedMsg: "সংরক্ষিত", actingAs: "হিসেবে কাজ করছেন (ডেমো)", avgRating: "গড় রেটিং",
  sessionsToday: "আজকের সেশন", rating: "রেটিং", delete: "মুছুন", edit: "সম্পাদনা",
};
const mr: PanelDict = {
  user: "वापरकर्ता", astrologer: "ज्योतिषी", admin: "अॅडमिन", demoMode: "डेमो मोड",
  dashboard: "डॅशबोर्ड", overview: "आढावा", requests: "विनंत्या", sessions: "सत्रे",
  reviews: "परीक्षणे", earnings: "कमाई", payouts: "देयके", profilePricing: "प्रोफाइल व किंमत",
  approvals: "मंजुरी", disputes: "वाद", moderation: "मॉडरेशन",
  settingsContent: "सेटिंग्ज व मजकूर", privacyAudit: "गोपनीयता ऑडिट", supply: "भाषा पुरवठा",
  youAreOnline: "तुम्ही ऑनलाइन आहात", youAreOffline: "तुम्ही ऑफलाइन आहात",
  goOnline: "ऑनलाइन जा", goOffline: "ऑफलाइन जा", todayEarnings: "आजची कमाई",
  pendingPayout: "प्रलंबित देयक", accept: "स्वीकारा", reject: "नाकारा",
  approve: "मंजूर करा", refund: "परतावा", dismiss: "फेटाळा", takeAction: "कारवाई करा",
  payNow: "आत्ताच द्या", pending: "प्रलंबित", paid: "दिले", open: "खुले",
  published: "प्रकाशित", draft: "मसुदा", save: "जतन करा", pricePerMin: "प्रति मिनिट किंमत",
  languages: "भाषा", specialisations: "विशेषता", verification: "पडताळणी", verified: "पडताळलेले",
  savedMsg: "जतन झाले", actingAs: "म्हणून काम करत आहात (डेमो)", avgRating: "सरासरी रेटिंग",
  sessionsToday: "आजची सत्रे", rating: "रेटिंग", delete: "हटवा", edit: "बदला",
};
const gu: PanelDict = {
  user: "વપરાશકર્તા", astrologer: "જ્યોતિષી", admin: "એડમિન", demoMode: "ડેમો મોડ",
  dashboard: "ડેશબોર્ડ", overview: "ઝાંખી", requests: "વિનંતીઓ", sessions: "સત્રો",
  reviews: "સમીક્ષાઓ", earnings: "કમાણી", payouts: "ચુકવણીઓ", profilePricing: "પ્રોફાઇલ અને કિંમત",
  approvals: "મંજૂરીઓ", disputes: "વિવાદો", moderation: "મોડરેશન",
  settingsContent: "સેટિંગ્સ અને સામગ્રી", privacyAudit: "ગોપનીયતા ઓડિટ", supply: "ભાષા પુરવઠો",
  youAreOnline: "તમે ઓનલાઇન છો", youAreOffline: "તમે ઓફલાઇન છો",
  goOnline: "ઓનલાઇન જાઓ", goOffline: "ઓફલાઇન જાઓ", todayEarnings: "આજની કમાણી",
  pendingPayout: "બાકી ચુકવણી", accept: "સ્વીકારો", reject: "નકારો",
  approve: "મંજૂર કરો", refund: "રિફંડ", dismiss: "રદ કરો", takeAction: "પગલાં લો",
  payNow: "હમણાં ચૂકવો", pending: "બાકી", paid: "ચૂકવ્યું", open: "ખુલ્લું",
  published: "પ્રકાશિત", draft: "ડ્રાફ્ટ", save: "સાચવો", pricePerMin: "પ્રતિ મિનિટ કિંમત",
  languages: "ભાષાઓ", specialisations: "વિશેષતાઓ", verification: "ચકાસણી", verified: "ચકાસાયેલ",
  savedMsg: "સાચવ્યું", actingAs: "તરીકે કામ કરો છો (ડેમો)", avgRating: "સરેરાશ રેટિંગ",
  sessionsToday: "આજના સત્રો", rating: "રેટિંગ", delete: "કાઢી નાખો", edit: "બદલો",
};
const pa: PanelDict = {
  user: "ਵਰਤੋਂਕਾਰ", astrologer: "ਜੋਤਸ਼ੀ", admin: "ਐਡਮਿਨ", demoMode: "ਡੈਮੋ ਮੋਡ",
  dashboard: "ਡੈਸ਼ਬੋਰਡ", overview: "ਸੰਖੇਪ", requests: "ਬੇਨਤੀਆਂ", sessions: "ਸੈਸ਼ਨ",
  reviews: "ਸਮੀਖਿਆਵਾਂ", earnings: "ਕਮਾਈ", payouts: "ਭੁਗਤਾਨ", profilePricing: "ਪ੍ਰੋਫ਼ਾਈਲ ਤੇ ਕੀਮਤ",
  approvals: "ਮਨਜ਼ੂਰੀਆਂ", disputes: "ਵਿਵਾਦ", moderation: "ਮਾਡਰੇਸ਼ਨ",
  settingsContent: "ਸੈਟਿੰਗਾਂ ਤੇ ਸਮੱਗਰੀ", privacyAudit: "ਗੋਪਨੀਯਤਾ ਆਡਿਟ", supply: "ਭਾਸ਼ਾ ਸਪਲਾਈ",
  youAreOnline: "ਤੁਸੀਂ ਔਨਲਾਈਨ ਹੋ", youAreOffline: "ਤੁਸੀਂ ਔਫਲਾਈਨ ਹੋ",
  goOnline: "ਔਨਲਾਈਨ ਜਾਓ", goOffline: "ਔਫਲਾਈਨ ਜਾਓ", todayEarnings: "ਅੱਜ ਦੀ ਕਮਾਈ",
  pendingPayout: "ਬਕਾਇਆ ਭੁਗਤਾਨ", accept: "ਮਨਜ਼ੂਰ ਕਰੋ", reject: "ਰੱਦ ਕਰੋ",
  approve: "ਮਨਜ਼ੂਰੀ ਦਿਓ", refund: "ਰਿਫੰਡ", dismiss: "ਖਾਰਜ ਕਰੋ", takeAction: "ਕਾਰਵਾਈ ਕਰੋ",
  payNow: "ਹੁਣੇ ਭੁਗਤਾਨ ਕਰੋ", pending: "ਬਕਾਇਆ", paid: "ਭੁਗਤਾਨ ਹੋਇਆ", open: "ਖੁੱਲ੍ਹਾ",
  published: "ਪ੍ਰਕਾਸ਼ਿਤ", draft: "ਡਰਾਫਟ", save: "ਸੰਭਾਲੋ", pricePerMin: "ਪ੍ਰਤੀ ਮਿੰਟ ਕੀਮਤ",
  languages: "ਭਾਸ਼ਾਵਾਂ", specialisations: "ਮੁਹਾਰਤਾਂ", verification: "ਤਸਦੀਕ", verified: "ਤਸਦੀਕਸ਼ੁਦਾ",
  savedMsg: "ਸੰਭਾਲਿਆ", actingAs: "ਵਜੋਂ ਕੰਮ ਕਰ ਰਹੇ ਹੋ (ਡੈਮੋ)", avgRating: "ਔਸਤ ਰੇਟਿੰਗ",
  sessionsToday: "ਅੱਜ ਦੇ ਸੈਸ਼ਨ", rating: "ਰੇਟਿੰਗ", delete: "ਮਿਟਾਓ", edit: "ਬਦਲੋ",
};

const PANEL_STRINGS: Record<LangCode, PanelDict> = { en, hi, ml, ta, te, kn, bn, mr, gu, pa };
export const pt = (lang: LangCode, key: PanelKey): string => PANEL_STRINGS[lang]?.[key] ?? en[key];

const langNative = (code: string) => LANGUAGES.find((l) => l.code === code)?.native ?? code;
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const ago = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  return hrs < 24 ? `${hrs}h` : `${Math.round(hrs / 24)}d`;
};
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

function usePanel(showToast: (m: string) => void, lang: LangCode, token: string | null) {
  const queryClient = useQueryClient();
  const q = useQuery({
    queryKey: ["panel", token],
    queryFn: () => api.getPanelState(token ? { sessionToken: token } : {}),
  });
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["panel"] });
    queryClient.invalidateQueries({ queryKey: ["state"] });
  };
  const onError = () => showToast(t(lang, "errorRetry"));
  return { q, invalidate, onError };
}

function Tabs<T extends string>({ tabs, value, onChange }: {
  tabs: Array<{ key: T; label: string; icon: typeof LayoutDashboard; badge?: number }>;
  value: T; onChange: (k: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="tablist">
      {tabs.map(({ key, label, icon: Icon, badge }) => (
        <button
          key={key} type="button" role="tab" aria-selected={value === key} aria-label={label}
          onClick={() => onChange(key)}
          className={`relative flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ${
            value === key
              ? "btn-gold font-bold shadow-[0_8px_20px_rgba(201,162,39,0.4)]"
              : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
          }`}
        >
          <Icon size={15} /> {label}
          {badge !== undefined && badge > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--gold)] px-1 text-[11px] font-extrabold text-[var(--ink)]">{badge}</span>
          )}
        </button>
      ))}
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card rise p-4">
      <p className="text-[11px] font-bold tracking-[0.14em] text-[var(--gold-deep)] uppercase">{label}</p>
      <p className="mt-1 font-display text-[26px] leading-none font-bold text-[var(--text)]">{value}</p>
      {sub && <p className="mt-1.5 text-xs text-[var(--dim)]">{sub}</p>}
    </div>
  );
}

function StatusPill({ status, lang }: { status: string; lang: LangCode }) {
  const label = status === "pending" ? pt(lang, "pending")
    : status === "paid" ? pt(lang, "paid")
    : status === "open" ? pt(lang, "open")
    : status === "published" ? pt(lang, "published")
    : status === "draft" ? pt(lang, "draft")
    : status;
  const cls = status === "paid" || status === "published" || status === "approved" || status === "accepted" || status === "refunded" || status === "actioned"
    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
    : status === "pending" || status === "open" || status === "draft"
      ? "bg-[var(--gold-tint)] text-[var(--gold-deep)]"
      : "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200";
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${cls}`}>{label}</span>;
}

function AvatarDot({ astro, size = 44 }: { astro: Astrologer; size?: number }) {
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <span className="flex h-full w-full items-center justify-center rounded-full font-display font-bold text-white ring-1 ring-[var(--gold)]/50"
        style={{ background: `linear-gradient(135deg, ${astro.color}, var(--ink))`, fontSize: size * 0.34 }} aria-hidden>
        {astro.initials}
      </span>
      <span className={`absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[var(--surface)] ${astro.online ? "bg-emerald-500" : "bg-gray-400"}`} aria-hidden />
    </span>
  );
}

/* ---------------- Astrologer panel ---------------- */

type AstroTab = "overview" | "requests" | "sessions" | "earnings" | "profile";

export function AstrologerPanel({ lang, astrologers, showToast, token }: {
  lang: LangCode; astrologers: Astrologer[]; showToast: (m: string) => void; token: string | null;
}) {
  const { q, invalidate, onError } = usePanel(showToast, lang, token);
  const auth = token ? { sessionToken: token } : {};
  const [tab, setTab] = useState<AstroTab>("overview");
  const [astroId, setAstroId] = useState("a1"); // Guruji — demo astrologer identity
  const astro = astrologers.find((a) => a.id === astroId) ?? astrologers[0];
  const data: PanelState | undefined = q.data;

  const availMut = useMutation({
    mutationFn: (online: boolean) => api.astroSetAvailability({ ...auth, astrologerId: astroId, online }),
    onSuccess: invalidate, onError,
  });
  const respondMut = useMutation({
    mutationFn: (args: { requestId: number; accept: boolean }) => api.respondRequest({ ...auth, ...args }),
    onSuccess: (res) => {
      invalidate();
      if (res.ok && res.status === "accepted") showToast(`✓ ${pt(lang, "net")}: ${inr(res.earned)}`);
    },
    onError,
  });

  const myRequests = useMemo(() => (data?.requests ?? []).filter((r) => r.astrologerId === astroId), [data, astroId]);
  const pendingReq = myRequests.filter((r) => r.status === "pending");
  const mySessions = useMemo(() => (data?.panelSessions ?? []).filter((s) => s.astrologerId === astroId), [data, astroId]);
  const myPayouts = useMemo(() => (data?.payouts ?? []).filter((p) => p.astrologerId === astroId), [data, astroId]);
  const commission = data?.settings.commissionPct ?? 30;
  const netOf = (gross: number) => Math.round(gross * (1 - commission / 100));
  const todaySessions = mySessions.filter((s) => isToday(s.createdAt));
  const todayNet = todaySessions.reduce((a, s) => a + netOf(s.gross), 0);
  const pendingSum = myPayouts.filter((p) => p.status === "pending").reduce((a, p) => a + p.amount, 0);
  const rated = mySessions.filter((s) => s.rating !== null);
  const avgRating = rated.length ? (rated.reduce((a, s) => a + (s.rating ?? 0), 0) / rated.length).toFixed(2) : "—";

  if (q.isPending || !astro) return <p className="py-16 text-center text-[var(--dim)]">{t(lang, "loading")}</p>;
  if (q.isError || !data) {
    return (
      <div className="py-16 text-center">
        <p className="text-[var(--dim)]">{t(lang, "errorRetry")}</p>
        <button type="button" onClick={() => q.refetch()} className="mt-3 h-11 rounded-full bg-[var(--ink)] px-6 font-bold text-[var(--gold-soft)]">{t(lang, "submit")}</button>
      </div>
    );
  }

  const requestCard = (r: PanelState["requests"][number]) => (
    <article key={r.id} className="card rise p-4">
      <div className="flex items-start gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${r.kind === "call" ? "bg-[var(--ink)] text-[var(--gold-soft)]" : "bg-[var(--gold-tint)] text-[var(--gold-deep)]"}`}>
          {r.kind === "call" ? <Phone size={18} /> : <MessageCircle size={18} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <b className="font-display text-base">{r.displayName}</b>
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-[11px] font-bold text-[var(--dim)]">
              <EyeOff size={11} /> {t(lang, "anonymousMode")}
            </span>
            <StatusPill status={r.status} lang={lang} />
          </p>
          <p className="mt-0.5 text-sm text-[var(--dim)]">
            {r.kind === "call" ? t(lang, "call") : t(lang, "chat")} · {r.topic} · {langNative(r.language)} · {ago(r.createdAt)} {pt(lang, "waiting")}
          </p>
          <p className="mt-1 text-xs text-[var(--dim)]">{r.sharedDetail || pt(lang, "nothingShared")}</p>
        </div>
      </div>
      {r.status === "pending" && (
        <div className="mt-3.5 flex gap-2 border-t border-[var(--border)] pt-3.5">
          <button type="button" disabled={respondMut.isPending}
            onClick={() => respondMut.mutate({ requestId: r.id, accept: false })}
            aria-label={`${pt(lang, "reject")} ${r.displayName}`}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] font-display font-bold text-[var(--dim)] disabled:opacity-40">
            <X size={16} /> {pt(lang, "reject")}
          </button>
          <button type="button" disabled={respondMut.isPending}
            onClick={() => respondMut.mutate({ requestId: r.id, accept: true })}
            aria-label={`${pt(lang, "accept")} ${r.displayName}`}
            className="btn-gold flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full font-display font-extrabold shadow-[0_10px_24px_rgba(201,162,39,.4)] disabled:opacity-40">
            <Check size={16} /> {pt(lang, "accept")}
          </button>
        </div>
      )}
    </article>
  );

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[32px] leading-tight font-bold">{pt(lang, "astrologer")} {pt(lang, "dashboard")}</h1>
          <p className="text-sm text-[var(--dim)]">{astro.name} · {astro.city} · {pt(lang, "poolShare")} · {t(lang, "extraMinutes")} ₹{astro.price}{t(lang, "perMin")}</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-[var(--dim)]">
          {pt(lang, "actingAs")}
          <select aria-label={pt(lang, "actingAs")} value={astroId} onChange={(e) => setAstroId(e.target.value)}
            className="h-10 max-w-52 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 font-semibold text-[var(--text)]">
            {astrologers.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
      </div>

      <div className="mt-4">
        <Tabs value={tab} onChange={setTab} tabs={[
          { key: "overview", label: pt(lang, "overview"), icon: LayoutDashboard },
          { key: "requests", label: pt(lang, "requests"), icon: MessageCircle, badge: pendingReq.length },
          { key: "sessions", label: `${pt(lang, "sessions")} & ${pt(lang, "reviews")}`, icon: Star },
          { key: "earnings", label: `${pt(lang, "earnings")} & ${pt(lang, "payouts")}`, icon: Banknote },
          { key: "profile", label: pt(lang, "profilePricing"), icon: Settings2 },
        ]} />
      </div>

      {tab === "overview" && (
        <>
          <section className="lux-panel rise relative mt-4 overflow-hidden rounded-[24px] p-5 text-white sm:p-6">
            <span className="spin-slow pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full border border-[#c9a227]/35" aria-hidden>
              {["♈","♉","♊","♋","♌","♍","♎","♏","♐","♑","♒","♓"].map((g, i) => (
                <span key={g} className="absolute top-1/2 left-1/2 text-xs text-[#e8c877]/80"
                  style={{ transform: `rotate(${i * 30}deg) translateY(-98px) translate(-50%,-50%)` }}>{g + "\uFE0E"}</span>
              ))}
            </span>
            <span className="spin-rev pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full border border-dashed border-[#c9a227]/25" aria-hidden />
            {["8%|18%", "38%|10%", "66%|70%", "88%|22%", "52%|84%"].map((pos, i) => {
              const [l, tp] = pos.split("|");
              return <span key={i} className="twinkle absolute h-1 w-1 rounded-full bg-amber-200" style={{ left: l, top: tp, animationDelay: `${i * 0.4}s` }} aria-hidden />;
            })}
            <div className="relative flex flex-wrap items-center gap-4">
              <AvatarDot astro={astro} size={60} />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[22px] font-bold">{astro.online ? pt(lang, "youAreOnline") : pt(lang, "youAreOffline")}</h2>
                <p className="text-sm text-indigo-200">{astro.online ? pt(lang, "onlineSub") : pt(lang, "offlineSub")}</p>
              </div>
              <button type="button" disabled={availMut.isPending}
                onClick={() => availMut.mutate(!astro.online)}
                aria-label={astro.online ? pt(lang, "goOffline") : pt(lang, "goOnline")}
                aria-pressed={astro.online}
                className={`flex h-12 items-center gap-2 rounded-full px-6 font-display font-bold shadow-lg disabled:opacity-50 ${
                  astro.online ? "bg-white/10 text-white ring-1 ring-white/40" : "btn-gold"
                }`}>
                <span className={`h-2.5 w-2.5 rounded-full ${astro.online ? "bg-emerald-400" : "bg-[#1a1206]/60"}`} aria-hidden />
                {astro.online ? pt(lang, "goOffline") : pt(lang, "goOnline")}
              </button>
            </div>
          </section>

          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={pt(lang, "todayEarnings")} value={inr(todayNet)} sub={`${todaySessions.length} ${pt(lang, "sessionsToday").toLowerCase()} · ${pt(lang, "afterCommission")}`} />
            <Kpi label={pt(lang, "pendingPayout")} value={inr(pendingSum)} sub={pt(lang, "earningsSub")} />
            <Kpi label={pt(lang, "avgRating")} value={avgRating} sub={`${rated.length} ${pt(lang, "reviews").toLowerCase()}`} />
            <Kpi label={pt(lang, "requests")} value={`${pendingReq.length}`} sub={pt(lang, "pending")} />
          </div>

          <div className="mt-4 flex items-start gap-3 rounded-[18px] border border-[var(--gold)]/40 bg-[var(--gold-tint)] p-4">
            <ShieldCheck size={20} className="mt-0.5 shrink-0 text-[var(--gold-deep)]" />
            <p className="text-sm leading-relaxed text-[var(--text)]">{pt(lang, "privacyNoteAstro")}</p>
          </div>

          <h2 className="mt-7 mb-3 font-display text-lg font-bold">{pt(lang, "requests")}</h2>
          {pendingReq.length === 0
            ? <p className="card p-5 text-sm text-[var(--dim)]">{pt(lang, "noRequests")}</p>
            : <div className="grid gap-3 md:grid-cols-2">{pendingReq.map(requestCard)}</div>}
        </>
      )}

      {tab === "requests" && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {myRequests.length === 0
            ? <p className="card p-5 text-sm text-[var(--dim)]">{pt(lang, "noRequests")}</p>
            : myRequests.map(requestCard)}
        </div>
      )}

      {tab === "sessions" && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {mySessions.map((s) => (
            <article key={s.id} className="card rise p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display font-bold">{s.displayName}</p>
                  <p className="text-xs text-[var(--dim)]">
                    {s.kind === "call" ? t(lang, "call") : t(lang, "chat")} · {s.minutes} {t(lang, "minutes")} · {ago(s.createdAt)} ago
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display font-bold text-[var(--gold-deep)]">{inr(netOf(s.gross))}</p>
                  <p className="text-[11px] text-[var(--dim)]">
                    {pt(lang, "poolShare")} · ₹{s.minutes ? Math.round(netOf(s.gross) / s.minutes) : 0}{t(lang, "perMin")}
                  </p>
                  <p className="text-[11px] text-[var(--dim)]">{pt(lang, "gross")} {inr(s.gross)}</p>
                </div>
              </div>
              {s.rating !== null && (
                <p className="mt-2 flex items-center gap-1 text-sm" aria-label={`${pt(lang, "rating")} ${s.rating}`}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} size={14} className={i <= (s.rating ?? 0) ? "fill-amber-400 text-amber-400" : "text-[var(--border)]"} />
                  ))}
                  <b className="ml-1">{s.rating}.0</b>
                </p>
              )}
              {s.review && <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">“{s.review}”</p>}
            </article>
          ))}
          {mySessions.length === 0 && <p className="card p-5 text-sm text-[var(--dim)]">{t(lang, "emptyHistory")}</p>}
        </div>
      )}

      {tab === "earnings" && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Kpi label={pt(lang, "todayEarnings")} value={inr(todayNet)} sub={`${pt(lang, "yourShare")} ${100 - commission}%`} />
            <Kpi label={pt(lang, "pendingPayout")} value={inr(pendingSum)} />
            <Kpi label={pt(lang, "paidOut")} value={inr(myPayouts.filter((p) => p.status === "paid").reduce((a, p) => a + p.amount, 0))} />
          </div>
          <div className="mt-3 flex items-start gap-3 rounded-[18px] border border-[var(--gold)]/40 bg-[var(--gold-tint)] p-4">
            <Crown size={20} className="mt-0.5 shrink-0 text-[var(--gold-deep)]" />
            <p className="text-sm leading-relaxed text-[var(--text)]">
              <b>{pt(lang, "poolShare")} {100 - commission}%.</b> {pt(lang, "poolSub")}
            </p>
          </div>
          <p className="mt-3 text-sm text-[var(--dim)]">{pt(lang, "earningsSub")} {pt(lang, "commission")}: {commission}%.</p>
          <div className="card mt-3 divide-y divide-[var(--border)]">
            {myPayouts.map((p) => (
              <div key={p.id} className="flex items-center gap-3 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--gold-tint)] text-[var(--gold-deep)]">
                  <IndianRupee size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.periodLabel}</p>
                  <p className="text-xs text-[var(--dim)]">{ago(p.createdAt)} ago{p.paidAt ? ` · ${pt(lang, "paid")} ${ago(p.paidAt)} ago` : ""}</p>
                </div>
                <b className="font-display">{inr(p.amount)}</b>
                <StatusPill status={p.status} lang={lang} />
              </div>
            ))}
            {myPayouts.length === 0 && <p className="p-5 text-sm text-[var(--dim)]">{t(lang, "emptyTxns")}</p>}
          </div>
        </>
      )}

      {tab === "profile" && (
        <AstroProfileForm key={astro.id} lang={lang} astro={astro} data={data} showToast={showToast} invalidate={invalidate} onError={onError} token={token} />
      )}
    </div>
  );
}

const ALL_TOPICS = ["Love", "Career", "Marriage", "Health", "Finance", "Property", "Education"];

function AstroProfileForm({ lang, astro, data, showToast, invalidate, onError, token }: {
  lang: LangCode; astro: Astrologer; data: PanelState;
  showToast: (m: string) => void; invalidate: () => void; onError: () => void; token: string | null;
}) {
  const [price, setPrice] = useState(astro.price);
  const [langs, setLangs] = useState<string[]>(astro.languages);
  const [topics, setTopics] = useState<string[]>(astro.topics);
  const [error, setError] = useState("");
  const mut = useMutation({
    mutationFn: () => api.astroUpdateProfile({
      ...(token ? { sessionToken: token } : {}),
      astrologerId: astro.id, price,
      languages: langs as LangCode[], topics,
    }),
    onSuccess: (res) => {
      if (!res.ok) { setError(res.error ?? t(lang, "errorRetry")); return; }
      setError(""); invalidate(); showToast(`✓ ${pt(lang, "savedMsg")}`);
    },
    onError,
  });
  const toggle = (list: string[], set: (v: string[]) => void, v: string) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const chip = (active: boolean) =>
    `flex h-9 items-center rounded-full px-3.5 text-sm font-semibold ${active ? "bg-[var(--ink)] text-[var(--gold-soft)]" : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`;

  return (
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <AvatarDot astro={astro} size={40} /> {astro.name}
          <BadgeCheck size={17} className="text-[var(--gold-deep)]" aria-label={pt(lang, "verified")} />
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">{astro.expertise.join(", ")} · {astro.city} · {astro.exp} {t(lang, "yearsExp")}</p>
        <h3 className="mt-5 text-sm font-bold tracking-wide text-[var(--gold-deep)] uppercase">{pt(lang, "verification")}</h3>
        <ul className="mt-2 space-y-2 text-sm">
          {(["idProof", "credentials", "interview", "bank", "privacyTraining"] as const).map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <Check size={12} />
              </span>
              {pt(lang, k)}
            </li>
          ))}
        </ul>
        <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-[var(--dim)]">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[var(--gold-deep)]" /> {pt(lang, "privacyNoteAstro")}
        </p>
      </section>

      <section className="card p-5">
        <h2 className="font-display text-lg font-bold">{pt(lang, "profilePricing")}</h2>
        <p className="text-sm text-[var(--dim)]">{pt(lang, "profileSub")}</p>
        <label className="mt-4 block text-sm font-semibold" htmlFor="astro-price">
          {pt(lang, "pricePerMin")} · <span className="font-display text-base text-[var(--gold-deep)]">₹{price}{t(lang, "perMin")}</span>
          <span className="ml-2 text-xs font-normal text-[var(--dim)]">
            {pt(lang, "priceRange")} ₹{data.settings.minPrice}–₹{data.settings.maxPrice} · {pt(lang, "yourShare")} {100 - data.settings.commissionPct}% = ₹{Math.round(price * (1 - data.settings.commissionPct / 100))}{t(lang, "perMin")} {t(lang, "extraMinutes").toLowerCase()}
          </span>
        </label>
        <input id="astro-price" type="range" min={data.settings.minPrice} max={data.settings.maxPrice} step={1}
          value={price} onChange={(e) => setPrice(Number(e.target.value))}
          aria-label={pt(lang, "pricePerMin")} className="mt-2 w-full accent-[#b8912f]" />
        <h3 className="mt-5 flex items-center gap-1.5 text-sm font-semibold"><Languages size={15} /> {pt(lang, "languages")}</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {LANGUAGES.map((l) => (
            <button key={l.code} type="button" aria-pressed={langs.includes(l.code)}
              aria-label={`${pt(lang, "languages")}: ${l.english}`}
              onClick={() => toggle(langs, setLangs, l.code)} className={chip(langs.includes(l.code))}>
              {l.native}
            </button>
          ))}
        </div>
        <h3 className="mt-5 text-sm font-semibold">{pt(lang, "specialisations")}</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ALL_TOPICS.map((tp) => (
            <button key={tp} type="button" aria-pressed={topics.includes(tp)}
              aria-label={`${pt(lang, "specialisations")}: ${tp}`}
              onClick={() => toggle(topics, setTopics, tp)} className={chip(topics.includes(tp))}>
              {tp}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-rose-600">{error}</p>}
        <button type="button" disabled={mut.isPending || langs.length === 0 || topics.length === 0}
          onClick={() => mut.mutate()} aria-label={pt(lang, "save")}
          className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-[var(--ink)] font-display font-bold text-[var(--gold-soft)] shadow-[0_8px_20px_rgba(16,11,38,0.3)] disabled:opacity-40">
          {pt(lang, "save")}
        </button>
      </section>
    </div>
  );
}

/* ---------------- Admin panel ---------------- */

type AdminTab = "overview" | "feedback" | "approvals" | "disputes" | "moderation" | "payouts" | "accounts" | "settings" | "audit";

export function AdminPanel({ lang, astrologers, showToast, token }: {
  lang: LangCode; astrologers: Astrologer[]; showToast: (m: string) => void; token: string | null;
}) {
  const { q, invalidate, onError } = usePanel(showToast, lang, token);
  const auth = token ? { sessionToken: token } : {};
  const [tab, setTab] = useState<AdminTab>("overview");
  const data: PanelState | undefined = q.data;
  const astroName = (id: string) => astrologers.find((a) => a.id === id)?.name ?? id;

  const decideMut = useMutation({
    mutationFn: (args: { applicationId: number; approve: boolean }) => api.adminDecideApplication({ ...auth, ...args }),
    onSuccess: (res) => {
      invalidate();
      if (!res.ok && res.error === "checklist_incomplete") showToast(pt(lang, "checklistIncomplete"));
      else if (res.ok) showToast(`✓ ${res.status}`);
    },
    onError,
  });
  const checklistMut = useMutation({
    mutationFn: (args: { applicationId: number; item: "idProof" | "credentials" | "interview" | "bank" | "privacyTraining"; done: boolean }) =>
      api.adminUpdateChecklist({ ...auth, ...args }),
    onSuccess: invalidate, onError,
  });
  const disputeMut = useMutation({
    mutationFn: (args: { disputeId: number; refund: boolean }) => api.adminResolveDispute({ ...auth, ...args }),
    onSuccess: (res) => { invalidate(); if (res.ok) showToast(`✓ ${res.status} · ${t(lang, "wallet")} ${inr(res.wallet)}`); },
    onError,
  });
  const flagMut = useMutation({
    mutationFn: (args: { flagId: number; action: "actioned" | "dismissed" }) => api.adminModerateFlag({ ...auth, ...args }),
    onSuccess: invalidate, onError,
  });
  const payoutMut = useMutation({
    mutationFn: (payoutId: number) => api.adminPayPayout({ ...auth, payoutId }),
    onSuccess: invalidate, onError,
  });

  if (q.isPending) return <p className="py-16 text-center text-[var(--dim)]">{t(lang, "loading")}</p>;
  if (q.isError || !data) {
    return (
      <div className="py-16 text-center">
        <p className="text-[var(--dim)]">{t(lang, "errorRetry")}</p>
        <button type="button" onClick={() => q.refetch()} className="mt-3 h-11 rounded-full bg-[var(--ink)] px-6 font-bold text-[var(--gold-soft)]">{t(lang, "submit")}</button>
      </div>
    );
  }

  const pendingApps = data.applications.filter((a) => a.status === "pending");
  const openDisputes = data.disputes.filter((d) => d.status === "open");
  const openFlags = data.flags.filter((f) => f.status === "open");
  const pendingPayouts = data.payouts.filter((p) => p.status === "pending");
  const onlineCount = astrologers.filter((a) => a.online).length;

  return (
    <div className="mt-5">
      <h1 className="font-display text-[32px] leading-tight font-bold">{pt(lang, "admin")} {pt(lang, "dashboard")}</h1>
      <p className="text-sm text-[var(--dim)]">AstroMitra · {astrologers.length} {t(lang, "astrologers")} · {onlineCount} {t(lang, "online")}</p>

      <div className="mt-4">
        <Tabs value={tab} onChange={setTab} tabs={[
          { key: "overview", label: pt(lang, "overview"), icon: BarChart3 },
          { key: "feedback", label: pt(lang, "feedbackInbox"), icon: Star },
          { key: "approvals", label: pt(lang, "approvals"), icon: UserCheck, badge: pendingApps.length },
          { key: "disputes", label: pt(lang, "disputes"), icon: IndianRupee, badge: openDisputes.length },
          { key: "moderation", label: pt(lang, "moderation"), icon: AlertTriangle, badge: openFlags.length },
          { key: "payouts", label: pt(lang, "payouts"), icon: Banknote, badge: pendingPayouts.length },
          { key: "accounts", label: pt(lang, "accountsPayments"), icon: UserCheck, badge: data.accounts.length },
          { key: "settings", label: pt(lang, "settingsContent"), icon: FileText },
          { key: "audit", label: pt(lang, "privacyAudit"), icon: ScrollText },
        ]} />
      </div>

      {tab === "overview" && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={pt(lang, "activeAstrologers")} value={`${onlineCount}/${astrologers.length}`} sub={t(lang, "online")} />
            <Kpi label={pt(lang, "totalSessions")} value={`${data.stats.userSessions + data.panelSessions.length}`} sub={`${data.stats.ratedSessions} ${pt(lang, "reviews").toLowerCase()} · ★ ${data.stats.avgRating || "—"}`} />
            <Kpi label={pt(lang, "revenue")} value={inr(data.stats.revenue)} sub={`${data.stats.orders} ${pt(lang, "orders").toLowerCase()}`} />
            <Kpi label={pt(lang, "refunds")} value={inr(data.stats.refunds)} sub={`${openDisputes.length} ${pt(lang, "disputes").toLowerCase()} ${pt(lang, "open").toLowerCase()}`} />
            <Kpi label={pt(lang, "walletLiability")} value={inr(data.stats.walletBalance)} />
            <Kpi label={pt(lang, "approvals")} value={`${pendingApps.length}`} sub={pt(lang, "pending")} />
            <Kpi label={pt(lang, "payouts")} value={inr(pendingPayouts.reduce((a, p) => a + p.amount, 0))} sub={pt(lang, "pendingPayout")} />
            <Kpi label={pt(lang, "moderation")} value={`${openFlags.length}`} sub={pt(lang, "open")} />
          </div>

          <h2 className="mt-8 flex items-center gap-2 font-display text-lg font-bold">
            <Crown size={18} className="text-[var(--gold-deep)]" /> {pt(lang, "subscriptions")}
            <span className="text-sm font-semibold text-[var(--dim)]">· {pt(lang, "liveInApp")}</span>
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={pt(lang, "subscribers")} value={`${data.stats.subscribers}`}
              sub={PLANS.map((pl) => `${pl.name.replace("Mitra ", "")} ${data.stats.subscribersByTier[pl.id]}`).join(" · ")} />
            <Kpi label={pt(lang, "mrr")} value={inr(data.stats.mrr)} sub={`${pt(lang, "subscriptionRevenue")} ${inr(data.stats.subscriptionRevenue)}`} />
            <Kpi label={pt(lang, "arr")} value={inr(data.stats.arr)} sub={`${pt(lang, "topupRevenue")} ${inr(data.stats.topupRevenue)}`} />
            <Kpi label={`${pt(lang, "arpu")} · ${pt(lang, "churn")}`}
              value={data.stats.subscribers ? `${inr(data.stats.arpu)} · ${data.stats.churnPct}%` : "—"}
              sub={`${pt(lang, "weightedArpu")} (model) ₹${weightedArpu}`} />
          </div>

          <RevenueTargetTracker lang={lang} mrr={data.stats.mrr} subscribers={data.stats.subscribers} />

          <h2 className="mt-7 flex items-center gap-2 font-display text-lg font-bold">
            <Languages size={18} className="text-[var(--gold-deep)]" /> {pt(lang, "supply")}
          </h2>
          <p className="mt-0.5 text-sm text-[var(--dim)]">{pt(lang, "supplySub")}</p>
          <div className="card mt-3 divide-y divide-[var(--border)]">
            {LANGUAGES.map((l) => {
              const speaking = astrologers.filter((a) => a.languages.includes(l.code));
              const online = speaking.filter((a) => a.online).length;
              const pct = astrologers.length ? Math.round((speaking.length / astrologers.length) * 100) : 0;
              return (
                <div key={l.code} className="flex items-center gap-3 p-3.5">
                  <div className="w-28 shrink-0">
                    <p className="font-display font-bold">{l.native}</p>
                    <p className="text-[11px] text-[var(--dim)]">{l.english}</p>
                  </div>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface2)]" role="img"
                    aria-label={`${l.english}: ${speaking.length} astrologers, ${online} online`}>
                    <div className="h-full rounded-full bg-gradient-to-r from-[#8a6a1c] to-[#d9b45c]" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="w-24 shrink-0 text-right text-sm">
                    <b>{speaking.length}</b> <span className="text-[var(--dim)]">· {online} {t(lang, "online").toLowerCase()}</span>
                  </p>
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === "approvals" && (
        <>
          <p className="mt-4 text-sm text-[var(--dim)]">{pt(lang, "approvalsSub")}</p>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {data.applications.map((app) => {
              const items = (["idProof", "credentials", "interview", "bank", "privacyTraining"] as const);
              const doneCount = items.filter((k) => app.checklist[k]).length;
              return (
                <article key={app.id} className="card p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg leading-tight font-bold">{app.name}</h3>
                      <p className="text-sm text-[var(--dim)]">{app.expertise.join(", ")} · {app.city} · {app.exp} {t(lang, "yearsExp")}</p>
                      <p className="mt-0.5 text-sm text-[var(--dim)]">
                        {app.languages.map(langNative).join(", ")} · {app.topics.join(", ")} · {t(lang, "extraMinutes")} ₹{app.price}{t(lang, "perMin")}
                      </p>
                    </div>
                    <StatusPill status={app.status} lang={lang} />
                  </div>
                  <h4 className="mt-4 flex items-center gap-1.5 text-xs font-bold tracking-wide text-[var(--gold-deep)] uppercase">
                    <ClipboardCheck size={14} /> {pt(lang, "checklist")} · {doneCount}/5
                  </h4>
                  <ul className="mt-2 space-y-1.5">
                    {items.map((k) => (
                      <li key={k}>
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                          <input type="checkbox" checked={app.checklist[k]} disabled={app.status !== "pending" || checklistMut.isPending}
                            aria-label={`${pt(lang, k)} — ${app.name}`}
                            onChange={(e) => checklistMut.mutate({ applicationId: app.id, item: k, done: e.target.checked })}
                            className="h-5 w-5 shrink-0 accent-[#b8912f]" />
                          <span className={app.checklist[k] ? "" : "text-[var(--dim)]"}>{pt(lang, k)}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  {app.status === "pending" && (
                    <div className="mt-4 flex gap-2 border-t border-[var(--border)] pt-4">
                      <button type="button" disabled={decideMut.isPending}
                        onClick={() => decideMut.mutate({ applicationId: app.id, approve: false })}
                        aria-label={`${pt(lang, "reject")} ${app.name}`}
                        className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] font-display font-bold text-[var(--dim)] disabled:opacity-40">
                        <X size={16} /> {pt(lang, "reject")}
                      </button>
                      <button type="button" disabled={decideMut.isPending}
                        onClick={() => decideMut.mutate({ applicationId: app.id, approve: true })}
                        aria-label={`${pt(lang, "approve")} ${app.name}`}
                        className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--ink)] font-display font-bold text-[var(--gold-soft)] shadow-[0_8px_20px_rgba(16,11,38,0.3)] disabled:opacity-40">
                        <UserCheck size={16} /> {pt(lang, "approve")}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      {tab === "disputes" && (
        <>
          <p className="mt-4 text-sm text-[var(--dim)]">{pt(lang, "disputeSub")}</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {data.disputes.map((d) => (
              <article key={d.id} className="card p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display font-bold">{d.displayName}</p>
                    <p className="text-xs text-[var(--dim)]">{astroName(d.astrologerId)} · {ago(d.createdAt)} ago</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-lg font-bold">{inr(d.amount)}</p>
                    <StatusPill status={d.status} lang={lang} />
                  </div>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{d.reason}</p>
                {d.status === "open" && (
                  <div className="mt-4 flex gap-2 border-t border-[var(--border)] pt-4">
                    <button type="button" disabled={disputeMut.isPending}
                      onClick={() => disputeMut.mutate({ disputeId: d.id, refund: false })}
                      aria-label={`${pt(lang, "reject")} dispute ${d.displayName}`}
                      className="flex h-11 flex-1 items-center justify-center rounded-full border border-[var(--border)] font-display font-bold text-[var(--dim)] disabled:opacity-40">
                      {pt(lang, "reject")}
                    </button>
                    <button type="button" disabled={disputeMut.isPending}
                      onClick={() => disputeMut.mutate({ disputeId: d.id, refund: true })}
                      aria-label={`${pt(lang, "refund")} ${inr(d.amount)} ${d.displayName}`}
                      className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--ink)] font-display font-bold text-[var(--gold-soft)] disabled:opacity-40">
                      <IndianRupee size={16} /> {pt(lang, "refund")} {inr(d.amount)}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      {tab === "moderation" && (
        <>
          <p className="mt-4 text-sm text-[var(--dim)]">{pt(lang, "moderationSub")}</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {data.flags.map((f) => (
              <article key={f.id} className="card p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="flex items-center gap-2 font-display font-bold">
                    <AlertTriangle size={17} className={f.severity === "high" ? "text-rose-600" : "text-[var(--gold-deep)]"} />
                    {f.kind}
                  </p>
                  <StatusPill status={f.status} lang={lang} />
                </div>
                <p className="mt-1 text-xs text-[var(--dim)]">{f.subject} · {pt(lang, "severity")}: {f.severity} · {ago(f.createdAt)} ago</p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{f.detail}</p>
                {f.status === "open" && (
                  <div className="mt-4 flex gap-2 border-t border-[var(--border)] pt-4">
                    <button type="button" disabled={flagMut.isPending}
                      onClick={() => flagMut.mutate({ flagId: f.id, action: "dismissed" })}
                      aria-label={`${pt(lang, "dismiss")} ${f.kind}`}
                      className="flex h-11 flex-1 items-center justify-center rounded-full border border-[var(--border)] font-display font-bold text-[var(--dim)] disabled:opacity-40">
                      {pt(lang, "dismiss")}
                    </button>
                    <button type="button" disabled={flagMut.isPending}
                      onClick={() => flagMut.mutate({ flagId: f.id, action: "actioned" })}
                      aria-label={`${pt(lang, "takeAction")} ${f.kind}`}
                      className="flex h-11 flex-1 items-center justify-center rounded-full bg-[var(--ink)] font-display font-bold text-[var(--gold-soft)] disabled:opacity-40">
                      {pt(lang, "takeAction")}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      {tab === "payouts" && (
        <div className="card mt-4 divide-y divide-[var(--border)]">
          {data.payouts.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-3 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--gold-tint)] text-[var(--gold-deep)]">
                <Banknote size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{astroName(p.astrologerId)}</p>
                <p className="truncate text-xs text-[var(--dim)]">{p.periodLabel} · {ago(p.createdAt)} ago</p>
              </div>
              <b className="font-display">{inr(p.amount)}</b>
              <StatusPill status={p.status} lang={lang} />
              {p.status === "pending" && (
                <button type="button" disabled={payoutMut.isPending}
                  onClick={() => payoutMut.mutate(p.id)}
                  aria-label={`${pt(lang, "payNow")} ${inr(p.amount)} ${astroName(p.astrologerId)}`}
                  className="flex h-10 items-center rounded-full bg-[var(--ink)] px-4 font-display text-sm font-bold text-[var(--gold-soft)] disabled:opacity-40">
                  {pt(lang, "payNow")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "feedback" && (
        <FeedbackInbox lang={lang} token={token} />
      )}
      {tab === "accounts" && (
        <AccountsPayments lang={lang} data={data} astrologers={astrologers} token={token} invalidate={invalidate} onError={onError} showToast={showToast} />
      )}
      {tab === "settings" && (
        <AdminSettingsContent lang={lang} data={data} showToast={showToast} invalidate={invalidate} onError={onError} token={token} />
      )}

      {tab === "audit" && (
        <>
          <p className="mt-4 flex items-start gap-2 text-sm text-[var(--dim)]">
            <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[var(--gold-deep)]" /> {pt(lang, "auditSub")}
          </p>
          <div className="card mt-3 divide-y divide-[var(--border)]">
            {data.audit.map((a) => (
              <div key={a.id} className="flex items-start gap-3 p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)] text-[var(--gold-deep)]">
                  {a.actor === "admin" ? <Users size={15} /> : a.actor === "astrologer" ? <Sparkles size={15} /> : <ShieldCheck size={15} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <b className="capitalize">{a.actor}</b>
                    <span className="mx-1.5 text-[var(--gold-deep)]">·</span>
                    <span className="font-mono text-[13px]">{a.action}</span>
                    <span className="ml-2 text-xs text-[var(--dim)]">{ago(a.createdAt)} ago</span>
                  </p>
                  <p className="mt-0.5 text-sm text-[var(--dim)]">{a.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function FeedbackInbox({ lang, token }: { lang: LangCode; token: string | null }) {
  const q = useQuery({
    queryKey: ["reviewFeedback", token],
    queryFn: () => api.getReviewFeedback(token ? { sessionToken: token } : {}),
  });
  const data = q.data;
  if (q.isPending) return <p className="py-16 text-center text-[var(--dim)]">{t(lang, "loading")}</p>;
  if (q.isError || !data) {
    return (
      <div className="py-16 text-center">
        <p className="text-[var(--dim)]">{t(lang, "errorRetry")}</p>
        <button type="button" onClick={() => q.refetch()} aria-label={t(lang, "submit")}
          className="mt-3 h-11 rounded-full bg-[var(--ink)] px-6 font-bold text-[var(--gold-soft)]">{t(lang, "submit")}</button>
      </div>
    );
  }
  const sum = data.summary;
  const tierName = (tier: string | null) =>
    tier === "jyoti" ? "Mitra Jyoti ₹299" : tier === "nakshatra" ? "Mitra Nakshatra ₹699"
      : tier === "rajayoga" ? "Mitra Rajayoga ₹1,299" : null;
  return (
    <>
      <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-[var(--dim)]">
        <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[var(--gold-deep)]" /> {pt(lang, "feedbackSub")}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={pt(lang, "feedbackTotal")} value={`${sum.total}`} />
        <Kpi label={pt(lang, "feedbackAvg")} value={sum.total ? `★ ${sum.avgRating}` : "—"} />
        <Kpi label={pt(lang, "wouldPay")} value={`${sum.wouldPayYes} ✓ · ${sum.wouldPayMaybe} ? · ${sum.wouldPayNo} ✕`} />
        <Kpi label={pt(lang, "tierInterest")}
          value={`J ${sum.tiers.jyoti} · N ${sum.tiers.nakshatra} · R ${sum.tiers.rajayoga}`}
          sub="Jyoti · Nakshatra · Rajayoga" />
      </div>
      {data.items.length === 0 ? (
        <p className="py-14 text-center text-[var(--dim)]">{pt(lang, "feedbackEmpty")}</p>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {data.items.map((f) => (
            <article key={f.id} className="card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-0.5" aria-label={`${f.rating} / 5`}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} size={15} className={n <= f.rating ? "fill-amber-400 text-amber-400" : "text-[var(--border)]"} />
                  ))}
                </span>
                <b className="font-display">{f.name || "Anonymous friend"}</b>
                <span className="text-xs text-[var(--dim)]">{langNative(f.language)} · {ago(f.createdAt)} ago</span>
              </div>
              <p className="mt-2.5 flex flex-wrap gap-1.5">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                  f.wouldPay === "yes" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                    : f.wouldPay === "maybe" ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"}`}>
                  {pt(lang, "wouldPay")}: {f.wouldPay}
                </span>
                {tierName(f.planTier) && (
                  <span className="badge-gold rounded-full px-2.5 py-0.5 text-xs font-extrabold">{tierName(f.planTier)}</span>
                )}
              </p>
              {f.liked && (
                <p className="mt-3 text-sm leading-relaxed">
                  <b className="text-[var(--gold-deep)]">{pt(lang, "likedLabel")}:</b> {f.liked}
                </p>
              )}
              {f.confused && (
                <p className="mt-2 text-sm leading-relaxed">
                  <b className="text-rose-600 dark:text-rose-400">{pt(lang, "confusedLabel")}:</b> {f.confused}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}

const cr = (rupees: number) => `₹${(rupees / 1e7).toLocaleString("en-IN", { maximumFractionDigits: 1 })} Cr`;
const lakh = (n: number) => n >= 100000
  ? `${(n / 100000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} lakh`
  : n.toLocaleString("en-IN");

function RevenueTargetTracker({ lang, mrr, subscribers }: { lang: LangCode; mrr: number; subscribers: number }) {
  const [scenarioSubs, setScenarioSubs] = useState(subscribersNeeded);
  const scenarioMrr = scenarioSubs * weightedArpu;
  const scenarioArrCr = (scenarioMrr * 12) / 1e7;
  const pctOfTarget = Math.min(100, (scenarioArrCr / REVENUE_TARGET.annualCr) * 100);
  const livePct = Math.min(100, (mrr / (mrrNeededCr * 1e7)) * 100);
  return (
    <section className="lux-panel relative mt-4 overflow-hidden rounded-[24px] p-5 text-white sm:p-6"
      aria-label={pt(lang, "targetTracker")}>
      <span className="spin-slow pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full border border-[#c9a227]/30" aria-hidden>
        {["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"].map((g, i) => (
          <span key={g} className="absolute top-1/2 left-1/2 text-xs text-[#e8c877]/70"
            style={{ transform: `rotate(${i * 30}deg) translateY(-112px) translate(-50%,-50%)` }}>{g + "\uFE0E"}</span>
        ))}
      </span>
      <div className="relative">
        <h2 className="flex flex-wrap items-center gap-2 font-display text-[22px] font-extrabold">
          <Target size={20} className="text-[#e8c877]" />
          <span className="gold-text">{pt(lang, "targetTracker")}</span>
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#d8cff2]">{pt(lang, "targetSub")}</p>

        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            [pt(lang, "mrrNeeded"), `₹${mrrNeededCr.toFixed(1)} Cr`],
            [pt(lang, "weightedArpu"), `₹${weightedArpu}${t(lang, "perMonth")}`],
            [pt(lang, "subsNeeded"), `~${lakh(subscribersNeeded)}`],
            [pt(lang, "liveInApp"), `${subscribers} · ${cr(mrr)} MRR`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-white/8 p-3.5 ring-1 ring-white/15">
              <p className="text-[11px] font-bold tracking-[0.14em] text-[#e8c877] uppercase">{label}</p>
              <p className="mt-1 font-display text-[20px] leading-tight font-extrabold">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-4">
          <div className="flex justify-between text-xs font-semibold text-[#cbbfe8]">
            <span>{pt(lang, "liveInApp")}: {cr(mrr)} / ₹{mrrNeededCr.toFixed(1)} Cr MRR</span>
            <span>{livePct < 0.1 && mrr > 0 ? "<0.1" : livePct.toFixed(1)}%</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/15" role="img"
            aria-label={`${pt(lang, "targetTracker")} ${livePct.toFixed(1)}%`}>
            <div className="h-full min-w-0 rounded-full bg-gradient-to-r from-[#8a6a1c] via-[#c9a227] to-[#f6e9c4]"
              style={{ width: `${Math.max(livePct, mrr > 0 ? 0.6 : 0)}%` }} />
          </div>
        </div>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
          {PLANS.map((plan) => {
            const mix = REVENUE_TARGET.mix[plan.id];
            const subsAtTarget = Math.round(subscribersNeeded * mix);
            return (
              <div key={plan.id} className="rounded-2xl bg-white/8 p-3.5 ring-1 ring-white/15">
                <p className="flex items-center justify-between gap-2">
                  <b className="font-display">{plan.name}</b>
                  <span className="badge-gold rounded-full px-2 py-0.5 text-[10px] font-extrabold">{Math.round(mix * 100)}%</span>
                </p>
                <p className="mt-1 text-sm text-[#d8cff2]">
                  {lakh(subsAtTarget)} × ₹{plan.monthly} = <b className="text-white">{cr(subsAtTarget * plan.monthly)}/mo</b>
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-6 border-t border-[#c9a227]/25 pt-5">
          <label className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold" htmlFor="scenario-subs">
            <span className="flex items-center gap-1.5"><TrendingUp size={15} className="text-[#e8c877]" /> {pt(lang, "scenario")}</span>
            <span className="font-display text-lg font-extrabold">{lakh(scenarioSubs)}</span>
          </label>
          <input id="scenario-subs" type="range" min={0} max={3000000} step={10000}
            value={scenarioSubs} onChange={(e) => setScenarioSubs(Number(e.target.value))}
            aria-label={pt(lang, "scenario")} className="mt-2 w-full accent-[#d9b45c]" />
          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="font-display text-[24px] font-extrabold">
              {pt(lang, "projectedArr")}: <span className="gold-text">₹{scenarioArrCr.toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr</span>
            </p>
            <p className="text-sm text-[#cbbfe8]">
              {cr(scenarioMrr)} MRR · {pctOfTarget.toFixed(0)}% {pt(lang, "ofTarget")}
            </p>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/15" role="img"
            aria-label={`${pt(lang, "projectedArr")} ₹${Math.round(scenarioArrCr)} Cr`}>
            <div className="bar-fill h-full rounded-full bg-gradient-to-r from-[#8a6a1c] via-[#c9a227] to-[#f6e9c4]"
              style={{ width: `${pctOfTarget}%` }} />
          </div>
        </div>
      </div>
    </section>
  );
}

function AdminSettingsContent({ lang, data, showToast, invalidate, onError, token }: {
  lang: LangCode; data: PanelState;
  showToast: (m: string) => void; invalidate: () => void; onError: () => void; token: string | null;
}) {
  const auth = token ? { sessionToken: token } : {};
  const [commissionPct, setCommissionPct] = useState(data.settings.commissionPct);
  const [freeMinutes, setFreeMinutes] = useState(data.settings.freeMinutes);
  const [minPrice, setMinPrice] = useState(data.settings.minPrice);
  const [maxPrice, setMaxPrice] = useState(data.settings.maxPrice);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState({ kind: "horoscope" as "horoscope" | "remedy", title: "", body: "", status: "draft" as "draft" | "published", sponsored: false });

  const settingsMut = useMutation({
    mutationFn: () => api.adminUpdateSettings({ ...auth, commissionPct, freeMinutes, minPrice, maxPrice }),
    onSuccess: (res) => {
      if (!res.ok) { setError(res.error ?? t(lang, "errorRetry")); return; }
      setError(""); invalidate(); showToast(`✓ ${pt(lang, "savedMsg")}`);
    },
    onError,
  });
  const contentMut = useMutation({
    mutationFn: () => api.adminSaveContent({ ...auth, id: editing, ...form }),
    onSuccess: () => {
      invalidate(); setEditing(null);
      setForm({ kind: "horoscope", title: "", body: "", status: "draft", sponsored: false });
      showToast(`✓ ${pt(lang, "savedMsg")}`);
    },
    onError,
  });
  const deleteMut = useMutation({
    mutationFn: (id: number) => api.adminDeleteContent({ ...auth, id }),
    onSuccess: invalidate, onError,
  });

  const numField = (label: string, value: number, set: (n: number) => void, min: number, max: number) => (
    <label className="block text-sm font-semibold">
      {label}
      <input type="number" min={min} max={max} value={value} aria-label={label}
        onChange={(e) => set(Number(e.target.value))}
        className="mt-1.5 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base outline-none focus:border-[var(--gold)]" />
    </label>
  );

  return (
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      <section className="card h-fit p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <Settings2 size={18} className="text-[var(--gold-deep)]" /> {pt(lang, "settingsContent")}
        </h2>
        <p className="mt-0.5 text-sm text-[var(--dim)]">{pt(lang, "settingsSub")}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {numField(`${pt(lang, "commission")} %`, commissionPct, setCommissionPct, 0, 60)}
          {numField(pt(lang, "freeMinutes"), freeMinutes, setFreeMinutes, 0, 15)}
          {numField(pt(lang, "minPrice"), minPrice, setMinPrice, 1, 100)}
          {numField(pt(lang, "maxPrice"), maxPrice, setMaxPrice, 20, 1000)}
        </div>
        {error && <p role="alert" className="mt-3 text-sm font-semibold text-rose-600">{error}</p>}
        <button type="button" disabled={settingsMut.isPending} onClick={() => settingsMut.mutate()}
          aria-label={pt(lang, "save")}
          className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-[var(--ink)] font-display font-bold text-[var(--gold-soft)] disabled:opacity-40">
          {pt(lang, "save")}
        </button>
      </section>

      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <FileText size={18} className="text-[var(--gold-deep)]" /> {pt(lang, "content")}
        </h2>
        <p className="mt-0.5 text-sm text-[var(--dim)]">{pt(lang, "contentSub")}</p>
        <ul className="mt-3 space-y-2.5">
          {data.content.map((c) => (
            <li key={c.id} className="rounded-2xl border border-[var(--border)] p-3.5">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 font-display font-bold">
                  {c.title}
                  {c.sponsored && (
                    <span className="ml-2 rounded-full bg-[var(--gold-tint)] px-2 py-0.5 align-middle text-[10px] font-extrabold tracking-wide text-[var(--gold-deep)] uppercase">
                      {t(lang, "sponsored")}
                    </span>
                  )}
                </p>
                <StatusPill status={c.status} lang={lang} />
              </div>
              <p className="mt-0.5 text-xs text-[var(--dim)]">{c.kind === "horoscope" ? pt(lang, "horoscope") : pt(lang, "remedy")} · {ago(c.updatedAt)} ago</p>
              <p className="mt-1 text-sm text-[var(--dim)]">{c.body}</p>
              <div className="mt-2.5 flex gap-2">
                <button type="button" aria-label={`${pt(lang, "edit")} ${c.title}`}
                  onClick={() => {
                    setEditing(c.id);
                    setForm({
                      kind: c.kind === "remedy" ? "remedy" : "horoscope", title: c.title, body: c.body,
                      status: c.status === "published" ? "published" : "draft", sponsored: c.sponsored,
                    });
                  }}
                  className="flex h-9 items-center rounded-full border border-[var(--border)] px-3.5 text-sm font-semibold">
                  {pt(lang, "edit")}
                </button>
                <button type="button" disabled={deleteMut.isPending} aria-label={`${pt(lang, "delete")} ${c.title}`}
                  onClick={() => deleteMut.mutate(c.id)}
                  className="flex h-9 items-center gap-1 rounded-full border border-[var(--border)] px-3.5 text-sm font-semibold text-rose-600 disabled:opacity-40">
                  <Trash2 size={14} /> {pt(lang, "delete")}
                </button>
              </div>
            </li>
          ))}
        </ul>

        <form className="mt-4 border-t border-[var(--border)] pt-4" onSubmit={(e) => { e.preventDefault(); if (form.title.trim() && form.body.trim()) contentMut.mutate(); }}>
          <h3 className="font-display font-bold">{editing ? pt(lang, "edit") : pt(lang, "addContent")}</h3>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <select aria-label={pt(lang, "content")} value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value as "horoscope" | "remedy" })}
              className="h-11 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 font-semibold">
              <option value="horoscope">{pt(lang, "horoscope")}</option>
              <option value="remedy">{pt(lang, "remedy")}</option>
            </select>
            <select aria-label={pt(lang, "published")} value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as "draft" | "published" })}
              className="h-11 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 font-semibold">
              <option value="draft">{pt(lang, "draft")}</option>
              <option value="published">{pt(lang, "published")}</option>
            </select>
          </div>
          <input {...FIELDS.adminSaveContent.title} value={form.title} aria-label={pt(lang, "title")} placeholder={pt(lang, "title")}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base outline-none focus:border-[var(--gold)]" />
          <textarea {...FIELDS.adminSaveContent.body} value={form.body} rows={3} aria-label={pt(lang, "body")} placeholder={pt(lang, "body")}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base outline-none focus:border-[var(--gold)]" />
          <label className="mt-2 flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
            <input type="checkbox" checked={form.sponsored} aria-label={pt(lang, "sponsored")}
              onChange={(e) => setForm({ ...form, sponsored: e.target.checked })}
              className="h-5 w-5 accent-[#b8912f]" />
            {pt(lang, "sponsored")}
          </label>
          <button type="submit" disabled={contentMut.isPending || !form.title.trim() || !form.body.trim()}
            aria-label={pt(lang, "save")}
            className="mt-3 flex h-12 w-full items-center justify-center rounded-full bg-[var(--ink)] font-display font-bold text-[var(--gold-soft)] disabled:opacity-40">
            {pt(lang, "save")}
          </button>
        </form>
      </section>
    </div>
  );
}

/* ---------------- Admin: accounts, roles & payment orders ---------------- */

function AccountsPayments({ lang, data, astrologers, token, invalidate, onError, showToast }: {
  lang: LangCode; data: PanelState; astrologers: Astrologer[]; token: string | null;
  invalidate: () => void; onError: () => void; showToast: (m: string) => void;
}) {
  const auth = token ? { sessionToken: token } : {};
  const [drafts, setDrafts] = useState<Record<number, { role: string; astrologerId: string }>>({});
  const roleMut = useMutation({
    mutationFn: (args: { accountId: number; role: "user" | "astrologer" | "admin"; astrologerId: string | null }) =>
      api.adminSetAccountRole({ ...auth, ...args }),
    onSuccess: (res) => {
      invalidate();
      showToast(res.ok ? `✓ ${pt(lang, "savedMsg")}` : t(lang, "errorRetry"));
    },
    onError,
  });
  const refundMut = useMutation({
    mutationFn: (orderId: number) => api.adminRefundPayment({ ...auth, orderId }),
    onSuccess: (res) => {
      invalidate();
      showToast(res.ok ? `✓ ${pt(lang, "refund")}` : t(lang, "errorRetry"));
    },
    onError,
  });
  const selectCls = "h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm font-semibold outline-none focus:border-[var(--gold)]";

  return (
    <div className="mt-4 grid gap-3">
      <section className="card p-5" aria-label={pt(lang, "accountsPayments")}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <UserCheck size={18} className="text-[var(--gold-deep)]" /> {pt(lang, "accountsPayments")}
        </h2>
        <p className="mt-0.5 text-sm text-[var(--dim)]">{pt(lang, "accountsSub")}</p>
        {data.accounts.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--dim)]">{pt(lang, "noAccounts")}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {data.accounts.map((account) => {
              const draft = drafts[account.id] ?? {
                role: account.role, astrologerId: account.astrologerId ?? "a1",
              };
              const dirty = draft.role !== account.role
                || (draft.role === "astrologer" && draft.astrologerId !== (account.astrologerId ?? ""));
              return (
                <li key={account.id} className="rounded-2xl border border-[var(--border)] p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold">{account.name || account.phoneMasked}</p>
                      <p className="text-xs text-[var(--dim)]">
                        {account.phoneMasked} · {account.status}
                        {account.lastLoginAt ? ` · ${ago(account.lastLoginAt)}` : ""}
                      </p>
                    </div>
                    <StatusPill status={account.role} lang={lang} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select aria-label={`${pt(lang, "accountsPayments")} role ${account.phoneMasked}`}
                      value={draft.role} className={selectCls}
                      onChange={(e) => setDrafts((d) => ({ ...d, [account.id]: { ...draft, role: e.target.value } }))}>
                      <option value="user">{pt(lang, "roleUser")}</option>
                      <option value="astrologer">{pt(lang, "roleAstrologer")}</option>
                      <option value="admin">{pt(lang, "roleAdmin")}</option>
                    </select>
                    {draft.role === "astrologer" && (
                      <select aria-label={`${pt(lang, "astrologer")} profile ${account.phoneMasked}`}
                        value={draft.astrologerId} className={selectCls}
                        onChange={(e) => setDrafts((d) => ({ ...d, [account.id]: { ...draft, astrologerId: e.target.value } }))}>
                        {astrologers.map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                      </select>
                    )}
                    <button type="button" disabled={!dirty || roleMut.isPending}
                      aria-label={`${pt(lang, "save")} ${account.phoneMasked}`}
                      onClick={() => roleMut.mutate({
                        accountId: account.id,
                        role: draft.role as "user" | "astrologer" | "admin",
                        astrologerId: draft.role === "astrologer" ? draft.astrologerId : null,
                      })}
                      className="flex h-10 items-center rounded-full bg-[var(--ink)] px-5 font-display text-sm font-bold text-[var(--gold-soft)] disabled:opacity-40">
                      {pt(lang, "save")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card p-5" aria-label={pt(lang, "paymentsSub")}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold">
          <IndianRupee size={18} className="text-[var(--gold-deep)]" /> {pt(lang, "subscriptions")}
        </h2>
        <p className="mt-0.5 text-sm text-[var(--dim)]">{pt(lang, "paymentsSub")}</p>
        {data.paymentOrders.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--dim)]">{pt(lang, "noPayments")}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {data.paymentOrders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] p-3.5">
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold">
                    {order.planName} <span className="text-sm font-normal text-[var(--dim)]">· {order.cycle} · {inr(Math.round(order.amountPaise / 100))}</span>
                  </p>
                  <p className="text-xs text-[var(--dim)]">
                    {order.invoiceNo ? `${order.invoiceNo} · ` : ""}
                    {order.method.toUpperCase()} · {order.provider} · {ago(order.createdAt)}
                    {order.accountId ? ` · account ${order.accountId}` : ""}
                  </p>
                </div>
                <StatusPill status={order.status} lang={lang} />
                {order.status === "paid" && (
                  <button type="button" disabled={refundMut.isPending}
                    aria-label={`${pt(lang, "refund")} ${order.planName} ${order.invoiceNo || order.id}`}
                    onClick={() => refundMut.mutate(order.id)}
                    className="flex h-10 items-center rounded-full border border-red-500/60 px-4 font-display text-sm font-bold text-red-600 disabled:opacity-40">
                    {pt(lang, "refund")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
