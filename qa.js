"use strict";
// Separate entry code per role, stored only as SHA-256 hashes.
// Change them before publishing if needed (see README).
const QA_CODES = {
  main: "b2229d52a60393e204cb71c96bef0dbfb9a69f57f126175986b34a30de099834",
  qa: "7069629ab7f2f77eaaa2dd95d223ddb388a16ad69bea44d6a13ff778d6815a90",
  elco: "3c2094062112c1511df9afc3c6d530a266eacaadcc5762080a5944d24804118f", // Elco QA: grounding (הארקות) only
  contractor: "9a25e6b2ac29a5e96329d59f453d85ace350960b8680aba5364137fa716c9fb7"
};
// Location hierarchy: Area -> Element (-> Section/Wall number)
// Station (Box): platform, concourse 1-7, top of box, side walls 1-12,
// columns (station only), blast room, north/south stair rooms.
// Entrances A/B/C: base slab, inner walls, concrete elements, other/free text
// (full entrance element list not known yet, so "other" keeps free text).
const AREAS = {
  station:{he:"תחנה (Box)", en:"Station (Box)"},
  entranceA:{he:"כניסה A לסקוב", en:"Entrance A Laskov", entrance:"A"},
  entranceB:{he:"כניסה B טוסקניני", en:"Entrance B Toscanini", entrance:"B"},
  entranceC:{he:"כניסה C קפלן", en:"Entrance C Kaplan", entrance:"C"},
  other:{he:"אחר", en:"Other"}
};
const STATION_ELEMENTS = {
  platform:{he:"פלטפורם", en:"Platform", sections:[]},
  concourse:{he:"קונקורס", en:"Concourse", sections:["1","2","3","4","5","6","7"], sectionHe:"מקטע", sectionEn:"Section"},
  top_of_box:{he:"Top of Box", en:"Top of Box", sections:[]},
  sidewall:{he:"קירות צד", en:"Side Walls", sections:["1","2","3","4","5","6","7","8","9","10","11","12"], sectionHe:"קיר", sectionEn:"Wall"},
  columns:{he:"עמודים", en:"Columns", sections:[], manualSection:true, sectionHe:"מספר עמוד", sectionEn:"Column No."},
  blast_room:{he:"חדר פיצוץ", en:"Blast Room", sections:[]},
  headwall:{he:"הד וואל", en:"Headwall", sections:[]},
  north_stair:{he:"חדר מדרגות צפוני", en:"North Stair Room", sections:[]},
  south_stair:{he:"חדר מדרגות דרומי", en:"South Stair Room", sections:[], }
};
const ENTRANCE_ELEMENTS = {
  base_slab:{he:"Base Slab", en:"Base Slab"},
  inner_walls:{he:"קירות פנים", en:"Inner Walls"},
  headwall:{he:"הד וואל", en:"Headwall"},
  concrete_elements:{he:"אלמנטי בטון", en:"Concrete Elements"},
  other:{he:"אחר", en:"Other"}
};
// Legacy element names kept for old defects / Excel labels
const ELEMENTS = {
  ...STATION_ELEMENTS,
  entrance:{he:"כניסה", en:"Entrance", sections:["A","B","C"], sectionHe:"איזו כניסה?", sectionEn:"Entrance"},
  grounding:{he:"הארקות", en:"Grounding", sections:[]},
  other:{he:"אחר", en:"Other", sections:[], sectionHe:"", sectionEn:""}
};
const ENTRANCES={A:["כניסה A לסקוב","Entrance A Laskov"],B:["כניסה B טוסקניני","Entrance B Toscanini"],C:["כניסה C קפלן","Entrance C Kaplan"]};
const CATEGORIES={rebar:["ברזל","Rebar"],concrete:["בטון","Concrete"],cover:["כיסוי","Cover"],grounding:["הארקות","Grounding"],formwork:["תבניות","Formwork"],waterproofing:["איטום","Waterproofing"],headwall:["הד וואל","Headwall"],other:["אחר","Other"]};
const SOURCES = {plan:["תוכנית","Plan / Drawings"], ssr:["SSR פיקוח עליון","SSR (Supervision)"], other:["אחר","Other"], no_plan:["אחר","Other"], supervision:["SSR פיקוח עליון","SSR (Supervision)"]};
const SOURCE_OPTIONS=["plan","ssr","other"];
// Free-text location terms are typed in Hebrew (e.g. יריעות איטום), so the
// English contractor view / export translates known site terms in place.
// Longest phrases first, so יריעות איטום wins over יריעות and איטום.
const SITE_TERMS_EN = [
  ["יריעות איטום","Waterproofing membrane"],["יריעת איטום","Waterproofing membrane"],
  ["הד וואל","Headwall"],["הדוול","Headwall"],["headwall","Headwall"],["head wall","Headwall"],
  ["קירות תמך","Retaining walls"],["קיר תמך","Retaining wall"],
  ["קירות צד","Side walls"],["קיר צד","Side wall"],
  ["קירות פנים","Inner walls"],["קיר פנים","Inner wall"],
  ["קיר היקפי","Perimeter wall"],["קיר חיצוני","External wall"],["קיר פנימי","Internal wall"],
  ["חדר מדרגות","Stair room"],["מהלך מדרגות","Stair flight"],["חדר פיצוץ","Blast room"],
  ["חדר טכני","Technical room"],["אזור טכני","Technical area"],["אזור ציבורי","Public area"],
  ["רצפת בסיס","Base Slab"],["תקרה עליונה","Top slab"],["בטון רזה","Lean concrete"],
  ["עצר מים","Water stop"],["שן גזירה","Shear key"],["תעלות ניקוז","Drainage channels"],
  ["תעלת ניקוז","Drainage channel"],["מעלית משא","Freight elevator"],
  ["טראק פלור","Track floor"],["טראקבד","Trackbed"],
  ["יריעות","Membrane"],["יריעה","Membrane"],["איטום","Waterproofing"],
  ["חדרי מדרגות","Stair rooms"],["מדרגות","Stairs"],["כניסת","Entrance"],["תחנת","Station"],["רצפת","Floor"],["תקרת","Ceiling"],["קונקורס","Concourse"],["פלטפורמה","Platform"],["פלטפורם","Platform"],
  ["מקטעים","Sections"],["מקטע","Section"],["תחנה","Station"],["כניסות","Entrances"],["כניסה","Entrance"],
  ["לסקוב","Laskov"],["טוסקניני","Toscanini"],["קפלן","Kaplan"],
  ["עמודים","Columns"],["עמוד","Column"],["קירות","Walls"],["קיר","Wall"],
  ["תקרה","Ceiling"],["רצפה","Floor"],["סלאב","Slab"],["ברזל","Rebar"],["זיון","Reinforcement"],
  ["בטון","Concrete"],["תבניות","Formwork"],["תבנית","Formwork"],
  ["הארקות","Grounding"],["הארקה","Grounding"],["צנרת","Piping"],["צינור","Pipe"],
  ["פתחים","Openings"],["פתח","Opening"],["בלוקים","Blocks"],["סטרטים","Struts"],["סטראטים","Struts"],
  ["תמיכות","Supports"],["פיגומים","Scaffolding"],["מנוף","Crane"],["משאבה","Pump"],["מיקסר","Mixer"],
  ["יציקה","Casting"],["אשפרה","Curing"],["כיסוי","Cover"],["דרגנועים","Escalators"],["דרגנוע","Escalator"],
  ["ולידטורים","Validators"],["ניקוז","Drainage"],["מילוי","Fill"],["חפירה","Excavation"],
  ["מנהרה","Tunnel"],["קרוסלה","Turnstile"],["שער","Gate"],["אחר","Other"],
  ["צפוניים","North"],["צפוניות","North"],["צפונית","North"],["צפוני","North"],["צפון","North"],
  ["דרומיים","South"],["דרומיות","South"],["דרומית","South"],["דרומי","South"],["דרום","South"],
  ["מערביים","West"],["מערביות","West"],["מערבית","West"],["מערבי","West"],["מערב","West"],
  ["מזרחיים","East"],["מזרחיות","East"],["מזרחית","East"],["מזרחי","East"],["מזרח","East"],
  ["ברזל חיזוק","Reinforcement"],["מוטות ברזל","Rebar"],["מוט ברזל","Rebar"],["רשת ברזל","Reinforcement mesh"],
  ["חפיפת ברזל","Rebar overlap"],["חפיפה","Overlap"],["עיגון","Anchorage"],["ווים","Hooks"],["קרסים","Hooks"],
  ["קלמרות","Shear links"],["חישוקים","Stirrups"],["מרווחים","Spacers"],["כיסוי בטון","Concrete cover"],
  ["גובה סטטי","Effective depth"],["מפלס יציקה","Casting level"],["סדקים","Cracks"],["סדק","Crack"],
  ["חלות","Honeycombing"],["קיני חצץ","Honeycombing"],["גמר בטון","Concrete finish"],["משטח חלק","Smooth surface"],
  ["יריעת ניקוז","Drainage membrane"],["חיבור הארקה","Grounding connection"],["כבל הארקה","Grounding cable"],
  ["מוט הארקה","Grounding rod"],["ריתוך הארקה","Grounding weld"],["הארקת יסוד","Foundation grounding"],
  ["צנרת חשמל","Electrical conduits"],["תעלת כבלים","Cable tray"],["קופסת חיבורים","Junction box"],
  ["פתח זמני","Temporary opening"],["חיזוק פתחים","Opening reinforcement"],["שופ דרוינג","Shop drawing"],
  ["תוכנית יציקה","Casting Plan"],["פיקוח עליון","Supervision inspection"],["בקרת איכות","Quality Control"],
  ["אשפרת בטון","Concrete curing"],["בד אשפרה","Curing blanket"],["פירוק תבניות","Formwork dismantling"],
  ["תבנית קיר","Wall formwork"],["ספסל ברזל","Rebar bench"],["שכבה העליונה","Top layer"],["שכבה התחתונה","Bottom layer"],["שכבה עליונה","Top layer"],["שכבה תחתונה","Bottom layer"],
  ["ברזל עליון","Top rebar"],["ברזל תחתון","Bottom rebar"],["קיר מדרגות","Stair wall"],["מהלכי מדרגות","Stair flights"],
  ["פודסט","Landing"],["מעקה","Handrail"],["בלוקים","Blocks"],["טיח","Plaster"],["ריצוף","Tiling"],
  ["איטום קירות","Wall waterproofing"],["איטום רצפה","Floor waterproofing"],["חומר איטום","Waterproofing material"],
].sort((a,b)=>b[0].length-a[0].length);
const HE_PREFIX_EN = {"ו":"and ","ב":"in ","ל":"to ","מ":"from ","ה":"the ","ש":"that "};
function translateSiteTerms(text){
  let out = String(text ?? "");
  if(!out) return out;
  for(const [he,enTerm] of SITE_TERMS_EN){
    const term = he.replace(/[.*+?^${}()|[\]\\]/g,"\\$&").replace(/\s+/g,"[\\s\\-־]+");
    // Optional attached Hebrew prefix (בקיר, מהד וואל…) becomes its own word.
    const re = new RegExp(`(^|[\\s([{"'\\-–—/·,;:])((?:ו|ב|ל|מ|ה|ש)?)(${term})(?=$|[\\s)\\]}\\"'\\-–—/·,;:!?.])`,"gi");
    out = out.replace(re,(m,before,prefix)=>{
      const termEn = prefix && !/^(Head Wall|Laskov|Toscanini|Kaplan|Base Slab|North|South|West|East)$/.test(enTerm)
        ? enTerm.charAt(0).toLowerCase()+enTerm.slice(1) : enTerm;
      return before + (prefix ? HE_PREFIX_EN[prefix] : "") + termEn;
    });
  }
  return out;
}


