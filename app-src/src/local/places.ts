/* Kerala + Gulf birth places for AstroMitra (Stage 1, sub-task C).
 *
 * Why this exists: server/catalog.ts PLACES only carries the 14 district
 * HQs (plus a few pan-India cities) with English names, so a seeker who
 * says "ആലത്തൂർ" or "Alathur" in chat cannot be cast. This module is the
 * on-device place gazetteer Guruji's chat parser uses: every Kerala
 * district with its taluks / main towns, Malayalam + English names,
 * common spelling variants (old colonial names, Manglish spellings),
 * town-centre WGS-84 coordinates, and the IANA timezone the birth clock
 * was actually running on. Gulf cities are included because a large
 * share of Malayali births happen there — and their timezone is NOT
 * Asia/Kolkata, which matters for Lagna.
 *
 * Shape compatibility: { name, state, lat, lon } matches
 * server/catalog.ts `Place`, so a result can be dropped into existing
 * code; nameMl / district / tz / timezone / variants are additive.
 * `tz` and `timezone` are the same value (profile rows use `tz`,
 * action args use `timezone`).
 *
 * Coordinates are town-centre approximations (~1-3 km). That is well
 * inside the tolerance for Lagna except for births within ~1 minute of
 * a Lagna boundary — the confirm step in birthparse.ts exists so the
 * seeker can correct the town before casting.
 */

export interface Place {
  id: string;              // stable slug, e.g. "palakkad-alathur"
  name: string;            // English name, e.g. "Alathur"
  nameMl: string;          // Malayalam name, e.g. "ആലത്തൂർ"
  district: string;        // English district (or emirate/region for Gulf)
  districtMl: string;      // Malayalam district
  state: string;           // "Kerala" or Gulf country
  country: string;         // "India" or Gulf country
  lat: number;
  lon: number;
  tz: string;              // IANA timezone of the local birth clock
  timezone: string;        // alias of tz
  variants: string[];      // spelling variants, old names, Manglish forms
}

export interface PlaceMatch {
  place: Place;
  score: number;           // 0..1, 1 = exact
  matched: string;         // the name/variant that matched
}

/* Row: [english, malayalam, lat, lon, variants?] */
type Row = [string, string, number, number, (string[])?];

const KERALA_TZ = "Asia/Kolkata";

function district(districtEn: string, districtMl: string, rows: Row[]): Place[] {
  return rows.map(([name, nameMl, lat, lon, variants]) => ({
    id: `${slug(districtEn)}-${slug(name)}`,
    name, nameMl, district: districtEn, districtMl,
    state: "Kerala", country: "India",
    lat, lon, tz: KERALA_TZ, timezone: KERALA_TZ,
    variants: variants ?? [],
  }));
}

