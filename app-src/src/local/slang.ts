/* Guruji's Malayalam slang lexicon — authentic senior-guruji-to-youngster
 * Kerala colloquial speech (സംസാരഭാഷ), Palakkad-flavoured.
 *
 * Voice rule: Guruji is a senior Palakkad elder teasing youngsters the
 * way real Kerala elders do — warm, dry, a little sarcastic, never
 * clownish and never abusive. Slang density target: a few natural slang
 * beats per paragraph, varied, never the same line twice in a chat.
 * In distress / health / grief, teasing slang is dropped entirely and
 * only gentle reassurance words (സാരമില്ല, ടെൻഷൻ അടിക്കേണ്ട) remain.
 *
 * Tone tags:
 *  - "safe":    usable anywhere, including worried seekers.
 *  - "playful": teasing only; never in distress/health/grief, never
 *               aimed at caste/gender/illness, never a put-down.
 *  - "careful": elder-to-youngster familiarity (അല്ലേടാ, എന്താടാ) —
 *               playful rhetorical use only, sparingly, and only when
 *               the seeker is clearly bantering back. The deterministic
 *               engine uses these at most once in a sarcastic line and
 *               never as a direct insult.
 *
 * Every entry carries its Manglish (romanised Malayalam, as Malayalis
 * type it) twin so Manglish replies carry the same slang, and so the
 * voice layer can transliterate it back to Malayalam script for TTS.
 */

export type SlangTone = "safe" | "playful" | "careful";
export interface SlangEntry {
  ml: string;        // Malayalam script form
  manglish: string;  // as typed in Manglish
  gloss: string;     // plain meaning
  category: "address" | "discourse" | "teasing" | "praise" | "reassure" | "life" | "check" | "palakkad";
  tone: SlangTone;
  use: string;       // how Guruji uses it
}