// --- Better Hebrew -> English: phrase templates first, API second, site-term fixes last ---
const PHRASE_EN = [
  [/חסרים?\s+/g,"Missing "],[/חסרה\s+/g,"Missing "],[/לא בוצע/g,"was not executed"],[/לא בוצעה/g,"was not executed"],
  [/לא תקין/g,"is not in good condition"],[/לא תקינה/g,"is not in good condition"],[/נדרש לתקן/g,"must be repaired"],
  [/יש לתקן/g,"must be repaired"],[/נדרש/g,"is required"],[/לפי התוכנית/g,"according to the drawings"],
  [/לפי תוכנית/g,"according to the drawings"],[/לפי הנחיות המתכנן/g,"according to the designer's instructions"],
  [/לפחות/g,"at least"],[/במקום/g,"instead of"],[/סביב/g,"around"],[/מתחת ל/g,"below "],[/מעל/g,"above"],
  [/בצד הצפוני/g,"on the north side"],[/בצד הדרומי/g,"on the south side"],[/בצד המערבי/g,"on the west side"],[/בצד המזרחי/g,"on the east side"],
  [/נבדק באתר/g,"checked on site"],[/התיקון תקין/g,"the repair is in good condition"],[/עדיין חסר/g,"still missing"],
  [/לא מחובר/g,"is not connected"],[/לא מחוברת/g,"is not connected"],[/אין חיבור/g,"No connection"],
  [/לא הותקן/g,"was not installed"],[/לא הותקנה/g,"was not installed"],[/יש להוסיף/g,"must be added"],
  [/ס״מ/g,"cm"],[/ס"מ/g,"cm"],[/מ״מ/g,"mm"],[/מ"מ/g,"mm"],[/מ״ר/g,"m²"],[/קוב/g,"m³"]
];
function polishEnglish(text){
  let out = translateSiteTerms(String(text||""));
  out = out.replace(/\biron bars?\b/gi,"rebar").replace(/\bsteel bars?\b/gi,"rebar")
    .replace(/\bwaterproofing sheets?\b/gi,"waterproofing membrane")
    .replace(/\bheadwall\b/gi,"Headwall").replace(/\bformworks\b/gi,"formwork")
    .replace(/\bgroundings\b/gi,"grounding").replace(/\s+([.,;:])/g,"$1").replace(/\s{2,}/g," ").trim();
  if(out) out = out.charAt(0).toUpperCase()+out.slice(1);
  return out;
}
async function translateDescriptionHeToEn(text){
  const src = String(text||"").trim();
  if(!src || !/[\u0590-\u05FF]/.test(src)) return polishEnglish(src);
  // Try phrase templates + glossary; if fully English, no API needed.
  let local = src;
  for(const [re,enPhrase] of PHRASE_EN) local = local.replace(re,enPhrase);
  local = polishEnglish(local);
  if(!/[\u0590-\u05FF]/.test(local)) return local;
  const api = await translateHeToEn(src); // existing service in common.js
  return polishEnglish(api && api!==src ? api : local);
}