function gulf(country: string, countryMl: string, tz: string, rows: Row[]): Place[] {
  return rows.map(([name, nameMl, lat, lon, variants]) => ({
    id: `gulf-${slug(name)}`,
    name, nameMl, district: country, districtMl: countryMl,
    state: country, country,
    lat, lon, tz, timezone: tz,
    variants: variants ?? [],
  }));
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const KERALA_DISTRICTS = [
  "Thiruvananthapuram", "Kollam", "Pathanamthitta", "Alappuzha", "Kottayam",
  "Idukki", "Ernakulam", "Thrissur", "Palakkad", "Malappuram", "Kozhikode",
  "Wayanad", "Kannur", "Kasaragod",
] as const;

export const PLACES: Place[] = [
  ...district("Thiruvananthapuram", "തിരുവനന്തപുരം", [
    ["Thiruvananthapuram", "തിരുവനന്തപുരം", 8.5241, 76.9366, ["Trivandrum", "TVM", "തിരോന്തരം"]],
    ["Neyyattinkara", "നെയ്യാറ്റിൻകര", 8.4004, 77.0853, ["Neyyatinkara"]],
    ["Nedumangad", "നെടുമങ്ങാട്", 8.6025, 77.0007],
    ["Attingal", "ആറ്റിങ്ങൽ", 8.6950, 76.8167],
    ["Varkala", "വർക്കല", 8.7379, 76.7163],
    ["Kazhakkoottam", "കഴക്കൂട്ടം", 8.5686, 76.8739, ["Kazhakootam"]],
    ["Kovalam", "കോവളം", 8.3988, 76.9820],
    ["Kattakada", "കാട്ടാക്കട", 8.5050, 77.0780],
    ["Parassala", "പാറശ്ശാല", 8.3470, 77.1660, ["Parasala"]],
    ["Chirayinkeezhu", "ചിറയിൻകീഴ്", 8.6830, 76.7830, ["Chirayinkil"]],
    ["Kilimanoor", "കിളിമാനൂർ", 8.7670, 76.8830],
    ["Balaramapuram", "ബാലരാമപുരം", 8.4330, 76.9830],
  ]),
  ...district("Kollam", "കൊല്ലം", [
    ["Kollam", "കൊല്ലം", 8.8932, 76.6141, ["Quilon"]],
    ["Karunagappally", "കരുനാഗപ്പള്ളി", 9.0560, 76.5360, ["Karunagapally"]],
    ["Kottarakkara", "കൊട്ടാരക്കര", 8.9980, 76.7720, ["Kottarakara"]],
    ["Punalur", "പുനലൂർ", 9.0170, 76.9330],
    ["Paravur", "പരവൂർ", 8.8170, 76.6670, ["Paravoor"]],
    ["Chavara", "ചവറ", 8.9670, 76.5830],
    ["Kundara", "കുണ്ടറ", 8.9670, 76.6830],
    ["Pathanapuram", "പത്തനാപുരം", 9.0830, 76.8500],
    ["Anchal", "അഞ്ചൽ", 8.9330, 76.9170],
    ["Sasthamcotta", "ശാസ്താംകോട്ട", 9.0500, 76.6330, ["Sasthamkotta"]],
    ["Oachira", "ഓച്ചിറ", 9.1170, 76.5170, ["Ochira"]],
    ["Kadakkal", "കടയ്ക്കൽ", 8.8170, 76.8830, ["Kadakkal"]],
  ]),
  ...district("Pathanamthitta", "പത്തനംതിട്ട", [
    ["Pathanamthitta", "പത്തനംതിട്ട", 9.2648, 76.7870],
    ["Adoor", "അടൂർ", 9.1580, 76.7330],
    ["Thiruvalla", "തിരുവല്ല", 9.3830, 76.5670],
    ["Ranni", "റാന്നി", 9.3830, 76.7830, ["Ranny"]],
    ["Pandalam", "പന്തളം", 9.2170, 76.6670],
    ["Kozhencherry", "കോഴഞ്ചേരി", 9.3330, 76.7000, ["Kozhenchery"]],
    ["Mallappally", "മല്ലപ്പള്ളി", 9.4330, 76.6500, ["Mallapally"]],
    ["Konni", "കോന്നി", 9.2330, 76.8500],
    ["Aranmula", "ആറന്മുള", 9.3330, 76.6830],
    ["Sabarimala", "ശബരിമല", 9.4330, 77.0830],
    ["Vadasserikkara", "വടശ്ശേരിക്കര", 9.3500, 76.8830],
    ["Omalloor", "ഓമല്ലൂർ", 9.2500, 76.7500, ["Omallur"]],
  ]),
  ...district("Alappuzha", "ആലപ്പുഴ", [
    ["Alappuzha", "ആലപ്പുഴ", 9.4981, 76.3388, ["Alleppey", "Alapuzha"]],
    ["Chengannur", "ചെങ്ങന്നൂർ", 9.3170, 76.6170, ["Chengannur"]],
    ["Cherthala", "ചേർത്തല", 9.6830, 76.3330, ["Shertallai"]],
    ["Kayamkulam", "കായംകുളം", 9.1670, 76.5000],
    ["Mavelikkara", "മാവേലിക്കര", 9.2500, 76.5500, ["Mavelikara"]],
    ["Haripad", "ഹരിപ്പാട്", 9.2830, 76.4500, ["Haripad"]],
    ["Ambalappuzha", "അമ്പലപ്പുഴ", 9.3830, 76.3670, ["Ambalapuzha"]],
    ["Mankombu", "മങ്കൊമ്പ്", 9.4500, 76.4170, ["Kuttanad", "കുട്ടനാട്"]],
    ["Aroor", "അരൂർ", 9.8830, 76.3000, ["Arur"]],
    ["Mannar", "മാന്നാർ", 9.3170, 76.5330],
    ["Edathua", "എടത്വ", 9.3670, 76.4830],
    ["Thuravoor", "തുറവൂർ", 9.7500, 76.3170, ["Thuravur"]],
  ]),
  ...district("Kottayam", "കോട്ടയം", [
    ["Kottayam", "കോട്ടയം", 9.5916, 76.5222],
    ["Changanassery", "ചങ്ങനാശ്ശേരി", 9.4500, 76.5330, ["Changanacherry", "Changanasseri"]],
    ["Pala", "പാലാ", 9.7170, 76.6830, ["Palai"]],
    ["Vaikom", "വൈക്കം", 9.7500, 76.4000, ["Vaikkom"]],
    ["Kanjirappally", "കാഞ്ഞിരപ്പള്ളി", 9.5500, 76.7830, ["Kanjirappally"]],
    ["Erattupetta", "ഈരാറ്റുപേട്ട", 9.6830, 76.7830, ["Erattupetta"]],
    ["Ettumanoor", "ഏറ്റുമാനൂർ", 9.6670, 76.5670, ["Ettumanur"]],
    ["Pampady", "പാമ്പാടി", 9.5670, 76.6330],
    ["Mundakayam", "മുണ്ടക്കയം", 9.5330, 76.8830],
    ["Kuravilangad", "കുറവിലങ്ങാട്", 9.7670, 76.5670],
    ["Kumarakom", "കുമരകം", 9.6170, 76.4330],
    ["Thalayolaparambu", "തലയോലപ്പറമ്പ്", 9.7830, 76.4500],
  ]),
  ...district("Idukki", "ഇടുക്കി", [
    ["Thodupuzha", "തൊടുപുഴ", 9.8959, 76.7184],
    ["Idukki", "ഇടുക്കി", 9.8500, 76.9670],
    ["Munnar", "മൂന്നാർ", 10.0889, 77.0595],
    ["Kattappana", "കട്ടപ്പന", 9.7500, 77.1170, ["Kattappana"]],
    ["Adimali", "അടിമാലി", 10.0170, 76.9500],
    ["Nedumkandam", "നെടുങ്കണ്ടം", 9.8500, 77.1670],
    ["Devikulam", "ദേവികുളം", 10.0500, 77.1000],
    ["Kumily", "കുമളി", 9.6170, 77.1500],
    ["Peermade", "പീരുമേട്", 9.5670, 76.9670, ["Peerumade"]],
    ["Vandiperiyar", "വണ്ടിപ്പെരിയാർ", 9.5670, 77.0830],
    ["Painavu", "പൈനാവ്", 9.8500, 76.9500],
    ["Rajakkad", "രാജാക്കാട്", 9.9600, 77.1000, ["Rajakad"]],
  ]),
  ...district("Ernakulam", "എറണാകുളം", [
    ["Kochi", "കൊച്ചി", 9.9312, 76.2673, ["Cochin"]],
    ["Ernakulam", "എറണാകുളം", 9.9816, 76.2999],
    ["Aluva", "ആലുവ", 10.1070, 76.3570, ["Alwaye"]],
    ["Angamaly", "അങ്കമാലി", 10.1930, 76.3860, ["Angamali"]],
    ["Perumbavoor", "പെരുമ്പാവൂർ", 10.1170, 76.4830, ["Perumbavur"]],
    ["Muvattupuzha", "മൂവാറ്റുപുഴ", 9.9830, 76.5830, ["Muvattupuzha"]],
    ["Kothamangalam", "കോതമംഗലം", 10.0670, 76.6330],
    ["North Paravur", "വടക്കൻ പറവൂർ", 10.1500, 76.2330, ["Paravur", "Paravoor", "പറവൂർ"]],
    ["Kalamassery", "കളമശ്ശേരി", 10.0540, 76.3230, ["Kalamassery"]],
    ["Thripunithura", "തൃപ്പൂണിത്തുറ", 9.9500, 76.3500, ["Tripunithura"]],
    ["Kakkanad", "കാക്കനാട്", 10.0170, 76.3670],
    ["Mattancherry", "മട്ടാഞ്ചേരി", 9.9580, 76.2590, ["Mattanchery"]],
    ["Fort Kochi", "ഫോർട്ട് കൊച്ചി", 9.9650, 76.2430],
    ["Piravom", "പിറവം", 9.8670, 76.5000],
  ]),
  ...district("Thrissur", "തൃശ്ശൂർ", [
    ["Thrissur", "തൃശ്ശൂർ", 10.5276, 76.2144, ["Trichur", "Thrissur"]],
    ["Guruvayur", "ഗുരുവായൂർ", 10.5944, 76.0419, ["Guruvayoor"]],
    ["Irinjalakuda", "ഇരിങ്ങാലക്കുട", 10.3420, 76.2050, ["Irinjalakuda"]],
    ["Chalakudy", "ചാലക്കുടി", 10.3000, 76.3330, ["Chalakudi"]],
    ["Kodungallur", "കൊടുങ്ങല്ലൂർ", 10.2330, 76.2000, ["Kodungallur", "Cranganore"]],
    ["Wadakkanchery", "വടക്കാഞ്ചേരി", 10.6500, 76.2330, ["Wadakkancheri"]],
    ["Kunnamkulam", "കുന്നംകുളം", 10.6500, 76.0830],
    ["Chavakkad", "ചാവക്കാട്", 10.5830, 76.0330, ["Chavakad"]],
    ["Ollur", "ഒല്ലൂർ", 10.4670, 76.2500],
    ["Mala", "മാള", 10.3000, 76.3000],
    ["Puthukkad", "പുതുക്കാട്", 10.4330, 76.2500, ["Pudukkad"]],
    ["Cherpu", "ചേർപ്പ്", 10.4500, 76.2170],
  ]),
  ...district("Palakkad", "പാലക്കാട്", [
    ["Palakkad", "പാലക്കാട്", 10.7867, 76.6548, ["Palghat", "Palakkadu"]],
    ["Ottapalam", "ഒറ്റപ്പാലം", 10.7725, 76.3783, ["Ottappalam"]],
    ["Shoranur", "ഷൊർണൂർ", 10.7670, 76.2830, ["Shornur"]],
    ["Alathur", "ആലത്തൂർ", 10.6500, 76.5500, ["Alathoor"]],
    ["Chittur", "ചിറ്റൂർ", 10.7000, 76.7330],
    ["Mannarkkad", "മണ്ണാർക്കാട്", 10.9830, 76.4670, ["Mannarkad"]],
    ["Pattambi", "പട്ടാമ്പി", 10.8000, 76.2000],
    ["Nenmara", "നെന്മാറ", 10.5830, 76.5830, ["Nemmara"]],
    ["Kuzhalmannam", "കുഴൽമന്ദം", 10.7500, 76.6000, ["Kuzhalmandam"]],
    ["Kollengode", "കൊല്ലങ്കോട്", 10.6170, 76.7000],
    ["Kongad", "കോങ്കാട്", 10.8000, 76.5500],
    ["Vadakkencherry", "വടക്കഞ്ചേരി", 10.5830, 76.4830, ["Vadakkencheri"]],
    ["Thrithala", "തൃത്താല", 10.8000, 76.1000, ["Trithala"]],
    ["Agali", "അഗളി", 11.0830, 76.6500, ["Attappadi", "അട്ടപ്പാടി"]],
  ]),
  ...district("Malappuram", "മലപ്പുറം", [
    ["Malappuram", "മലപ്പുറം", 11.0510, 76.0711],
    ["Manjeri", "മഞ്ചേരി", 11.1170, 76.1170],
    ["Tirur", "തിരൂർ", 10.9170, 75.9170],
    ["Ponnani", "പൊന്നാനി", 10.7670, 75.9170],
    ["Perinthalmanna", "പെരിന്തൽമണ്ണ", 10.9830, 76.2330, ["Perinthalmanna"]],
    ["Nilambur", "നിലമ്പൂർ", 11.2830, 76.2330],
    ["Kottakkal", "കോട്ടയ്ക്കൽ", 10.9995, 75.9916, ["Kottackal"]],
    ["Kondotty", "കൊണ്ടോട്ടി", 11.1500, 75.9670, ["Kondotti"]],
    ["Tanur", "താനൂർ", 10.9670, 75.8670],
    ["Parappanangadi", "പരപ്പനങ്ങാടി", 11.0500, 75.8500],
    ["Tirurangadi", "തിരൂരങ്ങാടി", 11.0500, 75.9330],
    ["Areekode", "അരീക്കോട്", 11.2330, 76.0500, ["Arikode"]],
    ["Wandoor", "വണ്ടൂർ", 11.2000, 76.2330, ["Vandoor"]],
    ["Edappal", "എടപ്പാൾ", 10.7170, 76.0500],
  ]),
  ...district("Kozhikode", "കോഴിക്കോട്", [
    ["Kozhikode", "കോഴിക്കോട്", 11.2588, 75.7804, ["Calicut"]],
    ["Vadakara", "വടകര", 11.6000, 75.5830, ["Badagara"]],
    ["Koyilandy", "കൊയിലാണ്ടി", 11.4330, 75.7000, ["Quilandy"]],
    ["Feroke", "ഫറോക്ക്", 11.1830, 75.8330, ["Ferok"]],
    ["Ramanattukara", "രാമനാട്ടുകര", 11.1830, 75.8670],
    ["Mukkam", "മുക്കം", 11.3330, 75.9670],
    ["Thamarassery", "താമരശ്ശേരി", 11.4170, 75.9330, ["Thamarasseri"]],
    ["Kunnamangalam", "കുന്ദമംഗലം", 11.2830, 75.8830],
    ["Balussery", "ബാലുശ്ശേരി", 11.4330, 75.8330, ["Balusseri"]],
    ["Perambra", "പേരാമ്പ്ര", 11.5170, 75.7670],
    ["Koduvally", "കൊടുവള്ളി", 11.3500, 75.9170, ["Koduvally"]],
    ["Beypore", "ബേപ്പൂർ", 11.1670, 75.8000],
  ]),
  ...district("Wayanad", "വയനാട്", [
    ["Kalpetta", "കൽപ്പറ്റ", 11.6086, 76.0830, ["Kalpetta", "Wayanad", "വയനാട്"]],
    ["Mananthavady", "മാനന്തവാടി", 11.8000, 76.0000, ["Mananthavadi"]],
    ["Sulthan Bathery", "സുൽത്താൻ ബത്തേരി", 11.6670, 76.2500, ["Sultan Bathery", "Bathery", "ബത്തേരി"]],
    ["Vythiri", "വൈത്തിരി", 11.5500, 76.0330],
    ["Meppadi", "മേപ്പാടി", 11.5500, 76.1330],
    ["Panamaram", "പനമരം", 11.7170, 76.0830],
    ["Pulpally", "പുൽപ്പള്ളി", 11.8000, 76.1670, ["Pulpalli"]],
    ["Ambalavayal", "അമ്പലവയൽ", 11.6170, 76.2000],
    ["Kenichira", "കേണിച്ചിറ", 11.6330, 76.1830],
    ["Padinjarathara", "പടിഞ്ഞാറത്തറ", 11.6500, 75.9670],
    ["Thariode", "തരിയോട്", 11.5830, 76.0000],
    ["Pozhuthana", "പൊഴുതന", 11.6000, 76.0000],
  ]),
  ...district("Kannur", "കണ്ണൂർ", [
    ["Kannur", "കണ്ണൂർ", 11.8745, 75.3704, ["Cannanore"]],
    ["Thalassery", "തലശ്ശേരി", 11.7500, 75.4830, ["Tellicherry", "Thalasseri"]],
    ["Payyannur", "പയ്യന്നൂർ", 12.1000, 75.2000, ["Payyanur"]],
    ["Taliparamba", "തളിപ്പറമ്പ്", 12.0330, 75.3670],
    ["Iritty", "ഇരിട്ടി", 11.9830, 75.6670],
    ["Mattannur", "മട്ടന്നൂർ", 11.9330, 75.5670],
    ["Kuthuparamba", "കൂത്തുപറമ്പ്", 11.8330, 75.5670],
    ["Panoor", "പാനൂർ", 11.7500, 75.6000, ["Panur"]],
    ["Cherupuzha", "ചെറുപുഴ", 12.1670, 75.3500],
    ["Sreekandapuram", "ശ്രീകണ്ഠപുരം", 12.0330, 75.5170],
    ["Azhikode", "അഴീക്കോട്", 11.9330, 75.3170, ["Azhikkal"]],
    ["Peravoor", "പേരാവൂർ", 11.9000, 75.7330, ["Peravur"]],
  ]),
  ...district("Kasaragod", "കാസർഗോഡ്", [
    ["Kasaragod", "കാസർഗോഡ്", 12.4996, 74.9869, ["Kasargod", "Kasaragod"]],
    ["Kanhangad", "കാഞ്ഞങ്ങാട്", 12.3170, 75.0830],
    ["Nileshwaram", "നീലേശ്വരം", 12.2500, 75.1330, ["Nileswaram"]],
    ["Bekal", "ബേക്കൽ", 12.4000, 75.0330],
    ["Manjeshwaram", "മഞ്ചേശ്വരം", 12.7170, 74.8830, ["Manjeshwar"]],
    ["Uppala", "ഉപ്പള", 12.6830, 74.9330],
    ["Kumbla", "കുമ്പള", 12.6000, 74.9500],
    ["Cheruvathur", "ചെറുവത്തൂർ", 12.2000, 75.1500],
    ["Trikaripur", "തൃക്കരിപ്പൂർ", 12.1830, 75.1830],
    ["Badiadka", "ബദിയഡുക്ക", 12.5500, 75.0830],
    ["Vellarikundu", "വെള്ളരിക്കുണ്ട്", 12.3830, 75.2500],
    ["Rajapuram", "രാജപുരം", 12.4500, 75.2000],
  ]),

  /* Gulf — where many Malayali children are born. Each city keeps its
   * own IANA timezone; never cast these as Asia/Kolkata. */
  ...gulf("United Arab Emirates", "യു.എ.ഇ", "Asia/Dubai", [
    ["Dubai", "ദുബായ്", 25.2048, 55.2708, ["ദുബൈ"]],
    ["Abu Dhabi", "അബുദാബി", 24.4539, 54.3773, ["Abudhabi"]],
    ["Sharjah", "ഷാർജ", 25.3463, 55.4209],
  ]),
  ...gulf("Qatar", "ഖത്തർ", "Asia/Qatar", [
    ["Doha", "ദോഹ", 25.2854, 51.5310],
  ]),
  ...gulf("Saudi Arabia", "സൗദി അറേബ്യ", "Asia/Riyadh", [
    ["Riyadh", "റിയാദ്", 24.7136, 46.6753],
    ["Jeddah", "ജിദ്ദ", 21.4858, 39.1925, ["Jidda"]],
    ["Dammam", "ദമ്മാം", 26.4207, 50.0888],
  ]),
  ...gulf("Kuwait", "കുവൈറ്റ്", "Asia/Kuwait", [
    ["Kuwait City", "കുവൈറ്റ് സിറ്റി", 29.3759, 47.9774, ["Kuwait", "കുവൈത്ത്"]],
  ]),
  ...gulf("Oman", "ഒമാൻ", "Asia/Muscat", [
    ["Muscat", "മസ്കറ്റ്", 23.5880, 58.3829, ["മസ്കത്ത്"]],
  ]),
  ...gulf("Bahrain", "ബഹ്റൈൻ", "Asia/Bahrain", [
    ["Manama", "മനാമ", 26.2285, 50.5860, ["Bahrain", "ബഹ്റൈൻ", "ബഹറിൻ"]],
  ]),
];

/* ------------------------------------------------------------------ */
/* Matching                                                            */
/* ------------------------------------------------------------------ */

const ML_RE = /[\u0D00-\u0D7F]/;

/** Latin normalisation for fuzzy comparison: lower-case, drop
 *  punctuation/spaces, and fold the transliteration spellings Malayalis
 *  actually type (th/t, zh/l, ee/i, oo/u, doubled consonants...). */
export function normalizeLatin(s: string): string {
  return s.toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/zh/g, "l").replace(/th/g, "t").replace(/dh/g, "d")
    .replace(/bh/g, "b").replace(/kh/g, "k").replace(/gh/g, "g")
    .replace(/ph/g, "f").replace(/ch/g, "c").replace(/sh/g, "s")
    .replace(/ee/g, "i").replace(/oo/g, "u").replace(/aa/g, "a")
    .replace(/(.)\1+/g, "$1");
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n]!;
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