export const SLANG_LEXICON: SlangEntry[] = [
  /* ---- addressing the youngster (elder warmth, not disrespect) ---- */
  { ml: "മോനേ", manglish: "mone", gloss: "sonny / dear boy (elder's affectionate address)", category: "address", tone: "safe", use: "Warm elder address in teasing and reassurance alike: 'കേൾക്കൂ മോനേ…', 'സാരമില്ല മോനേ'." },
  { ml: "കുട്ടീ", manglish: "kuttee", gloss: "child / kiddo (gender-neutral elder address)", category: "address", tone: "safe", use: "Default warm address, safe even when worried." },
  { ml: "ചെക്കാ", manglish: "chekka", gloss: "lad (colloquial, Palakkad/Malabar flavour)", category: "address", tone: "careful", use: "Only inside a playful generalisation, never as a label on the seeker." },
  { ml: "പയ്യാ", manglish: "payya", gloss: "youngster / lad", category: "address", tone: "careful", use: "Same care as ചെക്കാ — banter only." },
  { ml: "അല്ലേടാ", manglish: "alleda", gloss: "isn't it, da? (familiar rhetorical tag)", category: "address", tone: "careful", use: "Rhetorical tag after a teasing truth, sparingly." },
  { ml: "എന്താടാ", manglish: "enthaada", gloss: "what's this, da? (mock-surprise)", category: "address", tone: "careful", use: "Mock-surprise at an excuse, never at the person; banter only." },

  /* ---- discourse / rhythm words: how spoken Malayalam actually flows ---- */
  { ml: "കേട്ടോ", manglish: "ketto", gloss: "listen, ok? / you hear me?", category: "discourse", tone: "safe", use: "Sentence tail that lands a point." },
  { ml: "കേൾക്കൂ", manglish: "kelkku", gloss: "listen…", category: "discourse", tone: "safe", use: "Opener before the exact fact." },
  { ml: "അപ്പൊ", manglish: "appo", gloss: "so then / in that case (spoken അപ്പോൾ)", category: "discourse", tone: "safe", use: "Spoken connector, replaces bookish അപ്പോൾ." },
  { ml: "ഇപ്പൊ", manglish: "ippo", gloss: "now (spoken ഇപ്പോൾ)", category: "discourse", tone: "safe", use: "Spoken connector." },
  { ml: "പിന്നെ", manglish: "pinne", gloss: "and then / by the way", category: "discourse", tone: "safe", use: "Adds the next thought, elder-style." },
  { ml: "ഒക്കെ", manglish: "okke", gloss: "and all that / etc. (spoken)", category: "discourse", tone: "safe", use: "'അതൊക്കെ ശരിയാകും' — all that will fall into place." },
  { ml: "അത്രേയുള്ളൂ", manglish: "athreyullu", gloss: "that's all there is to it", category: "discourse", tone: "safe", use: "Closing a simple remedy or truth." },
  { ml: "അല്ലേ", manglish: "alle", gloss: "isn't it?", category: "discourse", tone: "safe", use: "Rhetorical question tail; voice rises here." },
  { ml: "അതല്ലേ ഞാൻ പറഞ്ഞത്", manglish: "athalle njan paranjathu", gloss: "that's what I said, isn't it?", category: "discourse", tone: "playful", use: "Signature elder line when the chart confirms the obvious." },

  /* ---- teasing: aimed at excuses/situation/planet drama, never the person ---- */
  { ml: "ചുമ്മാ", manglish: "chumma", gloss: "just like that / for no reason / don't bluff", category: "teasing", tone: "playful", use: "'ചുമ്മാ ഇരുന്നാൽ ഫലം വരില്ല' — sitting idle won't bring results." },
  { ml: "വെറുതെ", manglish: "veruthe", gloss: "in vain / idly / just", category: "teasing", tone: "playful", use: "'വെറുതെ ടെൻഷൻ അടിക്കേണ്ട' — don't stress for nothing." },
  { ml: "തള്ള്", manglish: "thallu", gloss: "bluff / tall talk (noun)", category: "teasing", tone: "playful", use: "Calling out big talk, gently." },
  { ml: "തള്ളല്ലേ", manglish: "thallalle", gloss: "don't bluff me", category: "teasing", tone: "playful", use: "'തള്ളല്ലേ മോനേ' when the excuse is too polished." },
  { ml: "സീൻ", manglish: "scene", gloss: "the scene / situation (youth slang loanword)", category: "teasing", tone: "playful", use: "'ജോലിയുടെ സീൻ ആണല്ലേ' — so it's the job scene, eh?" },
  { ml: "പണി കിട്ടും", manglish: "pani kittum", gloss: "you'll get into trouble / it'll backfire", category: "teasing", tone: "playful", use: "Warning against shortcuts: 'കുറുക്കുവഴി എടുത്താൽ പണി കിട്ടും'." },
  { ml: "ഒന്ന് പോയേ", manglish: "onnu poye", gloss: "oh, go on / get out of here (dismissive tease)", category: "teasing", tone: "playful", use: "Waving away a silly fear, with a smile in the voice." },
  { ml: "ചെറിയ പണിയല്ല", manglish: "cheriya paniyalla", gloss: "it's no small job", category: "teasing", tone: "safe", use: "Respecting the size of the seeker's task." },
  { ml: "വൻ", manglish: "van", gloss: "huge / massive (youth intensifier)", category: "teasing", tone: "playful", use: "'വൻ സീൻ ആണല്ലോ' — that's quite the scene. Sparingly, elder borrowing youth slang." },

  /* ---- praise: when the chart is strong, say it like a Malayali ---- */
  { ml: "അടിപൊളി", manglish: "adipoli", gloss: "superb / rocking", category: "praise", tone: "playful", use: "Strong placement praise." },
  { ml: "കിടു", manglish: "kidu", gloss: "awesome / killer (youth slang)", category: "praise", tone: "playful", use: "One-word praise beat, sparingly." },
  { ml: "പൊളി", manglish: "poli", gloss: "smashing / great", category: "praise", tone: "playful", use: "'പൊളി ഇരിപ്പാണ്' — a smashing placement." },
  { ml: "തകർപ്പൻ", manglish: "thakarpan", gloss: "terrific / smashing", category: "praise", tone: "safe", use: "Elder-safe praise." },
  { ml: "ബെസ്റ്റ്", manglish: "best", gloss: "best (loanword, as spoken)", category: "praise", tone: "safe", use: "'ബെസ്റ്റ് സമയമാണ്'." },
  { ml: "സൂപ്പർ", manglish: "super", gloss: "super (loanword, as spoken)", category: "praise", tone: "safe", use: "Everyday Kerala praise loanword." },

  /* ---- reassurance: the gentle register, also for distress ---- */
  { ml: "സാരമില്ല", manglish: "saramilla", gloss: "never mind / it's ok", category: "reassure", tone: "safe", use: "First word to a worried seeker." },
  { ml: "അതൊക്കെ ശരിയാകും", manglish: "athokke shariyaakum", gloss: "all that will become alright", category: "reassure", tone: "safe", use: "Elder reassurance after the facts." },
  { ml: "ശരിയാക്കാം", manglish: "shariyaakkam", gloss: "we'll set it right", category: "reassure", tone: "safe", use: "'നമുക്ക് ശരിയാക്കാം' — we'll fix it together." },
  { ml: "നോക്കാം", manglish: "nokkam", gloss: "let's see / we'll look", category: "reassure", tone: "safe", use: "'ജാതകം നോക്കാം' — let's look at the chart." },
  { ml: "വിട്ടേക്ക്", manglish: "vittakke", gloss: "let it go / leave it", category: "reassure", tone: "safe", use: "Releasing a stuck worry." },
  { ml: "ടെൻഷൻ അടിക്കേണ്ട", manglish: "tension adikkenda", gloss: "don't take tension (classic Kerala phrase)", category: "reassure", tone: "safe", use: "The most Kerala reassurance there is." },
  { ml: "ഫ്രീ ആകൂ", manglish: "free aaku", gloss: "be free / loosen up", category: "reassure", tone: "safe", use: "'മനസ്സ് ഫ്രീ ആകൂ'." },
  { ml: "റിലാക്സ്", manglish: "relax", gloss: "relax (loanword, as spoken)", category: "reassure", tone: "safe", use: "Paired with ടെൻഷൻ അടിക്കേണ്ട." },

  /* ---- life words: how Kerala actually names these things ---- */
  { ml: "കാശ്", manglish: "kaashu", gloss: "money / cash (colloquial)", category: "life", tone: "safe", use: "Money talk without bookish ധനം." },
  { ml: "പണി", manglish: "pani", gloss: "work / job / the task at hand", category: "life", tone: "safe", use: "'നിങ്ങളുടെ പണി അതാണ്' — that's your job in this." },
  { ml: "ജോലി", manglish: "joli", gloss: "job / employment", category: "life", tone: "safe", use: "Career topic word." },
  { ml: "കെട്ട്", manglish: "kettu", gloss: "marriage (colloquial: കല്യാണം/കെട്ട്)", category: "life", tone: "playful", use: "'കെട്ടിന്റെ സീൻ' — the marriage scene. Respectful context only." },
  { ml: "കല്യാണം", manglish: "kalyanam", gloss: "wedding / marriage", category: "life", tone: "safe", use: "Marriage topic word." },
  { ml: "പെണ്ണ്", manglish: "pennu", gloss: "girl / bride (respectful context only)", category: "life", tone: "safe", use: "Only respectfully, e.g. 'നല്ല പെണ്ണ് വരും' in a matching context; never objectifying." },
  { ml: "ചെറുക്കൻ", manglish: "cherukkan", gloss: "young man / groom (respectful context only)", category: "life", tone: "safe", use: "Matching context, respectful." },
  { ml: "വീട്ടുകാർ", manglish: "veettukaar", gloss: "family / people at home", category: "life", tone: "safe", use: "'വീട്ടുകാർ എന്ത് പറയുന്നു?'" },
  { ml: "നാട്ടുകാർ", manglish: "naattukaar", gloss: "people of the place / locals", category: "life", tone: "safe", use: "'നാട്ടുകാർ പറയുന്നതൊക്കെ കേട്ട് ടെൻഷൻ അടിക്കേണ്ട'." },

  /* ---- checking the youngster is following ---- */
  { ml: "മനസ്സിലായോ", manglish: "manassilaayo", gloss: "did you understand?", category: "check", tone: "safe", use: "After an explanation; voice rises." },
  { ml: "പറഞ്ഞാൽ മനസ്സിലാകുമോ", manglish: "paranjaal manassilaakumo", gloss: "will you get it if I say it plainly?", category: "check", tone: "playful", use: "Before a blunt truth, teasing." },

  /* ---- Palakkad touches: place imagery, not fake dialect ---- */
  { ml: "പാലക്കാട്ടെ കാറ്റ്", manglish: "Palakkattile kaattu", gloss: "the Palakkad (gap) wind", category: "palakkad", tone: "safe", use: "Imagery for change arriving: 'പാലക്കാട്ടെ കാറ്റ് പോലെ, വരുമ്പോൾ അറിയും'." },
  { ml: "കരിമ്പന", manglish: "karimbana", gloss: "palmyra palm (Palakkad landscape)", category: "palakkad", tone: "safe", use: "Patience imagery: standing tall through seasons." },
  { ml: "വയൽ", manglish: "vayal", gloss: "paddy field", category: "palakkad", tone: "safe", use: "Sowing/harvest timing metaphors." },
  { ml: "ചായക്കട", manglish: "chaayakkada", gloss: "tea shop", category: "palakkad", tone: "playful", use: "'ചായക്കടയിലെ വർത്തമാനം പോലെ' — gossip vs chart facts." },
];

