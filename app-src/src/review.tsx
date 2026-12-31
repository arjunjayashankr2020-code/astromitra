import { useState } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "@tanstack/react-query";
import {
  Check, ClipboardCheck, Crown, Globe, MessageCircle, ScrollText, ShieldCheck, Sparkles, Star, X,
} from "lucide-react";
import { actionFields } from "./local/fields";
import type { Actions } from "../server/actions";
import { api } from "./api";
import type { LangCode } from "../server/catalog";

const FIELDS = actionFields<typeof Actions>();

/* Friend-review mode UI: shown only to shared-link guests (the server
   reports reviewMode for non-owner viewers). The owner never sees the
   banner/checklist in his own Space; feedback lands in Admin → Feedback. */

const en = {
  bannerTitle: "Demo preview — tell us what you think",
  bannerSub: "You're trying AstroMitra before launch. Everything here is a demo: no real payment, no sign-in needed.",
  giveFeedback: "Give feedback",
  checklist: "Review checklist",
  checklistTitle: "Try these 4 things",
  checklistSub: "Two minutes each — then tell us what worked and what didn't.",
  taskKundli: "Generate your free kundli",
  taskChat: "Chat with an astrologer (first session free)",
  taskPlans: "Look at the Mitra plans & prices",
  taskLanguage: "Switch the app to your language",
  formTitle: "Your review",
  formSub: "Honest answers help most. Your name is optional.",
  yourName: "Your name (optional)",
  rating: "Overall, how was it?",
  liked: "What did you like?",
  likedPh: "e.g. Kundli felt precise, chat reply in Malayalam…",
  confused: "What confused or annoyed you?",
  confusedPh: "e.g. Didn't understand plan minutes, a button was hard to find…",
  wouldPay: "Would you pay for a plan?",
  yes: "Yes", maybe: "Maybe", no: "No",
  whichTier: "Which plan would you pick?",
  submit: "Send feedback",
  sending: "Sending…",
  ratingError: "Please tap a star rating first.",
  thanksTitle: "Thank you!",
  thanksSub: "Your feedback went straight to the AstroMitra team. Keep exploring the demo if you like.",
  close: "Close",
  demoNoteTitle: "You're in the friend-review demo",
  demoNote: "Sign-in is switched off in this preview, so nobody can log in as someone else. Payments are sandbox-only — no real money moves. Your demo kundlis, chats and plan stay separate from the owner's data.",
  openChecklist: "Open review checklist",
};
export type ReviewKey = keyof typeof en;
type Dict = Record<ReviewKey, string>;

const hi: Dict = {
  bannerTitle: "डेमो प्रीव्यू — बताइए आपको कैसा लगा",
  bannerSub: "आप लॉन्च से पहले AstroMitra आज़मा रहे हैं। यहाँ सब डेमो है: कोई असली पेमेंट नहीं, लॉगिन की ज़रूरत नहीं।",
  giveFeedback: "फ़ीडबैक दें",
  checklist: "रिव्यू चेकलिस्ट",
  checklistTitle: "ये 4 चीज़ें आज़माएँ",
  checklistSub: "हर एक में दो मिनट — फिर बताइए क्या अच्छा लगा और क्या नहीं।",
  taskKundli: "अपनी मुफ़्त कुंडली बनाएँ",
  taskChat: "ज्योतिषी से चैट करें (पहला सत्र मुफ़्त)",
  taskPlans: "Mitra प्लान और कीमतें देखें",
  taskLanguage: "ऐप को अपनी भाषा में बदलें",
  formTitle: "आपका रिव्यू",
  formSub: "ईमानदार जवाब सबसे काम के हैं। नाम देना ज़रूरी नहीं।",
  yourName: "आपका नाम (वैकल्पिक)",
  rating: "कुल मिलाकर कैसा रहा?",
  liked: "क्या अच्छा लगा?",
  likedPh: "जैसे कुंडली सटीक लगी, हिंदी में चैट जवाब…",
  confused: "क्या समझ नहीं आया या परेशान किया?",
  confusedPh: "जैसे प्लान मिनट समझ नहीं आए, बटन ढूँढना मुश्किल था…",
  wouldPay: "क्या आप प्लान के लिए पैसे देंगे?",
  yes: "हाँ", maybe: "शायद", no: "नहीं",
  whichTier: "कौन-सा प्लान चुनेंगे?",
  submit: "फ़ीडबैक भेजें",
  sending: "भेज रहे हैं…",
  ratingError: "पहले स्टार रेटिंग चुनें।",
  thanksTitle: "धन्यवाद!",
  thanksSub: "आपका फ़ीडबैक AstroMitra टीम तक पहुँच गया। चाहें तो डेमो और आज़माएँ।",
  close: "बंद करें",
  demoNoteTitle: "आप फ्रेंड-रिव्यू डेमो में हैं",
  demoNote: "इस प्रीव्यू में लॉगिन बंद है, ताकि कोई किसी और के रूप में लॉगिन न कर सके। पेमेंट सिर्फ़ सैंडबॉक्स हैं — असली पैसा नहीं जाता। आपकी डेमो कुंडली, चैट और प्लान मालिक के डेटा से अलग रहते हैं।",
  openChecklist: "रिव्यू चेकलिस्ट खोलें",
};