/** All searchable names of a place (EN, ML, variants). */
function namesOf(p: Place): string[] {
  return [p.name, p.nameMl, ...p.variants];
}

/** Malayalam inflected forms: place names take case endings
 *  (ആലത്തൂർ -> ആലത്തൂരിൽ, കൊല്ലം -> കൊല്ലത്തിൽ, and ട് geminates:
 *  പാലക്കാട് -> പാലക്കാട്ടിൽ, which contains neither the name nor its
 *  plain stem). So also try the name minus final chillu/virama/
 *  anusvara, and minus the final consonant+virama. Lower priority
 *  than an exact name match. */
function mlForms(nameMl: string): string[] {
  const forms = new Set<string>();
  const stem = nameMl.replace(/[\u0D4D\u0D02\u0D7A-\u0D7F]$/u, "");
  if (stem !== nameMl && stem.length >= 4) forms.add(stem);
  const shortStem = nameMl.replace(/[\u0D15-\u0D39]\u0D4D$/u, "");
  if (shortStem !== nameMl && shortStem.length >= 5) forms.add(shortStem);
  return [...forms];
}

/**
 * Find a place mentioned anywhere in free text (a chat message).
 * Exact name/variant matches win, longest first (so "North Paravur"
 * beats "Paravur", "Fort Kochi" beats "Kochi"); then Malayalam
 * inflected stems; then a conservative fuzzy pass over Latin tokens
 * (one typo in a long name, e.g. "Palakad") so a small spelling slip
 * still casts — anything weaker is left to nearestMatches() for a
 * "did you mean…?" prompt instead of a silent guess.
 */