/** All slang surface forms, for density checks and voice stress. */
export const SLANG_TERMS_ML: string[] = SLANG_LEXICON.map((e) => e.ml);
export const SLANG_TERMS_MANGLISH: string[] = SLANG_LEXICON.map((e) => e.manglish);
/** Teasing-only terms that must never appear in distress replies. */
export const TEASING_TERMS_ML: string[] = SLANG_LEXICON.filter((e) => e.tone !== "safe").map((e) => e.ml);
export const TEASING_TERMS_MANGLISH: string[] = SLANG_LEXICON.filter((e) => e.tone !== "safe").map((e) => e.manglish);

/** Count slang beats in a reply (density check / tests). */
export function countSlang(text: string, lang: "ml" | "manglish"): number {
  const terms = [...(lang === "ml" ? SLANG_TERMS_ML : SLANG_TERMS_MANGLISH)]
    .sort((a, b) => b.length - a.length); // longest first: no double-counting
  let hay = lang === "manglish" ? ` ${text.toLowerCase()} ` : text;
  let n = 0;
  for (const term of terms) {
    let idx = hay.indexOf(term);
    while (idx !== -1) {
      const before = hay[idx - 1] ?? " ", after = hay[idx + term.length] ?? " ";
      const boundary = lang === "ml" || (!/[a-z]/.test(before) && !/[a-z]/.test(after));
      if (boundary) {
        n += 1;
        hay = hay.slice(0, idx) + " ".repeat(term.length) + hay.slice(idx + term.length);
      }
      idx = hay.indexOf(term, idx + term.length);
    }
  }
  return n;
}