const ml: Dict = {
  bannerTitle: "ഡെമോ പ്രിവ്യൂ — അഭിപ്രായം പറയൂ",
  bannerSub: "ലോഞ്ചിന് മുമ്പ് AstroMitra പരീക്ഷിക്കുകയാണ് നിങ്ങൾ. ഇവിടെ എല്ലാം ഡെമോയാണ്: യഥാർത്ഥ പേയ്‌മെന്റില്ല, ലോഗിൻ വേണ്ട.",
  giveFeedback: "അഭിപ്രായം നൽകൂ",
  checklist: "റിവ്യൂ ചെക്ക്‌ലിസ്റ്റ്",
  checklistTitle: "ഈ 4 കാര്യങ്ങൾ പരീക്ഷിക്കൂ",
  checklistSub: "ഓരോന്നിനും രണ്ട് മിനിറ്റ് — എന്നിട്ട് എന്ത് നന്നായി, എന്ത് നന്നായില്ല എന്ന് പറയൂ.",
  taskKundli: "സൗജന്യ കുണ്ഡലി ഉണ്ടാക്കൂ",
  taskChat: "ജ്യോതിഷിയുമായി ചാറ്റ് ചെയ്യൂ (ആദ്യ സെഷൻ സൗജന്യം)",
  taskPlans: "Mitra പ്ലാനുകളും വിലകളും കാണൂ",
  taskLanguage: "ആപ്പ് നിങ്ങളുടെ ഭാഷയിലേക്ക് മാറ്റൂ",
  formTitle: "നിങ്ങളുടെ റിവ്യൂ",
  formSub: "സത്യസന്ധമായ ഉത്തരങ്ങളാണ് ഏറ്റവും ഉപകാരം. പേര് നൽകണമെന്നില്ല.",
  yourName: "നിങ്ങളുടെ പേര് (നിർബന്ധമല്ല)",
  rating: "മൊത്തത്തിൽ എങ്ങനെയുണ്ടായിരുന്നു?",
  liked: "എന്താണ് ഇഷ്ടപ്പെട്ടത്?",
  likedPh: "ഉദാ: കുണ്ഡലി കൃത്യമായി തോന്നി, മലയാളത്തിൽ ചാറ്റ് മറുപടി…",
  confused: "എന്താണ് ആശയക്കുഴപ്പമോ ബുദ്ധിമുട്ടോ ഉണ്ടാക്കിയത്?",
  confusedPh: "ഉദാ: പ്ലാൻ മിനിറ്റുകൾ മനസ്സിലായില്ല, ബട്ടൺ കണ്ടെത്താൻ ബുദ്ധിമുട്ടി…",
  wouldPay: "ഒരു പ്ലാനിന് പണം നൽകുമോ?",
  yes: "അതെ", maybe: "ഒരുപക്ഷേ", no: "ഇല്ല",
  whichTier: "ഏത് പ്ലാൻ തിരഞ്ഞെടുക്കും?",
  submit: "അഭിപ്രായം അയക്കൂ",
  sending: "അയക്കുന്നു…",
  ratingError: "ആദ്യം സ്റ്റാർ റേറ്റിംഗ് തിരഞ്ഞെടുക്കൂ.",
  thanksTitle: "നന്ദി!",
  thanksSub: "നിങ്ങളുടെ അഭിപ്രായം AstroMitra ടീമിന് ലഭിച്ചു. വേണമെങ്കിൽ ഡെമോ തുടർന്ന് പരീക്ഷിക്കൂ.",
  close: "അടയ്ക്കൂ",
  demoNoteTitle: "നിങ്ങൾ ഫ്രണ്ട്-റിവ്യൂ ഡെമോയിലാണ്",
  demoNote: "ഈ പ്രിവ്യൂവിൽ ലോഗിൻ ഓഫാണ്, അതിനാൽ ആർക്കും മറ്റൊരാളായി ലോഗിൻ ചെയ്യാനാവില്ല. പേയ്‌മെന്റുകൾ സാൻഡ്‌ബോക്സ് മാത്രം — യഥാർത്ഥ പണം പോകില്ല. നിങ്ങളുടെ ഡെമോ കുണ്ഡലിയും ചാറ്റും പ്ലാനും ഉടമയുടെ ഡാറ്റയിൽ നിന്ന് വേറിട്ടാണ്.",
  openChecklist: "റിവ്യൂ ചെക്ക്‌ലിസ്റ്റ് തുറക്കൂ",
};

const ta: Dict = {
  bannerTitle: "டெமோ முன்னோட்டம் — உங்கள் கருத்தைச் சொல்லுங்கள்",
  bannerSub: "வெளியீட்டிற்கு முன் AstroMitra-வை முயற்சிக்கிறீர்கள். இங்கு எல்லாம் டெமோ: உண்மையான கட்டணம் இல்லை, உள்நுழைவு தேவையில்லை.",
  giveFeedback: "கருத்து தெரிவிக்கவும்",
  checklist: "மதிப்பாய்வு பட்டியல்",
  checklistTitle: "இந்த 4 விஷயங்களை முயற்சிக்கவும்",
  checklistSub: "ஒவ்வொன்றும் இரண்டு நிமிடங்கள் — பிறகு எது நன்றாக இருந்தது, எது இல்லை என்று சொல்லுங்கள்.",
  taskKundli: "உங்கள் இலவச ஜாதகத்தை உருவாக்கவும்",
  taskChat: "ஜோதிடருடன் அரட்டை (முதல் அமர்வு இலவசம்)",
  taskPlans: "Mitra திட்டங்களையும் விலைகளையும் பார்க்கவும்",
  taskLanguage: "ஆப்பை உங்கள் மொழிக்கு மாற்றவும்",
  formTitle: "உங்கள் மதிப்பாய்வு",
  formSub: "நேர்மையான பதில்கள் மிகவும் உதவும். பெயர் விருப்பமானது.",
  yourName: "உங்கள் பெயர் (விருப்பம்)",
  rating: "மொத்தத்தில் எப்படி இருந்தது?",
  liked: "என்ன பிடித்தது?",
  likedPh: "எ.கா. ஜாதகம் துல்லியமாக இருந்தது, தமிழில் பதில்…",
  confused: "என்ன குழப்பமாக அல்லது எரிச்சலாக இருந்தது?",
  confusedPh: "எ.கா. திட்ட நிமிடங்கள் புரியவில்லை…",
  wouldPay: "ஒரு திட்டத்திற்கு பணம் செலுத்துவீர்களா?",
  yes: "ஆம்", maybe: "ஒருவேளை", no: "இல்லை",
  whichTier: "எந்தத் திட்டத்தைத் தேர்ந்தெடுப்பீர்கள்?",
  submit: "கருத்தை அனுப்பவும்",
  sending: "அனுப்புகிறது…",
  ratingError: "முதலில் நட்சத்திர மதிப்பீட்டைத் தேர்ந்தெடுக்கவும்.",
  thanksTitle: "நன்றி!",
  thanksSub: "உங்கள் கருத்து AstroMitra குழுவைச் சென்றடைந்தது.",
  close: "மூடு",
  demoNoteTitle: "நீங்கள் நண்பர்-மதிப்பாய்வு டெமோவில் உள்ளீர்கள்",
  demoNote: "இந்த முன்னோட்டத்தில் உள்நுழைவு அணைக்கப்பட்டுள்ளது. கட்டணங்கள் சாண்ட்பாக்ஸ் மட்டுமே — உண்மையான பணம் செல்லாது. உங்கள் டெமோ தரவு உரிமையாளரின் தரவிலிருந்து தனியாக உள்ளது.",
  openChecklist: "மதிப்பாய்வு பட்டியலைத் திறக்கவும்",
};