// --- Autocorrect suggestions: never change text silently, user taps a suggestion ---
const SPELL_FIXES = {
  "ברזלל":"ברזל","ברזלם":"ברזל","איטומ":"איטום","איתום":"איטום","הארקוט":"הארקות","הרקות":"הארקות",
  "הארקהה":"הארקה","בטונ":"בטון","תבנייות":"תבניות","תבניותת":"תבניות","קונקורסס":"קונקורס","מקטא":"מקטע",
  "מקטעיםם":"מקטעים","כניסא":"כניסה","לסקופ":"לסקוב","קפלנ":"קפלן","טוסקניני":"טוסקניני","עמודימ":"עמודים",
  "חפיפא":"חפיפה","כיסויי":"כיסוי","סדקימ":"סדקים","יציקא":"יציקה","אשפרהה":"אשפרה","צנרט":"צנרת",
  "צינורות":"צינורות","פתחימ":"פתחים","מדרגוט":"מדרגות","חדרר":"חדר","קירר":"קיר","רצפא":"רצפה","תקרא":"תקרה",
  "חסרימ":"חסרים","חסרא":"חסרה","תקינ":"תקין","לאטקין":"לא תקין","בוצא":"בוצע","נדרשש":"נדרש",
  "תוכניט":"תוכנית","תכניט":"תוכנית","פיקוחח":"פיקוח","ליקויי":"ליקוי","ליקוים":"ליקויים","תיאורר":"תיאור",
  "הדוול":"הד וואל","הד-וואל":"הד וואל","יריעוט":"יריעות","יריעותת":"יריעות","סטרטימ":"סטרטים","פיגומימ":"פיגומים"
};
function spellSuggestions(text){
  const words = String(text||"").split(/[\s,.;:!?()\[\]{}"'״׳\/-]+/).filter(Boolean);
  const out = [];
  for(const w of words){ const bare = /^[ובלמהש]/.test(w) && SPELL_FIXES[w.slice(1)] ? w.slice(1) : w;
    const fix = SPELL_FIXES[bare]; if(fix && fix!==bare && !out.some(x=>x.from===bare)) out.push({from:bare,to:fix}); }
  return out.slice(0,6);
}
function attachSpellHelp(textarea){
  if(!textarea || textarea.dataset.spellHelp) return;
  textarea.dataset.spellHelp = "1";
  textarea.setAttribute("spellcheck","true"); textarea.setAttribute("lang","he");
  textarea.setAttribute("autocorrect","on"); textarea.setAttribute("autocapitalize","sentences");
  const box = document.createElement("div");
  box.className = "qa-spell-help"; box.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin:6px 0";
  textarea.after(box);
  const update = ()=>{
    const sug = spellSuggestions(textarea.value);
    box.innerHTML = sug.length ? `<span class="muted small">הצעות תיקון:</span>` + sug.map(x=>
      `<button type="button" class="secondary" data-from="${esc(x.from)}" data-to="${esc(x.to)}" style="padding:4px 10px;border-radius:999px">${esc(x.from)} ← ${esc(x.to)}</button>`).join("") : "";
    box.querySelectorAll("button").forEach(b=> b.onclick = ()=>{
      textarea.value = textarea.value.split(b.dataset.from).join(b.dataset.to);
      textarea.dispatchEvent(new Event("input",{bubbles:true})); update(); textarea.focus();
    });
  };
  textarea.addEventListener("input", update); update();
}
function attachAllSpellHelp(root=document){
  root.querySelectorAll("#description,.editDesc,.closeDesc,.returnNote").forEach(attachSpellHelp);
}

let session = getSession("qa");
let defects = [], statusFilter = "all", preview = null; // preview: main user viewing qa/contractor
let view = "home"; // home | list | new
let navTab = "all"; // all | station | entranceA/B/C | other
let navElement = null; // station element or entrance sub-element
let navSection = null; // concourse section / side wall number
let expandedId = null;
let editingId = null, editDraft = null; // עריכת ליקוי קיים
let formArea = "station", formElement = "concourse", formSection = "1", formCategory = "rebar", formSource = "plan";
const role = () => preview || session?.role;
const isPreview = () => !!preview && preview !== "main";
const en = () => role() === "contractor";
const canAct = () => !!session && !isPreview() && role() !== "contractor";
const isElco = () => role() === "elco";
// Elco QA works on grounding defects only; main/QA/contractor see all.
const scopedDefects = () => isElco() ? defects.filter(d=>d.openerRole==="elco") : defects;
const canClose = d => canAct() && (role()==="main" || (isElco() ? d.openerRole==="elco" : d.openerRole!=="elco"));
// עריכה: ראשי הכל, בקרת איכות לא-אלקו, אלקו רק שלה, קבלן/תצוגה מקדימה לא עורכים
const canEdit = d => canClose(d);
// קבלן משנה: מדווח תיקון עם תמונה, לא סוגר. לא בליקויי אלקו.
const canSubmitRepair = d => !!session && !isPreview() && role()==="contractor" && d.status==="open" && d.openerRole!=="elco";
const statusLabel = (d,isEn) => d.status==="awaiting" ? (isEn?"Awaiting inspection":"ממתין לבדיקה")
  : d.status==="closed" ? (isEn?"Closed":"סגור") : (isEn?"Open":"פתוח");
const photosOf = d => d.photos?.length ? d.photos : (d.photo ? [d.photo] : []);
const closurePhotosOf = d => d.closure?.photos?.length ? d.closure.photos : (d.closure?.photo ? [d.closure.photo] : []);
const repairPhotosOf = d => d.repair?.photos?.length ? d.repair.photos : (d.repair?.photo ? [d.repair.photo] : []);
// Contractor repair note is in English; translate for QA (falls back to original).
async function translateEnToHe(text){
  if(!text || /[\u0590-\u05FF]/.test(text)) return text || "";
  try{
    const url = "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(text.slice(0,450)) + "&langpair=en|he";
    const res = await fetch(url);
    const data = await res.json();
    return data?.responseData?.translatedText || text;
  }catch{ return text; }
}

function isMainName(name){ return ["אורון","Oron","oron","Oran","Oren","אורן","לידן","Lidan","lidan"].includes(name.trim()); }

async function login(){
  const name = $("#loginName").value.trim();
  const code = $("#loginCode").value.trim();
  const hash = await sha256(code);
  let role = null;
  if(hash === QA_CODES.main && isMainName(name)) role = "main";
  else if(hash === QA_CODES.qa && name && !isMainName(name)) role = "qa";
  else if(hash === QA_CODES.elco && name && !isMainName(name)) role = "elco";
  else if(hash === QA_CODES.contractor && name && !isMainName(name)) role = "contractor";
  if(!role){ $("#loginError").textContent = "שם או קוד שגויים."; return; }
  session = {name: role === "main" && ["אורן","Oran","Oren"].includes(name) ? "אורון" : name, role};
  setSession("qa", session); preview = null; view = "home";
  await showApp();
}

// Normalize new + legacy defects to {area, element, section, subElement, detail}
function locOf(d){
  if(d.area && AREAS[d.area]) return {area:d.area, element:d.element||"", section:d.section?String(d.section):"", subElement:d.subElement||"", detail:d.locationDetail||""};
  // Legacy: concourse/sidewall/other station elements, entrance+section letter
  if(d.element === "entrance" && ENTRANCES[d.section])
    return {area:"entrance"+d.section, element:"entrance", section:String(d.section), subElement:d.subElement||"", detail:d.locationDetail||""};
  if(STATION_ELEMENTS[d.element])
    return {area:"station", element:d.element, section:d.section?String(d.section):"", subElement:"", detail:d.locationDetail||""};
  if(d.element === "grounding") // very old: grounding was an element, now a category
    return {area:"other", element:"other", section:"", subElement:"", detail:d.locationDetail||"הארקות"};
  return {area:"other", element:"other", section:"", subElement:"", detail:d.locationDetail||""};
}
function locationLabel(d, lang){
  const L = locOf(d), i = (lang || (en()?"en":"he")) === "en" ? 1 : 0;
  const area = [AREAS[L.area].he, AREAS[L.area].en][i];
  const detail = i ? translateSiteTerms(L.detail) : L.detail;
  if(L.area === "station"){
    const el = STATION_ELEMENTS[L.element];
    if(!el) return detail ? `${area} · ${detail}` : area;
    const base = [el.he, el.en][i];
    const withSec = L.section && (el.sections.length || el.manualSection)
      ? (i ? `${base} ${el.sectionEn} ${L.section}` : `${base} ${el.sectionHe} ${L.section}`) : base;
    return detail ? `${area} · ${withSec} · ${detail}` : `${area} · ${withSec}`;
  }
  if(L.area.startsWith("entrance")){
    const sub = ENTRANCE_ELEMENTS[L.subElement];
    if(!sub) return detail ? `${area} · ${detail}` : area;
    const subLabel = L.subElement === "other" && detail ? detail : [sub.he, sub.en][i];
    return `${area} · ${subLabel}`;
  }
  return detail ? `${area} · ${detail}` : area;
}
function elementLabel(d){ return locationLabel(d); }
async function loadDefects(){
  const rows = await Store.list("qa");
  defects = rows.filter(r=>r.kind==="defect").map(r=>({id:r.id, ...r.payload}))
    .sort((a,b)=>{ const rank={awaiting:0,open:1,closed:2};
      return rank[a.status]!==rank[b.status] ? (rank[a.status]??1)-(rank[b.status]??1)
        : String(b.openedAt).localeCompare(String(a.openedAt)); });
  [...defects].sort((a,b)=>String(a.openedAt).localeCompare(String(b.openedAt))).forEach((d,i)=>{ if(!d.number) d.number=i+1; });
  render();
}

function matchesNav(d){
  if(navTab === "all") return true;
  const L = locOf(d);
  if(L.area !== navTab) return false;
  if(navTab === "station"){
    if(navElement && L.element !== navElement) return false;
    if(navSection && L.section !== navSection) return false;
  } else if(navTab.startsWith("entrance")){
    if(navElement && L.subElement !== navElement) return false;
  }
  return true;
}
function visibleDefects(){
  const q = $("#search").value.trim().toLowerCase();
  return scopedDefects().filter(d=>{
    if(!matchesNav(d)) return false;
    if(statusFilter === "open" && d.status !== "open") return false;
    if(statusFilter === "awaiting" && d.status !== "awaiting") return false;
    if(statusFilter === "closed" && d.status !== "closed") return false;
    if(statusFilter === "mine" && d.opener !== session.name) return false;
    if(q && !JSON.stringify(d).toLowerCase().includes(q) && !String(d.number||"").includes(q) && !locationLabel(d,"he").toLowerCase().includes(q) && !locationLabel(d,"en").toLowerCase().includes(q)) return false;
    return true;
  });
}

function openCountWhere(fn){ return scopedDefects().filter(d=>d.status==="open" && fn(d)).length; }
function markFor(fn){
  const open = openCountWhere(fn);
  if(open) return {text:`● ${open}`, cls:"has-open"};
  return {text:"—", cls:""};
}

function renderHome(){
  const scoped = scopedDefects();
  const open = scoped.filter(d=>d.status==="open").length;
  const awaiting = scoped.filter(d=>d.status==="awaiting").length;
  const closed = scoped.filter(d=>d.status==="closed").length;
  const mineOpen = scoped.filter(d=>d.status==="open" && d.opener===session.name).length;
  const mine = scoped.filter(d=>d.opener===session.name).length;
  $("#greeting").textContent = en() ? `Hello, ${session.name}` : `שלום, ${session.name}`;
  $("#greetingSub").textContent = en()
    ? "View defects and report a fix with a photo. QA inspects and closes defects."
    : role()==="elco" ? "בקרת איכות אלקו — פותחים וסוגרים ליקויי הארקות בלבד."
    : role()==="qa" ? "כאן רואים את הליקויים שלך ואת כל הליקויים, ופותחים ליקוי חדש."
    : "כל הליקויים מרוכזים כאן. פותחים עם תמונה, סוגרים עם תמונת הוכחה.";
  $("#openNewBtn").hidden = !canAct();
  $("#openNewBtn").textContent = "＋ פתח ליקוי חדש";
  let cards;
  if(en()){
    cards = [
      {num:open, label:"Open defects", sub:"Tap to view", act:()=>goList("open")},
      {num:awaiting, label:"Awaiting inspection", sub:"Fixed — waiting for QA", act:()=>goList("awaiting")},
      {num:closed, label:"Closed defects", sub:"Tap to view", act:()=>goList("closed")},
      {num:scoped.length, label:"All defects", sub:"Tap to view", act:()=>goList("all")},
      {num:"⬇", label:"Export Excel", sub:"With photos · English / עברית", act:()=>{if(!isPreview())chooseExport("excel");}},
      {num:"⬇", label:"Export PDF", sub:"With photos · English / עברית", act:()=>{if(!isPreview())chooseExport("pdf");}}
    ];
  } else if(role() === "qa" || role() === "elco"){
    cards = [
      {num:mineOpen, label:"הליקויים שלי", sub:`${mine} סה״כ · הקש לצפייה`, act:()=>goList("mine")},
      {num:awaiting, label:"ממתינים לבדיקה", sub:"תוקנו על ידי הקבלן", act:()=>goList("awaiting")},
      {num:open, label:role()==="elco"?"כל ליקויי הארקות":"כל הליקויים", sub:`${scoped.length} סה״כ · הקש לצפייה`, act:()=>goList("all")},
      {num:"⬇", label:"ייצוא לאקסל", sub:"עם תמונות · עברית / English", act:()=>{if(!isPreview())chooseExport("excel");}},
      {num:"⬇", label:"ייצוא ל-PDF", sub:"עם תמונות · עברית / English", act:()=>{if(!isPreview())chooseExport("pdf");}}
    ];
  } else {
    cards = [
      {num:open, label:"ליקויים פתוחים", sub:"הקש לצפייה", act:()=>goList("open")},
      {num:awaiting, label:"ממתינים לבדיקה", sub:"תוקנו על ידי הקבלן", act:()=>goList("awaiting")},
      {num:closed, label:"ליקויים סגורים", sub:"הקש לצפייה", act:()=>goList("closed")},
      {num:scoped.length, label:"כל הליקויים", sub:"הקש לצפייה", act:()=>goList("all")},
      {num:"⬇", label:"ייצוא לאקסל", sub:"עם תמונות · עברית / English", cls:"qa-home-excel", act:()=>{ if(!isPreview()) chooseExport("excel"); }},
      {num:"⬇", label:"ייצוא ל-PDF", sub:"עם תמונות · עברית / English", act:()=>{ if(!isPreview()) chooseExport("pdf"); }}
    ];
  }
  $("#homeCards").innerHTML = cards.map((c,i)=>`
    <button type="button" class="qa-home-card ${c.cls||""}" data-card="${i}">
      <div class="qa-home-num">${c.num}</div>
      <div class="qa-home-label">${esc(c.label)}</div>
      <div class="qa-home-sub">${esc(c.sub)}</div>
    </button>`).join("");
  $$("#homeCards [data-card]").forEach(b=> b.onclick = cards[+b.dataset.card].act);
}

function goList(status){
  statusFilter = status; view = "list"; expandedId = null; render();
  window.scrollTo({top:0});
}

function renderNavigator(){
  const tabs = [["all", en()?"All":"הכל"],
    ...Object.entries(AREAS).map(([v,a])=>[v, en()?a.en:a.he])];
  $("#navTabs").innerHTML = tabs.map(([v,l])=>
    `<button type="button" data-nav="${v}" class="${navTab===v?"active":""}">${esc(l)}</button>`).join("");
  $$("#navTabs [data-nav]").forEach(b=> b.onclick = ()=>{ navTab=b.dataset.nav; navElement=null; navSection=null; render(); });

  const grid = $("#navGrid"), more = $("#navMore");
  grid.innerHTML = ""; more.innerHTML = "";
  const chip = (val,label,fn,active)=>{ const m=markFor(fn);
    return `<button type="button" data-el="${val}" class="${active?"active":""}">${esc(label)} ${m.text}</button>`; };
  if(navTab === "station"){
    more.innerHTML = Object.entries(STATION_ELEMENTS).map(([v,el])=>
      chip(v, en()?el.en:el.he, d=>{const L=locOf(d); return L.area==="station"&&L.element===v;}, navElement===v)).join("");
    $$("#navMore [data-el]").forEach(b=> b.onclick = ()=>{
      navElement = navElement===b.dataset.el ? null : b.dataset.el; navSection=null; render(); });
    const el = STATION_ELEMENTS[navElement];
    if(el && el.manualSection){
      const cols = [...new Set(scopedDefects().map(d=>locOf(d)).filter(L=>L.area==="station"&&L.element===navElement&&L.section).map(L=>L.section))]
        .sort((a,b)=>String(a).localeCompare(String(b), undefined, {numeric:true}));
      grid.className = "qa-number-grid cols-6";
      grid.innerHTML = cols.map(sec=>{
        const m = markFor(d=>{const L=locOf(d); return L.area==="station"&&L.element===navElement&&L.section===sec;});
        return `<button type="button" data-sec="${esc(sec)}" class="${navSection===sec?"active":""}">
          <span class="qa-num-big">${esc(sec)}</span><span class="qa-num-mark ${m.cls}">${m.text}</span></button>`;
      }).join("");
      $$("#navGrid [data-sec]").forEach(b=> b.onclick = ()=>{
        navSection = navSection===b.dataset.sec ? null : b.dataset.sec; render(); });
    } else if(el && el.sections.length){
      grid.className = "qa-number-grid " + (navElement==="concourse" ? "cols-7" : "cols-6");
      grid.innerHTML = el.sections.map(sec=>{
        const m = markFor(d=>{const L=locOf(d); return L.area==="station"&&L.element===navElement&&L.section===sec;});
        return `<button type="button" data-sec="${sec}" class="${navSection===sec?"active":""}">
          <span class="qa-num-big">${sec}</span><span class="qa-num-mark ${m.cls}">${m.text}</span></button>`;
      }).join("");
      $$("#navGrid [data-sec]").forEach(b=> b.onclick = ()=>{
        navSection = navSection===b.dataset.sec ? null : b.dataset.sec; render(); });
    }
  } else if(navTab.startsWith("entrance")){
    more.innerHTML = Object.entries(ENTRANCE_ELEMENTS).map(([v,el])=>
      chip(v, en()?el.en:el.he, d=>{const L=locOf(d); return L.area===navTab&&L.subElement===v;}, navElement===v)).join("");
    $$("#navMore [data-el]").forEach(b=> b.onclick = ()=>{
      navElement = navElement===b.dataset.el ? null : b.dataset.el; render(); });
  }
}
function ageChip(d){
  if(d.status === "awaiting")
    return `<span class="qa-age-chip awaiting">${en()?"Fixed — awaiting inspection":"תוקן — ממתין לבדיקה"}${d.repair?.submittedAt?` · ${fmtDate(d.repair.submittedAt)}`:""}</span>`;
  if(d.status === "closed" && d.closure)
    return `<span class="qa-age-chip closed">${en()?"Closed":"נסגר"} ${fmtDate(d.closure.closedAt)} · ${esc(d.closure.closedBy)}</span>`;
  const days = Math.max(0, Math.round((new Date(todayISO()) - new Date(d.openedAt)) / 86400000));
  const text = en()
    ? (days===0 ? "Opened today" : `Open ${days} day${days===1?"":"s"}`)
    : (days===0 ? "נפתח היום" : `פתוח ${days} ימים`);
  return `<span class="qa-age-chip open">${text}</span>`;
}

function renderList(){
  renderNavigator();
  const labels = en()
    ? {open:"Open", awaiting:"Awaiting", closed:"Closed", all:"All", mine:"Mine"}
    : {open:"פתוחים", awaiting:"ממתינים", closed:"סגורים", all:"הכל", mine:"שלי"};
  const scoped = scopedDefects();
  const counts = {
    open: scoped.filter(d=>d.status==="open").length,
    awaiting: scoped.filter(d=>d.status==="awaiting").length,
    closed: scoped.filter(d=>d.status==="closed").length,
    all: scoped.length,
    mine: scoped.filter(d=>d.opener===session.name).length
  };
  $$("#statusTabs button").forEach(b=>{
    b.textContent = `${labels[b.dataset.status]} (${counts[b.dataset.status]})`;
    b.classList.toggle("active", statusFilter===b.dataset.status);
  });
  $("#mineTab").hidden = role() !== "qa" && role() !== "elco";
  $("#search").placeholder = en() ? "Search: defect no., section, plan, description…" : "חיפוש: מספר ליקוי, מקטע, תוכנית, תיאור…";
  $("#homeBtn").textContent = en() ? "⌂ Home" : "⌂ מסך בית";
  $("#showAllBtn").textContent = en() ? "Show all" : "הצג הכל";

  const list = visibleDefects();
  const openInList = list.filter(d=>d.status==="open").length;
  const awaitingInList = list.filter(d=>d.status==="awaiting").length;
  $("#listTitle").textContent = en()
    ? {open:"Open defects",awaiting:"Awaiting inspection",closed:"Closed defects",all:"All defects",mine:"My defects"}[statusFilter]
    : {open:"ליקויים פתוחים",awaiting:"ממתינים לבדיקה",closed:"ליקויים סגורים",all:"כל הליקויים",mine:"הליקויים שלי"}[statusFilter];
  $("#listSub").textContent = en()
    ? `${openInList} open · ${awaitingInList} awaiting inspection · ${list.length-openInList-awaitingInList} closed`
    : `${openInList} פתוחים · ${awaitingInList} ממתינים לבדיקה · ${list.length-openInList-awaitingInList} סגורים`;

  $("#list").innerHTML = list.length ? list.map(d=>{
    const desc = en() ? translateSiteTerms(d.descriptionEn || d.description) : d.description;
    const closeDesc = en() ? translateSiteTerms(d.closure?.descriptionEn || d.closure?.description) : d.closure?.description;
    const photos = photosOf(d), cPhotos = closurePhotosOf(d), rPhotos = repairPhotosOf(d);
    const repairDesc = en() ? (d.repair?.description || "") : (d.repair?.descriptionHe || d.repair?.description || "");
    const returnNote = en() ? (d.lastReturn?.noteEn || d.lastReturn?.note || "") : (d.lastReturn?.note || "");
    const expanded = expandedId === d.id;
    return `<article class="qa-defect${expanded?" qa-defect-expanded":""}" data-defect-id="${d.id}">
      <div class="qa-defect-main" data-toggle="${d.id}" role="button" tabindex="0">
        ${photos[0] ? `<img class="qa-thumb" src="${photos[0]}" alt="">` : `<div class="qa-thumb qa-thumb-empty">📷</div>`}
        <div class="qa-defect-body">
          <div class="qa-defect-title-row">
            <span class="qa-defect-title">${esc(elementLabel(d))}</span>
            <span class="qa-badge ${d.status}">${d.status==="awaiting" ? (en()?"Awaiting inspection":"ממתין לבדיקה") : d.status==="open" ? (en()?"Open":"פתוח") : (en()?"Closed ✓":"סגור ✓")}</span>
          </div>
          <p class="qa-defect-desc">${esc(desc)}</p>
          <p class="qa-defect-meta">#${d.number||""} · ${en()?"Defect No.":"ליקוי מספר"} ${d.number||""} · ${en()?"Opened by":"נפתח על ידי"}: ${esc(d.opener)} · ${fmtDate(d.openedAt)} · ${esc((CATEGORIES[d.category]||CATEGORIES.other)[en()?1:0])} · ${en()?"Source":"מקור"}: ${esc((SOURCES[d.sourceType]||SOURCES.other)[en()?1:0])}${d.sourceDetail?` — ${esc(en() ? translateSiteTerms(d.sourceDetail) : d.sourceDetail)}`:""}</p>
          ${ageChip(d)}
        </div>
      </div>
      ${expanded ? `<div class="qa-defect-detail">
        <h3 class="qa-detail-head">${en()?"Description":"הערה / תיאור מלא"}</h3>
        <p class="qa-full-desc">${esc(desc||"")}</p>
        ${photos.length ? `<h3 class="qa-detail-head">${en()?"Opening photos":"תמונות פתיחה"}</h3><div class="qa-photo-grid">${photos.map(src=>`<img src="${src}" alt="">`).join("")}</div>` : ""}
        ${d.repair ? `
          <div class="qa-repair-box"><h3>${en()?"Contractor repair":"תיקון הקבלן"}${d.status==="awaiting" ? (en()?" — awaiting inspection":" — ממתין לבדיקה") : ""}</h3>
          ${rPhotos.length ? `<div class="qa-photo-grid">${rPhotos.map(src=>`<img src="${src}" alt="">`).join("")}</div>` : ""}
          <p class="qa-full-desc">${esc(repairDesc)}</p>
          <p class="muted small">${en()?"Submitted by":"דווח על ידי"}: ${esc(d.repair.submittedBy||"")} · ${fmtDate(d.repair.submittedAt)}</p></div>` : ""}
        ${d.status==="open" && d.lastReturn ? `<div class="qa-return-box"><h3>${en()?"Returned for further repair":"הוחזר לתיקון"}</h3>
          <p class="qa-full-desc">${esc(returnNote)}</p>
          <p class="muted small">${esc(d.lastReturn.by||"")} · ${fmtDate(d.lastReturn.at)}</p></div>` : ""}
        ${d.status==="closed" && d.closure ? `
          <div class="qa-closure-box"><h3>${en()?"Closure reply":"תגובת סגירה"}</h3>
          ${cPhotos.length ? `<h3 class="qa-detail-head">${en()?"Closure photos":"תמונות סגירה"}</h3><div class="qa-photo-grid">${cPhotos.map(src=>`<img src="${src}" alt="">`).join("")}</div>` : ""}
          <p class="qa-full-desc">${esc(closeDesc||"")}</p>
          <p class="muted small">${en()?"Closed":"נסגר"}: ${fmtDate(d.closure.closedAt)} · ${en()?"By":"על ידי"}: ${esc(d.closure.closedBy)}</p></div>` : ""}
        ${canSubmitRepair(d) ? `
          <form class="repairForm" data-id="${d.id}" dir="ltr">
            <label>Repair note *</label>
            <textarea class="repairDesc" required placeholder="What was fixed?"></textarea>
            <label>Repair photo *</label>
            <label class="photoPick">Take or choose photos<input class="repairPhoto" type="file" accept="image/*" multiple required></label>
            <p class="error repairError"></p>
            <button type="submit" class="qa-big-yellow">Fixed — awaiting inspection</button>
            <p class="muted small">QA will inspect and close the defect.</p>
          </form>` : ""}
        ${(d.status==="open" || d.status==="awaiting") && canClose(d) ? `
          <form class="closeForm" data-id="${d.id}">
            <label>${d.status==="awaiting" ? "אישור וסגירה — תיאור סגירה *" : "תיאור הסגירה — מה תוקן? *"}</label>
            <textarea class="closeDesc" spellcheck="true" lang="he" autocorrect="on" required placeholder="לדוגמה: נבדק באתר, התיקון תקין"></textarea>
            <label>${d.status==="awaiting" ? "תמונות סגירה נוספות (לא חובה, תמונת התיקון תישמר)" : "תמונות שמראות שהליקוי תוקן *"}</label>
            <label class="photoPick">צלם או בחר תמונות — אפשר כמה בבת אחת<input class="closePhoto" type="file" accept="image/*" multiple ${d.status==="awaiting"?"":"required"}></label>
            <p class="muted small">נסגר על ידי: ${esc(session.name)} · תאריך סגירה: ${fmtDate(todayISO())} (היום)</p>
            <button type="submit" class="qa-big-yellow">${d.status==="awaiting" ? "אשר וסגור ליקוי" : "סגור ליקוי כתגובה"}</button>
          </form>` : ""}
        ${d.status==="awaiting" && canClose(d) ? `
          <form class="returnForm" data-id="${d.id}" style="margin-top:14px">
            <label>החזרה לתיקון — מה עדיין לא תקין? *</label>
            <textarea class="returnNote" spellcheck="true" lang="he" autocorrect="on" required placeholder="לדוגמה: עדיין חסר חיזוק בצד הצפוני"></textarea>
            <button type="submit" class="secondary" style="width:100%">החזר לתיקון</button>
          </form>` : ""}
        ${canEdit(d) && editingId!==d.id ? `<button type="button" class="secondary" data-edit="${d.id}" style="width:100%;margin-top:14px">✏️ ערוך ליקוי</button>` : ""}
        ${canEdit(d) && editingId===d.id ? `
          <form class="editForm" data-id="${d.id}" style="margin-top:14px">
            <label>תיאור הליקוי *</label>
            <textarea class="editDesc" spellcheck="true" lang="he" autocorrect="on" required>${esc(editDraft?.description ?? d.description)}</textarea>
            <label>תרגום לאנגלית (אפשר לערוך ידנית)</label>
            <textarea class="editDescEn" dir="ltr" lang="en" spellcheck="true" placeholder="English translation">${esc(editDraft?.descriptionEn ?? d.descriptionEn ?? "")}</textarea>
            <button type="button" class="secondary editRetranslate" style="width:100%;margin:6px 0">תרגם מחדש לאנגלית</button>
            <label>סוג הליקוי</label>
            <select class="editCategory" ${isElco()?"disabled":""}>
              ${Object.entries(CATEGORIES).filter(([v])=>!isElco() || v==="grounding").map(([v,l])=>`<option value="${v}" ${(editDraft?.category ?? d.category)===v?"selected":""}>${l[0]}</option>`).join("")}
            </select>
            <label>מקור</label>
            <select class="editSource">
              ${SOURCE_OPTIONS.map(v=>`<option value="${v}" ${(editDraft?.sourceType ?? d.sourceType)===v?"selected":""}>${SOURCES[v][0]}</option>`).join("")}
            </select>
            <label>פירוט מקור / מספר תוכנית</label>
            <input class="editSourceDetail" value="${esc(editDraft?.sourceDetail ?? d.sourceDetail ?? "")}">
            <p class="error editError"></p>
            <button type="submit" class="qa-big-yellow">שמור עריכה</button>
            <button type="button" class="secondary editCancel" style="width:100%;margin-top:8px">ביטול</button>
          </form>` : ""}
        ${session.role==="main" && !isPreview() ? `<button type="button" class="qa-delete-btn" data-del="${d.id}">🗑 מחק ליקוי מספר ${d.number||""}</button>` : ""}
      </div>` : ""}
    </article>`;
  }).join("") : `<p class="muted">${en()?"No defects.":"אין ליקויים."}</p>`;

  $$("#list [data-toggle]").forEach(el=>{
    const toggle = ()=>{
      const opening = expandedId !== el.dataset.toggle;
      expandedId = opening ? el.dataset.toggle : null;
      render();
      if(opening) requestAnimationFrame(()=>{
        document.querySelector(`[data-defect-id="${CSS.escape(expandedId)}"]`)
          ?.scrollIntoView({behavior:"smooth", block:"start"});
      });
    };
    el.onclick = toggle;
    el.onkeydown = e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); toggle(); } };
  });
  $$("#list .closeForm").forEach(f=> f.addEventListener("submit", ev=>closeDefect(ev, f)));
  $$("#list .repairForm").forEach(f=> f.addEventListener("submit", ev=>submitRepair(ev, f)));
  $$("#list .returnForm").forEach(f=> f.addEventListener("submit", ev=>returnDefect(ev, f)));
  $$("#list [data-edit]").forEach(b=> b.onclick = ()=>{ editingId=b.dataset.edit; editDraft=null; render(); });
  $$("#list .editForm").forEach(f=>{
    const saveDraft = ()=>{ editDraft = {description:$(".editDesc",f).value, descriptionEn:$(".editDescEn",f)?.value||"", category:$(".editCategory",f).value, sourceType:$(".editSource",f).value, sourceDetail:$(".editSourceDetail",f).value}; };
    const reBtn = $(".editRetranslate",f);
    if(reBtn) reBtn.onclick = async ()=>{ reBtn.disabled=true; reBtn.textContent="מתרגם…";
      $(".editDescEn",f).value = await translateDescriptionHeToEn($(".editDesc",f).value.trim());
      saveDraft(); reBtn.disabled=false; reBtn.textContent="תרגם מחדש לאנגלית"; };
    f.addEventListener("input", saveDraft); f.addEventListener("change", saveDraft);
    $(".editCancel",f).onclick = ()=>{ editingId=null; editDraft=null; render(); };
    f.addEventListener("submit", ev=>editDefect(ev, f));
  });
  attachAllSpellHelp($("#list"));
  $$("#list [data-del]").forEach(b=> b.onclick = async ()=>{
    if(!confirm("למחוק את הליקוי לצמיתות?")) return;
    await Store.remove("qa", b.dataset.del); expandedId = null; await loadDefects();
  });
}