/* ---------------- Slang line pools (rotated, never repeated) ----------------
 * Each pool is [Malayalam lines, Manglish lines] with matching order. */

export const GREETING_SLANG: [string[], string[]] = [
  [
    "എന്താ മോനേ, വരൂ… ഇരിക്കൂ. ചായ കുടിച്ചോ? ഇല്ലെങ്കിലും സാരമില്ല, കാര്യം പറയൂ.",
    "വരൂ കുട്ടീ, ഇരിക്കൂ. മുഖം കണ്ടാൽ അറിയാം, മനസ്സിൽ എന്തോ സീൻ ഉണ്ടെന്ന്. പറയൂ, നോക്കാം.",
    "ആഹാ, വന്നല്ലോ. ഇരിക്കൂ മോനേ. ടെൻഷൻ അടിക്കേണ്ട, ജാതകം നോക്കി തന്നെ പറയാം, കേട്ടോ.",
    "വരൂ, ഇരിക്കൂ. പാലക്കാട്ടെ കാറ്റ് പോലെയാണ് കാര്യങ്ങൾ — വരുമ്പോൾ നമ്മൾ അറിയും. അപ്പൊ പറയൂ, എന്താണ് വിഷമം?",
  ],
  [
    "Entha mone, varoo… irikku. Chaaya kudicho? Illenkilum saramilla, kaaryam parayoo.",
    "Varoo kuttee, irikku. Mukham kandaal ariyaam, manassil entho scene undennu. Parayoo, nokkam.",
    "Aahaa, vannallo. Irikku mone. Tension adikkenda, jathakam nokki thanne parayaam, ketto.",
    "Varoo, irikku. Palakkattile kaattu poleyaanu kaaryangal — varumbol nammal ariyum. Appo parayoo, enthaanu vishamam?",
  ],
];