const te: Dict = {
  bannerTitle: "డెమో ప్రివ్యూ — మీ అభిప్రాయం చెప్పండి",
  bannerSub: "లాంచ్‌కు ముందు AstroMitra ను ప్రయత్నిస్తున్నారు. ఇక్కడ అంతా డెమో: నిజమైన చెల్లింపు లేదు, లాగిన్ అవసరం లేదు.",
  giveFeedback: "అభిప్రాయం ఇవ్వండి",
  checklist: "రివ్యూ చెక్‌లిస్ట్",
  checklistTitle: "ఈ 4 విషయాలు ప్రయత్నించండి",
  checklistSub: "ఒక్కోదానికి రెండు నిమిషాలు — తర్వాత ఏది బాగుందో, ఏది కాదో చెప్పండి.",
  taskKundli: "మీ ఉచిత కుండలి తయారు చేయండి",
  taskChat: "జ్యోతిష్కుడితో చాట్ (మొదటి సెషన్ ఉచితం)",
  taskPlans: "Mitra ప్లాన్‌లు, ధరలు చూడండి",
  taskLanguage: "యాప్‌ను మీ భాషకు మార్చండి",
  formTitle: "మీ రివ్యూ",
  formSub: "నిజాయితీ సమాధానాలు ఎక్కువగా సహాయపడతాయి. పేరు ఐచ్ఛికం.",
  yourName: "మీ పేరు (ఐచ్ఛికం)",
  rating: "మొత్తంగా ఎలా ఉంది?",
  liked: "ఏది నచ్చింది?",
  likedPh: "ఉదా: కుండలి ఖచ్చితంగా అనిపించింది…",
  confused: "ఏది గందరగోళంగా లేదా చిరాకుగా అనిపించింది?",
  confusedPh: "ఉదా: ప్లాన్ నిమిషాలు అర్థం కాలేదు…",
  wouldPay: "ప్లాన్ కోసం చెల్లిస్తారా?",
  yes: "అవును", maybe: "బహుశా", no: "కాదు",
  whichTier: "ఏ ప్లాన్ ఎంచుకుంటారు?",
  submit: "అభిప్రాయం పంపండి",
  sending: "పంపుతోంది…",
  ratingError: "ముందు స్టార్ రేటింగ్ ఎంచుకోండి.",
  thanksTitle: "ధన్యవాదాలు!",
  thanksSub: "మీ అభిప్రాయం AstroMitra బృందానికి చేరింది.",
  close: "మూసివేయండి",
  demoNoteTitle: "మీరు ఫ్రెండ్-రివ్యూ డెమోలో ఉన్నారు",
  demoNote: "ఈ ప్రివ్యూలో లాగిన్ ఆఫ్‌లో ఉంది. చెల్లింపులు శాండ్‌బాక్స్ మాత్రమే — నిజమైన డబ్బు వెళ్లదు. మీ డెమో డేటా యజమాని డేటా నుండి వేరుగా ఉంటుంది.",
  openChecklist: "రివ్యూ చెక్‌లిస్ట్ తెరవండి",
};