export function findPlace(text: string): Place | null {
  if (!text?.trim()) return null;
  const lower = ` ${text.toLowerCase()} `;

  type Cand = { place: Place; len: number; exact: boolean };
  const cands: Cand[] = [];
  for (const p of PLACES) {
    for (const name of namesOf(p)) {
      if (ML_RE.test(name)) {
        if (text.includes(name)) cands.push({ place: p, len: name.length, exact: true });
        else {
          for (const form of mlForms(name)) {
            if (text.includes(form)) cands.push({ place: p, len: form.length, exact: false });
          }
        }
      } else {
        const needle = name.toLowerCase();
        // Word-boundary-ish: neighbours must not be Latin letters, so
        // "Pala" does not fire inside "Palakkad".
        let idx = lower.indexOf(needle);
        while (idx >= 0) {
          const before = lower[idx - 1] ?? " ";
          const after = lower[idx + needle.length] ?? " ";
          if (!/[a-z]/.test(before) && !/[a-z]/.test(after)) {
            cands.push({ place: p, len: needle.length, exact: true });
            break;
          }
          idx = lower.indexOf(needle, idx + 1);
        }
      }
    }
  }
  if (cands.length) {
    cands.sort((a, b) => Number(b.exact) - Number(a.exact) || b.len - a.len);
    return cands[0]!.place;
  }

  /* Fuzzy fallback: single tokens and adjacent token pairs, Latin only. */
  const tokens = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const phrases = [...tokens];
  for (let i = 0; i + 1 < tokens.length; i++) phrases.push(tokens[i] + tokens[i + 1]);
  let best: PlaceMatch | null = null;
  for (const phrase of phrases) {
    if (phrase.length < 5) continue;
    const norm = normalizeLatin(phrase);
    for (const p of PLACES) {
      for (const name of namesOf(p)) {
        if (ML_RE.test(name)) continue;
        const target = normalizeLatin(name);
        if (Math.abs(target.length - norm.length) > 2) continue;
        const score = similarity(norm, target);
        if (score >= 0.85 && (!best || score > best.score)) {
          best = { place: p, score, matched: name };
        }
      }
    }
  }
  return best?.place ?? null;
}

/**
 * Closest places to a query the user typed as a place name (for
 * "did you mean…?" suggestions when findPlace found nothing, and for
 * autocomplete). Works for Malayalam and Latin/Manglish queries.
 */
export function nearestMatches(query: string, limit = 5): PlaceMatch[] {
  const q = query.trim();
  if (!q) return [];
  const isMl = ML_RE.test(q);
  const qNorm = isMl ? q : normalizeLatin(q);
  const scored: PlaceMatch[] = [];
  for (const p of PLACES) {
    let bestScore = 0, bestName = p.name;
    for (const name of namesOf(p)) {
      if (ML_RE.test(name) !== isMl) continue;
      const target = isMl ? name : normalizeLatin(name);
      let score = similarity(qNorm, target);
      if (target.startsWith(qNorm) && qNorm.length >= 3) {
        score = Math.max(score, 0.8 + 0.2 * (qNorm.length / target.length));
      }
      if (score > bestScore) { bestScore = score; bestName = name; }
    }
    if (bestScore >= 0.5) scored.push({ place: p, score: bestScore, matched: bestName });
  }
  scored.sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name));
  return scored.slice(0, Math.max(0, limit));
}
