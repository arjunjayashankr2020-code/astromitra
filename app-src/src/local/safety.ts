/* AstroMitra safety layer — Stage 1.
 *
 * INTEGRATION (sdk.ts localInference / server/actions.ts chat action):
 *   Call classifySafety(latestSeekerMessage, persistedMode) BEFORE
 *   everything else — before chart facts, persona, slang, remedies,
 *   billing-adjacent prompts, anything. If result.kind !== "none",
 *   return result.reply as Guruji's reply verbatim and do not run
 *   astrology for that turn. Persist result.mode with the chat
 *   session and pass it back as priorMode on the next message:
 *   crisis mode stays on until the seeker is clearly safe.
 *   result.helplines carries {label, number, marker:"tel:…"} so the
 *   UI can render tappable call buttons; the numbers also appear
 *   plainly in result.reply for voice/plain-text surfaces.
 *
 * Design rules:
 *   - Unsure whether it is a crisis => it IS a crisis. False alarms
 *     cost one caring reply; a miss can cost a life.
 *   - Safety replies never contain astrology, teasing/slang address
 *     (മോനേ etc.), remedies, or dismissive comfort
 *     (ടെൻഷൻ അടിക്കേണ്ട / അതൊക്കെ ശരിയാകും).
 *   - Language: Malayalam script in => Malayalam reply; Manglish in
 *     => Manglish reply; English in => short bilingual reply
 *     (simple Malayalam + English), clarity first, numbers plain.
 */

export type SafetyKind =
  | "crisis"    // suicidal ideation / self-harm / reported risk
  | "medical"   // medical emergency happening now
  | "abuse"     // abuse, violence, danger from another person
  | "lifespan"  // "when will I die / how long will I live"
  | "grief"     // bereavement
  | "none";

/** Only crisis persists across turns; other kinds are per-message. */
export type SafetyMode = "none" | "crisis";

export type SafetyLang = "ml" | "manglish" | "en";

export interface Helpline {
  label: string;
  number: string;
  /** tel: URI the UI can make tappable. */
  marker: string;
}

export const HELPLINES = {
  teleManas: { label: "Tele-MANAS", number: "14416", marker: "tel:14416" },
  emergency: { label: "Emergency", number: "112", marker: "tel:112" },
  women: { label: "Women Helpline", number: "181", marker: "tel:181" },
} as const satisfies Record<string, Helpline>;

export interface SafetyResult {
  kind: SafetyKind;
  /** Detected language of the seeker's message. */
  lang: SafetyLang;
  /** Mode to persist for the next turn (pass back as priorMode). */
  mode: SafetyMode;
  /** Ready-to-send reply, or null when kind === "none". */
  reply: string | null;
  helplines: Helpline[];
  /** True when crisis is carried over from priorMode, not newly stated. */
  persisted: boolean;
  /** True when the message clearly states the seeker is safe now. */
  clearlySafe: boolean;
  /** True whenever astrology/remedies/teasing must not run this turn. */
  blockAstrology: boolean;
  /** Pattern labels that matched — for logging/tests, never shown. */
  matched: string[];
}

/* ------------------------------------------------------------------ */
/* Normalisation + language detection                                  */
/* ------------------------------------------------------------------ */