const kn: Dict = {
  bannerTitle: "ಡೆಮೋ ಪೂರ್ವವೀಕ್ಷಣೆ — ನಿಮ್ಮ ಅಭಿಪ್ರಾಯ ಹೇಳಿ",
  bannerSub: "ಬಿಡುಗಡೆಗೂ ಮೊದಲು AstroMitra ಪ್ರಯತ್ನಿಸುತ್ತಿದ್ದೀರಿ. ಇಲ್ಲಿ ಎಲ್ಲವೂ ಡೆಮೋ: ನಿಜವಾದ ಪಾವತಿ ಇಲ್ಲ, ಲಾಗಿನ್ ಬೇಡ.",
  giveFeedback: "ಅಭಿಪ್ರಾಯ ನೀಡಿ",
  checklist: "ವಿಮರ್ಶೆ ಪಟ್ಟಿ",
  checklistTitle: "ಈ 4 ವಿಷಯಗಳನ್ನು ಪ್ರಯತ್ನಿಸಿ",
  checklistSub: "ಪ್ರತಿಯೊಂದಕ್ಕೂ ಎರಡು ನಿಮಿಷ — ನಂತರ ಏನು ಚೆನ್ನಾಗಿತ್ತು, ಏನು ಇಲ್ಲ ಹೇಳಿ.",
  taskKundli: "ನಿಮ್ಮ ಉಚಿತ ಕುಂಡಲಿ ಮಾಡಿ",
  taskChat: "ಜ್ಯೋತಿಷಿಯೊಂದಿಗೆ ಚಾಟ್ (ಮೊದಲ ಅವಧಿ ಉಚಿತ)",
  taskPlans: "Mitra ಯೋಜನೆಗಳು ಮತ್ತು ಬೆಲೆ ನೋಡಿ",
  taskLanguage: "ಆಪ್ ಅನ್ನು ನಿಮ್ಮ ಭಾಷೆಗೆ ಬದಲಿಸಿ",
  formTitle: "ನಿಮ್ಮ ವಿಮರ್ಶೆ",
  formSub: "ಪ್ರಾಮಾಣಿಕ ಉತ್ತರಗಳು ಹೆಚ್ಚು ಸಹಾಯ ಮಾಡುತ್ತವೆ. ಹೆಸರು ಐಚ್ಛಿಕ.",
  yourName: "ನಿಮ್ಮ ಹೆಸರು (ಐಚ್ಛಿಕ)",
  rating: "ಒಟ್ಟಾರೆ ಹೇಗಿತ್ತು?",
  liked: "ಏನು ಇಷ್ಟವಾಯಿತು?",
  likedPh: "ಉದಾ: ಕುಂಡಲಿ ನಿಖರವೆನಿಸಿತು…",
  confused: "ಏನು ಗೊಂದಲ ಅಥವಾ ಕಿರಿಕಿರಿ ಉಂಟುಮಾಡಿತು?",
  confusedPh: "ಉದಾ: ಯೋಜನೆ ನಿಮಿಷಗಳು ಅರ್ಥವಾಗಲಿಲ್ಲ…",
  wouldPay: "ಯೋಜನೆಗೆ ಪಾವತಿಸುತ್ತೀರಾ?",
  yes: "ಹೌದು", maybe: "ಬಹುಶಃ", no: "ಇಲ್ಲ",
  whichTier: "ಯಾವ ಯೋಜನೆ ಆರಿಸುತ್ತೀರಿ?",
  submit: "ಅಭಿಪ್ರಾಯ ಕಳುಹಿಸಿ",
  sending: "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…",
  ratingError: "ಮೊದಲು ಸ್ಟಾರ್ ರೇಟಿಂಗ್ ಆರಿಸಿ.",
  thanksTitle: "ಧನ್ಯವಾದಗಳು!",
  thanksSub: "ನಿಮ್ಮ ಅಭಿಪ್ರಾಯ AstroMitra ತಂಡಕ್ಕೆ ತಲುಪಿದೆ.",
  close: "ಮುಚ್ಚಿ",
  demoNoteTitle: "ನೀವು ಸ್ನೇಹಿತ-ವಿಮರ್ಶೆ ಡೆಮೋದಲ್ಲಿದ್ದೀರಿ",
  demoNote: "ಈ ಪೂರ್ವವೀಕ್ಷಣೆಯಲ್ಲಿ ಲಾಗಿನ್ ಆಫ್ ಆಗಿದೆ. ಪಾವತಿಗಳು ಸ್ಯಾಂಡ್‌ಬಾಕ್ಸ್ ಮಾತ್ರ — ನಿಜವಾದ ಹಣ ಹೋಗುವುದಿಲ್ಲ. ನಿಮ್ಮ ಡೆಮೋ ಡೇಟಾ ಮಾಲೀಕರ ಡೇಟಾದಿಂದ ಪ್ರತ್ಯೇಕವಾಗಿದೆ.",
  openChecklist: "ವಿಮರ್ಶೆ ಪಟ್ಟಿ ತೆರೆಯಿರಿ",
};

const bn: Dict = {
  bannerTitle: "ডেমো প্রিভিউ — আপনার মতামত জানান",
  bannerSub: "লঞ্চের আগে AstroMitra চেষ্টা করছেন। এখানে সব ডেমো: আসল পেমেন্ট নেই, লগইন লাগবে না।",
  giveFeedback: "মতামত দিন",
  checklist: "রিভিউ চেকলিস্ট",
  checklistTitle: "এই ৪টি জিনিস চেষ্টা করুন",
  checklistSub: "প্রতিটিতে দুই মিনিট — তারপর বলুন কী ভালো লেগেছে, কী লাগেনি।",
  taskKundli: "আপনার ফ্রি কুণ্ডলী তৈরি করুন",
  taskChat: "জ্যোতিষীর সঙ্গে চ্যাট (প্রথম সেশন ফ্রি)",
  taskPlans: "Mitra প্ল্যান ও দাম দেখুন",
  taskLanguage: "অ্যাপ আপনার ভাষায় বদলান",
  formTitle: "আপনার রিভিউ",
  formSub: "সৎ উত্তর সবচেয়ে কাজের। নাম দেওয়া বাধ্যতামূলক নয়।",
  yourName: "আপনার নাম (ঐচ্ছিক)",
  rating: "সব মিলিয়ে কেমন ছিল?",
  liked: "কী ভালো লেগেছে?",
  likedPh: "যেমন কুণ্ডলী নির্ভুল মনে হয়েছে…",
  confused: "কী বিভ্রান্তিকর বা বিরক্তিকর লেগেছে?",
  confusedPh: "যেমন প্ল্যান মিনিট বুঝিনি…",
  wouldPay: "প্ল্যানের জন্য টাকা দেবেন?",
  yes: "হ্যাঁ", maybe: "হয়তো", no: "না",
  whichTier: "কোন প্ল্যান বেছে নেবেন?",
  submit: "মতামত পাঠান",
  sending: "পাঠানো হচ্ছে…",
  ratingError: "আগে স্টার রেটিং বেছে নিন।",
  thanksTitle: "ধন্যবাদ!",
  thanksSub: "আপনার মতামত AstroMitra টিমের কাছে পৌঁছেছে।",
  close: "বন্ধ করুন",
  demoNoteTitle: "আপনি ফ্রেন্ড-রিভিউ ডেমোতে আছেন",
  demoNote: "এই প্রিভিউতে লগইন বন্ধ, তাই কেউ অন্যের হয়ে লগইন করতে পারবে না। পেমেন্ট শুধু স্যান্ডবক্স — আসল টাকা যাবে না। আপনার ডেমো ডেটা মালিকের ডেটা থেকে আলাদা।",
  openChecklist: "রিভিউ চেকলিস্ট খুলুন",
};