function renderForm(){
  // Area first: station (Box) / entrance A / B / C / other
  $("#formAreaTabs").innerHTML = Object.entries(AREAS).map(([v,a])=>
    `<button type="button" data-area="${v}" class="${formArea===v?"active":""}">${esc(a.he)}</button>`).join("");
  $$("#formAreaTabs [data-area]").forEach(b=> b.onclick = ()=>{
    formArea = b.dataset.area;
    formElement = formArea==="station" ? "concourse" : formArea.startsWith("entrance") ? "base_slab" : "other";
    formSection = formElement==="concourse" ? "1" : "";
    renderForm();
  });
  const grid = $("#formSectionGrid");
  if(formArea === "station"){
    $("#formElementLabel").textContent = "אלמנט בתחנה";
    $("#formElementTabs").innerHTML = Object.entries(STATION_ELEMENTS).map(([v,el])=>
      `<button type="button" data-el="${v}" class="${formElement===v?"active":""}">${esc(el.he)}</button>`).join("");
    const sections = STATION_ELEMENTS[formElement]?.sections || [];
    grid.className = "qa-number-grid " + (formElement==="concourse" ? "cols-7" : "cols-6");
    grid.innerHTML = sections.map(sec=>{
      const m = markFor(d=>{const L=locOf(d); return L.area==="station"&&L.element===formElement&&L.section===sec;});
      return `<button type="button" data-sec="${sec}" class="${formSection===sec?"active":""}"><span class="qa-num-big">${sec}</span><span class="qa-num-mark ${m.cls}">${m.text}</span></button>`;
    }).join("");
  } else if(formArea.startsWith("entrance")){
    $("#formElementLabel").textContent = "אלמנט בכניסה";
    $("#formElementTabs").innerHTML = Object.entries(ENTRANCE_ELEMENTS).map(([v,el])=>
      `<button type="button" data-el="${v}" class="${formElement===v?"active":""}">${esc(el.he)}</button>`).join("");
    grid.innerHTML = "";
  } else {
    $("#formElementLabel").textContent = "מיקום";
    $("#formElementTabs").innerHTML = "";
    grid.innerHTML = "";
  }
  $$("#formElementTabs [data-el]").forEach(b=> b.onclick = ()=>{
    formElement = b.dataset.el;
    formSection = STATION_ELEMENTS[formElement]?.sections[0] || "";
    renderForm();
  });
  const isColumns = formArea==="station" && formElement==="columns";
  $("#columnNumberWrap").hidden = !isColumns;
  if(isColumns && $("#columnNumber").value !== formSection) $("#columnNumber").value = formSection;
  $$("#formSectionGrid [data-sec]").forEach(b=> b.onclick = ()=>{ formSection=b.dataset.sec; renderForm(); });
  $("#columnNumber").required = formArea==="station" && formElement==="columns";
  const needDetail = formArea==="other" || (formArea.startsWith("entrance") && formElement==="other");
  $("#locationDetailWrap").hidden = !needDetail;
  $("#locationDetail").required = needDetail;

  if(isElco()) formCategory = "grounding"; // Elco QA: הארקות only, no rebar/other
  $("#formCategoryLabel").textContent = isElco() ? "סוג הליקוי — הארקות בלבד" : "סוג הליקוי";
  $("#description").placeholder = isElco()
    ? "לדוגמה: חסר חיבור הארקה / כבל הארקה לא מחובר"
    : "לדוגמה: חסרים שלושה מוטות ברזל Ø18 בשכבה העליונה";
  $("#formCategoryChips").innerHTML = Object.entries(CATEGORIES).filter(([v])=>!isElco() || v==="grounding").map(([v,l])=>
    `<button type="button" data-cat="${v}" class="${formCategory===v?"active":""}">${l[0]}</button>`).join("");
  $$("#formCategoryChips [data-cat]").forEach(b=> b.onclick = ()=>{ formCategory=b.dataset.cat; renderForm(); });

  $("#formSourceChips").innerHTML = SOURCE_OPTIONS.map(v=>[v,SOURCES[v]]).map(([v,l])=>
    `<button type="button" data-src="${v}" class="${formSource===v?"active":""}">${l[0]}</button>`).join("");
  $$("#formSourceChips [data-src]").forEach(b=> b.onclick = ()=>{ formSource=b.dataset.src; renderForm(); });

  const dateInput = $("#openedAt");
  dateInput.value = session.role === "main" ? (dateInput.value || todayISO()) : todayISO();
  dateInput.disabled = session.role !== "main";
  $("#dateNote").textContent = session.role === "main" ? "" : "התאריך קבוע להיום, אי אפשר לשנות.";
}
function render(){
  if(!session) return;
  const scoped = scopedDefects();
  const open = scoped.filter(d=>d.status==="open").length;
  $("#openCount").textContent = open;
  const awaitingEl = $("#awaitingCount"); if(awaitingEl) awaitingEl.textContent = scoped.filter(d=>d.status==="awaiting").length;
  $("#closedCount").textContent = scoped.filter(d=>d.status==="closed").length;
  $("#totalCount").textContent = scoped.length;
  document.documentElement.lang = en() ? "en" : "he";
  document.documentElement.dir = en() ? "ltr" : "rtl";
  $("#title").textContent = en() ? "Quality Control" : "בקרת איכות";
  $("#subtitle").textContent = en()
    ? "All defects in one place. View open and closed defects."
    : "כל הליקויים מרוכזים כאן. פותחים עם תמונה, סוגרים עם תמונת הוכחה.";
  $("#who").textContent = en() ? `Signed in: ${session.name} · CSCEC`
    : `מחובר: ${session.name} · ${role()==="main"?"משתמש ראשי":role()==="qa"?"בקרת איכות":role()==="elco"?"בקרת איכות אלקו":"קבלן משנה"}`;
  $("#refreshBtn").textContent = en() ? "Refresh" : "רענון";
  $("#switchBtn").textContent = en() ? "Switch user" : "החלף משתמש";
  $$("[data-i18n]").forEach(el=> el.textContent = en() ? {open:"Open",awaiting:"Awaiting",closed:"Closed",total:"Total"}[el.dataset.i18n] : {open:"פתוחים",awaiting:"ממתינים",closed:"סגורים",total:"סה״כ"}[el.dataset.i18n]);

  $("#previewWrap").hidden = session.role !== "main";
  $$("#previewTabs button").forEach(b=> b.classList.toggle("active", (preview||"main")===b.dataset.view));
  $("#previewBanner").hidden = !isPreview();

  if(!canAct() && view === "new") view = "home";
  $("#homeView").hidden = view !== "home";
  $("#listView").hidden = view !== "list";
  $("#newForm").hidden = view !== "new";
  $("#bottomNewBtn").hidden = !canAct();
  $("#bottomNewBtn").textContent = "＋ פתח ליקוי חדש";
  $("#exportBtn").hidden = isPreview(); $("#exportPdfBtn").hidden = isPreview();
  $("#bottomBar").hidden = view !== "list";

  if(view === "home") renderHome();
  else if(view === "list") renderList();
  else renderForm();
}