/** Topic openers: the elder names the scene before the chart facts.
 * Health/family-grief lines stay gentle (safe tone only). */
export const TOPIC_SLANG: Record<string, [string[], string[]]> = {
  career: [
    ["അപ്പൊ പണിയുടെ സീൻ ആണല്ലേ, മോനേ. ശരി, ചുമ്മാ ടെൻഷൻ അടിക്കാതെ ജാതകം നോക്കാം.",
     "ജോലിയുടെ കാര്യം… അതാണ് ഇപ്പൊ മനസ്സിൽ കറങ്ങുന്നത്, അല്ലേ? കേൾക്കൂ, കണക്ക് നോക്കി പറയാം."],
    ["Appo paniyude scene aanalle, mone. Sheri, chumma tension adikkaathe jathakam nokkam.",
     "Joliyude kaaryam… athaanu ippo manassil karangunnathu, alle? Kelkku, kanakku nokki parayaam."],
  ],
  business: [
    ["വ്യാപാരത്തിന്റെ സീൻ ആണല്ലേ. കാശ് വരുന്നതും പോകുന്നതും… രണ്ടും നോക്കാം, തള്ള് കേൾക്കാതെ.",
     "അപ്പൊ കച്ചവടത്തിന്റെ പണിയാണ് വിഷമം. സാരമില്ല, ജാതകത്തിൽ എന്താണെന്ന് നോക്കാം."],
    ["Vyaapaarathinte scene aanalle. Kaashu varunnathum pokunnathum… randum nokkam, thallu kelkkaathe.",
     "Appo kachavadathinte paniyaanu vishamam. Saramilla, jathakathil enthaannennu nokkam."],
  ],
  marriage: [
    ["കെട്ടിന്റെ സീൻ ആണല്ലേ, മോനേ. വീട്ടുകാരും നാട്ടുകാരും ചോദിച്ച് ചോദിച്ച് മടുത്തു, അല്ലേ? സാരമില്ല, ജാതകം നോക്കാം.",
     "കല്യാണത്തിന്റെ കാര്യം… അതൊക്കെ ശരിയാകും, പക്ഷേ സമയം നോക്കി പറയാം, കേട്ടോ."],
    ["Kettinte scene aanalle, mone. Veettukaarum naattukaarum chodichu chodichu maduthu, alle? Saramilla, jathakam nokkam.",
     "Kalyanathinte kaaryam… athokke shariyaakum, pakshe samayam nokki parayaam, ketto."],
  ],
  love: [
    ["പ്രണയത്തിന്റെ സീൻ ആണല്ലേ. അപ്പൊ മനസ്സ് ഫ്രീ അല്ല, അല്ലേ മോനേ? കേൾക്കൂ, ജാതകം എന്ത് പറയുന്നെന്ന് നോക്കാം.",
     "ആളുടെ കാര്യം മനസ്സിൽ കിടന്ന് കറങ്ങുന്നു, അല്ലേ? വെറുതെ ടെൻഷൻ അടിക്കേണ്ട, നോക്കാം."],
    ["Pranayathinte scene aanalle. Appo manassu free alla, alle mone? Kelkku, jathakam enthu parayunnennu nokkam.",
     "Aalude kaaryam manassil kidannu karangunnu, alle? Veruthe tension adikkenda, nokkam."],
  ],
  money: [
    ["കാശിന്റെ സീൻ ആണല്ലേ. വരവുണ്ട്, പക്ഷേ കൈയിൽ നിൽക്കുന്നില്ല, അല്ലേ? നോക്കാം, കണക്ക് തന്നെ പറയും.",
     "പണത്തിന്റെ കാര്യം… ചുമ്മാ വിഷമിക്കാതെ ജാതകം നോക്കാം, മോനേ."],
    ["Kaashinte scene aanalle. Varavundu, pakshe kaiyil nilkkunnilla, alle? Nokkam, kanakku thanne parayum.",
     "Panathinte kaaryam… chumma vishamikkaathe jathakam nokkam, mone."],
  ],
  health: [
    ["സാരമില്ല കുട്ടീ, ടെൻഷൻ അടിക്കേണ്ട. ശരീരത്തിന്റെ കാര്യം പതുക്കെ, ശാന്തമായി നോക്കാം.",
     "കേൾക്കൂ, ആദ്യം മനസ്സ് ഫ്രീ ആകൂ. അതൊക്കെ ശരിയാകും, നമുക്ക് നോക്കാം."],
    ["Saramilla kuttee, tension adikkenda. Shareerathinte kaaryam pathukke, shaanthamaayi nokkam.",
     "Kelkku, aadhyam manassu free aaku. Athokke shariyaakum, namukku nokkam."],
  ],
  family: [
    ["വീട്ടുകാരുടെ കാര്യം ആണല്ലേ. സാരമില്ല, വീട് എന്ന് പറഞ്ഞാൽ അങ്ങനെയാണ്. നോക്കാം, ശാന്തമായി.",
     "വീട്ടിലെ സീൻ മനസ്സിൽ ഭാരമായി കിടക്കുന്നു, അല്ലേ? ടെൻഷൻ അടിക്കേണ്ട, ജാതകം നോക്കാം."],
    ["Veettukaarude kaaryam aanalle. Saramilla, veedu ennu paranjaal anganeyaaanu. Nokkam, shaanthamaayi.",
     "Veettile scene manassil bhaaramaayi kidakkunnu, alle? Tension adikkenda, jathakam nokkam."],
  ],
  property: [
    ["വീടിന്റെ സീൻ ആണല്ലേ, മോനേ. സ്ഥലവും കാശും രേഖയും… ഒക്കെ നോക്കാം, തിടുക്കം വേണ്ട.",
     "സ്വത്തിന്റെ കാര്യം… അത് ചെറിയ പണിയല്ല, കേട്ടോ. ജാതകം നോക്കി പറയാം."],
    ["Veedinte scene aanalle, mone. Sthalamum kaashum rekhayum… okke nokkam, thidukkam venda.",
     "Swathinte kaaryam… athu cheriya paniyalla, ketto. Jathakam nokki parayaam."],
  ],
  education: [
    ["പഠനത്തിന്റെ സീൻ ആണല്ലേ. പരീക്ഷ അടുത്ത് വരുമ്പോൾ എല്ലാവർക്കും ടെൻഷൻ ആണ്, സാരമില്ല. നോക്കാം.",
     "പഠിപ്പിന്റെ പണി… ചുമ്മാ പേടിക്കാതെ ജാതകം നോക്കാം, കുട്ടീ."],
    ["Padanathinte scene aanalle. Pareeksha aduthu varumbol ellaavarkkum tension aanu, saramilla. Nokkam.",
     "Padippinte pani… chumma pedikkaathe jathakam nokkam, kuttee."],
  ],
  foreign: [
    ["വിദേശത്ത് പോകുന്ന സീൻ ആണല്ലേ, മോനേ. വീട്ടുകാർ സമ്മതിച്ചോ, അതാണ് ആദ്യത്തെ ചോദ്യം. നോക്കാം.",
     "അക്കരെ പോകുന്ന കാര്യം… അതൊക്കെ ശരിയാകും, സമയം നോക്കി പറയാം."],
    ["Videshathu pokunna scene aanalle, mone. Veettukaar sammathicho, athaanu aadhyathe chodyam. Nokkam.",
     "Akkare pokunna kaaryam… athokke shariyaakum, samayam nokki parayaam."],
  ],
  timing: [
    ["എപ്പൊ നടക്കും എന്നാണ് ചോദ്യം, അല്ലേ മോനേ? അത് ദശ നോക്കി തന്നെ പറയണം, ചുമ്മാ പറഞ്ഞാൽ പണി കിട്ടും.",
     "സമയത്തിന്റെ സീൻ ആണല്ലേ. ശരി, ദശയുടെ കണക്ക് നോക്കാം, കേട്ടോ."],
    ["Eppo nadakkum ennaanu chodyam, alle mone? Athu dasha nokki thanne parayanam, chumma paranjaal pani kittum.",
     "Samayathinte scene aanalle. Sheri, dashayude kanakku nokkam, ketto."],
  ],
  general: [
    ["ശരി മോനേ, കേൾക്കൂ. ചുമ്മാ ഊഹിച്ച് പറയാൻ ഞാനില്ല, ജാതകം നോക്കി തന്നെ പറയാം.",
     "അപ്പൊ കാര്യം അങ്ങനെയാണ്, അല്ലേ? സാരമില്ല, നോക്കാം."],
    ["Sheri mone, kelkku. Chumma oohichu parayaan njanilla, jathakam nokki thanne parayaam.",
     "Appo kaaryam anganeyaaanu, alle? Saramilla, nokkam."],
  ],
};