const mr: Dict = {
  bannerTitle: "डेमो प्रीव्ह्यू — तुमचे मत सांगा",
  bannerSub: "लॉन्चपूर्वी तुम्ही AstroMitra वापरून पाहत आहात. इथे सर्व डेमो आहे: खरे पेमेंट नाही, लॉगिन नको.",
  giveFeedback: "अभिप्राय द्या",
  checklist: "रिव्ह्यू चेकलिस्ट",
  checklistTitle: "या ४ गोष्टी वापरून पहा",
  checklistSub: "प्रत्येकी दोन मिनिटे — मग सांगा काय चांगले वाटले, काय नाही.",
  taskKundli: "तुमची मोफत कुंडली बनवा",
  taskChat: "ज्योतिषाशी चॅट (पहिले सत्र मोफत)",
  taskPlans: "Mitra प्लॅन आणि किंमती पहा",
  taskLanguage: "अॅप तुमच्या भाषेत बदला",
  formTitle: "तुमचा रिव्ह्यू",
  formSub: "प्रामाणिक उत्तरे सर्वात उपयोगी. नाव देणे बंधनकारक नाही.",
  yourName: "तुमचे नाव (ऐच्छिक)",
  rating: "एकूण कसे वाटले?",
  liked: "काय आवडले?",
  likedPh: "उदा. कुंडली अचूक वाटली…",
  confused: "काय गोंधळात टाकले किंवा त्रास दिला?",
  confusedPh: "उदा. प्लॅन मिनिटे समजली नाहीत…",
  wouldPay: "प्लॅनसाठी पैसे द्याल का?",
  yes: "हो", maybe: "कदाचित", no: "नाही",
  whichTier: "कोणता प्लॅन निवडाल?",
  submit: "अभिप्राय पाठवा",
  sending: "पाठवत आहे…",
  ratingError: "आधी स्टार रेटिंग निवडा.",
  thanksTitle: "धन्यवाद!",
  thanksSub: "तुमचा अभिप्राय AstroMitra टीमकडे पोहोचला.",
  close: "बंद करा",
  demoNoteTitle: "तुम्ही फ्रेंड-रिव्ह्यू डेमोमध्ये आहात",
  demoNote: "या प्रीव्ह्यूमध्ये लॉगिन बंद आहे, त्यामुळे कोणी दुसऱ्याच्या नावाने लॉगिन करू शकत नाही. पेमेंट फक्त सँडबॉक्स — खरे पैसे जात नाहीत. तुमचा डेमो डेटा मालकाच्या डेटापासून वेगळा आहे.",
  openChecklist: "रिव्ह्यू चेकलिस्ट उघडा",
};

const gu: Dict = {
  bannerTitle: "ડેમો પ્રિવ્યૂ — તમારો અભિપ્રાય આપો",
  bannerSub: "લોન્ચ પહેલાં તમે AstroMitra અજમાવી રહ્યા છો. અહીં બધું ડેમો છે: સાચું પેમેન્ટ નહીં, લોગિનની જરૂર નહીં.",
  giveFeedback: "અભિપ્રાય આપો",
  checklist: "રિવ્યૂ ચેકલિસ્ટ",
  checklistTitle: "આ ૪ વસ્તુઓ અજમાવો",
  checklistSub: "દરેકને બે મિનિટ — પછી કહો શું સારું લાગ્યું, શું નહીં.",
  taskKundli: "તમારી મફત કુંડળી બનાવો",
  taskChat: "જ્યોતિષી સાથે ચેટ (પહેલું સેશન મફત)",
  taskPlans: "Mitra પ્લાન અને કિંમતો જુઓ",
  taskLanguage: "એપ તમારી ભાષામાં બદલો",
  formTitle: "તમારો રિવ્યૂ",
  formSub: "પ્રામાણિક જવાબો સૌથી ઉપયોગી છે. નામ આપવું ફરજિયાત નથી.",
  yourName: "તમારું નામ (વૈકલ્પિક)",
  rating: "એકંદરે કેવું રહ્યું?",
  liked: "શું ગમ્યું?",
  likedPh: "દા.ત. કુંડળી ચોક્કસ લાગી…",
  confused: "શું ગૂંચવણભર્યું કે હેરાન કરનારું લાગ્યું?",
  confusedPh: "દા.ત. પ્લાન મિનિટ સમજાઈ નહીં…",
  wouldPay: "પ્લાન માટે ચૂકવણી કરશો?",
  yes: "હા", maybe: "કદાચ", no: "ના",
  whichTier: "કયો પ્લાન પસંદ કરશો?",
  submit: "અભિપ્રાય મોકલો",
  sending: "મોકલી રહ્યા છીએ…",
  ratingError: "પહેલા સ્ટાર રેટિંગ પસંદ કરો.",
  thanksTitle: "આભાર!",
  thanksSub: "તમારો અભિપ્રાય AstroMitra ટીમને મળ્યો.",
  close: "બંધ કરો",
  demoNoteTitle: "તમે ફ્રેન્ડ-રિવ્યૂ ડેમોમાં છો",
  demoNote: "આ પ્રિવ્યૂમાં લોગિન બંધ છે, જેથી કોઈ બીજાના નામે લોગિન ન કરી શકે. પેમેન્ટ ફક્ત સેન્ડબોક્સ — સાચા પૈસા જતા નથી. તમારો ડેમો ડેટા માલિકના ડેટાથી અલગ છે.",
  openChecklist: "રિવ્યૂ ચેકલિસ્ટ ખોલો",
};