async function createDefect(ev){
  ev.preventDefault();
  if(!canAct()) return;
  if(session.role === "elco") formCategory = "grounding"; // hard guard: Elco cannot open rebar/other
  const files = [...$("#photo").files];
  if(!files.length){ $("#formError").textContent = "חובה לצרף תמונה."; return; }
  if(formArea==="station" && formElement==="columns" && !$("#columnNumber").value.trim()){
    $("#formError").textContent = "חובה לרשום מספר עמוד."; return; }
  if((formArea==="other" || (formArea.startsWith("entrance") && formElement==="other")) && !$("#locationDetail").value.trim()){
    $("#formError").textContent = "חובה לכתוב את המיקום בטקסט חופשי."; return; }
  $("#formError").textContent = "";
  try{
    const description = $("#description").value.trim();
    const defect = {
      number: Math.max(0, ...defects.map(d=>d.number||0)) + 1,
      area: formArea,
      // legacy-compatible element/section + new subElement/locationDetail
      element: formArea==="station" ? formElement : formArea.startsWith("entrance") ? "entrance" : "other",
      section: formArea==="station" ? (formElement==="columns" ? $("#columnNumber").value.trim() : STATION_ELEMENTS[formElement]?.sections.length ? formSection : "")
             : formArea.startsWith("entrance") ? AREAS[formArea].entrance : "",
      subElement: formArea.startsWith("entrance") ? formElement : "",
      locationDetail: $("#locationDetail").value.trim(),
      category: formCategory,
      description, descriptionEn: await translateDescriptionHeToEn(description),
      sourceType: formSource, sourceDetail: $("#sourceDetail").value.trim(),
      opener: session.name, openerRole: session.role,
      openedAt: session.role==="main" ? $("#openedAt").value : todayISO(),
      photos: await Promise.all(files.map(photoToDataUrl)),
      status: "open", closure: null
    };
    await Store.upsert("qa", "defect", uid(), defect);
    ev.target.reset(); $("#photoPreview").innerHTML = "";
    view = "home"; await loadDefects(); window.scrollTo({top:0,behavior:"smooth"});
  }catch(e){ $("#formError").textContent = "הפתיחה נכשלה: " + e.message; }
}