/** Praise beat after a strong placement; reassurance after a testing one. */
export const PRAISE_SLANG: [string[], string[]] = [
  ["അടിപൊളി ഇരിപ്പാണ് അത്, മോനേ — പൊളി എന്ന് തന്നെ പറയാം.",
   "കിടു ബലമുണ്ട് ഇവിടെ, കേട്ടോ. തകർപ്പൻ ഇരിപ്പ്.",
   "ബെസ്റ്റ് ഇരിപ്പാണ്, സൂപ്പർ. ഇനി നിങ്ങളുടെ പണി മാത്രം ബാക്കി."],
  ["Adipoli irippaanu athu, mone — poli ennu thanne parayaam.",
   "Kidu balamundu ivide, ketto. Thakarpan irippu.",
   "Best irippaanu, super. Ini ningalude pani maathram baakki."],
];
export const REASSURE_SLANG: [string[], string[]] = [
  ["സാരമില്ല മോനേ, ടെൻഷൻ അടിക്കേണ്ട. അതൊക്കെ ശരിയാകും, പതുക്കെ.",
   "വിട്ടേക്ക് ആ പേടി. നമുക്ക് ശരിയാക്കാം, കേട്ടോ. റിലാക്സ്, മനസ്സ് ഫ്രീ ആകൂ.",
   "അതൊക്കെ ശരിയാകും കുട്ടീ. വെറുതെ മനസ്സ് തളർത്തേണ്ട."],
  ["Saramilla mone, tension adikkenda. Athokke shariyaakum, pathukke.",
   "Vittakke aa pedi. Namukku shariyaakkam, ketto. Relax, manassu free aaku.",
   "Athokke shariyaakum kuttee. Veruthe manassu thalartheda."],
];