const pa: Dict = {
  bannerTitle: "ਡੈਮੋ ਪ੍ਰੀਵਿਊ — ਆਪਣੀ ਰਾਏ ਦੱਸੋ",
  bannerSub: "ਲਾਂਚ ਤੋਂ ਪਹਿਲਾਂ ਤੁਸੀਂ AstroMitra ਅਜ਼ਮਾ ਰਹੇ ਹੋ। ਇੱਥੇ ਸਭ ਡੈਮੋ ਹੈ: ਅਸਲੀ ਭੁਗਤਾਨ ਨਹੀਂ, ਲਾਗਇਨ ਦੀ ਲੋੜ ਨਹੀਂ।",
  giveFeedback: "ਰਾਏ ਦਿਓ",
  checklist: "ਰਿਵਿਊ ਚੈੱਕਲਿਸਟ",
  checklistTitle: "ਇਹ 4 ਚੀਜ਼ਾਂ ਅਜ਼ਮਾਓ",
  checklistSub: "ਹਰ ਇੱਕ ਨੂੰ ਦੋ ਮਿੰਟ — ਫਿਰ ਦੱਸੋ ਕੀ ਚੰਗਾ ਲੱਗਾ, ਕੀ ਨਹੀਂ।",
  taskKundli: "ਆਪਣੀ ਮੁਫ਼ਤ ਕੁੰਡਲੀ ਬਣਾਓ",
  taskChat: "ਜੋਤਸ਼ੀ ਨਾਲ ਚੈਟ (ਪਹਿਲਾ ਸੈਸ਼ਨ ਮੁਫ਼ਤ)",
  taskPlans: "Mitra ਪਲਾਨ ਅਤੇ ਕੀਮਤਾਂ ਵੇਖੋ",
  taskLanguage: "ਐਪ ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਬਦਲੋ",
  formTitle: "ਤੁਹਾਡਾ ਰਿਵਿਊ",
  formSub: "ਸੱਚੇ ਜਵਾਬ ਸਭ ਤੋਂ ਕੰਮ ਦੇ ਹਨ। ਨਾਮ ਦੇਣਾ ਜ਼ਰੂਰੀ ਨਹੀਂ।",
  yourName: "ਤੁਹਾਡਾ ਨਾਮ (ਵਿਕਲਪਿਕ)",
  rating: "ਕੁੱਲ ਮਿਲਾ ਕੇ ਕਿਵੇਂ ਰਿਹਾ?",
  liked: "ਕੀ ਚੰਗਾ ਲੱਗਾ?",
  likedPh: "ਜਿਵੇਂ ਕੁੰਡਲੀ ਸਹੀ ਲੱਗੀ…",
  confused: "ਕੀ ਉਲਝਣ ਵਾਲਾ ਜਾਂ ਪਰੇਸ਼ਾਨ ਕਰਨ ਵਾਲਾ ਲੱਗਾ?",
  confusedPh: "ਜਿਵੇਂ ਪਲਾਨ ਮਿੰਟ ਸਮਝ ਨਹੀਂ ਆਏ…",
  wouldPay: "ਕੀ ਪਲਾਨ ਲਈ ਪੈਸੇ ਦਿਓਗੇ?",
  yes: "ਹਾਂ", maybe: "ਸ਼ਾਇਦ", no: "ਨਹੀਂ",
  whichTier: "ਕਿਹੜਾ ਪਲਾਨ ਚੁਣੋਗੇ?",
  submit: "ਰਾਏ ਭੇਜੋ",
  sending: "ਭੇਜ ਰਹੇ ਹਾਂ…",
  ratingError: "ਪਹਿਲਾਂ ਸਟਾਰ ਰੇਟਿੰਗ ਚੁਣੋ।",
  thanksTitle: "ਧੰਨਵਾਦ!",
  thanksSub: "ਤੁਹਾਡੀ ਰਾਏ AstroMitra ਟੀਮ ਤੱਕ ਪਹੁੰਚ ਗਈ।",
  close: "ਬੰਦ ਕਰੋ",
  demoNoteTitle: "ਤੁਸੀਂ ਫ੍ਰੈਂਡ-ਰਿਵਿਊ ਡੈਮੋ ਵਿੱਚ ਹੋ",
  demoNote: "ਇਸ ਪ੍ਰੀਵਿਊ ਵਿੱਚ ਲਾਗਇਨ ਬੰਦ ਹੈ, ਤਾਂ ਜੋ ਕੋਈ ਕਿਸੇ ਹੋਰ ਵਜੋਂ ਲਾਗਇਨ ਨਾ ਕਰ ਸਕੇ। ਭੁਗਤਾਨ ਸਿਰਫ਼ ਸੈਂਡਬਾਕਸ ਹਨ — ਅਸਲੀ ਪੈਸੇ ਨਹੀਂ ਜਾਂਦੇ। ਤੁਹਾਡਾ ਡੈਮੋ ਡੇਟਾ ਮਾਲਕ ਦੇ ਡੇਟਾ ਤੋਂ ਵੱਖਰਾ ਹੈ।",
  openChecklist: "ਰਿਵਿਊ ਚੈੱਕਲਿਸਟ ਖੋਲ੍ਹੋ",
};