async function closeDefect(ev, form){
  ev.preventDefault();
  if(!canAct()) return; // contractor can never close
  const d = defects.find(x=>x.id===form.dataset.id);
  if(d && !canClose(d)) return; // Elco closes only Elco-opened; QA cannot close Elco-opened
  const files = [...$(".closePhoto", form).files];
  const description = $(".closeDesc", form).value.trim();
  if(!d || !description || (d.status==="open" && !files.length)) return;
  const {id, ...payload} = d;
  payload.status = "closed";
  payload.closure = {
    description, descriptionEn: await translateDescriptionHeToEn(description),
    photos: files.length ? await Promise.all(files.map(photoToDataUrl)) : repairPhotosOf(d),
    closedBy: session.name, closedAt: todayISO()
  };
  await Store.upsert("qa", "defect", id, payload);
  await loadDefects();
}

async function submitRepair(ev, form){
  ev.preventDefault();
  const d = defects.find(x=>x.id===form.dataset.id);
  if(!d || !canSubmitRepair(d)) return; // contractor only, open, not Elco
  const files = [...$(".repairPhoto", form).files];
  const description = $(".repairDesc", form).value.trim();
  if(!files.length || !description){ $(".repairError", form).textContent = "Repair photo and note are required."; return; }
  try{
    const {id, ...payload} = d;
    payload.status = "awaiting"; // not closed — QA inspects
    payload.repair = {
      description, descriptionHe: await translateEnToHe(description),
      photos: await Promise.all(files.map(photoToDataUrl)),
      submittedBy: session.name, submittedAt: todayISO()
    };
    await Store.upsert("qa", "defect", id, payload);
    await loadDefects();
  }catch(e){ $(".repairError", form).textContent = "Submit failed: " + e.message; }
}