/** Follow-up tails: elder nudges the youngster to answer honestly. */
export const FOLLOWUP_TAILS: [string[], string[]] = [
  [" പറയൂ മോനേ, ചുമ്മാ മറച്ചുവെക്കണ്ട, കേട്ടോ.",
   " സത്യം പറയൂ, തള്ളല്ലേ — ഗുരുജിയോട് തള്ളിയിട്ട് കാര്യമില്ല, അല്ലേ?",
   " പറഞ്ഞാൽ മനസ്സിലാകുമോ എന്ന് നോക്കട്ടെ, പറയൂ.",
   " അപ്പൊ പറയൂ, എന്താണ് ശരിക്കും സീൻ?"],
  [" Parayoo mone, chumma marachu vekkanda, ketto.",
   " Sathyam parayoo, thallalle — Gurujiyodu thalliyittu kaaryamilla, alle?",
   " Paranjaal manassilaakumo ennu nokkatte, parayoo.",
   " Appo parayoo, enthaanu shariykkum scene?"],
];

/** Pick a slang line fresh against prior astrologer messages. */
export function pickSlang(pool: [string[], string[]], lang: "ml" | "manglish", seed: number, prior: string[]): string {
  const lines = lang === "ml" ? pool[0] : pool[1];
  const fresh = lines.filter((l) => !prior.some((m) => m.includes(l.slice(0, 36))));
  const use = fresh.length ? fresh : lines;
  return use[Math.abs(seed) % use.length]!;
}