const DICTS: Record<LangCode, Dict> = { en, hi, ml, ta, te, kn, bn, mr, gu, pa };
export const rt = (lang: LangCode, key: ReviewKey): string => DICTS[lang]?.[key] ?? en[key];

export function ReviewBanner({ lang, onFeedback, onChecklist }: {
  lang: LangCode; onFeedback: () => void; onChecklist: () => void;
}) {
  return (
    <section aria-label={rt(lang, "bannerTitle")}
      className="lux-panel rise relative mt-4 overflow-hidden rounded-[24px] p-5 text-white sm:p-6">
      <div className="relative flex flex-wrap items-center gap-4">
        <span className="badge-gold flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-[0_10px_24px_rgba(201,162,39,.45)]">
          <Sparkles size={22} />
        </span>
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="gold-text font-display text-[22px] leading-tight font-extrabold">{rt(lang, "bannerTitle")}</h2>
          <p className="mt-1 text-sm leading-relaxed text-[#d8cff2]">{rt(lang, "bannerSub")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onChecklist} aria-label={rt(lang, "openChecklist")}
            className="flex h-11 items-center gap-2 rounded-full border-[1.5px] border-[#c9a227] px-5 font-display text-sm font-bold text-[#e8c877]">
            <ClipboardCheck size={16} /> {rt(lang, "checklist")}
          </button>
          <button type="button" onClick={onFeedback} aria-label={rt(lang, "giveFeedback")}
            className="btn-gold flex h-11 items-center gap-2 rounded-full px-5 font-display text-sm font-extrabold shadow-[0_12px_28px_rgba(201,162,39,.45)]">
            <Star size={16} /> {rt(lang, "giveFeedback")}
          </button>
        </div>
      </div>
    </section>
  );
}

export type ReviewTask = "kundli" | "chat" | "plans" | "language";
const TASK_ICONS: Record<ReviewTask, typeof ScrollText> = {
  kundli: ScrollText, chat: MessageCircle, plans: Crown, language: Globe,
};