async function returnDefect(ev, form){
  ev.preventDefault();
  const d = defects.find(x=>x.id===form.dataset.id);
  if(!d || d.status!=="awaiting" || !canClose(d)) return;
  const note = $(".returnNote", form).value.trim();
  if(!note) return;
  const {id, ...payload} = d;
  payload.status = "open";
  payload.lastReturn = {note, noteEn: await translateDescriptionHeToEn(note), by: session.name, at: todayISO()};
  await Store.upsert("qa", "defect", id, payload);
  await loadDefects();
}

async function editDefect(ev, form){
  ev.preventDefault();
  if(!canAct()) return; // contractor / preview can never edit
  const d = defects.find(x=>x.id===form.dataset.id);
  if(!d || !canEdit(d)) return; // main all, QA non-Elco, Elco only own
  const description = $(".editDesc", form).value.trim();
  if(!description){ $(".editError", form).textContent = "חובה למלא תיאור."; return; }
  try{
    const {id, ...payload} = d; // same id -> updates same defect, no duplicate
    payload.description = description;
    const manualEn = $(".editDescEn", form)?.value.trim();
    payload.descriptionEn = manualEn ? polishEnglish(manualEn) : await translateDescriptionHeToEn(description);
    payload.category = isElco() ? "grounding" : $(".editCategory", form).value;
    payload.sourceType = $(".editSource", form).value;
    payload.sourceDetail = $(".editSourceDetail", form).value.trim();
    payload.editedBy = session.name;
    payload.editedAt = todayISO();
    await Store.upsert("qa", "defect", id, payload);
    editingId = null; editDraft = null;
    await loadDefects();
  }catch(e){ $(".editError", form).textContent = "העריכה נכשלה: " + e.message; }
}

// Export language: user picks Hebrew / English for PDF and Excel.
let pendingExportFormat = null;
function chooseExport(format){
  if(isPreview()) return;
  pendingExportFormat = format;
  $("#exportLangSub").textContent = en()
    ? `Export ${format==="pdf" ? "PDF" : "Excel"} in which language?`
    : `לייצא ל־${format==="pdf" ? "PDF" : "Excel"} באיזו שפה?`;
  $("#exportLangOverlay").hidden = false;
}
function closeExportChooser(){
  pendingExportFormat = null;
  $("#exportLangOverlay").hidden = true;
}
function runExport(lang){
  const format = pendingExportFormat;
  closeExportChooser();
  if(format === "pdf") exportPdf(lang);
  else if(format === "excel") exportCsv(lang);
}