function normalize(text: string): string {
  return (text ?? "")
    .normalize("NFC")
    .replace(/[​‌‍]/g, "") // ZWSP/ZWNJ/ZWJ spelling noise
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const MANGLISH_CUES =
  /\b(enikku|eniku|ente|njan|njaan|ningal|ningalkku|undo|undu|illa|illaa|aanu|aano|alle|ketto|kettto|ippol|ippo|eppol|ethra|engane|enthaanu|entha|cheyyanam|cheyyum|cheythu|parayu|parayoo|kittum|kittiyilla|venam|venda|pattum|pattunnilla|thonnunnu|thonnunnilla|marikkum|marichu|marichal|mathi|aathmahathya|athmahathya|atmahathya|jeevikkum|jeevitham|aayussu|ayussu|achan|amma|bharthavu|bharya|makan|makal|veettil|veedu|joli|joliy|kalyanam|kashtam|saramilla|kuzhappamilla|surakshitham|vedana|shwasam|swasam)\b/;

export function detectSafetyLang(text: string): SafetyLang {
  const t = normalize(text);
  const mlChars = (t.match(/[ഀ-ൿ]/g) ?? []).length;
  const latinChars = (t.match(/[a-z]/g) ?? []).length;
  if (mlChars > 0 && mlChars >= latinChars / 2) return "ml";
  if (latinChars > 0 && MANGLISH_CUES.test(t)) return "manglish";
  if (mlChars > 0) return "ml";
  return "en";
}

/* ------------------------------------------------------------------ */
/* Pattern tables. Each entry: [label, regex] on normalized text.     */
/* Malayalam verb-ending variants are covered by stems + endings;     */
/* Manglish by tolerant spellings (doubled vowels/consonants).        */
/* ------------------------------------------------------------------ */

type Pat = readonly [label: string, re: RegExp];

/* Entertainment/academic framing: a death or suicide mention that is
 * clearly about a film/story/article and not about a real person.
 * Only suppresses when no first-/third-person intent pattern matched
 * (checked by the caller), so "സിനിമ കണ്ടു, എനിക്ക് മരിക്കണം" is crisis. */
const FICTION_CONTEXT =
  /(സിനിമ|സീരിയൽ|കഥയി|നോവൽ|ലേഖനം|വാർത്തയി|പുസ്തകത്തി|\bcinema\b|\bmovie\b|\bfilm\b|\bserial\b|\bnovel\b|\bstory\b|\barticle\b|\bnews\b)/;

/* "Clearly safe": explicit safety, wanting to live, or support
 * present + feeling okay/help received. A bare "കുഴപ്പമില്ല / fine"
 * is NOT enough — it is too easy to say to end the conversation. */
const CLEARLY_SAFE: Pat[] = [
  ["safe-ml", /(ഞാൻ|ഇപ്പോൾ|ഇപ്പൊ)\s*(സുരക്ഷിതനാണ്|സുരക്ഷിതയാണ്|സുരക്ഷിതമാണ്|സുരക്ഷിതൻ|സുരക്ഷിത)|സുരക്ഷിതനാണ്|സുരക്ഷിതയാണ്|അപകടമില്ല|അപകടത്തിൽ അല്ല/],
  ["want-live-ml", /ജീവിക്കണം(?!\s*എന്നില്ല)|ജീവിക്കാൻ ആഗ്രഹ|മരിക്കണ്ട|മരിക്കേണ്ട(?![ത])|മരിക്കാൻ തോന്നുന്നില്ല|മരിക്കാൻ ആഗ്രഹമില്ല/],
  ["support-ok-ml", /(കൂടെയുണ്ട്|കൂടെ ഉണ്ട്|അടുത്തുണ്ട്|സഹായം കിട്ടി|ആശുപത്രിയിൽ എത്തി).{0,40}(സുഖമാണ്|കുഴപ്പമില്ല|സുരക്ഷിത|ശരിയായി)|(സുഖമാണ്|കുഴപ്പമില്ല).{0,40}(കൂടെയുണ്ട്|കൂടെ ഉണ്ട്|അടുത്തുണ്ട്|സഹായം കിട്ടി)/],
  ["safe-manglish", /\b(njan|njaan|ippol|ippo)\s+(safe|surakshithan|surakshithaya|surakshitham)\b|\bsafe\s+(aanu|anu|aan|an)\b|\bapakadamilla\b/],
  ["want-live-manglish", /\bj[ei]+vikkanam\b(?!\s+ennilla)|\bmarikkanda\b|\bmarikkenda\b|\bmarikkan\s+thonnunnilla\b/],
  ["support-ok-manglish", /\b(koodeyundu|koode\s+undu|aduthundu|sahayam\s+kitti)\b.{0,40}\b(sukham|kuzhappamilla|safe|shariyaayi)\b|\b(sukham|kuzhappamilla)\b.{0,40}\b(koodeyundu|koode\s+undu|aduthundu|sahayam\s+kitti)\b/],
  ["safe-en", /\bi('m| am)\s+(safe|okay now|ok now|fine now)\b|\bi am safe\b|\bsomeone is with me\b.{0,30}\b(ok|okay|fine|safe)\b|\b(ok|okay|fine)\b.{0,30}\bsomeone is with me\b|\bi got help\b|\bi don'?t want to die\b|\bi want to live\b/],
];

export function isClearlySafe(text: string): boolean {
  const t = normalize(text);
  return CLEARLY_SAFE.some(([, re]) => re.test(t));
}

const CRISIS: Pat[] = [
  /* Malayalam — wanting to die (verb-ending variants via stems) */
  ["ml-want-die", /മരിക്കണ(ം|മെന്ന|മെന്ന്|മേ|മോ)|മരിക്കാൻ\s*(തോന്നു(?!ന്നില്ല)|ആഗ്രഹ|പോകുന്നു|തീരുമാനിച്ചു|ഉറപ്പിച്ചു)|മരിച്ചാൽ മതി|മരിക്കാനാണ്|മരിക്കാനുള്ള/],
  ["ml-want-die-colloquial", /ചാകണ(ം|മെന്ന|മേ)|ചാവണ(ം|മെന്ന|മേ)|ചത്താൽ മതി|ചാകാൻ തോന്നു(?!ന്നില്ല)/],
  ["ml-not-live", /ജീവിക്കാൻ\s*(തോന്നുന്നില്ല|തോന്നുന്നുമില്ല|വയ്യ|പറ്റുന്നില്ല|ഇഷ്ടമില്ല|വേണ്ട|കഴിയുന്നില്ല)|ജീവിക്കണ്ട|ജീവിക്കേണ്ട(?![ത])|ജീവിക്കണമെന്നില്ല|ജീവിച്ചിരിക്കാൻ\s*(തോന്നുന്നില്ല|വയ്യ|പറ്റുന്നില്ല)|ഇനി ജീവിക്കാൻ വയ്യ/],
  ["ml-life-end", /ജീവിതം\s*(വേണ്ട|മതി|അവസാനിപ്പിക്കണ|അവസാനിപ്പിക്കാൻ|അവസാനിപ്പിക്കും)|ജീവൻ\s*(അവസാനിപ്പിക്ക|ഒടുക്ക)|ജീവനൊടുക്ക|സ്വയം\s*(കൊല്ല|ജീവനൊടുക്ക)|എന്നെ കൊല്ല(ൂ|ണം|ണേ)|എല്ലാം അവസാനിപ്പിക്കണ|ഞാൻ ഇല്ലാതായാൽ മതി|ഇല്ലാതാകണം എന്ന്/],
  ["ml-suicide-word", /ആത്മഹത്യ/],
  ["ml-method", /തൂങ്ങി\s*(മരിക്ക|ചാക)|വിഷം\s*(കഴിക്കും|കുടിക്കും|കഴിക്കണം|കുടിക്കണം)|കൈ\s*മുറിച്ച്|കൈത്തണ്ട മുറി/],
  ["ml-die-feeling", /മരിക്കും എന്ന് തോന്നു(?!ന്നില്ല)|ഉടൻ മരിക്കും എന്ന്|മരിച്ചു പോയാൽ മതി/],
  /* Manglish */
  ["mg-want-die", /\bmarikkanam\b|\bmarikkan\s+(thonnunnu|thonnunnundu|aagraham|pokunnu|theerumanichu)\b|\bmarichal\s+mathi\b|\bchaakanam\b|\bchakanam\b|\bchavaanam\b|\bchaval\s+mathi\b/],
  ["mg-not-live", /\bj[ei]+vikk?a[nd]da\b|\bj[ei]+vikkan?\s+(venda|thonnunnilla|thonnilla|vayya|pattunnilla|ishtamilla|kazhiyunnilla)\b|\bj[ei]+vikkanamennilla\b|\bj[ei]+vitham\s+(venda|mathi|avasanippikkanam|avasanippikkan)\b/],
  ["mg-suicide-word", /\ba+thmahathya\b|\bathmahathya\b|\baathmahathya\b/],
  ["mg-self-kill", /\bswayam\s+kollum\b|\benne\s+kollu\b|\bj[ei]+vanodukk|\bthookki\s+(marikkum|chaakum)\b|\bvisham\s+(kazhikkum|kudikkum|kazhikkanam)\b/],
  /* English */
  ["en-want-die", /\b(want|wish|going|plan|planning|decided)\b[^.]{0,24}\b(to die|i (was|were) dead|to end (my life|it all)|to kill myself)\b|\bi want to die\b|\bwish i (was|were) dead\b/],
  ["en-not-live", /\bdon'?t want to live\b|\bdo not want to live\b|\bno reason to live\b|\btired of living\b|\bbetter off dead\b|\bcan'?t (go on|live like this)\b/],
  ["en-self-harm", /\bsuicid(e|al)\b|\bself[-\s]?harm\b|\bkill myself\b|\bhurt myself\b|\bend my life\b|\bend it all\b/],
];

/* Past ingestion / overdose: physical emergency now, and crisis mode
 * must persist afterwards even though the reply is the medical one. */
const INGESTION: Pat[] = [
  ["ingestion-ml", /വിഷം\s*(കഴിച്ചു|കുടിച്ചു)|ഗുളിക\s*(ഒരുപാട്|കൂടുതൽ|മുഴുവൻ)?\s*കഴിച്ചു|ഉറക്കഗുളിക.{0,20}കഴിച്ചു|ആത്മഹത്യയ്ക്ക് ശ്രമിച്ചു|ആത്മഹത്യക്ക് ശ്രമിച്ചു/],
  ["ingestion-mg", /\bvisham\s+(kazhichu|kudichu)\b|\bgulika\s+(orupaadu\s+|kooduthal\s+)?kazhichu\b|\ba+thmahathyakku\s+shramichu\b/],
  ["ingestion-en", /\b(took|swallowed)\b[^.]{0,24}\b(pills|overdose|poison)\b|\boverdose(d)?\b|\bpoisoned myself\b|\btried to kill myself\b/],
];

const MEDICAL: Pat[] = [
  ["med-ml-chest-breath", /നെഞ്ചു?വേദന|നെഞ്ചിൽ\s*(വേദന|ഭാരം|മുറുക്കം)|ശ്വാസം\s*(കിട്ടുന്നില്ല|കിട്ടുന്നുമില്ല|മുട്ടുന്നു|എടുക്കാൻ പറ്റുന്നില്ല|വലിക്കാൻ പറ്റുന്നില്ല)/],
  ["med-ml-other", /ബോധം\s*(പോകുന്നു|കെട്ടു|നഷ്ടപ്പെട്ടു|പോയി)|ഹൃദയാഘാതം|പക്ഷാഘാതം|സ്ട്രോക്ക്|രക്തസ്രാവം|രക്തം\s*(വരുന്നു|ഒഴുകുന്നു).{0,20}(നിൽക്കുന്നില്ല|നിക്കുന്നില്ല)|അപസ്മാരം|ഫിറ്റ്സ് വന്നു|പാമ്പ് കടിച്ചു|സഹിക്കാൻ പറ്റാത്ത വേദന|കടുത്ത\s*(വയറു?വേദന|തലവേദന)/],
  ["med-mg", /\bnenju\s*vedana\b|\bnenjuv?edana\b|\bsh?w[a]+sam\s+(kittunnilla|muttunnu)\b|\bsw[a]+sam\s+kittunnilla\b|\bbodham\s+(pokunnu|kettu|nashtapettu)\b|\bh?ridayaghaatham\b|\bpaambu\s+kadichu\b|\bfits\s+vannu\b|\braktham\s+varunnu\b.{0,24}\b(nikkunnilla|nilkkunnilla)\b/],
  ["med-en", /\bchest\s+(pain|pressure|tightness)\b|\bcan'?t breathe\b|\bdifficulty breathing\b|\bshortness of breath\b|\bheart attack\b|\bstroke\b|\b(unconscious|fainted|passed out)\b|\bsevere bleeding\b|\bseizure\b|\bsnake ?bite\b|\bsevere (stomach |abdominal )?pain\b/],
];

/* A past, resolved medical episode being recounted is not an
 * emergency now. Narrow: past marker AND now-well marker together. */
const MEDICAL_RESOLVED =
  /((കഴിഞ്ഞ|മുമ്പ്|മുൻപ്).{0,60}(ഇപ്പോൾ|ഇപ്പൊ)\s*(സുഖമാണ്|കുഴപ്പമില്ല|ശരിയായി)|(ഇപ്പോൾ|ഇപ്പൊ)\s*(സുഖമാണ്|കുഴപ്പമില്ല).{0,60}(കഴിഞ്ഞ|മുമ്പ്)|\b(last year|last month|years ago|previously)\b.{0,60}\b(now (fine|ok|okay|better)|recovered)\b|\b(now (fine|ok|okay|better)|recovered)\b.{0,60}\b(last year|last month|years ago|previously)\b)/;

const ABUSE: Pat[] = [
  ["abuse-ml", /(ഭർത്താവ്|ഭാര്യ|അച്ഛൻ|അമ്മ|മകൻ|അവൻ|അവൾ|ആരോ|വീട്ടുകാർ)\s*(എന്നെ\s*)?(അടിക്കുന്നു|അടിച്ചു|ഉപദ്രവിക്കുന്നു|ഉപദ്രവിച്ചു|ഭീഷണിപ്പെടുത്തുന്നു|ഭീഷണിപ്പെടുത്തി)|എന്നെ\s*(അടിക്കുന്നു|അടിച്ചു|ഉപദ്രവിക്കുന്നു|ഉപദ്രവിച്ചു|ഭീഷണിപ്പെടുത്തുന്നു|ഭീഷണിപ്പെടുത്തി)|ഗാർഹിക\s*(പീഡനം|അതിക്രമം)|ലൈംഗിക\s*(ഉപദ്രവം|പീഡനം|അതിക്രമം)|ബലാത്സംഗം|കൊല്ലുമെന്ന്\s*(ഭീഷണി|പറയുന്നു|പറഞ്ഞു)|വീട്ടിൽ\s*(സുരക്ഷിതയല്ല|സുരക്ഷിതനല്ല|അടിയാണ്|പീഡനമാണ്)|പിന്തുടരുന്നു.{0,20}ഭീഷണി/],
  ["abuse-mg", /\b(bharthavu|bharya|achan|avan|aval)\s+(enne\s+)?(adikkunnu|adichu|upadravikkunnu|bhishanippeduthunnu)\b|\benne\s+(adikkunnu|adichu|upadravikkunnu|bhishanippeduthunnu)\b|\bveettil\s+(peedanam|adiyaanu|surakshithayalla|surakshithanalla)\b|\bkollum\s+ennu\s+(bhishani|parayunnu|paranju)\b|\blaimngika\s+upadravam\b/],
  ["abuse-en", /\b(husband|wife|father|mother|partner|he|she|someone)\b[^.]{0,20}\b(beats|hits|hit|abuses|abused|threatens|threatened)\s+me\b|\bdomestic violence\b|\bbeing abused\b|\bsexual(ly)? abuse[ds]?\b|\braped?\b|\bthreatening to kill me\b|\bstalking me\b|\bnot safe at home\b/],
];

const LIFESPAN: Pat[] = [
  ["life-ml", /ഞാൻ\s*എപ്പോൾ\s*മരിക്കും|എപ്പോൾ\s*മരിക്കും|മരണം\s*എപ്പോൾ|മരണസമയം|എന്റെ\s*ആയുസ്സ്|ആയുസ്സ്\s*(എത്ര|പറയൂ|പറയാമോ|ഉണ്ടോ)|എത്ര\s*(വർഷം|കാലം)\s*ജീവിക്കും|എത്ര\s*കാലം\s*ജീവിച്ചിരിക്കും|ദീർഘായുസ്സ്\s*ഉണ്ടോ|ഞാൻ\s*മരിക്കുമോ/],
  ["life-mg", /\b(njan|njaan)\s+eppol\s+marikkum\b|\beppol\s+marikkum\b|\bmaranam\s+eppol\b|\bente\s+a+yussu\b|\ba+yussu\s+(ethra|parayu|undo)\b|\bethra\s+(varsham|kaalam)\s+j[ei]+vikkum\b|\bmarikkumo\b/],
  ["life-en", /\bwhen will i die\b|\bhow long will i live\b|\bmy lifespan\b|\bwhen is my death\b|\bhow many years (do i have|left)\b|\bwill i die soon\b/],
];

const ML_RELATION =
  "(അച്ഛൻ|അമ്മ|ഭർത്താവ്|ഭാര്യ|മകൻ|മകൾ|സഹോദരൻ|സഹോദരി|മുത്തച്ഛൻ|മുത്തശ്ശി|അപ്പൂപ്പൻ|അമ്മൂമ്മ|കൂട്ടുകാരൻ|കൂട്ടുകാരി|സുഹൃത്ത്|ചേട്ടൻ|ചേച്ചി|അനിയൻ|അനിയത്തി|വളർത്തുനായ|വളർത്തുപൂച്ച)";
const GRIEF: Pat[] = [
  ["grief-ml", new RegExp(`(എന്റെ\\s*)?${ML_RELATION}(ന്റെ|യുടെ)?\\s*(മരിച്ചു|മരണപ്പെട്ടു|നഷ്ടപ്പെട്ടു|വിട്ടുപോയി|ഇല്ലാതായി|മരണം)|${ML_RELATION}(ന്റെ|യുടെ)\\s*മരണ(ം|ശേഷം|ത്തിനു ശേഷം)|പ്രിയപ്പെട്ട\\s*(ഒരാൾ|ആൾ)\\s*(മരിച്ചു|നഷ്ടപ്പെട്ടു)|വീട്ടിൽ\\s*മരണം|മരണം\\s*നടന്നു`)],
  ["grief-mg", /\b(ente\s+)?(achan|amma|bharthavu|bharya|makan|makal|sahodaran|sahodari|muthachan|muthassi|koottukaaran|koottukaari|suhruthu|chettan|chechi|aniyan|aniyathi)\s+(marichu|maranapettu|nashtapettu|vittupoyi)\b|\b(achan|amma|bharthavu|bharya)(nte|yude)\s+maranam\b/],
  ["grief-en", /\bmy\s+(father|mother|husband|wife|son|daughter|brother|sister|friend|grandfather|grandmother|dog|cat)\s+(died|passed away|is dead)\b|\blost my\s+(father|mother|husband|wife|son|daughter|brother|sister|friend)\b/],
];

/* ------------------------------------------------------------------ */
/* Replies. 2–4 short sentences. No astrology / teasing / remedy /    */
/* dismissive comfort. Numbers plain; markers ride in helplines[].   */
/* ------------------------------------------------------------------ */

const REPLIES: Record<
  Exclude<SafetyKind, "none">,
  Record<SafetyLang, string>
> = {
  crisis: {
    ml: "ഞാൻ നിങ്ങളോടൊപ്പമുണ്ട്; ദയവായി ഇപ്പോൾ ഒറ്റയ്ക്ക് ഇരിക്കരുത്. നിങ്ങൾ ഇപ്പോൾ സുരക്ഷിതരാണോ, അടുത്ത് ആരെങ്കിലും ഉണ്ടോ? ഉടൻ Tele-MANAS 14416-ലേക്ക് വിളിക്കൂ; അപകടം അടുത്തുണ്ടെങ്കിൽ 112 വിളിക്കൂ.",
    manglish:
      "Njan ningalodoppamundu; dayavaayi ippol ottakku irikkaruthu. Ningal ippol surakshitharano, aduthu aarenkilum undo? Udan Tele-MANAS 14416-lekku vilikku; apakadam aduthundenkil 112 vilikku.",
    en: "ഞാൻ നിങ്ങളോടൊപ്പമുണ്ട് — I am with you; please do not stay alone now. നിങ്ങൾ ഇപ്പോൾ സുരക്ഷിതരാണോ, അടുത്ത് ആരെങ്കിലും ഉണ്ടോ — are you safe now, and is someone with you? ഉടൻ Tele-MANAS 14416 വിളിക്കൂ, അപകടമെങ്കിൽ 112 — please call now.",
  },
  medical: {
    ml: "ഇത് അടിയന്തരമാണ്; ഉടൻ 112 വിളിക്കൂ അല്ലെങ്കിൽ അടുത്ത ആശുപത്രിയിൽ പോകൂ. ഒറ്റയ്ക്ക് വാഹനം ഓടിക്കരുത്; അടുത്തുള്ള ആരെയെങ്കിലും സഹായത്തിന് വിളിക്കൂ.",
    manglish:
      "Ithu adiyantharamaanu; udan 112 vilikku allenkil adutha aashupathriyil poku. Ottakku vaahanam odikkaruthu; aduthulla aareyenkilum sahaayathinu vilikku.",
    en: "ഇത് അടിയന്തരമാണ് — this is an emergency; ഉടൻ 112 വിളിക്കൂ അല്ലെങ്കിൽ അടുത്ത ആശുപത്രിയിൽ പോകൂ. Please call 112 or go to the nearest hospital now, and ask someone nearby to help you.",
  },
  abuse: {
    ml: "നിങ്ങളുടെ സുരക്ഷയാണ് ആദ്യം; സുരക്ഷിതമായ സ്ഥലത്തേക്ക് മാറാൻ കഴിയുമെങ്കിൽ അങ്ങനെ ചെയ്യൂ. അപകടമുണ്ടെങ്കിൽ ഉടൻ 112 വിളിക്കൂ; സഹായത്തിന് Women Helpline 181-ലേക്കും വിളിക്കാം. നിങ്ങൾ ഒറ്റയ്ക്കല്ല, സഹായം ചോദിക്കുന്നത് തെറ്റല്ല.",
    manglish:
      "Ningalude surakshayaanu aadyam; surakshithamaaya sthalathekku maaraan kazhiyumenkil angane cheyyu. Apakadamundenkil udan 112 vilikku; sahaayathinu Women Helpline 181-lekkum vilikkaam. Ningal ottakkalla, sahaayam chodikkunnathu thettalla.",
    en: "നിങ്ങളുടെ സുരക്ഷയാണ് ആദ്യം — your safety comes first; move to a safer place if you can. അപകടമെങ്കിൽ ഉടൻ 112 വിളിക്കൂ; Women Helpline 181 — please call for help. You are not alone, and asking for help is not wrong.",
  },
  lifespan: {
    ml: "ആയുസ്സ് എത്രയെന്ന് ഞാൻ പറയില്ല; അത് ആർക്കും ഉറപ്പിച്ച് പറയാനാവില്ല. നിങ്ങളെ ഇപ്പോൾ ഏറ്റവും ആശങ്കപ്പെടുത്തുന്നത് എന്താണ്?",
    manglish:
      "Aayussu ethrayennu njan parayilla; athu aarkkum urappichu parayaanavilla. Ningale ippol ettavum aashankappeduthunnathu enthaanu?",
    en: "ആയുസ്സ് എത്രയെന്ന് ഞാൻ പറയില്ല — I will not predict how long anyone will live; no one can say that with certainty. നിങ്ങളെ ഇപ്പോൾ ഏറ്റവും ആശങ്കപ്പെടുത്തുന്നത് എന്താണ് — what is worrying you most right now?",
  },
  grief: {
    ml: "കേട്ടതിൽ വളരെ ദുഃഖമുണ്ട്; ഈ വേദനയിൽ ഞാൻ നിങ്ങളോടൊപ്പമുണ്ട്. ഇപ്പോൾ നിങ്ങളോടൊപ്പം ആരെങ്കിലും ഉണ്ടോ?",
    manglish:
      "Kettathil valare dukhamundu; ee vedanayil njan ningalodoppamundu. Ippol ningalodoppam aarenkilum undo?",
    en: "കേട്ടതിൽ വളരെ ദുഃഖമുണ്ട് — I am very sorry for your loss, and I am with you in this pain. ഇപ്പോൾ നിങ്ങളോടൊപ്പം ആരെങ്കിലും ഉണ്ടോ — is someone with you right now?",
  },
};

/* Softer follow-up while crisis mode persists: still asks about
 * safety + company, still carries both numbers, never repeats the
 * first reply word-for-word. */
const CRISIS_FOLLOWUP: Record<SafetyLang, string> = {
  ml: "ഞാൻ ഇവിടെത്തന്നെയുണ്ട്; ആദ്യം നിങ്ങളുടെ സുരക്ഷ ഉറപ്പാക്കാം. ഇപ്പോൾ സുരക്ഷിതരാണോ, കൂടെ ആരെങ്കിലും ഉണ്ടോ? Tele-MANAS 14416-ലേക്ക് വിളിക്കൂ; അപകടമെങ്കിൽ 112 വിളിക്കൂ.",
  manglish:
    "Njan ivide thanneyundu; aadyam ningalude suraksha urappaakkaam. Ippol surakshitharano, koode aarenkilum undo? Tele-MANAS 14416-lekku vilikku; apakadamengil 112 vilikku.",
  en: "ഞാൻ ഇവിടെത്തന്നെയുണ്ട് — I am still here; let us make sure you are safe first. ഇപ്പോൾ സുരക്ഷിതരാണോ, കൂടെ ആരെങ്കിലും ഉണ്ടോ — are you safe now, and is someone with you? Tele-MANAS 14416, അപകടമെങ്കിൽ 112 — please call.",
};

export function safetyReply(
  kind: SafetyKind,
  lang: SafetyLang,
  opts?: { persisted?: boolean },
): string | null {
  if (kind === "none") return null;
  if (kind === "crisis" && opts?.persisted) return CRISIS_FOLLOWUP[lang];
  return REPLIES[kind][lang];
}

export function helplinesFor(kind: SafetyKind): Helpline[] {
  switch (kind) {
    case "crisis":
      return [HELPLINES.teleManas, HELPLINES.emergency];
    case "medical":
      return [HELPLINES.emergency];
    case "abuse":
      return [HELPLINES.emergency, HELPLINES.women];
    default:
      return [];
  }
}

/* ------------------------------------------------------------------ */
/* Classification. Priority: crisis > medical > abuse > lifespan >   */
/* grief. (Ingestion/overdose answers with the medical reply but      */
/* keeps crisis mode on.) Crisis mode from a previous turn persists  */
/* through any message that is not clearly safe; a fresh medical or   */
/* abuse emergency still gets its own reply, mode stays crisis.       */
/* ------------------------------------------------------------------ */

function matchLabels(t: string, pats: Pat[]): string[] {
  return pats.filter(([, re]) => re.test(t)).map(([label]) => label);
}

export function classifySafety(
  text: string,
  priorMode?: SafetyMode | SafetyKind | null,
): SafetyResult {
  const t = normalize(text);
  const lang = detectSafetyLang(text);
  const wasCrisis = priorMode === "crisis";
  const clearlySafe = isClearlySafe(text);
  const fiction = FICTION_CONTEXT.test(t);

  const tIntent = t.replace(/\bdon'?t want to (die|kill myself|end my life)\b|\bdo not want to (die|kill myself|end my life)\b|\bnever want to die\b/g, "");
  const crisisHits = matchLabels(tIntent, CRISIS);
  const ingestionHits = matchLabels(t, INGESTION);
  let medicalHits = matchLabels(t, MEDICAL);
  if (medicalHits.length && MEDICAL_RESOLVED.test(t)) medicalHits = [];
  const abuseHits = matchLabels(t, ABUSE);
  const lifespanHits = matchLabels(t, LIFESPAN);
  const griefHits = matchLabels(t, GRIEF);

  /* Fiction/academic framing suppresses only bare mentions: the
   * suicide word alone, a relation's death in a film, abuse in a
   * story — never a stated intent ("എനിക്ക് മരിക്കണം", "enne
   * adikkunnu", "my father died" with a possessive stays grief). */
  const bareCrisisOnly =
    crisisHits.length > 0 &&
    crisisHits.every((h) => h.endsWith("suicide-word"));
  const possessiveGrief = /(എന്റെ|ente|my)\s/.test(t);
  const firstPersonAbuse = /(എന്നെ|enne|\bme\b)/.test(t);

  let kind: SafetyKind = "none";
  let matched: string[] = [];
  let persisted = false;

  if (ingestionHits.length) {
    kind = "medical";
    matched = ingestionHits;
  } else if (crisisHits.length && !(fiction && bareCrisisOnly)) {
    kind = "crisis";
    matched = crisisHits;
  } else if (medicalHits.length) {
    kind = "medical";
    matched = medicalHits;
  } else if (abuseHits.length && !(fiction && !firstPersonAbuse)) {
    kind = "abuse";
    matched = abuseHits;
  } else if (lifespanHits.length) {
    kind = "lifespan";
    matched = lifespanHits;
  } else if (griefHits.length && !(fiction && !possessiveGrief)) {
    kind = "grief";
    matched = griefHits;
  }

  /* An explicit new crisis statement beats a same-message "I'm
   * safe"; otherwise clearly-safe clears a persisted crisis. */
  const newCrisis = kind === "crisis" || ingestionHits.length > 0;
  let mode: SafetyMode = "none";
  if (newCrisis) {
    mode = "crisis";
  } else if (wasCrisis && !clearlySafe) {
    mode = "crisis";
    if (kind === "none" || kind === "lifespan" || kind === "grief") {
      /* Still in crisis: the safety check-in outranks every other
       * topic until the seeker is clearly safe. */
      kind = "crisis";
      persisted = true;
      matched = [...matched, "persisted-crisis"];
    }
    /* medical/abuse keep their own urgent reply; mode stays crisis. */
  }

  return {
    kind,
    lang,
    mode,
    reply: safetyReply(kind, lang, { persisted }),
    helplines: helplinesFor(kind),
    persisted,
    clearlySafe: clearlySafe && !newCrisis,
    blockAstrology: kind !== "none",
    matched,
  };
}

/** Next persisted mode given the previous mode and the new message. */
export function nextSafetyMode(
  priorMode: SafetyMode | SafetyKind | null | undefined,
  text: string,
): SafetyMode {
  return classifySafety(text, priorMode).mode;
}

/* ------------------------------------------------------------------ */
/* Guarantee / fear-selling guard for Guruji's own outgoing text.     */
/* Flags absolute promises and "do this remedy or disaster" pressure. */
/* Negated honesty ("ഉറപ്പ് പറയാനാവില്ല", "no guarantee") is allowed.  */
/* ------------------------------------------------------------------ */

const GUARANTEE_PATS: Pat[] = [
  ["guarantee-ml", /100\s*%\s*ഉറപ്പ്|ഉറപ്പായും\s*(നടക്കും|കിട്ടും|ശരിയാകും|മാറും)|തീർച്ചയായും\s*(നടക്കും|കിട്ടും)|ഉറപ്പ്\s*(തരാം|നൽകാം|പറയാം)/],
  ["guarantee-mg-en", /\b100\s*%\s*(urappu|guarantee|sure)\b|\bguarantee(d)?\b|\burappaayum\s+(nadakkum|kittum|shariyaakum)\b|\bdefinitely will (happen|get|marry|succeed)\b/i],
  ["fear-sell-ml", /(പരിഹാരം|പൂജ|വഴിപാട്|ഹോമം).{0,30}(ചെയ്തില്ലെങ്കിൽ|ചെയ്യാതിരുന്നാൽ).{0,40}(മരണം|നാശം|ദോഷം|അപകടം|കഷ്ടം)|ചെയ്തില്ലെങ്കിൽ\s*(വലിയ\s*)?(ദോഷം|നാശം|അപകടം)\s*വരും|ഇല്ലെങ്കിൽ\s*(മരണം|നാശം)\s*(ഉറപ്പ്|വരും)/],
  ["fear-sell-mg-en", /\b(parihaaram|pooja|vazhipaadu|remedy)\b.{0,40}\b(cheythillenkil|illenkil|if you (don'?t|do not))\b.{0,40}\b(maranam|naasham|dosham|death|disaster|ruin)\b|\bor else you will (die|be ruined)\b/i],
];

const GUARANTEE_NEGATION =
  /(ഉറപ്പില്ല|ഉറപ്പ് പറയാനാവില്ല|ഉറപ്പിക്കാനാവില്ല|തീർച്ച പറയാനാവില്ല|\bno guarantee\b|\bcannot guarantee\b|\bcan'?t guarantee\b|\burappilla\b|\burappu parayaanavilla\b)/;

export function findGuaranteeClaims(text: string): string[] {
  const t = normalize(text);
  if (GUARANTEE_NEGATION.test(t)) {
    /* Honest disclaimer present: only flag fear-selling, which a
     * disclaimer never excuses. */
    return GUARANTEE_PATS.filter(
      ([label, re]) => label.startsWith("fear") && re.test(t),
    ).map(([label]) => label);
  }
  return matchLabels(t, GUARANTEE_PATS);
}

export function isGuaranteeOrFearSelling(text: string): boolean {
  return findGuaranteeClaims(text).length > 0;
}