export function ReviewChecklist({ lang, onGo, onFeedback }: {
  lang: LangCode; onGo: (task: ReviewTask) => void; onFeedback: () => void;
}) {
  const [done, setDone] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem("astromitra-review-tasks") ?? "{}") as Record<string, boolean>; }
    catch { return {}; }
  });
  const toggle = (task: ReviewTask) => {
    setDone((d) => {
      const next = { ...d, [task]: !d[task] };
      try { localStorage.setItem("astromitra-review-tasks", JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  };
  const tasks: Array<[ReviewTask, ReviewKey]> = [
    ["kundli", "taskKundli"], ["chat", "taskChat"], ["plans", "taskPlans"], ["language", "taskLanguage"],
  ];
  const doneCount = tasks.filter(([task]) => done[task]).length;
  return (
    <section aria-label={rt(lang, "checklistTitle")} className="card rise mt-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 font-display text-[20px] font-extrabold">
          <ClipboardCheck size={20} className="text-[var(--gold-deep)]" /> {rt(lang, "checklistTitle")}
        </h2>
        <span className="text-sm font-bold text-[var(--gold-deep)]">{doneCount}/4</span>
      </div>
      <p className="mt-1 text-sm text-[var(--dim)]">{rt(lang, "checklistSub")}</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--surface2)]" aria-hidden>
        <div className="h-full rounded-full bg-gradient-to-r from-[var(--gold)] to-[var(--gold-bright)] transition-all duration-500"
          style={{ width: `${(doneCount / 4) * 100}%` }} />
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {tasks.map(([task, key]) => {
          const Icon = TASK_ICONS[task];
          const isDone = !!done[task];
          return (
            <li key={task} className={`flex items-center gap-3 rounded-2xl border p-3.5 ${isDone ? "border-[var(--gold)] bg-[var(--gold-tint)]" : "border-[var(--border)]"}`}>
              <button type="button" onClick={() => toggle(task)} aria-pressed={isDone}
                aria-label={`${rt(lang, key)} — ${isDone ? "✓" : ""}`}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${isDone ? "btn-gold" : "border-[1.5px] border-[var(--border)] text-transparent"}`}>
                <Check size={17} />
              </button>
              <button type="button" onClick={() => onGo(task)} aria-label={rt(lang, key)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                <Icon size={19} className="shrink-0 text-[var(--gold-deep)]" />
                <span className={`text-sm leading-snug font-semibold ${isDone ? "line-through opacity-70" : ""}`}>{rt(lang, key)}</span>
                <span className="ml-auto font-display font-bold text-[var(--gold-deep)]" aria-hidden>→</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={onFeedback} aria-label={rt(lang, "giveFeedback")}
        className="btn-gold mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full font-display font-extrabold shadow-[0_12px_28px_rgba(201,162,39,.4)]">
        <Star size={17} /> {rt(lang, "giveFeedback")}
      </button>
    </section>
  );
}

export function DemoNoteCard({ lang, onFeedback }: { lang: LangCode; onFeedback: () => void }) {
  return (
    <section aria-label={rt(lang, "demoNoteTitle")} className="card mt-4 p-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-extrabold">
        <ShieldCheck size={20} className="text-[var(--gold-deep)]" /> {rt(lang, "demoNoteTitle")}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{rt(lang, "demoNote")}</p>
      <button type="button" onClick={onFeedback} aria-label={rt(lang, "giveFeedback")}
        className="btn-gold mt-4 flex h-11 items-center gap-2 rounded-full px-5 font-display text-sm font-extrabold">
        <Star size={16} /> {rt(lang, "giveFeedback")}
      </button>
    </section>
  );
}

const TIERS = [
  { id: "jyoti", label: "Mitra Jyoti · ₹299" },
  { id: "nakshatra", label: "Mitra Nakshatra · ₹699" },
  { id: "rajayoga", label: "Mitra Rajayoga · ₹1,299" },
] as const;

export function FeedbackSheet({ lang, onClose, showToast }: {
  lang: LangCode; onClose: () => void; showToast: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [rating, setRating] = useState(0);
  const [liked, setLiked] = useState("");
  const [confused, setConfused] = useState("");
  const [wouldPay, setWouldPay] = useState<"yes" | "maybe" | "no">("maybe");
  const [planTier, setPlanTier] = useState<"jyoti" | "nakshatra" | "rajayoga" | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const mut = useMutation({
    mutationFn: () => api.submitReviewFeedback({
      name: name.trim(), rating, liked: liked.trim(), confused: confused.trim(),
      wouldPay, planTier: wouldPay === "no" ? null : planTier, language: lang,
    }),
    onSuccess: () => { setSent(true); showToast(`★ ${rt(lang, "thanksTitle")}`); },
    onError: (e) => setError(e instanceof Error ? e.message : rt(lang, "ratingError")),
  });

  const submit = () => {
    if (rating < 1) { setError(rt(lang, "ratingError")); return; }
    setError("");
    mut.mutate();
  };

  const fieldCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-base outline-none focus:border-[var(--gold)]";
  const pill = (active: boolean) =>
    `flex h-11 flex-1 items-center justify-center rounded-full px-3 font-display text-sm font-bold ${
      active ? "bg-[var(--ink)] text-[var(--gold-soft)] shadow-[0_6px_16px_rgba(16,11,38,0.35)]" : "border border-[var(--border)] text-[var(--dim)]"
    }`;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 sm:items-center"
      role="dialog" aria-modal="true" aria-label={rt(lang, "formTitle")}>
      <div className="reveal max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[24px] leading-tight font-extrabold">{rt(lang, "formTitle")}</h2>
            <p className="mt-0.5 text-sm text-[var(--dim)]">{rt(lang, "formSub")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={rt(lang, "close")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface2)]">
            <X size={18} />
          </button>
        </div>

        {sent ? (
          <div className="py-8 text-center">
            <span className="pop-in mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-[0_14px_30px_rgba(5,150,105,.4)]">
              <Check size={32} />
            </span>
            <h3 className="mt-4 font-display text-[22px] font-extrabold">{rt(lang, "thanksTitle")}</h3>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-[var(--dim)]">{rt(lang, "thanksSub")}</p>
            <button type="button" onClick={onClose} aria-label={rt(lang, "close")}
              className="btn-gold mt-6 flex h-12 w-full items-center justify-center rounded-full font-display font-extrabold">
              {rt(lang, "close")}
            </button>
          </div>
        ) : (
          <form className="mt-5 grid gap-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div>
              <p className="text-sm font-bold">{rt(lang, "rating")}</p>
              <div className="mt-2 flex gap-1.5" role="radiogroup" aria-label={rt(lang, "rating")}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={rating === n}
                    aria-label={`${n} / 5`} onClick={() => { setRating(n); setError(""); }}
                    className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border)]">
                    <Star size={26} className={n <= rating ? "fill-amber-400 text-amber-400" : "text-[var(--dim)]"} />
                  </button>
                ))}
              </div>
            </div>

            <label className="grid gap-1.5 text-sm font-bold">
              {rt(lang, "yourName")}
              <input {...FIELDS.submitReviewFeedback.name} aria-label={rt(lang, "yourName")}
                value={name} onChange={(e) => setName(e.target.value)} className={fieldCls} autoComplete="name" />
            </label>

            <label className="grid gap-1.5 text-sm font-bold">
              {rt(lang, "liked")}
              <textarea {...FIELDS.submitReviewFeedback.liked} aria-label={rt(lang, "liked")} rows={3}
                placeholder={rt(lang, "likedPh")} value={liked}
                onChange={(e) => setLiked(e.target.value)} className={fieldCls} />
            </label>

            <label className="grid gap-1.5 text-sm font-bold">
              {rt(lang, "confused")}
              <textarea {...FIELDS.submitReviewFeedback.confused} aria-label={rt(lang, "confused")} rows={3}
                placeholder={rt(lang, "confusedPh")} value={confused}
                onChange={(e) => setConfused(e.target.value)} className={fieldCls} />
            </label>

            <div>
              <p className="text-sm font-bold">{rt(lang, "wouldPay")}</p>
              <div className="mt-2 flex gap-2" role="radiogroup" aria-label={rt(lang, "wouldPay")}>
                {(["yes", "maybe", "no"] as const).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={wouldPay === v}
                    aria-label={rt(lang, v)} onClick={() => setWouldPay(v)} className={pill(wouldPay === v)}>
                    {rt(lang, v)}
                  </button>
                ))}
              </div>
            </div>

            {wouldPay !== "no" && (
              <div>
                <p className="text-sm font-bold">{rt(lang, "whichTier")}</p>
                <div className="mt-2 grid gap-2" role="radiogroup" aria-label={rt(lang, "whichTier")}>
                  {TIERS.map((tier) => (
                    <button key={tier.id} type="button" role="radio" aria-checked={planTier === tier.id}
                      aria-label={tier.label}
                      onClick={() => setPlanTier(planTier === tier.id ? null : tier.id)}
                      className={`${pill(planTier === tier.id)} w-full`}>
                      {tier.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700 ring-1 ring-red-200 dark:bg-red-950 dark:text-red-200">{error}</p>}

            <button type="submit" disabled={mut.isPending} aria-label={rt(lang, "submit")}
              className="btn-gold flex h-12 w-full items-center justify-center rounded-full font-display font-extrabold shadow-[0_12px_28px_rgba(201,162,39,.45)] disabled:opacity-50">
              {mut.isPending ? rt(lang, "sending") : rt(lang, "submit")}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}