async function exportCsv(lang){
  const isEn = lang === "en", i = isEn ? 1 : 0;
  if(!window.ExcelJS){
    await new Promise((res,rej)=>{ const sc=document.createElement("script"); sc.src="https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js"; sc.onload=res; sc.onerror=rej; document.head.appendChild(sc); });
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(isEn ? "Quality Control" : "בקרת איכות", {views:[{rightToLeft:!isEn}]});
  // All photos of every defect: one column per photo, sized to the
  // largest photo count among the exported defects (at least 1).
  const exportDefects = scopedDefects();
  const maxOpenPhotos = Math.max(1, ...exportDefects.map(d=>photosOf(d).length));
  const maxClosurePhotos = Math.max(1, ...exportDefects.map(d=>closurePhotosOf(d).length));
  const maxRepairPhotos = Math.max(1, ...exportDefects.map(d=>repairPhotosOf(d).length));
  const photoHeaders = (count, enLabel, heLabel) =>
    Array.from({length:count}, (_,idx)=> count===1 ? (isEn?enLabel:heLabel) : `${isEn?enLabel:heLabel} ${idx+1}`);
  const headers = isEn
    ? ["Defect No.","Area","Location / Element","Defect Type","Description",
       ...photoHeaders(maxOpenPhotos, "Defect Photo", "תמונת ליקוי"),
       "Source","Opened By","Opening Date","Status","Contractor Repair",
       ...photoHeaders(maxRepairPhotos, "Repair Photo", "תמונת תיקון"),
       "Repair By","Repair Date","Closure Description",
       ...photoHeaders(maxClosurePhotos, "Closure Photo", "תמונת סגירה"),
       "Closed By","Closure Date"]
    : ["ליקוי מספר","אזור","מיקום / אלמנט","סוג ליקוי","תיאור",
       ...photoHeaders(maxOpenPhotos, "Defect Photo", "תמונת ליקוי"),
       "מקור","פתח","תאריך פתיחה","סטטוס","תיקון קבלן",
       ...photoHeaders(maxRepairPhotos, "Repair Photo", "תמונת תיקון"),
       "דיווח תיקון","תאריך תיקון","תיאור סגירה",
       ...photoHeaders(maxClosurePhotos, "Closure Photo", "תמונת סגירה"),
       "סגר","תאריך סגירה"];
  const widths = [12,20,34,14,42,
    ...Array(maxOpenPhotos).fill(16),
    16,14,14,16,42,...Array(maxRepairPhotos).fill(16),14,14,42,
    ...Array(maxClosurePhotos).fill(16),
    14,14];
  const openPhotoCol = 5; // 0-based column of first defect photo
  const repairPhotoCol = openPhotoCol + maxOpenPhotos + 5; // source, opener, date, status, repair note
  const closurePhotoCol = repairPhotoCol + maxRepairPhotos + 3;
  ws.columns = headers.map((header,idx)=>({header, width:widths[idx]}));
  ws.getRow(1).font = {bold:true, color:{argb:"FFFFFFFF"}};
  ws.getRow(1).fill = {type:"pattern", pattern:"solid", fgColor:{argb:"FF0B2A4A"}};
  ws.getRow(1).alignment = {horizontal:isEn?"left":"right", vertical:"middle", wrapText:true};
  const addPhotos = (photos, col, rowIdx) => {
    (photos||[]).forEach((src,idx)=>{
      const m = String(src).match(/^data:image\/(\w+);base64,(.*)$/); if(!m) return;
      const imgId = wb.addImage({base64:m[2], extension:m[1]==="jpg"?"jpeg":m[1]});
      ws.addImage(imgId, {tl:{col:col+idx, row:rowIdx-1}, ext:{width:100, height:100}});
    });
  };
  exportDefects.forEach(d=>{
    const r = ws.addRow([d.number||"", [AREAS[locOf(d).area].he, AREAS[locOf(d).area].en][i], locationLabel(d, isEn?"en":"he"),
      (CATEGORIES[d.category]||CATEGORIES.other)[i],
      isEn ? translateSiteTerms(d.descriptionEn || d.description) : d.description,
      ...Array(maxOpenPhotos).fill(""),
      ((SOURCES[d.sourceType]||SOURCES.other)[i])+(d.sourceDetail?" — "+(isEn ? translateSiteTerms(d.sourceDetail) : d.sourceDetail):""),
      d.opener, d.openedAt, statusLabel(d, isEn),
      isEn ? (d.repair?.description||"") : (d.repair?.descriptionHe || d.repair?.description || ""),
      ...Array(maxRepairPhotos).fill(""),
      d.repair?.submittedBy||"", d.repair?.submittedAt||"",
      isEn ? translateSiteTerms(d.closure?.descriptionEn || d.closure?.description || "") : (d.closure?.description||""),
      ...Array(maxClosurePhotos).fill(""),
      d.closure?.closedBy||"", d.closure?.closedAt||""]);
    r.height = 108; r.alignment = {horizontal:isEn?"left":"right", vertical:"middle", wrapText:true};
    addPhotos(photosOf(d), openPhotoCol, r.number);
    addPhotos(repairPhotosOf(d), repairPhotoCol, r.number);
    addPhotos(closurePhotosOf(d), closurePhotoCol, r.number);
  });
  // Credit at the bottom only
  const creditRow = ws.addRow(["Developed by Oron Shlomo"]);
  ws.mergeCells(creditRow.number, 1, creditRow.number, headers.length);
  creditRow.getCell(1).alignment = {horizontal:"center"};
  creditRow.getCell(1).font = {color:{argb:"FF5B7183"}, size:10};
  ws.oddFooter = {center:{text:"Developed by Oron Shlomo"}};
  const buf = await wb.xlsx.writeBuffer();
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  a.download=isEn ? "quality-control.xlsx" : "bikoret-eichut.xlsx"; a.click(); URL.revokeObjectURL(a.href);
}


async function showApp(){
  $("#login").hidden = !!session;
  $("#app").hidden = !session;
  $("#headerApp").hidden = !session;
  document.body.classList.toggle("qa-logged-in", !!session);
  if(!session){
    document.documentElement.lang = "he"; document.documentElement.dir = "rtl";
    $("#title").textContent = "בקרת איכות";
    $("#subtitle").textContent = "כל הליקויים במקום אחד. פותחים עם תמונה, סוגרים עם תמונת הוכחה.";
    $("#bottomBar").hidden = true;
    return;
  }
  render();
  try{ await loadDefects(); }catch(e){ $("#listError").textContent = e.message; render(); }
}

$("#loginBtn").onclick = login;
$("#columnNumber").addEventListener("input", e=>{ formSection = e.target.value.trim(); });
$("#loginCode").addEventListener("keydown", e=>{ if(e.key==="Enter") login(); });
$("#switchBtn").onclick = ()=>{ session=null; preview=null; view="home"; setSession("qa",null); showApp(); };
$("#refreshBtn").onclick = ()=>loadDefects().catch(e=>$("#listError").textContent=e.message);
$("#newForm").addEventListener("submit", createDefect);
$("#photo").addEventListener("change", async e=>{
  const urls = await Promise.all([...e.target.files].map(photoToDataUrl));
  $("#photoPreview").innerHTML = urls.map(u=>`<img src="${u}" alt="">`).join("");
});
$$("#statusTabs button").forEach(b=> b.onclick=()=>{ statusFilter=b.dataset.status; expandedId=null; render(); });
$("#search").addEventListener("input", render);
$("#exportBtn").onclick = ()=>chooseExport("excel");
function exportPdf(lang){
  const isEn = lang === "en", i = isEn ? 1 : 0;
  const title = isEn ? "Quality Control" : "בקרת איכות";
  const heads = isEn
    ? ["Defect No.","Location","Type","Description","Photo","Source","Opened","Status","Contractor Repair","Repair Photo","Closure","Closure Photo"]
    : ["ליקוי מספר","מיקום","סוג","תיאור","תמונה","מקור","נפתח","סטטוס","תיקון קבלן","תמונת תיקון","סגירה","תמונת סגירה"];
  const rows = scopedDefects().map(d=>{
    const desc = isEn ? translateSiteTerms(d.descriptionEn || d.description) : d.description;
    const closeDesc = isEn ? translateSiteTerms(d.closure?.descriptionEn || d.closure?.description || "") : (d.closure?.description || "");
    const status = statusLabel(d, isEn);
    const repair = d.repair ? `${esc(isEn ? d.repair.description : (d.repair.descriptionHe || d.repair.description))}<br><small>${esc(d.repair.submittedBy||"")} · ${fmtDate(d.repair.submittedAt)}</small>` : "";
    const rPhotos = repairPhotosOf(d).map(src=>`<img src="${src}" style="width:90px">`).join(" ");
    const source = (SOURCES[d.sourceType]||SOURCES.other)[i] + (d.sourceDetail ? " — " + (isEn ? translateSiteTerms(d.sourceDetail) : d.sourceDetail) : "");
    const opened = `${esc(d.opener)}<br>${fmtDate(d.openedAt)}`;
    const closure = d.closure
      ? `${esc(closeDesc)}<br><small>${isEn?"Closed by":"סגר"}: ${esc(d.closure.closedBy)} · ${fmtDate(d.closure.closedAt)}</small>`
      : "";
    const photo = photosOf(d)[0], cPhoto = closurePhotosOf(d)[0];
    return `<tr><td>${d.number||""}</td><td>${esc(locationLabel(d, isEn?"en":"he"))}</td><td>${esc((CATEGORIES[d.category]||CATEGORIES.other)[i])}</td><td>${esc(desc)}</td><td>${photo?`<img src="${photo}" style="width:90px">`:""}</td><td>${esc(source)}</td><td>${opened}</td><td>${status}</td><td>${repair}</td><td>${rPhotos}</td><td>${closure}</td><td>${cPhoto?`<img src="${cPhoto}" style="width:90px">`:""}</td></tr>`;
  }).join("");
  const w=window.open("","_blank");
  if(!w) return;
  w.document.write(`<html lang="${isEn?"en":"he"}" dir="${isEn?"ltr":"rtl"}"><head><meta charset="utf-8"><title>${title}</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:Arial,sans-serif}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px;vertical-align:top;text-align:${isEn?"left":"right"}}th{background:#0b2a4a;color:#fff}footer{text-align:center;color:#5b7183;padding:12px;font-size:12px}</style></head><body><h1>${title}</h1><table><tr>${heads.map(h=>`<th>${h}</th>`).join("")}</tr>${rows}</table><footer>Developed by Oron Shlomo</footer><script>window.onload=()=>window.print()<\/script></body></html>`);
  w.document.close();
}
$("#exportPdfBtn").onclick = ()=>chooseExport("pdf");
$("#exportLangHe").onclick = ()=>runExport("he");
$("#exportLangEn").onclick = ()=>runExport("en");
$("#exportLangClose").onclick = closeExportChooser;
$("#exportLangOverlay").addEventListener("click", e=>{ if(e.target.id==="exportLangOverlay") closeExportChooser(); });
$$("#previewTabs button").forEach(b=> b.onclick=()=>{
  preview = b.dataset.view === "main" ? null : b.dataset.view;
  view = "home"; expandedId = null; render();
});
$("#exitPreviewBtn").onclick = ()=>{ preview=null; view="home"; render(); };
const openNew = ()=>{ if(!canAct()) return; view="new"; render(); window.scrollTo({top:0,behavior:"smooth"}); };
$("#openNewBtn").onclick = openNew;
$("#bottomNewBtn").onclick = openNew;
const goHome = ()=>{ view="home"; expandedId=null; render(); window.scrollTo({top:0,behavior:"smooth"}); };
$("#cancelNewBtn").onclick = goHome;
$("#cancelNewBtn2").onclick = goHome;
$("#homeBtn").onclick = goHome;
$("#showAllBtn").onclick = ()=>{ navTab="all"; navElement=null; navSection=null; statusFilter="all"; $("#search").value=""; expandedId=null; render(); };
attachAllSpellHelp();
syncBanner($("#sync"));
showApp();
setInterval(()=>{ const ae=document.activeElement;
  if(session && !editingId && !(ae && ae.closest && ae.closest(".repairForm,.returnForm,.closeForm"))) loadDefects().catch(()=>{}); }, 60000);
