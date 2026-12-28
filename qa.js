"use strict";
// Calmer motion (QA v235): native smooth scrolling jumped too fast on tap,
// so scroll over ~0.55-0.85s with an ease-in-out curve instead.
let qaScrollAnim = null;
function qaSlowScrollTo(targetY){
  // Swipe handoff: the underlay already shows the destination at its
  // final scroll position — land there instantly, no scroll jump.
  if(document.body && document.body.classList.contains("swipe-handoff")){
    if(qaScrollAnim) cancelAnimationFrame(qaScrollAnim);
    qaScrollAnim = null;
    window.scrollTo({top:targetY, behavior:"instant"});
    return;
  }
  const startY = window.scrollY;
  const distance = targetY - startY;
  if(!distance) return;
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){
    window.scrollTo(0, targetY); return;
  }
  if(qaScrollAnim) cancelAnimationFrame(qaScrollAnim);
  const duration = Math.min(850, Math.max(550, Math.abs(distance) * 0.55));
  let startTime = null;
  const step = now => {
    if(startTime === null) startTime = now;
    const t = Math.min(1, (now - startTime) / duration);
    const eased = t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
    window.scrollTo(0, startY + distance * eased);
    qaScrollAnim = t < 1 ? requestAnimationFrame(step) : null;
  };
  qaScrollAnim = requestAnimationFrame(step);
}
function qaSlowScrollToElement(el){
  if(!el) return;
  qaSlowScrollTo(Math.max(0, el.getBoundingClientRect().top + window.scrollY - 12));
}
// Separate entry code per role, stored only as SHA-256 hashes.
// Change them before publishing if needed (see README).
const QA_CODES = {
  main: "b2229d52a60393e204cb71c96bef0dbfb9a69f57f126175986b34a30de099834",
  qa: "7069629ab7f2f77eaaa2dd95d223ddb388a16ad69bea44d6a13ff778d6815a90",
  elco: "3c2094062112c1511df9afc3c6d530a266eacaadcc5762080a5944d24804118f", // Elco QA: grounding (הארקות) only
  contractor: "9a25e6b2ac29a5e96329d59f453d85ace350960b8680aba5364137fa716c9fb7"
};
// Location hierarchy, three screens that close on selection:
// 1) Area: station (Box) / entrance A Laskov / B Toscanini / C Kaplan / other
// 2) Element: concourse, Base Slab, Top of Box, walls, inner walls,
//    stair room, blast room (plus platform / columns / concrete elements / other)
// 3) Sections below the element: concourse 1-7; walls = wall 1-12 and
//    Headwall north / Headwall south; stair room = north / south.
const AREAS = {
  station:{he:"תחנה (Box)", en:"Station (Box)"},
  entranceA:{he:"כניסה A לסקוב", en:"Entrance A Laskov", entrance:"A"},
  entranceB:{he:"כניסה B טוסקניני", en:"Entrance B Toscanini", entrance:"B"},
  entranceC:{he:"כניסה C קפלן", en:"Entrance C Kaplan", entrance:"C"},
  other:{he:"אחר", en:"Other"}
};
const sec = (value, he, en, shortHe) => ({value:String(value), he, en, shortHe:shortHe||he});
const ELEMENT_DEFS = {
  concourse:{he:"קונקורס", en:"Concourse", sectionHe:"מקטעים", sectionEn:"Sections",
    sections:[1,2,3,4,5,6,7].map(n=>sec(n, `מקטע ${n}`, `Section ${n}`, String(n)))},
  base_slab:{he:"Base Slab", en:"Base Slab", sections:[]},
  top_of_box:{he:"Top of Box", en:"Top of Box", sections:[]},
  walls:{he:"קירות", en:"Walls", sectionHe:"מקטעים — קיר / Headwall", sectionEn:"Sections — Wall / Headwall",
    sections:[...Array.from({length:12},(_,i)=>sec(i+1, `קיר ${i+1}`, `Wall ${i+1}`, String(i+1))),
      sec("headwall_north", "הד וואל צפוני", "Headwall North"),
      sec("headwall_south", "הד וואל דרומי", "Headwall South")]},
  inner_walls:{he:"קירות פנימיים", en:"Inner Walls", sections:[]},
  stair_room:{he:"חדר מדרגות", en:"Stair Room", sectionHe:"צד", sectionEn:"Side",
    sections:[sec("north", "צפוני", "North"), sec("south", "דרומי", "South")]},
  blast_room:{he:"חדר פיצוץ", en:"Blast Room", sections:[]},
  platform:{he:"פלטפורם", en:"Platform", sections:[]},
  pits:{he:"שוחות", en:"Pits", sections:[]},
  columns:{he:"עמודים", en:"Columns", sections:[], manualSection:true, sectionHe:"מספר עמוד", sectionEn:"Column No."},
  concrete_elements:{he:"אלמנטי בטון", en:"Concrete Elements", sections:[]},
  other:{he:"אחר", en:"Other", sections:[]}
};
// Which elements each area offers on screen 2 (requested elements first).
const AREA_ELEMENTS = {
  station:["concourse","base_slab","top_of_box","walls","inner_walls","stair_room","blast_room","platform","columns","other"],
  entranceA:["base_slab","walls","inner_walls","stair_room","pits","concrete_elements","other"],
  entranceB:["base_slab","walls","inner_walls","stair_room","pits","concrete_elements","other"],
  entranceC:["base_slab","walls","inner_walls","stair_room","pits","concrete_elements","other"],
  other:["other"]
};
// Legacy names kept so old defects still label / filter correctly.
const STATION_ELEMENTS = ELEMENT_DEFS;
const ENTRANCE_ELEMENTS = ELEMENT_DEFS;
const ELEMENTS = {
  ...ELEMENT_DEFS,
  sidewall:{he:"קירות צד", en:"Side Walls", sections:ELEMENT_DEFS.walls.sections},
  headwall:{he:"הד וואל", en:"Headwall", sections:[]},
  north_stair:{he:"חדר מדרגות צפוני", en:"North Stair Room", sections:[]},
  south_stair:{he:"חדר מדרגות דרומי", en:"South Stair Room", sections:[]},
  entrance:{he:"כניסה", en:"Entrance", sections:[], sectionHe:"איזו כניסה?", sectionEn:"Entrance"},
  grounding:{he:"הארקות", en:"Grounding", sections:[]}
};
const ENTRANCES={A:["כניסה A לסקוב","Entrance A Laskov"],B:["כניסה B טוסקניני","Entrance B Toscanini"],C:["כניסה C קפלן","Entrance C Kaplan"]};
// Defect types (27/12/2026): exactly these seven, in this order.
// Keys rebar/waterproofing/grounding/formwork are kept from before, so old
// defects in those types now display under the new names (עבודות ברזל / טפסנות).
const CATEGORIES={rebar:["עבודות ברזל","Rebar Works"],rebarCleaning:["ניקיון ברזל","Rebar Cleaning"],cracks:["סדקים","Cracks"],waterproofing:["איטום","Waterproofing"],grounding:["הארקות","Grounding"],piping:["צנרת","Piping"],formwork:["טפסנות","Formwork"]};
// Removed types stay display-only for old defects (card + export), never selectable.
const LEGACY_CATEGORIES={concrete:["בטון","Concrete"],cover:["כיסוי","Cover"],other:["אחר","Other"],headwall:["הד וואל","Headwall"]};
const categoryLabel = cat => CATEGORIES[cat] || LEGACY_CATEGORIES[cat] || LEGACY_CATEGORIES.other;
const SOURCES = {plan:["תוכנית","Plan / Drawings"], ssr:["SSR פיקוח עליון","SSR (Supervision)"], other:["אחר","Other"], no_plan:["אחר","Other"], supervision:["SSR פיקוח עליון","SSR (Supervision)"]};
const SOURCE_OPTIONS=["plan","ssr","other"];
// Free-text location terms are typed in Hebrew (e.g. יריעות איטום), so the
// English contractor view / export translates known site terms in place.
// Longest phrases first, so יריעות איטום wins over יריעות and איטום.
const SITE_TERMS_EN = [
  ["יריעות איטום","Waterproofing membrane"],["יריעת איטום","Waterproofing membrane"],
  ["הד וואל","Headwall"],["הדוול","Headwall"],["הד-וול","Headwall"],["הד־וול","Headwall"],["הד וול","Headwall"],["headwall","Headwall"],["head wall","Headwall"],
  ["קירות תמך","Retaining walls"],["קיר תמך","Retaining wall"],
  ["קירות צד","Side walls"],["קיר צד","Side wall"],
  ["קירות פנים","Internal walls"],["קיר פנים","Internal wall"],
  ["קיר היקפי","Perimeter wall"],["קיר חיצוני","External wall"],["קיר פנימי","Internal wall"],
  ["חדר מדרגות","Stair room"],["מהלך מדרגות","Stair flight"],["חדר פיצוץ","Blast room"],
  ["חדר טכני","Technical room"],["אזור טכני","Technical area"],["אזור ציבורי","Public area"],
  ["רצפת בסיס","Base Slab"],["תקרה עליונה","Top slab"],["בטון רזה","Lean concrete"],
  ["עצר מים","Waterstop"],["sikaswell","SikaSwell waterstop profile"],["סיקה סוול","SikaSwell waterstop profile"],
  ["צינורות ניקוז","Drainage pipes"],["צינור ניקוז","Drainage pipe"],["שוחות","Pits"],["שוחה","Pit"],["שן גזירה","Shear key"],["תעלות ניקוז","Drainage channels"],
  ["תעלת ניקוז","Drainage channel"],["מעלית משא","Freight elevator"],
  ["טראק פלור","Track floor"],["טראקבד","Trackbed"],
  ["יריעות","Membrane"],["יריעה","Membrane"],["איטום","Waterproofing"],
  ["חדרי מדרגות","Stair rooms"],["מדרגות","Stairs"],["כניסת","Entrance"],["תחנת","Station"],["רצפת","Floor"],["תקרת","Ceiling"],["קונקורס","Concourse"],["פלטפורמה","Platform"],["פלטפורם","Platform"],
  ["מקטעים","Sections"],["מקטע","Section"],["תחנה","Station"],["כניסות","Entrances"],["כניסה","Entrance"],
  ["לסקוב","Laskov"],["טוסקניני","Toscanini"],["קפלן","Kaplan"],
  ["עמודים","Columns"],["עמוד","Column"],["קירות","Walls"],["קיר","Wall"],
  ["תקרה","Ceiling"],["רצפה","Floor slab"],["אצפה","Floor slab"],["סלאב","Slab"],["ברזל","Rebar"],["זיון","Reinforcement"],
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
  ["ניקיון ברזל","Rebar Cleaning"],["עבודות ברזל","Rebar Works"],["טפסנות","Formwork"],["ניקיון","Cleaning"],
  ["תוספת ברזל","Additional reinforcement"],["ברזל חיזוק","Additional reinforcement"],["מוטות L","L-shaped rebar"],["ברזלים L","L-shaped rebar"],["מוטות ברזל","Rebar bars"],["מוט ברזל","Rebar bar"],["מוטות","Rebar bars"],["רשת ברזל","Reinforcement mesh"],
  ["אורך חפיפה","Lap length"],["חפיפת ברזל","Rebar lap"],["חפיפה","Lap"],["הפחייה","Lap"],["עיגון","Anchorage"],["ווים","Hooks"],["קרסים","Hooks"],
  ["קלמרות","Shear links"],["חישוקים","Stirrups"],["ספייסרים","Spacers"],["מרווחים","Spacers"],["כיסוי בטון","Concrete cover"],
  ["עובי כיסוי","Cover thickness"],["עובי","Thickness"],["גדול מ","greater than"],["קטן מ","less than"],
  ["סנטימטרים","cm"],["סנטימטר","cm"],["ס״מ","cm"],['ס"מ',"cm"],
  ["גובה סטטי","Effective depth"],["מפלס יציקה","Casting level"],["סדקים","Cracks"],["סדק","Crack"],
  ["חלות","Honeycombing"],["קיני חצץ","Honeycombing"],["גמר בטון","Concrete finish"],["משטח חלק","Smooth surface"],
  ["יריעת ניקוז","Drainage membrane"],["חיבור הארקה","Grounding connection"],["כבל הארקה","Grounding cable"],
  ["מוט הארקה","Grounding rod"],["ריתוך הארקה","Grounding weld"],["הארקת יסוד","Foundation grounding"],
  ["צינורות","Pipes"],["צנרת חשמל","Electrical conduits"],["תעלת כבלים","Cable tray"],["קופסת חיבורים","Junction box"],
  ["פתח זמני","Temporary opening"],["חיזוק פתחים","Opening reinforcement"],["שופ דרוינג","Shop drawing"],
  ["תוכנית יציקה","Casting Plan"],["פיקוח עליון","Supervision inspection"],["בקרת איכות","Quality Control"],
  ["אשפרת בטון","Concrete curing"],["בד אשפרה","Curing blanket"],["פירוק תבניות","Formwork dismantling / striking"],
  ["תבנית קיר","Wall formwork"],["ספסל ברזל","Rebar bench"],["שכבה העליונה","Top layer"],["שכבה התחתונה","Bottom layer"],["שכבה עליונה","Top layer"],["שכבה תחתונה","Bottom layer"],
  ["ברזל עליון","Top rebar"],["ברזל תחתון","Bottom rebar"],["קיר מדרגות","Stair wall"],["מהלכי מדרגות","Stair flights"],
  ["פודסט","Landing"],["מעקה","Handrail"],["בלוקים","Blocks"],["טיח","Plaster"],["ריצוף","Tiling"],
  ["איטום קירות","Wall waterproofing"],["איטום רצפה","Floor waterproofing"],["חומר איטום","Waterproofing material"],
  ["הד-וול צפוני","North headwall"],["הד וואל צפוני","North headwall"],["הד-וול דרומי","South headwall"],["הד וואל דרומי","South headwall"],
  ["חסרים","Missing"],["חסרות","Missing"],["חסרה","Missing"],["חסר","Missing"],["עליון","Top"],["תחתון","Bottom"],["פנימי","Internal"],["חיצוני","External"],["לא מעוגן","not anchored"],["מעוגן","anchored"],["לא מחובר","not connected"],["מחובר","connected"],["של","of"],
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
  // Measurement comparisons first: "גדול מ־5" is greater than 5, never big/great.
  [/עובי\s+כיסוי\s*(?:גדול\s+מ|>|＞)\s*[־-]?\s*(\d+(?:\.\d+)?)\s*(?:סנטימטרים|סנטימטר|ס״מ|ס"מ|cm)?/g,"Cover thickness greater than $1 cm"],
  [/עובי\s+כיסוי\s*(?:קטן\s+מ|<|＜)\s*[־-]?\s*(\d+(?:\.\d+)?)\s*(?:סנטימטרים|סנטימטר|ס״מ|ס"מ|cm)?/g,"Cover thickness less than $1 cm"],
  [/גדול\s+מ\s*[־-]?\s*(\d+(?:\.\d+)?)/g,"greater than $1"],
  [/קטן\s+מ\s*[־-]?\s*(\d+(?:\.\d+)?)/g,"less than $1"],
  [/(\d+(?:\.\d+)?)\s*(?:סנטימטרים|סנטימטר|ס״מ|ס"מ)/g,"$1 cm"],
  [/חסרים\s+/g,"Missing "],[/חסרות\s+/g,"Missing "],[/חסרה\s+/g,"Missing "],[/חסר\s+/g,"Missing "],[/לא בוצע/g,"was not executed"],[/לא בוצעה/g,"was not executed"],
  [/לא תקין/g,"is not installed correctly"],[/לא תקינה/g,"is not installed correctly"],[/ממתין לבדיקה/g,"Awaiting inspection"],[/ממתינה לבדיקה/g,"Awaiting inspection"],[/נדרש לתקן/g,"must be repaired"],
  [/יש לתקן/g,"must be repaired"],[/נדרש/g,"is required"],[/לפי התוכנית/g,"as per the drawings"],
  [/לפי תוכנית/g,"as per the drawings"],[/לפי הנחיות המתכנן/g,"per the designer's instructions"],
  [/לפחות/g,"at least"],[/במקום/g,"instead of"],[/סביב/g,"around"],[/מתחת ל/g,"below "],[/מעל/g,"above"],
  [/בצד הצפוני/g,"on the north side"],[/בצד הדרומי/g,"on the south side"],[/בצד המערבי/g,"on the west side"],[/בצד המזרחי/g,"on the east side"],
  [/נבדק באתר/g,"checked on site"],[/התיקון תקין/g,"the repair is in good condition"],[/עדיין חסר/g,"still missing"],
  [/לא מחובר/g,"is not connected"],[/לא מחוברת/g,"is not connected"],[/אין חיבור/g,"No connection"],
  [/לא הותקן/g,"was not installed"],[/לא הותקנה/g,"was not installed"],[/יש להוסיף/g,"must be added"],
  [/סנטימטרים/g,"cm"],[/סנטימטר/g,"cm"],[/ס״מ/g,"cm"],[/ס"מ/g,"cm"],[/מ״מ/g,"mm"],[/מ"מ/g,"mm"],[/מ״ר/g,"m²"],[/קוב/g,"m³"]
];
function polishEnglish(text, heSource){
  let out = translateSiteTerms(String(text||""));
  const he = String(heSource||"");
  // ברזל in a defect is rebar, never iron (Oron 28/12/2026): an external
  // translation may return "The iron and the concrete…" — fix display/export.
  out = out.replace(/\biron bars?\b/gi,"rebar").replace(/\bsteel bars?\b/gi,"rebar")
    .replace(/\biron and the concrete\b/gi,"rebar and concrete")
    .replace(/\biron\b/gi,m=>m[0]==="I"?"Rebar":"rebar")
    .replace(/\bwaterproofing sheets?\b/gi,"waterproofing membrane")
    .replace(/\bsheeting\b/gi,"waterproofing membrane")
    .replace(/\bwater barrier\b/gi,"waterstop").replace(/\bwater stop\b/gi,"waterstop")
    .replace(/\btrenches\b/gi,"pits").replace(/\btrench\b/gi,"pit")
    .replace(/\bmanholes\b/gi,"pits").replace(/\bmanhole\b/gi,"pit")
    .replace(/\breinforcing steel\b/gi,"additional reinforcement")
    .replace(/\bL-shaped rebars\b/gi,"L-shaped rebar")
    .replace(/\bnot in good condition\b/gi,"not installed correctly")
    .replace(/\balso needs to be added\b/gi,"is also required")
    .replace(/\baccording to the designer'?s instructions\b/gi,"per the designer's instructions")
    .replace(/\baccording to the drawings\b/gi,"as per the drawings")
    .replace(/(\d+)\s*cm are required\b/gi,"$1 cm is required")
    .replace(/\bSikaSwell\b(?!\s+waterstop)/g,"SikaSwell waterstop profile")
    .replace(/\bheadwall\b/gi,"Headwall").replace(/\bformworks\b/gi,"formwork")
    .replace(/\bgroundings\b/gi,"grounding");
  // Context fixes: only when the Hebrew source proves the term, so a real
  // retaining wall / roof / stairs elsewhere is never rewritten.
  if(/הד[-־ ]?וול|הד וואל|הדוול/.test(he))
    out = out.replace(/\bretaining wall\b/gi,"headwall");
  if(/שוח/.test(he))
    out = out.replace(/\bshafts\b/gi,"pits").replace(/\bshaft\b/gi,"pit");
  if(/רצפה|אצפה/.test(he))
    out = out.replace(/\broof\b/gi,"floor slab")
             .replace(/\bwaterproofing membranes of the\b/gi,"waterproofing membrane of the");
  if(/חפיפה|הפחייה/.test(he))
    out = out.replace(/\bA\s+(\d+)-cm overlap was performed\b/gi,"lap length is $1 cm")
             .replace(/\boverlap\b/gi,"lap");
  if(/מהלך מדרגות|מהלכי מדרגות/.test(he))
    out = out.replace(/\bin the stairs\b/gi,"in the stair flight")
             .replace(/\bstairs\b/gi,"stair flight");
  if(/ברזל חיזוק|תוספת ברזל/.test(he) && !/additional reinforcement/i.test(out))
    out = out.replace(/\breinforcement\b/i,"additional reinforcement");
  // Measurement comparison: an API may render "גדול מ־5" as big/great from 5.
  if(/עובי\s+כיסוי/.test(he) && /(?:גדול\s+מ|>|＞)/.test(he))
    out = out.replace(/\b(?:cover\s+thickness|thickness\s+of\s+(?:the\s+)?cover|cover)\s*(?:is\s+)?(?:big|great|large|larger|more|greater)\s*(?:than|from|of)?\s*[־-]?\s*(\d+(?:\.\d+)?)\s*(?:cm|centimeters?|centimetres?)?/gi,
      "Cover thickness greater than $1 cm");
  if(/עובי\s+כיסוי/.test(he) && /(?:קטן\s+מ|<|＜)/.test(he))
    out = out.replace(/\b(?:cover\s+thickness|thickness\s+of\s+(?:the\s+)?cover|cover)\s*(?:is\s+)?(?:small|smaller|less)\s*(?:than|from|of)?\s*[־-]?\s*(\d+(?:\.\d+)?)\s*(?:cm|centimeters?|centimetres?)?/gi,
      "Cover thickness less than $1 cm");
  out = out.replace(/\b(greater|less)\s+than\s*[־-]\s*(\d)/gi,"$1 than $2")
           .replace(/(\d+(?:\.\d+)?)\s*(?:centimeters?|centimetres?)\b/gi,"$1 cm")
           .replace(/(\d+(?:\.\d+)?)cm\b/gi,"$1 cm");
  out = out.replace(/\s+([.,;:])/g,"$1").replace(/\s{2,}/g," ").trim();
  out = out.replace(/(^|[.!?]\s+|\n\s*)([a-z])/g,(m,pre,c)=>pre+c.toUpperCase());
  return out;
}
async function translateDescriptionHeToEn(text){
  const src = String(text||"").trim();
  if(!src || !/[\u0590-\u05FF]/.test(src)) return polishEnglish(src, src);
  // Try phrase templates + glossary; if fully English, no API needed.
  let local = src;
  for(const [re,enPhrase] of PHRASE_EN) local = local.replace(re,enPhrase);
  local = polishEnglish(local, src);
  if(!/[\u0590-\u05FF]/.test(local)) return local;
  const api = await translateHeToEn(src); // existing service in common.js
  return polishEnglish(api && api!==src ? api : local, src);
}

// --- Autocorrect suggestions: never change text silently, user taps a suggestion ---
const SPELL_FIXES = {
  "ברזלל":"ברזל","ברזלם":"ברזל","איטומ":"איטום","איתום":"איטום","הארקוט":"הארקות","הרקות":"הארקות",
  "הארקהה":"הארקה","בטונ":"בטון","תבנייות":"תבניות","תבניותת":"תבניות","תפסנות":"טפסנות","טפסנוט":"טפסנות","קונקורסס":"קונקורס","מקטא":"מקטע",
  "מקטעיםם":"מקטעים","כניסא":"כניסה","לסקופ":"לסקוב","קפלנ":"קפלן","טוסקניני":"טוסקניני","עמודימ":"עמודים",
  "חפיפא":"חפיפה","כיסויי":"כיסוי","סדקימ":"סדקים","יציקא":"יציקה","אשפרהה":"אשפרה","צנרט":"צנרת",
  "צינורות":"צינורות","פתחימ":"פתחים","מדרגוט":"מדרגות","חדרר":"חדר","קירר":"קיר","רצפא":"רצפה","תקרא":"תקרה",
  "חסרימ":"חסרים","חסרא":"חסרה","תקינ":"תקין","לאטקין":"לא תקין","בוצא":"בוצע","נדרשש":"נדרש",
  "תוכניט":"תוכנית","תכניט":"תוכנית","פיקוחח":"פיקוח","ליקויי":"ליקוי","ליקוים":"ליקויים","תיאורר":"תיאור",
  "הדוול":"הד וואל","הד-וואל":"הד וואל","הד-וול":"הד וואל","יריעוט":"יריעות","יריעותת":"יריעות","סטרטימ":"סטרטים","פיגומימ":"פיגומים",
  "בותע":"בוצע","אצפה":"רצפה","הפחייה":"חפיפה","ברזלים":"מוטות ברזל","שוחותת":"שוחות"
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
      `<button type="button" class="secondary" data-from="${esc(x.from)}" data-to="${esc(x.to)}" style="min-height:36px;padding:5px 12px;border-radius:999px;font-size:14px">${esc(x.from)} ← ${esc(x.to)}</button>`).join("") : "";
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
let editingId = null, editDraft = null, editPhotoPairs = []; // עריכת ליקוי קיים + תמונות חדשות שטרם נשמרו
let formArea = "", formElement = "", formSection = "", formCategory = "rebar", formSource = "plan"; // no silent location default (Oron 27/12/2026)
let qaRangeDays = 7; // default load = last week + every non-closed defect
let formStep = "area"; // area | element | section | null — each screen closes on selection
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
const thumbsOf = d => d.photosThumb?.length ? d.photosThumb : [];
const closureThumbsOf = d => d.closure?.photosThumb?.length ? d.closure.photosThumb : [];
const repairThumbsOf = d => d.repair?.photosThumb?.length ? d.repair.photosThumb : [];
// Full photos render only on click (Oron 27/12/2026), open and closed alike.
const qaPhotoFull = new Map();
function photoGridHtml(photos, thumbs, keyPrefix){
  return `<div class="qa-photo-grid">${photos.map((src,i)=>{
    const key=keyPrefix+"-"+i; qaPhotoFull.set(key,src);
    return `<button type="button" class="qa-photo-btn" data-photo-full="${esc(key)}" aria-label="הצג תמונה">${thumbs[i]?`<img src="${thumbs[i]}" alt="">`:`<span class="qa-photo-icon">📷</span>`}</button>`;
  }).join("")}</div>`;
}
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

// Normalize new + legacy defects to {area, element, section, subElement, detail}.
// Legacy: sidewall -> walls 1-12, headwall -> walls/Headwall,
// north/south stair room -> stair_room + north/south section,
// entrance element was stored in subElement with the entrance letter as section.
function normalizeLocation(element, subElement, section){
  let el = element === "entrance" ? (subElement || "") : (element || "");
  let secValue = section ? String(section) : "";
  if(element === "entrance" && ["A","B","C"].includes(secValue)) secValue = "";
  if(el === "sidewall") el = "walls";
  if(el === "north_stair"){ el = "stair_room"; secValue = secValue || "north"; }
  if(el === "south_stair"){ el = "stair_room"; secValue = secValue || "south"; }
  if(el === "headwall"){ el = "walls"; secValue = secValue || "headwall"; }
  return {element:el, section:secValue};
}
function locOf(d){
  const detail = d.locationDetail || "";
  if(d.area && AREAS[d.area]){
    const n = normalizeLocation(d.element, d.subElement, d.section);
    return {area:d.area, element:n.element, section:n.section, subElement:n.element, detail};
  }
  if(d.element === "entrance" && ENTRANCES[d.section]){
    const n = normalizeLocation(d.element, d.subElement, d.section);
    return {area:"entrance"+d.section, element:n.element, section:n.section, subElement:n.element, detail};
  }
  if(ELEMENTS[d.element] && d.element !== "grounding"){
    const n = normalizeLocation(d.element, d.subElement, d.section);
    return {area:"station", element:n.element, section:n.section, subElement:n.element, detail};
  }
  if(d.element === "grounding") // very old: grounding was an element, now a category
    return {area:"other", element:"other", section:"", subElement:"other", detail:detail||"הארקות"};
  return {area:"other", element:"other", section:"", subElement:"other", detail};
}
function sectionLabel(element, section, lang){
  if(!section) return "";
  const i = lang === "en" ? 1 : 0;
  const opt = (ELEMENT_DEFS[element]?.sections || []).find(s=>s.value === String(section));
  if(opt) return [opt.he, opt.en][i];
  if(element === "columns") return i ? `Column No. ${section}` : `מספר עמוד ${section}`;
  if(section === "headwall") return i ? "Headwall" : "הד וואל";
  return String(section);
}
function locationLabel(d, lang){
  const L = locOf(d), i = (lang || (en()?"en":"he")) === "en" ? 1 : 0;
  const area = [AREAS[L.area].he, AREAS[L.area].en][i];
  const detail = i ? polishEnglish(L.detail, L.detail) : L.detail;
  const el = ELEMENT_DEFS[L.element];
  if(!el || L.element === "other") return detail ? `${area} · ${detail}` : area;
  const parts = [area, [el.he, el.en][i]];
  const secText = sectionLabel(L.element, L.section, i ? "en" : "he");
  if(secText) parts.push(secText);
  if(detail) parts.push(detail);
  return parts.join(" · ");
}
function elementLabel(d){ return locationLabel(d); }
async function loadDefects(){
  const rows = await Store.list("qa", {since: rangeSince(qaRangeDays)});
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
  if(navElement && L.element !== navElement) return false;
  if(navSection && L.section !== navSection) return false;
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
  const elements = AREA_ELEMENTS[navTab] || [];
  if(!elements.length) return;
  const chip = (val,label,fn,active)=>{ const m=markFor(fn);
    return `<button type="button" data-el="${val}" class="${active?"active":""}">${esc(label)} ${m.text}</button>`; };
  more.innerHTML = elements.map(v=>{ const el = ELEMENT_DEFS[v];
    return chip(v, en()?el.en:el.he, d=>{const L=locOf(d); return L.area===navTab&&L.element===v;}, navElement===v); }).join("");
  $$("#navMore [data-el]").forEach(b=> b.onclick = ()=>{
    navElement = navElement===b.dataset.el ? null : b.dataset.el; navSection=null; render(); });
  const el = ELEMENT_DEFS[navElement];
  if(!el) return;
  if(el.manualSection){
    const cols = [...new Set(scopedDefects().map(d=>locOf(d)).filter(L=>L.area===navTab&&L.element===navElement&&L.section).map(L=>L.section))]
      .sort((a,b)=>String(a).localeCompare(String(b), undefined, {numeric:true}));
    grid.className = "qa-number-grid cols-6";
    grid.innerHTML = cols.map(secValue=>{
      const m = markFor(d=>{const L=locOf(d); return L.area===navTab&&L.element===navElement&&L.section===secValue;});
      return `<button type="button" data-sec="${esc(secValue)}" class="${navSection===secValue?"active":""}">
        <span class="qa-num-big">${esc(secValue)}</span><span class="qa-num-mark ${m.cls}">${m.text}</span></button>`;
    }).join("");
  } else if(el.sections.length){
    grid.className = "qa-number-grid " + (navElement==="concourse" ? "cols-7" : "cols-3");
    grid.innerHTML = el.sections.map(opt=>{
      const m = markFor(d=>{const L=locOf(d); return L.area===navTab&&L.element===navElement&&L.section===opt.value;});
      return `<button type="button" data-sec="${esc(opt.value)}" class="${navSection===opt.value?"active":""}">
        <span class="qa-num-big">${esc(en()?opt.en:opt.shortHe)}</span><span class="qa-num-mark ${m.cls}">${m.text}</span></button>`;
    }).join("");
  }
  $$("#navGrid [data-sec]").forEach(b=> b.onclick = ()=>{
    navSection = navSection===b.dataset.sec ? null : b.dataset.sec; render(); });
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
  $("#qaBackLabel").textContent = en() ? "Back" : "חזרה";
  $("#qaBackBtn").setAttribute("aria-label", en() ? "Back to previous screen" : "חזרה למסך הקודם");
  $("#showAllBtn").textContent = en() ? "Show all" : "הצג הכל";
  if(!$("#qaRange")){
    const sel=document.createElement("select"); sel.id="qaRange"; sel.setAttribute("aria-label", en()?"Defect range":"טווח ליקויים");
    sel.innerHTML=`<option value="7">${en()?"Last week + open":"שבוע אחרון + פתוחים"}</option><option value="30">${en()?"Last month + open":"חודש אחרון + פתוחים"}</option><option value="0">${en()?"All defects":"כל הליקויים"}</option>`;
    sel.value=String(qaRangeDays);
    sel.onchange=async()=>{ qaRangeDays=Number(sel.value); try{await loadDefects();}catch(e){$("#listError").textContent=e.message;} };
    $("#search")?.before(sel);
  }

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
    const desc = en() ? polishEnglish(d.descriptionEn || d.description, d.description) : d.description;
    const closeDesc = en() ? polishEnglish(d.closure?.descriptionEn || d.closure?.description, d.closure?.description) : d.closure?.description;
    const photos = photosOf(d), cPhotos = closurePhotosOf(d), rPhotos = repairPhotosOf(d);
    const repairDesc = en() ? polishEnglish(d.repair?.description || "") : (d.repair?.descriptionHe || d.repair?.description || "");
    const returnNote = en() ? polishEnglish(d.lastReturn?.noteEn || d.lastReturn?.note || "", d.lastReturn?.note) : (d.lastReturn?.note || "");
    const expanded = expandedId === d.id;
    // Edit select: the six current types; an old defect in a removed type keeps
    // its own type as an extra option, so saving an edit never retypes it silently.
    const editCategory = editDraft?.category ?? d.category;
    const editCategories = Object.entries(CATEGORIES).filter(([v])=>!isElco() || v==="grounding");
    if(!isElco() && editCategory && !CATEGORIES[editCategory]) editCategories.unshift([editCategory, categoryLabel(editCategory)]);
    return `<article class="qa-defect${expanded?" qa-defect-expanded":""}" data-defect-id="${d.id}">
      <div class="qa-defect-main" data-toggle="${d.id}" role="button" tabindex="0">
        ${thumbsOf(d)[0] ? `<img class="qa-thumb" src="${thumbsOf(d)[0]}" alt="">` : `<div class="qa-thumb qa-thumb-empty">📷</div>`}
        <div class="qa-defect-body">
          <div class="qa-defect-title-row">
            <span class="qa-defect-title">${esc(elementLabel(d))}</span>
            <span class="qa-badge ${d.status}">${d.status==="awaiting" ? (en()?"Awaiting inspection":"ממתין לבדיקה") : d.status==="open" ? (en()?"Open":"פתוח") : (en()?"Closed ✓":"סגור ✓")}</span>
          </div>
          <p class="qa-defect-desc">${esc(desc)}</p>
          <p class="qa-defect-meta">#${d.number||""} · ${en()?"Defect No.":"ליקוי מספר"} ${d.number||""} · ${en()?"Opened by":"נפתח על ידי"}: ${esc(d.opener)} · ${fmtDate(d.openedAt)} · ${esc(categoryLabel(d.category)[en()?1:0])} · ${en()?"Source":"מקור"}: ${esc((SOURCES[d.sourceType]||SOURCES.other)[en()?1:0])}${d.sourceDetail?` — ${esc(en() ? polishEnglish(d.sourceDetail, d.sourceDetail) : d.sourceDetail)}`:""}</p>
          ${ageChip(d)}
        </div>
      </div>
      ${expanded ? `<div class="qa-defect-detail">
        <h3 class="qa-detail-head">${en()?"Description":"הערה / תיאור מלא"}</h3>
        <p class="qa-full-desc">${esc(desc||"")}</p>
        ${photos.length ? `<h3 class="qa-detail-head">${en()?"Opening photos":"תמונות פתיחה"}</h3>${photoGridHtml(photos, thumbsOf(d), d.id+"-open")}` : ""}
        ${d.repair ? `
          <div class="qa-repair-box"><h3>${en()?"Contractor repair":"תיקון הקבלן"}${d.status==="awaiting" ? (en()?" — awaiting inspection":" — ממתין לבדיקה") : ""}</h3>
          ${rPhotos.length ? photoGridHtml(rPhotos, repairThumbsOf(d), d.id+"-repair") : ""}
          <p class="qa-full-desc">${esc(repairDesc)}</p>
          <p class="muted small">${en()?"Submitted by":"דווח על ידי"}: ${esc(d.repair.submittedBy||"")} · ${fmtDate(d.repair.submittedAt)}</p></div>` : ""}
        ${d.status==="open" && d.lastReturn ? `<div class="qa-return-box"><h3>${en()?"Returned for further repair":"הוחזר לתיקון"}</h3>
          <p class="qa-full-desc">${esc(returnNote)}</p>
          <p class="muted small">${esc(d.lastReturn.by||"")} · ${fmtDate(d.lastReturn.at)}</p></div>` : ""}
        ${d.status==="closed" && d.closure ? `
          <div class="qa-closure-box"><h3>${en()?"Closure reply":"תגובת סגירה"}</h3>
          ${cPhotos.length ? `<h3 class="qa-detail-head">${en()?"Closure photos":"תמונות סגירה"}</h3>${photoGridHtml(cPhotos, closureThumbsOf(d), d.id+"-close")}` : ""}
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
              ${editCategories.map(([v,l])=>`<option value="${v}" ${editCategory===v?"selected":""}>${l[0]}</option>`).join("")}
            </select>
            <label>מקור</label>
            <select class="editSource">
              ${SOURCE_OPTIONS.map(v=>`<option value="${v}" ${(editDraft?.sourceType ?? d.sourceType)===v?"selected":""}>${SOURCES[v][0]}</option>`).join("")}
            </select>
            <label>פירוט מקור / מספר תוכנית</label>
            <input class="editSourceDetail" value="${esc(editDraft?.sourceDetail ?? d.sourceDetail ?? "")}">
            <label>הוסף תמונות לליקוי (לא חובה)</label>
            <label class="photoPick">צלם או בחר תמונות נוספות — אפשר כמה בבת אחת<input class="editPhoto" type="file" accept="image/*" multiple></label>
            <div class="qa-photo-grid editPhotoPreview"></div>
            <p class="muted small">התמונות הקיימות (${photos.length}) יישמרו, והחדשות יתווספו אליהן בשמירה.</p>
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
      const id = el.dataset.toggle;
      // Keep the reader where they are: rebuilding the list can reset the
      // scroll position in Safari, and forcing the card top to the viewport
      // top threw the page upward on every open (reported 27/12/2026).
      const keepY = window.scrollY;
      if(qaScrollAnim){ cancelAnimationFrame(qaScrollAnim); qaScrollAnim = null; }
      expandedId = opening ? id : null;
      render();
      if(Math.abs(window.scrollY - keepY) > 1) window.scrollTo(0, keepY);
      if(opening) requestAnimationFrame(()=>{
        const card = document.querySelector(`[data-defect-id="${CSS.escape(id)}"]`);
        if(!card) return;
        const top = card.getBoundingClientRect().top;
        // Minimal scroll only: card already on screen -> stay put and let
        // the detail unfold below it. Card above the viewport -> bring its
        // top back into view. Card near/below the fold -> lift it gently
        // to the upper part of the screen, not all the way to the top.
        if(top < 8) qaSlowScrollTo(Math.max(0, top + window.scrollY - 12));
        else if(top > window.innerHeight * 0.6)
          qaSlowScrollTo(Math.max(0, top + window.scrollY - window.innerHeight * 0.15));
      });
    };
    el.onclick = toggle;
    el.onkeydown = e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); toggle(); } };
  });
  $$("#list [data-photo-full]").forEach(b=> b.onclick = ev=>{
    ev.stopPropagation();
    const full=qaPhotoFull.get(b.dataset.photoFull); if(!full) return;
    b.innerHTML=`<img src="${full}" alt="">`; b.disabled=true;
  });
  $$("#list .closeForm").forEach(f=> f.addEventListener("submit", ev=>closeDefect(ev, f)));
  $$("#list .repairForm").forEach(f=> f.addEventListener("submit", ev=>submitRepair(ev, f)));
  $$("#list .returnForm").forEach(f=> f.addEventListener("submit", ev=>returnDefect(ev, f)));
  $$("#list [data-edit]").forEach(b=> b.onclick = ()=>{ editingId=b.dataset.edit; editDraft=null; editPhotoPairs=[]; render(); });
  $$("#list .editForm").forEach(f=>{
    const saveDraft = ()=>{ editDraft = {description:$(".editDesc",f).value, descriptionEn:$(".editDescEn",f)?.value||"", category:$(".editCategory",f).value, sourceType:$(".editSource",f).value, sourceDetail:$(".editSourceDetail",f).value}; };
    const reBtn = $(".editRetranslate",f);
    if(reBtn) reBtn.onclick = async ()=>{ reBtn.disabled=true; reBtn.textContent="מתרגם…";
      $(".editDescEn",f).value = await translateDescriptionHeToEn($(".editDesc",f).value.trim());
      saveDraft(); reBtn.disabled=false; reBtn.textContent="תרגם מחדש לאנגלית"; };
    f.addEventListener("input", saveDraft); f.addEventListener("change", saveDraft);
    const renderEditPhotoPreview = ()=>{
      const box = $(".editPhotoPreview",f); if(!box) return;
      box.innerHTML = editPhotoPairs.map((x,i)=>`<div style="position:relative"><img src="${x.thumb}" alt=""><button type="button" class="secondary" data-remove-edit-photo="${i}" aria-label="הסר תמונה" style="position:absolute;top:6px;inset-inline-end:6px;width:36px;height:36px;min-height:36px;padding:0;border-radius:50%">✕</button></div>`).join("");
      $$("[data-remove-edit-photo]",box).forEach(btn=> btn.onclick = ()=>{ editPhotoPairs.splice(Number(btn.dataset.removeEditPhoto),1); renderEditPhotoPreview(); });
    };
    renderEditPhotoPreview();
    const editPhotoInput = $(".editPhoto",f);
    if(editPhotoInput) editPhotoInput.addEventListener("change", async e=>{
      const files=[...e.target.files]; if(!files.length) return;
      editPhotoInput.disabled=true;
      try{
        editPhotoPairs.push(...await Promise.all(files.map(photoPairToDataUrls)));
        $(".editError",f).textContent="";
      }catch(err){ $(".editError",f).textContent=err.message; }
      e.target.value=""; editPhotoInput.disabled=false; renderEditPhotoPreview();
    });
    $(".editCancel",f).onclick = ()=>{ editingId=null; editDraft=null; editPhotoPairs=[]; render(); };
    f.addEventListener("submit", ev=>editDefect(ev, f));
  });
  attachAllSpellHelp($("#list"));
  $$("#list [data-del]").forEach(b=> b.onclick = async ()=>{
    if(!confirm("למחוק את הליקוי לצמיתות?")) return;
    await Store.remove("qa", b.dataset.del); expandedId = null; await loadDefects();
  });
}

function formSectionSummary(){
  const el = ELEMENT_DEFS[formElement];
  if(formElement === "columns") return formSection ? `מספר עמוד ${formSection}` : "טרם מולא";
  if(formElement === "other" || formArea === "other") return $("#locationDetail").value.trim() || "טרם מולא";
  if(el?.sections.length) return sectionLabel(formElement, formSection, "he") || "טרם נבחר";
  return formElement ? "אין מקטע" : "טרם נבחר";
}
function renderForm(){
  const el = ELEMENT_DEFS[formElement];
  const hasSections = !!el?.sections.length;
  const isColumns = formElement === "columns";
  const needDetail = formArea === "other" || formElement === "other";
  const hasSectionStep = hasSections || isColumns || needDetail;

  // Screen headers: summary of the choice, tap to reopen. Body shows only
  // while that screen is open; choosing closes it and opens the next one.
  const steps = [
    ["area", "#formAreaStep", "#formAreaBody", "#formAreaValue", AREAS[formArea]?.he || "טרם נבחר"],
    ["element", "#formElementStep", "#formElementBody", "#formElementValue", el ? el.he : "טרם נבחר"],
    ["section", "#formSectionStep", "#formSectionBody", "#formSectionValue", formSectionSummary()]
  ];
  for(const [step, stepSel, bodySel, valueSel, value] of steps){
    const open = formStep === step && (step !== "section" || hasSectionStep);
    $(stepSel).classList.toggle("open", open);
    $(bodySel).hidden = !open;
    $(valueSel).textContent = value;
    $(stepSel + " .qa-step-head").setAttribute("aria-expanded", open ? "true" : "false");
  }
  $("#formSectionTitle").textContent = isColumns ? "מספר עמוד"
    : needDetail ? "מיקום בטקסט חופשי"
    : (el?.sectionHe || "מקטעים");
  $$(".qa-step-head").forEach(head=> head.onclick = ()=>{
    const step = head.dataset.step;
    if(step === "section" && !hasSectionStep) return;
    formStep = formStep === step ? null : step;
    renderForm();
  });

  // Screen 1: area — station / entrance A / B / C / other. Closes on choice.
  $("#formAreaTabs").innerHTML = Object.entries(AREAS).map(([v,a])=>
    `<button type="button" data-area="${v}" class="${formArea===v?"active":""}">${esc(a.he)}</button>`).join("");
  $$("#formAreaTabs [data-area]").forEach(b=> b.onclick = ()=>{
    formArea = b.dataset.area;
    formElement = ""; formSection = "";
    formStep = "element"; // screen 1 closes, screen 2 opens
    renderForm();
  });

  // Screen 2: element. Closes on choice, sections open below it.
  $("#formElementTabs").innerHTML = (AREA_ELEMENTS[formArea] || []).map(v=>
    `<button type="button" data-el="${v}" class="${formElement===v?"active":""}">${esc(ELEMENT_DEFS[v].he)}</button>`).join("");
  $$("#formElementTabs [data-el]").forEach(b=> b.onclick = ()=>{
    formElement = b.dataset.el;
    formSection = "";
    const next = ELEMENT_DEFS[formElement];
    formStep = (next?.sections.length || formElement==="columns" || formElement==="other") ? "section" : null;
    renderForm();
  });

  // Screen 3, below the element: sections (wall 1-12, Headwall north/south…).
  const grid = $("#formSectionGrid");
  grid.className = "qa-number-grid " + (formElement==="concourse" ? "cols-7" : "cols-3");
  grid.innerHTML = (el?.sections || []).map(opt=>{
    const m = markFor(d=>{const L=locOf(d); return L.area===formArea&&L.element===formElement&&L.section===opt.value;});
    return `<button type="button" data-sec="${esc(opt.value)}" class="${formSection===opt.value?"active":""}"><span class="qa-num-big">${esc(opt.shortHe)}</span><span class="qa-num-mark ${m.cls}">${m.text}</span></button>`;
  }).join("");
  $$("#formSectionGrid [data-sec]").forEach(b=> b.onclick = ()=>{
    formSection = b.dataset.sec;
    formStep = null; // sections close on choice
    renderForm();
  });
  $("#columnNumberWrap").hidden = !isColumns;
  if(isColumns && $("#columnNumber").value !== formSection) $("#columnNumber").value = formSection;
  $("#columnNumber").required = isColumns;
  $("#locationDetailWrap").hidden = !needDetail;
  $("#locationDetail").required = needDetail;
  const doneBtn = $("#formSectionDone");
  if(doneBtn) doneBtn.onclick = ()=>{ formStep = null; renderForm(); };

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
  if(typeof persistQaDraft==="function" && view==="new") persistQaDraft();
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
  $("#qaBackRow").hidden = view === "home";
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


// New-defect draft on device: closing the browser mid-fill keeps the
// form (and compressed photos, if they fit local storage).
const QA_DRAFT_KEY="github-apps:qa-draft";
let qaDraftPhotos=[], qaDraftTimer=null;
function persistQaDraft(){
  clearTimeout(qaDraftTimer);
  qaDraftTimer=setTimeout(()=>{
    try{
      const draft={formArea,formElement,formSection,formCategory,formSource,
        description:$("#description").value, sourceDetail:$("#sourceDetail").value,
        locationDetail:$("#locationDetail").value, columnNumber:$("#columnNumber").value,
        photos:qaDraftPhotos};
      if(!draft.description && !draft.formArea && !draft.photos.length) localStorage.removeItem(QA_DRAFT_KEY);
      else localStorage.setItem(QA_DRAFT_KEY, JSON.stringify(draft));
    }catch(e){ /* storage full: draft is best-effort */ }
  },250);
}
function clearQaDraft(){ qaDraftPhotos=[]; try{localStorage.removeItem(QA_DRAFT_KEY);}catch{} }
function restoreQaDraft(){
  let draft=null;
  try{ draft=JSON.parse(localStorage.getItem(QA_DRAFT_KEY)||"null"); }catch{}
  if(!draft) return;
  formArea=draft.formArea||""; formElement=draft.formElement||""; formSection=draft.formSection||"";
  formCategory=draft.formCategory||formCategory; formSource=draft.formSource||formSource;
  $("#description").value=draft.description||"";
  $("#sourceDetail").value=draft.sourceDetail||"";
  $("#locationDetail").value=draft.locationDetail||"";
  $("#columnNumber").value=draft.columnNumber||"";
  qaDraftPhotos=draft.photos||[];
  $("#photoPreview").innerHTML=qaDraftPhotos.map(x=>`<img src="${x.thumb}" alt="">`).join("");
}

async function createDefect(ev){
  ev.preventDefault();
  if(!canAct()) return;
  const unlock=lockSubmit(ev.target,"שומר…"); if(!unlock) return;
  try{ await createDefectInner(ev); } finally { unlock(); }
}
async function createDefectInner(ev){
  if(session.role === "elco") formCategory = "grounding"; // hard guard: Elco cannot open rebar/other
  const files = [...$("#photo").files];
  if(!formArea){ $("#formError").textContent = "חובה לבחור אזור."; formStep="area"; renderForm(); return; }
  if(!formElement){ $("#formError").textContent = "חובה לבחור אלמנט."; formStep="element"; renderForm(); return; }
  if(ELEMENT_DEFS[formElement]?.sections.length && !formSection){ $("#formError").textContent = "חובה לבחור מקטע."; formStep="section"; renderForm(); return; }
  if(!files.length && !qaDraftPhotos.length){ $("#formError").textContent = "חובה לצרף תמונה."; return; }
  if(formElement==="columns" && !$("#columnNumber").value.trim()){
    $("#formError").textContent = "חובה לרשום מספר עמוד."; return; }
  if((formArea==="other" || formElement==="other") && !$("#locationDetail").value.trim()){
    $("#formError").textContent = "חובה לכתוב את המיקום בטקסט חופשי."; return; }
  $("#formError").textContent = "";
  try{
    const description = $("#description").value.trim();
    const pairs = files.length ? await Promise.all(files.map(photoPairToDataUrls)) : qaDraftPhotos;
    const defect = {
      number: Math.max(await Store.maxQaNumber(), ...defects.map(d=>d.number||0)) + 1,
      area: formArea,
      element: formElement,
      section: formElement==="columns" ? $("#columnNumber").value.trim()
             : ELEMENT_DEFS[formElement]?.sections.length ? formSection : "",
      subElement: formArea.startsWith("entrance") ? formElement : "",
      locationDetail: (formArea==="other" || formElement==="other") ? $("#locationDetail").value.trim() : "",
      category: formCategory,
      description, descriptionEn: await translateDescriptionHeToEn(description),
      sourceType: formSource, sourceDetail: $("#sourceDetail").value.trim(),
      opener: session.name, openerRole: session.role,
      openedAt: session.role==="main" ? $("#openedAt").value : todayISO(),
      photos: pairs.map(x=>x.photo), photosThumb: pairs.map(x=>x.thumb),
      status: "open", closure: null
    };
    await Store.upsert("qa", "defect", uid(), defect);
    clearQaDraft();
    formArea=""; formElement=""; formSection="";
    ev.target.reset(); $("#photoPreview").innerHTML = "";
    view = "home"; await loadDefects(); qaSlowScrollTo(0);
  }catch(e){ $("#formError").textContent = "הפתיחה נכשלה: " + e.message; }
}

async function closeDefect(ev, form){
  ev.preventDefault();
  const unlock=lockSubmit(form,"שומר…"); if(!unlock) return;
  try{ await closeDefectInner(ev, form); } finally { unlock(); }
}
async function closeDefectInner(ev, form){
  if(!canAct()) return; // contractor can never close
  const d = defects.find(x=>x.id===form.dataset.id);
  if(d && !canClose(d)) return; // Elco closes only Elco-opened; QA cannot close Elco-opened
  const files = [...$(".closePhoto", form).files];
  const description = $(".closeDesc", form).value.trim();
  if(!d || !description || (d.status==="open" && !files.length)) return;
  const {id, ...payload} = d;
  payload.status = "closed";
  const pairs = files.length ? await Promise.all(files.map(photoPairToDataUrls)) : null;
  payload.closure = {
    description, descriptionEn: await translateDescriptionHeToEn(description),
    photos: pairs ? pairs.map(x=>x.photo) : repairPhotosOf(d),
    photosThumb: pairs ? pairs.map(x=>x.thumb) : repairThumbsOf(d),
    closedBy: session.name, closedAt: todayISO()
  };
  await Store.upsert("qa", "defect", id, payload);
  await loadDefects();
}

async function submitRepair(ev, form){
  ev.preventDefault();
  const unlock=lockSubmit(form,"שומר…"); if(!unlock) return;
  try{ await submitRepairInner(ev, form); } finally { unlock(); }
}
async function submitRepairInner(ev, form){
  const d = defects.find(x=>x.id===form.dataset.id);
  if(!d || !canSubmitRepair(d)) return; // contractor only, open, not Elco
  const files = [...$(".repairPhoto", form).files];
  const description = $(".repairDesc", form).value.trim();
  if(!files.length || !description){ $(".repairError", form).textContent = "Repair photo and note are required."; return; }
  try{
    const {id, ...payload} = d;
    payload.status = "awaiting"; // not closed — QA inspects
    const pairs = await Promise.all(files.map(photoPairToDataUrls));
    payload.repair = {
      description, descriptionHe: await translateEnToHe(description),
      photos: pairs.map(x=>x.photo), photosThumb: pairs.map(x=>x.thumb),
      submittedBy: session.name, submittedAt: todayISO()
    };
    await Store.upsert("qa", "defect", id, payload);
    await loadDefects();
  }catch(e){ $(".repairError", form).textContent = "Submit failed: " + e.message; }
}

async function returnDefect(ev, form){
  ev.preventDefault();
  const unlock=lockSubmit(form,"שומר…"); if(!unlock) return;
  try{ await returnDefectInner(ev, form); } finally { unlock(); }
}
async function returnDefectInner(ev, form){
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
  const unlock=lockSubmit(form,"שומר…"); if(!unlock) return;
  try{ await editDefectInner(ev, form); } finally { unlock(); }
}
async function editDefectInner(ev, form){
  if(!canAct()) return; // contractor / preview can never edit
  const d = defects.find(x=>x.id===form.dataset.id);
  if(!d || !canEdit(d)) return; // main all, QA non-Elco, Elco only own
  const description = $(".editDesc", form).value.trim();
  if(!description){ $(".editError", form).textContent = "חובה למלא תיאור."; return; }
  try{
    const {id, ...payload} = d; // same id -> updates same defect, no duplicate
    payload.description = description;
    const manualEn = $(".editDescEn", form)?.value.trim();
    payload.descriptionEn = manualEn ? polishEnglish(manualEn, description) : await translateDescriptionHeToEn(description);
    payload.category = isElco() ? "grounding" : $(".editCategory", form).value;
    payload.sourceType = $(".editSource", form).value;
    payload.sourceDetail = $(".editSourceDetail", form).value.trim();
    if(editPhotoPairs.length){
      const existingPhotos = photosOf(d);
      const existingThumbs = existingPhotos.map((_,i)=>thumbsOf(d)[i] || "");
      payload.photos = [...existingPhotos, ...editPhotoPairs.map(x=>x.photo)];
      payload.photosThumb = [...existingThumbs, ...editPhotoPairs.map(x=>x.thumb)];
      payload.photo = payload.photos[0] || "";
    }
    payload.editedBy = session.name;
    payload.editedAt = todayISO();
    await Store.upsert("qa", "defect", id, payload);
    editingId = null; editDraft = null; editPhotoPairs = [];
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
  const done = format === "pdf" ? exportPdf(lang)
    : format === "excel" ? exportCsv(lang) : null;
  done?.catch(e=>{ const err=$("#listError");
    if(err) err.textContent = (lang==="en" ? "Export failed: " : "הייצוא נכשל: ") + e.message; });
}

async function exportThumbs(photos, thumbs){
  return Promise.all(photos.map(async (src,i)=> thumbs[i] || await thumbFromDataUrl(src)));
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
  for(const d of exportDefects){
    const r = ws.addRow([d.number||"", [AREAS[locOf(d).area].he, AREAS[locOf(d).area].en][i], locationLabel(d, isEn?"en":"he"),
      categoryLabel(d.category)[i],
      isEn ? polishEnglish(d.descriptionEn || d.description, d.description) : d.description,
      ...Array(maxOpenPhotos).fill(""),
      ((SOURCES[d.sourceType]||SOURCES.other)[i])+(d.sourceDetail?" — "+(isEn ? polishEnglish(d.sourceDetail, d.sourceDetail) : d.sourceDetail):""),
      d.opener, d.openedAt, statusLabel(d, isEn),
      isEn ? polishEnglish(d.repair?.description||"") : (d.repair?.descriptionHe || d.repair?.description || ""),
      ...Array(maxRepairPhotos).fill(""),
      d.repair?.submittedBy||"", d.repair?.submittedAt||"",
      isEn ? polishEnglish(d.closure?.descriptionEn || d.closure?.description || "", d.closure?.description) : (d.closure?.description||""),
      ...Array(maxClosurePhotos).fill(""),
      d.closure?.closedBy||"", d.closure?.closedAt||""]);
    r.height = 108; r.alignment = {horizontal:isEn?"left":"right", vertical:"middle", wrapText:true};
    addPhotos(await exportThumbs(photosOf(d), thumbsOf(d)), openPhotoCol, r.number);
    addPhotos(await exportThumbs(repairPhotosOf(d), repairThumbsOf(d)), repairPhotoCol, r.number);
    addPhotos(await exportThumbs(closurePhotosOf(d), closureThumbsOf(d)), closurePhotoCol, r.number);
  }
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
$("#columnNumber").addEventListener("input", e=>{ formSection = e.target.value.trim(); $("#formSectionValue").textContent = formSectionSummary(); });
$("#locationDetail").addEventListener("input", ()=>{ $("#formSectionValue").textContent = formSectionSummary(); });
$("#loginCode").addEventListener("keydown", e=>{ if(e.key==="Enter") login(); });
$("#switchBtn").onclick = ()=>{ session=null; preview=null; view="home"; setSession("qa",null); showApp(); };
$("#refreshBtn").onclick = ()=>loadDefects().catch(e=>$("#listError").textContent=e.message);
$("#newForm").addEventListener("submit", createDefect);
$("#newForm").addEventListener("input", persistQaDraft);
$("#newForm").addEventListener("change", persistQaDraft);
$("#photo").addEventListener("change", async e=>{
  try{
    qaDraftPhotos = await Promise.all([...e.target.files].map(photoPairToDataUrls));
    $("#photoPreview").innerHTML = qaDraftPhotos.map(x=>`<img src="${x.thumb}" alt="">`).join("");
    $("#formError").textContent=""; persistQaDraft();
  }catch(err){ $("#formError").textContent=err.message; e.target.value=""; }
});
$$("#statusTabs button").forEach(b=> b.onclick=()=>{ statusFilter=b.dataset.status; expandedId=null; render(); });
$("#search").addEventListener("input", render);
$("#exportBtn").onclick = ()=>chooseExport("excel");
async function exportPdf(lang){
  const isEn = lang === "en", i = isEn ? 1 : 0;
  const title = isEn ? "Quality Control" : "בקרת איכות";
  // Open the print window synchronously, inside the tap: iOS Safari
  // blocks window.open after an await (thumbnails), which made the
  // PDF button silently do nothing.
  const w = window.open("", "_blank");
  // Absolute link back to the app: on iPhone (especially from the
  // home-screen app) the report can replace the app view with no
  // browser back button, so the report itself must carry a way back.
  const appUrl = new URL("qa.html", location.href).href;
  const backBar = `<div class="backbar"><button type="button" onclick="try{window.close()}catch(e){} setTimeout(function(){location.href='${appUrl}'},150)">${isEn?"← Back to the app":"חזרה לאפליקציה ←"}</button><button type="button" onclick="window.print()">${isEn?"Print / Save as PDF":"הדפסה / שמירה כ־PDF"}</button></div>`;
  if(w){
    w.document.write(`<html lang="${isEn?"en":"he"}" dir="${isEn?"ltr":"rtl"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>.backbar{position:sticky;top:0;display:flex;gap:10px;padding:10px;background:#0b2a4a}.backbar button{flex:1;min-height:52px;font-size:18px;font-weight:700;border:0;border-radius:12px;background:#ffd23f;color:#0b2a4a}@media print{.backbar{display:none}}</style></head><body style="font-family:Arial,sans-serif;margin:0">${backBar}<p style="padding:24px">${isEn?"Preparing PDF…":"מכין PDF…"}</p></body></html>`);
    w.document.close();
  }
  // Card per defect, not a 12-column table: iOS Safari ignores
  // @page landscape, so the table was squeezed into portrait with
  // one word per line and a blank second page for the credit.
  const L = isEn
    ? {defect:"Defect",type:"Type",source:"Source",opened:"Opened",photo:"Defect photo",repair:"Contractor repair",repairPhoto:"Repair photo",closure:"Closure",closurePhoto:"Closure photo",closedBy:"Closed by",count:n=>`${n} defects`}
    : {defect:"ליקוי",type:"סוג",source:"מקור",opened:"נפתח",photo:"תמונת ליקוי",repair:"תיקון קבלן",repairPhoto:"תמונת תיקון",closure:"סגירה",closurePhoto:"תמונת סגירה",closedBy:"סגר",count:n=>`${n} ליקויים`};
  const defects = scopedDefects();
  const photoRow = (label, srcs) => srcs.length
    ? `<div class="photos"><span>${label}</span>${srcs.map(src=>`<img src="${src}">`).join("")}</div>` : "";
  const cards = (await Promise.all(defects.map(async d=>{
    const desc = isEn ? polishEnglish(d.descriptionEn || d.description, d.description) : d.description;
    const closeDesc = isEn ? polishEnglish(d.closure?.descriptionEn || d.closure?.description || "", d.closure?.description) : (d.closure?.description || "");
    const source = (SOURCES[d.sourceType]||SOURCES.other)[i] + (d.sourceDetail ? " — " + (isEn ? polishEnglish(d.sourceDetail, d.sourceDetail) : d.sourceDetail) : "");
    const repairText = d.repair ? (isEn ? polishEnglish(d.repair.description) : (d.repair.descriptionHe || d.repair.description)) : "";
    return `<section class="card">
      <header><b>${L.defect} ${d.number||""}</b><span class="loc">${esc(locationLabel(d, isEn?"en":"he"))}</span><span class="status">${esc(statusLabel(d, isEn))}</span></header>
      <p class="meta">${L.type}: ${esc(categoryLabel(d.category)[i])} · ${L.source}: ${esc(source)} · ${L.opened}: ${esc(d.opener)} · ${fmtDate(d.openedAt)}</p>
      <p class="desc">${esc(desc)}</p>
      ${photoRow(L.photo, await exportThumbs(photosOf(d), thumbsOf(d)))}
      ${d.repair ? `<p class="sub"><b>${L.repair}:</b> ${esc(repairText)} <small>${esc(d.repair.submittedBy||"")} · ${fmtDate(d.repair.submittedAt)}</small></p>${photoRow(L.repairPhoto, await exportThumbs(repairPhotosOf(d), repairThumbsOf(d)))}` : ""}
      ${d.closure ? `<p class="sub"><b>${L.closure}:</b> ${esc(closeDesc)} <small>${L.closedBy}: ${esc(d.closure.closedBy)} · ${fmtDate(d.closure.closedAt)}</small></p>${photoRow(L.closurePhoto, await exportThumbs(closurePhotosOf(d), closureThumbsOf(d)))}` : ""}
    </section>`;
  }))).join("");
  const css = `@page{size:A4;margin:10mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;margin:0;color:#12202e;font-size:13px}h1{font-size:20px;margin:10px 12px 2px}.count{margin:0 12px 10px;color:#5b7183}.card{border:1px solid #c9d4de;border-radius:10px;margin:0 12px 10px;padding:0 0 8px;overflow:hidden;page-break-inside:avoid}.card header{display:flex;gap:10px;align-items:center;background:#0b2a4a;color:#fff;padding:7px 10px}.card header .loc{flex:1}.card header .status{background:#ffd23f;color:#0b2a4a;border-radius:99px;padding:2px 10px;font-weight:700;font-size:12px}.meta{margin:7px 10px 0;color:#43586b;font-size:12px}.desc{margin:5px 10px 0;font-size:14px;line-height:1.45}.sub{margin:7px 10px 0;line-height:1.4}.photos{display:flex;gap:8px;align-items:flex-start;margin:7px 10px 0}.photos span{font-size:11px;color:#5b7183;min-width:64px;padding-top:4px}.photos img{height:120px;max-width:31%;object-fit:cover;border-radius:8px}footer{text-align:center;color:#5b7183;padding:4px 0 8px;font-size:11px}.backbar{position:sticky;top:0;display:flex;gap:10px;padding:10px;background:#0b2a4a;z-index:10}.backbar button{flex:1;min-height:52px;font-size:18px;font-weight:700;border:0;border-radius:12px;background:#ffd23f;color:#0b2a4a}@media print{.backbar{display:none}h1{margin-top:0}.card,.count{margin-left:0;margin-right:0}h1{margin-left:0;margin-right:0}}`;
  const html = `<html lang="${isEn?"en":"he"}" dir="${isEn?"ltr":"rtl"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${css}</style></head><body>${backBar}<h1>${title}</h1><p class="count">${L.count(defects.length)} · ${fmtDate(new Date().toISOString())}</p>${cards}<footer>Developed by Oron Shlomo</footer></body></html>`;
  if(w && !w.closed){
    w.document.open(); w.document.write(html); w.document.close();
    w.focus(); setTimeout(()=>{ try{ w.print(); }catch{} }, 350);
  }else{
    // Popup blocked (e.g. inside an embedded frame): download the same
    // printable report as a file instead of failing silently.
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"}));
    a.download=isEn ? "quality-control-report.html" : "bikoret-eichut-report.html";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
    const err=$("#listError");
    if(err) err.textContent = isEn
      ? "The print window was blocked, so the report was downloaded as a file. You are still in the app. Open the file to print / save as PDF; it also has a Back to the app button."
      : "חלון ההדפסה נחסם, אז הדוח ירד כקובץ ואתם עדיין באפליקציה. פתחו את הקובץ להדפסה / שמירה כ־PDF, יש בו גם כפתור חזרה לאפליקציה.";
  }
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
const openNew = ()=>{ if(!canAct()) return; restoreQaDraft(); view="new"; formStep=formArea?(formElement?"section":"element"):"area"; render(); qaSlowScrollTo(0); };
$("#openNewBtn").onclick = openNew;
$("#bottomNewBtn").onclick = openNew;
const goHome = ()=>{ view="home"; expandedId=null; render(); qaSlowScrollTo(0); };
$("#cancelNewBtn").onclick = goHome;
$("#cancelNewBtn2").onclick = goHome;
$("#qaBackBtn").onclick = ()=>{ if(qaGoBack() && navigator.vibrate) navigator.vibrate(15); };

// Easy horizontal drag = back to the previous screen (QA v239,
// both directions since v241 — a short right-to-left drag like in
// WhatsApp, or left-to-right): open modal closes, editing returns
// to the defect, an open defect collapses to the list, list /
// new-defect form return home. Home and login are already the
// first screen — the drag does nothing there.
function qaGoBack(){
  if(!session) return false;
  const help = document.getElementById("helpOverlay");
  if(help){ help.querySelector(".help-close")?.click(); return true; }
  if(!$("#exportLangOverlay").hidden){ closeExportChooser(); return true; }
  if(view === "list"){
    if(editingId){ editingId = null; editDraft = null; editPhotoPairs = []; render(); return true; }
    if(expandedId){ expandedId = null; render(); return true; }
    goHome(); return true;
  }
  if(view === "new"){ goHome(); return true; }
  return false;
}
let qaSwipe = null;
let qaSuppressClickUntil = 0;
document.addEventListener("click", e=>{
  if(Date.now() < qaSuppressClickUntil){ e.preventDefault(); e.stopPropagation(); }
}, true);
// WhatsApp-style interactive back drag: the screen follows the
// finger 1:1 (like WhatsApp / iOS) fully opaque (no fade/ghosting), revealing the
// previous screen behind it with iOS parallax. Release decides
// by position + velocity projection, like WhatsApp; releasing
// short springs the screen back into place.
const qaShell = document.querySelector(".qa-shell");
const qaSwipeEls = ()=>[qaShell, document.getElementById("bottomBar")].filter(Boolean);
// WhatsApp back direction: RTL drags right-to-left, LTR left-to-right.
const qaBackDir = ()=> document.documentElement.dir === "ltr" ? 1 : -1;
const qaReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
function qaCanSwipeBack(){
  return !!session && (view === "list" || view === "new")
    && $("#exportLangOverlay").hidden && !document.getElementById("helpOverlay");
}

let qaUnderlay = null;
// Build the previous screen as a fixed clone under the current one,
// so dragging reveals where "back" actually goes (WhatsApp-style),
// with parallax + dim that resolve as the drag progresses.
function qaBuildUnderlay(){
  if(qaUnderlay || qaSwipeInstant()) return;
  const shell = qaShell;
  if(!shell) return;
  const clone = shell.cloneNode(true);
  clone.classList.remove("swipe-dragging","swipe-settling");
  clone.removeAttribute("style");
  const sec = id => clone.querySelector("#" + id);
  let prevScroll = window.scrollY || 0;
  if(view === "list" && editingId){
    clone.querySelector(".editForm")?.remove();
  } else if(view === "list" && expandedId){
    clone.querySelector(".qa-defect-detail")?.remove();
    clone.querySelector(".qa-defect-expanded")?.classList.remove("qa-defect-expanded");
  } else { // list / new -> home
    if(sec("homeView")) sec("homeView").hidden = false;
    if(sec("listView")) sec("listView").hidden = true;
    if(sec("newForm")) sec("newForm").hidden = true;
    if(sec("qaBackRow")) sec("qaBackRow").hidden = true;
    prevScroll = 0;
  }
  clone.querySelectorAll("[id]").forEach(el=>el.removeAttribute("id"));
  clone.querySelectorAll("input,textarea,select,button,a").forEach(el=>{
    el.setAttribute("tabindex","-1"); el.setAttribute("aria-hidden","true");
  });
  clone.style.marginTop = prevScroll ? `-${prevScroll}px` : "";
  const wrap = document.createElement("div");
  wrap.className = "swipe-underlay";
  wrap.setAttribute("aria-hidden","true");
  if("inert" in wrap) wrap.inert = true;
  wrap.appendChild(clone);
  const dim = document.createElement("div");
  dim.className = "swipe-underlay-dim";
  wrap.appendChild(dim);
  if(view === "list" && (editingId || expandedId)){
    const bar = document.getElementById("bottomBar");
    if(bar && !bar.hidden){
      const barClone = bar.cloneNode(true);
      barClone.removeAttribute("id");
      barClone.classList.remove("swipe-dragging","swipe-settling");
      barClone.removeAttribute("style");
      barClone.querySelectorAll("[id]").forEach(el=>el.removeAttribute("id"));
      wrap.appendChild(barClone);
    }
  }
  document.body.prepend(wrap);
  qaUnderlay = wrap;
}
function qaUnderlayVisual(dx){
  if(!qaUnderlay) return;
  qaUnderlay.classList.remove("swipe-settling");
  const w = window.innerWidth || 390;
  const p = Math.min(Math.abs(dx) / w, 1);
  const dir = dx < 0 ? -1 : 1;
  // Parallax: starts shifted toward the revealed side, settles at 0;
  // dimmed at first, full brightness when the drag completes.
  qaUnderlay.style.transform = `translateX(${-dir * (1 - p) * w * 0.30}px)`;
  const dim = qaUnderlay.querySelector(".swipe-underlay-dim");
  if(dim) dim.style.opacity = String(0.22 * (1 - p));
}
function qaRemoveUnderlay(){
  if(qaUnderlay){ qaUnderlay.remove(); qaUnderlay = null; }
}
function qaSettleUnderlay(toPlace, dx, dur){
  if(!qaUnderlay) return;
  const w = window.innerWidth || 390;
  const dir = dx < 0 ? -1 : 1;
  qaUnderlay.classList.add("swipe-settling");
  if(dur) qaUnderlay.style.transitionDuration = dur + "ms";
  void qaUnderlay.offsetWidth;
  qaUnderlay.style.transform = toPlace ? "translateX(0px)"
    : `translateX(${-dir * w * 0.30}px)`;
  const dim = qaUnderlay.querySelector(".swipe-underlay-dim");
  if(dim) dim.style.opacity = toPlace ? "0" : "0.22";
}
function qaSwipeVisual(dx){
  if(!qaShell || qaReducedMotion.matches) return;
  // WhatsApp-style: only the back direction moves the screen (the
  // opposite drag does nothing), it follows the finger 1:1 and
  // stays fully opaque, revealing the previous screen behind it.
  // The bottom bar slides with it as one sheet; app chrome (help
  // button, version badge) stays put, like the status bar.
  const dir = qaBackDir();
  const eff = dir > 0 ? Math.max(0, dx) : Math.min(0, dx);
  const w = window.innerWidth || 390;
  qaBuildUnderlay();
  qaSwipeEls().forEach(el=>{
    el.classList.add("swipe-dragging");
    el.style.transform = `translateX(${eff}px)`;
    el.style.opacity = "1";
  });
  qaUnderlayVisual(eff);
}
function qaSwipeInstant(){
  return !qaShell || qaReducedMotion.matches
    || !$("#exportLangOverlay").hidden || !!document.getElementById("helpOverlay");
}
function qaSwipeReset(animate, dx, vel){
  const dur = animate && !qaReducedMotion.matches
    ? Math.round(Math.min(320, Math.max(160, Math.abs(dx || 0) / Math.max(Math.abs(vel || 0), 0.7)))) : 0;
  if(animate && qaUnderlay){
    qaSettleUnderlay(false, dx || 1, dur);
    const stale = qaUnderlay;
    setTimeout(()=>{ if(qaUnderlay === stale) qaRemoveUnderlay(); }, dur + 40);
  } else if(!animate) qaRemoveUnderlay();
  qaSwipeEls().forEach(el=>{
    el.classList.remove("swipe-dragging");
    if(!dur){ el.classList.remove("swipe-settling"); el.style.transitionDuration = ""; }
    if(dur){
      el.classList.add("swipe-settling");
      el.style.transitionDuration = dur + "ms";
      void el.offsetWidth; // let the transition apply before clearing
    }
    el.style.transform = ""; el.style.opacity = ""; el.style.boxShadow = "";
    setTimeout(()=>{ el.classList.remove("swipe-settling"); el.style.transitionDuration = ""; }, dur + 40);
  });
  return dur;
}
function qaSwipeFinish(dx, vel){
  const dir = dx < 0 ? -1 : 1;
  const instant = qaSwipeInstant();
  const done = ()=>{
    // Seamless handoff (no end-of-drag jump): the underlay already IS
    // the destination screen, in place and undimmed. Render the real
    // destination underneath it first — entrance animation suppressed
    // (.swipe-handoff) and scroll landed instantly at the position the
    // underlay was showing — then remove the underlay and clear the
    // slide transform in the same frame, so nothing moves.
    const keepY = window.scrollY || 0;
    document.body.classList.add("swipe-handoff");
    const went = qaGoBack();
    window.scrollTo({top: view === "home" ? 0 : keepY, behavior:"instant"});
    qaRemoveUnderlay();
    qaSwipeReset(false);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      document.body.classList.remove("swipe-handoff");
    }));
    if(went && navigator.vibrate) navigator.vibrate(15);
  };
  if(instant){ done(); return; }
  const w = window.innerWidth || 390;
  const dur = Math.round(Math.min(340, Math.max(180,
    (w * 1.02 - Math.abs(dx)) / Math.max(Math.abs(vel || 0), 0.9))));
  qaSwipeEls().forEach(el=>{
    el.classList.remove("swipe-dragging");
    el.classList.add("swipe-settling");
    el.style.transitionDuration = dur + "ms";
    void el.offsetWidth;
    el.style.transform = `translateX(${dir * w * 1.02}px)`;
    el.style.opacity = "1";
  });
  qaSettleUnderlay(true, dx, dur);
  setTimeout(done, dur + 30);
}
document.addEventListener("touchstart", e=>{
  if(e.touches.length !== 1){ qaSwipe = null; return; }
  const t = e.touches[0], target = e.target;
  // Never hijack typing, the draggable help button, modal sheets, or
  // anything that scrolls sideways on its own.
  if(!qaCanSwipeBack() || !target.closest || target.closest("input,textarea,select,[contenteditable],#helpFab,.help-sheet,.diary-modal-sheet")){
    qaSwipe = null; return;
  }
  for(let el = target; el && el !== document.body; el = el.parentElement){
    if(el.scrollWidth > el.clientWidth + 24 && /auto|scroll/.test(getComputedStyle(el).overflowX)){
      qaSwipe = null; return;
    }
  }
  qaSwipe = {id:t.identifier, x:t.clientX, y:t.clientY, at:Date.now(), locked:false, pts:[{x:t.clientX, at:Date.now()}]};
}, {passive:true});
document.addEventListener("touchmove", e=>{
  if(!qaSwipe || e.touches.length !== 1) return;
  const t = [...e.touches].find(c=>c.identifier === qaSwipe.id);
  if(!t) return;
  const dx = t.clientX - qaSwipe.x, dy = t.clientY - qaSwipe.y;
  if(qaSwipe.committed){ e.preventDefault(); return; } // already going back
  if(!qaSwipe.locked){
    // Vertical scroll wins — hand the gesture back to the browser.
    if(Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.2){ qaSwipe = null; return; }
    if(dx * qaBackDir() <= 6 || Math.abs(dx) < Math.abs(dy)) return;
    qaSwipe.locked = true;
    qaSwipe.lockDx = dx; // compensate, so locking does not jump
  }
  e.preventDefault();
  qaSwipe.pts.push({x:t.clientX, at:Date.now()});
  if(qaSwipe.pts.length > 8) qaSwipe.pts.shift();
  qaSwipe.lastDx = dx - (qaSwipe.lockDx || 0);
  qaSwipeVisual(qaSwipe.lastDx);
  // No mid-drag yank: like WhatsApp, release decides.
}, {passive:false});
document.addEventListener("touchend", e=>{
  if(!qaSwipe) return;
  const start = qaSwipe; qaSwipe = null;
  if(start.committed){ e.preventDefault(); return; } // finished mid-drag; swallow click
  const t = [...e.changedTouches].find(c=>c.identifier === start.id);
  if(!t){ qaSwipeReset(true, start.lastDx || 1); return; }
  const dx = (t.clientX - start.x) - (start.lockDx || 0), dy = t.clientY - start.y;
  const w = window.innerWidth || 390;
  // Flick velocity over the last ~120ms, like WhatsApp: a short
  // quick swipe back counts even if it did not travel far.
  const now = Date.now(), pts = (start.pts || []).filter(p=>now - p.at <= 140);
  const vel = pts.length > 1 && now > pts[0].at
    ? (t.clientX - pts[0].x) / (now - pts[0].at) : 0;
  const dir = qaBackDir(), dist = dx * dir, velDir = vel * dir;
  const projected = dist + velDir * 160; // where the flick is heading
  const isSwipeBack = start.locked && dist > 0
    && Math.abs(dx) >= Math.abs(dy) * 0.8
    && (dist >= w * 0.65 || velDir >= -0.3) // reverse flick cancels
    && (dist >= Math.max(64, w * 0.18)
      || (dist >= 32 && projected >= w * 0.30)
      || (dist >= 18 && velDir >= 0.5));
  if(start.locked) qaSuppressClickUntil = Date.now() + 400;
  if(isSwipeBack){ e.preventDefault(); qaSwipeFinish(dx, vel); }
  else if(start.locked){ e.preventDefault(); qaSwipeReset(true, dx, vel); } // spring back
}, {passive:false});
document.addEventListener("touchcancel", ()=>{
  if(qaSwipe?.committed){ qaSwipe = null; return; } // let the finish play out
  const lastDx = qaSwipe?.lastDx || 1; qaSwipe = null; qaSwipeReset(true, lastDx);
}, {passive:true});
$("#showAllBtn").onclick = ()=>{ navTab="all"; navElement=null; navSection=null; statusFilter="all"; $("#search").value=""; expandedId=null; render(); };
attachAllSpellHelp();
syncBanner($("#sync"));
showApp();
setInterval(()=>{ const ae=document.activeElement;
  if(session && !editingId && !(ae && ae.closest && ae.closest(".repairForm,.returnForm,.closeForm"))) loadDefects().catch(()=>{}); }, 60000);
