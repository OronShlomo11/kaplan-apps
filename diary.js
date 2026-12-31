"use strict";
// Entry codes are stored only as SHA-256 hashes. Change them before
// publishing if needed (see README) — short codes are guessable.
const DIARY_CODES = {
  main: "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4",
  secondary: "0ffe1abd1a08215353c233d6e009613e95eec4253832a761af28ff37ac5a150c"
};

// ===== Cascade: contractor -> place -> area -> section -> action =====
// Every level has "אחר" which opens a manual free-text input.
const PLACES = [
  ["station", "תחנה (Box)", "Station (Box)"],
  ["entranceA", "כניסה A לסקוב", "Entrance A Laskov"],
  ["entranceB", "כניסה B טוסקניני", "Entrance B Toscanini"],
  ["entranceC", "כניסה C קפלן", "Entrance C Kaplan"],
  ["other", "אחר", "Other"]
];
const AREAS = {
  station: [
    ["concourse", "קונקורס", "Concourse"],
    ["base_slab", "Base Slab", "Base Slab"],
    ["platform", "פלטפורם", "Platform"],
    ["sidewall", "קירות צד", "Side Walls"],
    ["top_of_box", "Top of Box", "Top of Box"],
    ["deck", "דק", "Deck"],
    ["columns", "עמודים", "Columns"],
    ["blast_room", "חדר פיצוץ", "Blast Room"],
    ["north_stair", "חדר מדרגות צפוני", "North Stair Room"],
    ["south_stair", "חדר מדרגות דרומי", "South Stair Room"],
    ["other", "אחר", "Other"]
  ],
  entrance: [
    ["deck", "דק", "Deck"],
    ["base_slab", "Base Slab", "Base Slab"],
    ["inner_walls", "קירות פנים", "Inner Walls"],
    ["concrete_elements", "אלמנטי בטון", "Concrete Elements"],
    ["other", "אחר", "Other"]
  ],
  other: [["other", "אחר", "Other"]]
};
// Sections per area; areas not listed have no numbered section.
const SECTIONS = { concourse: 7, base_slab: 7, platform: 7, sidewall: 12 };
const ACTIONS = [
  ["rebar", "ברזל", "Rebar"],
  ["formwork", "טפסנות", "Formwork"],
  ["struts_dismantling", "פירוק סטרטים", "Struts dismantling"],
  ["casting", "יציקה", "Casting"],
  ["filling", "מילוי", "Filling"],
  ["waterproofing", "איטום", "Waterproofing"],
  ["slurry_repair", "תיקון סלארי", "Slurry repair"],
  ["slurry_wall_repair", "תיקון קיר סלארי", "Slurry wall repair"],
  ["cleaning", "ניקיון", "Cleaning"],
  ["electrical", "חשמל", "Electrical"],
  ["plumbing", "אינסטלציה", "Plumbing"],
  ["general_workers", "פועלים יומיים כלליים", "General daily workers"],
  ["other", "אחר", "Other"]
];
// CSCEC is the skeleton subcontractor; it does both Infra 1 and
// Infra 2 work, so the contractors are "CSCEC אינפרא 1/2" — never
// plain אינפרא 1/2. Waterproofing / slurry repairs default to
// CSCEC אינפרא 1, everything else to CSCEC אינפרא 2. Manual override wins.
const INFRA1_ACTIONS = new Set(["waterproofing", "slurry_repair", "slurry_wall_repair"]);
// Casting / filling automatically adds lab manpower (Oron
// 27/12/2026): choosing יציקה or מילוי in a work row opens a
// מעבדה line with 1 lab worker by default (adjustable in the
// row). The lab worker is counted with the subcontractor
// manpower and shown as its own "מעבדה" line in the message.
const LAB_CONTRACTOR = "מעבדה";
// Crane operator (Oron 28/12/2026): every crane marked in equipment
// automatically counts one crane operator per crane, added to the
// subcontractor manpower and the grand total (never Electra presence),
// shown as its own "מפעיל מנוף" line. Derived from equipment quantity
// only, so editing a saved diary never double-counts.
const CRANE_OPERATOR_CONTRACTOR = "מפעיל מנוף";
function craneOperatorTotalOf(equipment){
  return (equipment||[]).filter(eq=>eq.type==="crane")
    .reduce((sum,eq)=>sum+Math.max(0,parseInt(eq.quantity,10)||0),0);
}
function craneOperatorDetails(equipment){
  return (equipment||[]).filter(eq=>eq.type==="crane" && (parseInt(eq.quantity,10)||0)>0)
    .map(eq=>({contractor:CRANE_OPERATOR_CONTRACTOR, action:"crane_operator",
      work:"מפעיל מנוף", workEn:"Crane operator",
      locationLabel:labelOf(EQUIPMENT_LOCATIONS,eq.location),
      locationLabelEn:labelOf(EQUIPMENT_LOCATIONS,eq.location,false),
      location:eq.location, owner:eq.owner||"",
      count:parseInt(eq.quantity,10)||0, volume:0, photo:"", photoThumb:"",
      autoCraneOperator:true}));
}
const LAB_ACTIONS = new Set(["casting", "filling"]);
function entryNeedsLab(action, actionOther=""){
  if(LAB_ACTIONS.has(action)) return true;
  // Manual "אחר" text like "יציקת קיר" / "מילוי בטון" counts too.
  return action==="other" && /יציק|מילוי|casting|filling/i.test(actionOther||"");
}
function labCountOf(e){
  if(!entryNeedsLab(e?.action, e?.actionOther||e?.work)) return 0;
  const n = parseInt(e?.labCount, 10);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}
const CONTRACTORS = ["CSCEC אינפרא 2", "CSCEC אינפרא 1", "אלקו", "M&E", "חמזה א״ט", "אבו ראס", "זייפקס"]; // אין קבלן משנה בשם אלקטרה
const STAFF = [["אורון","מהנדס ביצוע","Oron","Execution engineer"],["לידן","מנהל פרויקט","Lidan","Project manager"],["סובי","עוזר מנהל עבודה","Subi","Assistant work manager"],["עימאד","מנהל עבודה","Imad","Work manager"]];
// ===== Aconex remarks mechanism =====
// Standing remarks 1-3 (Oron 29/12/2026: former 1, 5, 6 renumbered),
// plus remark 4 (Oron 31/12/2026): Infra 1 deviations in the north
// wall at Kaplan Entrance, effective for diary dates from
// 27/12/2026 onward until Oron stops it. Remark 4 is toggleable in
// the remarks UI and defaults on only for dates >= 2026-12-27.
// Daily remarks are added per diary with a category; the English
// remarks block is generated separately for copying into Aconex,
// and the Hebrew explanation stays out of the copy.
// Never submit to Aconex for approval without Oron's approval.
const ACONEX_DEVIATIONS_REMARK_ID = 4;
const ACONEX_DEVIATIONS_START_DATE = "2026-12-27";
const ACONEX_PERMANENT_REMARKS = [
 [1,"אינפרא 1 — פיתוח בצומת מרמורק, לוגיסטיקה בלסקוב/טוסקניני ודרום התחנה","INFRA 1 is carrying out development works at Marmorek Junction and uses Laskov and Toscanini entrances and the southern station area for logistics/operations, which may affect INFRA 2 works there."],
 [2,"פגיעת חפירות אינפרא 1 בכבל חשמל בלסקוב","INFRA 1 excavations at Laskov entrance damaged an electricity cable and the hazard has not yet been repaired."],
 [3,"עבודות בטוסקניני מוקפאות עד תיאום ואישורים","Works at Toscanini entrance are frozen pending design coordination, BRA approval and further designer instructions."],
 [4,"בעקבות סטיות של אינפרא 1 בקיר הצפוני בכניסת קפלן, לא ניתן לשתול את ברזל הקיר החד־צדדי (Single Side Wall). בנוסף, קיימים מוקדים נוספים עם סטיות הנבדקים בימים אלה.","Due to deviations by Infra 1 in the north wall at Kaplan Entrance, the reinforcement for the single side wall cannot be planted. In addition, there are further locations with deviations currently under review."]
];
function defaultPermanentRemarks(date){
  const d = date || todayISO();
  return d >= ACONEX_DEVIATIONS_START_DATE ? [1,2,3,ACONEX_DEVIATIONS_REMARK_ID] : [1,2,3];
}
const ACONEX_CATEGORIES = [["safety","בטיחות","Safety"],["quality","איכות","Quality"],["ssr","פיקוח עליון","SSR (top supervision)"],["schedule","לו״ז / עיכוב","Schedule / delay"],["logistics","ציוד / לוגיסטיקה","Equipment / logistics"],["weather","מזג אוויר","Weather"],["other","אחר","Other"]];
let aconexDailyRemarks = [];
const ACONEX_FIELD_DEFAULTS = {supremeSupervision:"no",visitors:"no",visitorsDetail:"",safetyIssues:"no",safetyDetail:"",contractorPm:"yes",contractorSafety:"yes",inspectorSafety:"yes"};
function normalizeAconexFields(f){ f=f||{}; const yn=(v,d)=>v==="yes"||v==="no"?v:d;
  return {supremeSupervision:yn(f.supremeSupervision,"no"),visitors:yn(f.visitors,"no"),visitorsDetail:(f.visitorsDetail||"").trim(),
  safetyIssues:yn(f.safetyIssues,"no"),safetyDetail:(f.safetyDetail||"").trim(),
  contractorPm:yn(f.contractorPm,"yes"),contractorSafety:yn(f.contractorSafety,"yes"),inspectorSafety:yn(f.inspectorSafety,"yes")}; }
function readAconexFieldsFromDom(){ return normalizeAconexFields({
  supremeSupervision:$("#aconexSupreme")?.value, visitors:$("#aconexVisitors")?.value, visitorsDetail:$("#aconexVisitorsDetail")?.value,
  safetyIssues:$("#aconexSafetyIssues")?.value, safetyDetail:$("#aconexSafetyDetail")?.value,
  contractorPm:$("#aconexContractorPm")?.value, contractorSafety:$("#aconexContractorSafety")?.value, inspectorSafety:$("#aconexInspectorSafety")?.value}); }
function buildAconexFieldsEn(d){ const f=normalizeAconexFields(d.aconex?.fields); const yn=v=>v==="yes"?"Yes":"No";
  const lines=[`Supreme Supervision: ${yn(f.supremeSupervision)}`,`Visitors on Site: ${yn(f.visitors)}`];
  if(f.visitors==="yes"&&f.visitorsDetail) lines.push(`Visitors Detail: ${f.visitorsDetail}`);
  lines.push(`Safety Issues Reported by Contractor: ${yn(f.safetyIssues)}`);
  if(f.safetyIssues==="yes"&&f.safetyDetail) lines.push(`Safety Issues Details: ${f.safetyDetail}`);
  lines.push(`Contractor's Project Manager on Site: ${yn(f.contractorPm)}`,
    `Contractor's Safety Officer on Site: ${yn(f.contractorSafety)}`,
    `Inspector's Safety Officer on Site: ${yn(f.inspectorSafety)}`);
  return lines.join("\n"); }
function aconexCategoryLabel(v,he=true){ const c=ACONEX_CATEGORIES.find(([x])=>x===v); return c?(he?c[1]:c[2]):v; }
function readAconexFromDom(){
  const permanent = $$(".aconexPermanent:checked").map(x=>parseInt(x.value,10)).filter(n=>n>=1&&n<=4);
  return { permanent, remarksVersion:2, fields: readAconexFieldsFromDom(),
    daily: aconexDailyRemarks.map(r=>({category:r.category, textHe:r.textHe, textEn:r.textEn||""})),
    catalogNumber: ($("#aconexCatalog")?.value||"").trim(),
    status: $("#aconexCatalog")?.value.trim() ? "catalogued" : "awaiting_catalog" };
}
function normalizeAconex(a, date){
  a=a||{};
  const catalogNumber=(a.catalogNumber||"").trim();
  let permanent;
  if(a.remarksVersion===2 && Array.isArray(a.permanent)){
    // Current numbering: respect Oron's toggles exactly, including
    // remark 4 switched off (stopped) or on before its start date.
    permanent=a.permanent.filter(n=>n>=1&&n<=4);
  } else if(Array.isArray(a.permanent)){
    // Legacy numbering (pre-31/12/2026): former 1, 5, 6 are now
    // 1, 2, 3; former 2, 3, 4 were removed 29/12/2026. Remark 4
    // could not be toggled in legacy diaries, so it defaults on
    // for diary dates from 27/12/2026 onward, never before.
    const legacyMap={1:1,5:2,6:3};
    permanent=[...new Set(a.permanent.map(n=>legacyMap[n]).filter(Boolean))];
    if((date||todayISO())>=ACONEX_DEVIATIONS_START_DATE && !permanent.includes(ACONEX_DEVIATIONS_REMARK_ID))
      permanent.push(ACONEX_DEVIATIONS_REMARK_ID);
    permanent.sort((x,y)=>x-y);
  } else {
    permanent=defaultPermanentRemarks(date);
  }
  return { permanent, remarksVersion:2, fields:normalizeAconexFields(a.fields),
    daily:(a.daily||[]).map(r=>({category:r.category||"other",textHe:r.textHe||r.text||"",textEn:r.textEn||""})).filter(r=>r.textHe||r.textEn),
    catalogNumber, status:catalogNumber?"catalogued":"awaiting_catalog" };
}
// Secondary users never see Aconex: their save carries the preserved
// Aconex block untouched instead of whatever the hidden DOM holds.
function readAconex(){
  return isAdmin() ? readAconexFromDom() : normalizeAconex(preservedAdminFields.aconex);
}
function buildAconexRemarksEn(d){
  const a=normalizeAconex(d.aconex, d.date);
  const lines=["Remarks:"];
  let n=0;
  for(const id of a.permanent||[]){ const r=ACONEX_PERMANENT_REMARKS.find(([x])=>x===id); if(r) lines.push(`${++n}. ${r[2]}`); }
  for(const r of a.daily||[]) lines.push(`${++n}. [${aconexCategoryLabel(r.category,false)}] ${r.textEn||r.textHe}`);
  if(n===0) lines.push("No remarks.");
  return lines.join("\n");
}
function renderAconexDaily(){
  const box=$("#aconexDailyList"); if(!box) return;
  if(!isAdmin()){ box.innerHTML=""; return; }
  box.innerHTML = aconexDailyRemarks.length ? aconexDailyRemarks.map((r,i)=>
    `<div class="diary-history-entry"><span><strong>${esc(aconexCategoryLabel(r.category))}:</strong> ${esc(r.textHe)}${r.textEn?` · <span dir="ltr">${esc(r.textEn)}</span>`:""}</span><button type="button" class="diary-remove-btn" data-aconex-del="${i}">מחק</button></div>`).join("")
    : `<p class="muted small">אין הערות יומיות עדיין.</p>`;
  $$("#aconexDailyList [data-aconex-del]").forEach(b=>b.onclick=()=>{ aconexDailyRemarks.splice(parseInt(b.dataset.aconexDel,10),1); renderAconexDaily(); recalc(); });
}
function setAconex(a, date){
  const normalized=normalizeAconex(a, date);
  preservedAdminFields.aconex=normalized;
  if(!isAdmin()){
    // Keep existing remarks out of the secondary user's screen/DOM.
    $$(".aconexPermanent").forEach(x=>x.checked=false);
    aconexDailyRemarks=[];
    if($("#aconexCatalog")) $("#aconexCatalog").value="";
    if($("#aconexDailyHe")) $("#aconexDailyHe").value="";
    if($("#aconexDailyEn")) $("#aconexDailyEn").value="";
    if($("#aconexRemarksEn")) $("#aconexRemarksEn").textContent="";
    if($("#aconexFieldsEn")) $("#aconexFieldsEn").textContent="";
    $$(".aconexField").forEach(x=>x.value="no"); $$(".aconexFieldText").forEach(x=>x.value="");
    renderAconexDaily();
    return;
  }
  const perm=new Set(normalized.permanent);
  $$(".aconexPermanent").forEach(x=>x.checked=perm.has(parseInt(x.value,10)));
  aconexDailyRemarks=normalized.daily.map(r=>({...r}));
  if($("#aconexCatalog")) $("#aconexCatalog").value=normalized.catalogNumber||"";
  const f=normalized.fields;
  if($("#aconexSupreme")) $("#aconexSupreme").value=f.supremeSupervision;
  if($("#aconexVisitors")) $("#aconexVisitors").value=f.visitors;
  if($("#aconexVisitorsDetail")) $("#aconexVisitorsDetail").value=f.visitorsDetail;
  if($("#aconexSafetyIssues")) $("#aconexSafetyIssues").value=f.safetyIssues;
  if($("#aconexSafetyDetail")) $("#aconexSafetyDetail").value=f.safetyDetail;
  if($("#aconexContractorPm")) $("#aconexContractorPm").value=f.contractorPm;
  if($("#aconexContractorSafety")) $("#aconexContractorSafety").value=f.contractorSafety;
  if($("#aconexInspectorSafety")) $("#aconexInspectorSafety").value=f.inspectorSafety;
  renderAconexDaily();
}
const DEFAULT_CONTRACTOR = "CSCEC אינפרא 2";
const INFRA1 = "CSCEC אינפרא 1";
// Old saved/preset names -> current contractor names.
const CONTRACTOR_ALIASES = {"אינפרא 1": INFRA1, "אינפרא 2": DEFAULT_CONTRACTOR, "CSCEC": DEFAULT_CONTRACTOR, "אבוס": "אבו ראס"};
function normalizeContractor(name){ return CONTRACTOR_ALIASES[name] || name; }
// Location like QA, two levels (not flattened): first the place —
// תחנה (Box) / כניסה A לסקוב / B טוסקניני / C קפלן — then the area
// inside it. Station: קונקורס / Base Slab / פלטפורם / קירות צד ...
// with sections. Entrance: Base Slab / קירות פנים / אלמנטי בטון.

const EQUIPMENT = [
  ["forklift","מלגזה","Forklift"],["crane","מנוף","Crane"],["backhoe","מחפרון","Backhoe loader"],
  ["excavator","באגר","Excavator"],["truck_crane","משאית מנוף","Truck crane"],["lift","במת הרמה","Aerial lift"],["concrete_pump","משאבת בטון","Concrete pump"]
];
const EQUIPMENT_ICONS = {forklift:"🏗️",crane:"🏗️",backhoe:"🚜",excavator:"⛏️",truck_crane:"🚛",lift:"🪜",concrete_pump:"🚚"};
const EQUIPMENT_LOCATIONS = [["station","תחנה","Station"],["A","כניסה A לסקוב","Entrance A Laskov"],["B","כניסה B טוסקניני","Entrance B Toscanini"],["C","כניסה C קפלן","Entrance C Kaplan"]];
const CRANE_OWNERS = [["CSCEC","CSCEC"],["אלקטרה","אלקטרה"]]; // מי הזמין את המנוף
const MAX_QTY = 6;

let session = getSession("diary");
let inspectors = 0, lang = "he", diaries = [], editingDiaryId = null;
let historyOpen = false, expandedDiaryId = null;
// Diary states (Oron 27/12/2026): today's diary is "ראשון"
// (preliminary) until 12:00 Israel time — anyone can open and fix
// it, and it sits on the home screen. At 12:00 it locks, leaves
// the home screen for the saved diaries, and only admin Oron can
// edit it. Past diaries stay locked the same way. Every save
// bumps the diary's own version (גרסה 1, 2, 3...).
let editingDiaryVersion = null, editingWasOpen = false;
let historyQuery = "";
let diaryRangeDays = 7; // Oron 27/12/2026: default load = last week
// Three separate screens, not one long page: "home" (צור יומן חדש /
// יומנים שמורים), "form" (new diary or editing a saved one) and
// "saved" (the saved diaries list). Login and saving land on home.
let diaryView = "home";
// Version number must be visible in the diary header itself (static pill
// in diary.html), not only via common.js — a cached old common.js meant
// no badge at all. Sync the pill to the diary.js actually loaded and
// drop the common.js floating badge + its reserved strip to avoid two.
(function showDiaryVersion(){
  const el = document.getElementById("diaryVersion");
  const src = [...document.querySelectorAll("script[src]")]
    .map(s=>s.getAttribute("src")).find(s=>/(^|\/)diary\.js/.test(s||""));
  const v = src && new URLSearchParams(src.split("?")[1]||"").get("v");
  if(el && v) el.textContent = "גרסה v" + v;
  // Keep only the left pill anchored in the banner (Oron 27/12/2026).
  // common.js creates its right-side badge on DOMContentLoaded, after
  // this script runs, so remove it then as well — not just right now.
  const dropCommonBadge = ()=>{
    document.getElementById("appVersionBadge")?.remove();
    document.body.style.setProperty("padding-top","0","important");
  };
  dropCommonBadge();
  if(document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", dropCommonBadge, {once:true});
})();
const extraContractors = [];

function isMainName(name){ return ["אורון", "Oron", "oron"].includes(name.trim()); }
// Edit / delete / export of saved diaries: admin Oron only.
function isAdmin(){ return session?.role==="main" && isMainName(session.name||""); }
// Admin-only diary fields (Oron 28/12/2026): all existing notes,
// the Aconex remarks block and Electra presence (Oron/Lidan/Subi/
// Imad) are visible only to Oron as main/admin. A secondary user
// gets one simple "add your note" field — no previous notes, no
// Aconex, no presence window — and saving as secondary must never
// delete the existing admin values, so they are preserved here and
// merged back on save (and re-merged from the server copy).
let preservedAdminFields = { notes:"", staffPresence:[],
  aconex:{permanent:defaultPermanentRemarks(),remarksVersion:2,daily:[],catalogNumber:"",status:"awaiting_catalog"} };
function staffPresenceFromNames(names){
  const set=new Set(names||[]);
  return STAFF.filter(([n])=>set.has(n)).map(([name,role,nameEn,roleEn])=>({name,role,nameEn,roleEn}));
}
function mergeSecondaryNote(existingNotes, newNote, author){
  const base=(existingNotes||"").trim(), add=(newNote||"").trim();
  if(!add) return base;
  const line=author ? `[${author}] ${add}` : add;
  return base ? base+"\n"+line : line;
}
function applyRoleVisibility(){
  const admin=isAdmin();
  if($("#presenceCard")) $("#presenceCard").hidden=!admin;
  if($("#aconexCard")) $("#aconexCard").hidden=!admin;
  if($("#notesLabel")) $("#notesLabel").textContent=admin?"הערות":"הוסף הערה שלך";
  if($("#notes")) $("#notes").placeholder=admin?"לא חובה":"כתוב הערה — היא תישמר ביומן אצל אורון";
  if($("#notesHint")) $("#notesHint").hidden=admin;
  $$(".staffPresence").forEach(x=>x.disabled=!admin);
}
function diaryVersionOf(d){ return Math.max(1, parseInt(d?.diaryVersion,10)||1); }
// ראשון (preliminary) = dated today before 12:00 Israel time, or a
// future date prepared ahead: still editable by everyone. From
// 12:00 on its day — and for any past date — it is locked and
// only admin Oron can edit it.
const DIARY_LOCK_MINUTES = 12 * 60; // 12:00 Asia/Jerusalem
function israelNowParts(now = new Date()){
  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",
    year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
  const get = t => parts.find(x=>x.type===t)?.value || "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`,
           minutes: (+get("hour"))*60 + (+get("minute")) };
}
function isDiaryOpen(d, now = new Date()){
  if(!d?.date) return false;
  const {date, minutes} = israelNowParts(now);
  if(d.date > date) return true;
  if(d.date < date) return false;
  return minutes < DIARY_LOCK_MINUTES;
}
function canEditDiary(d){ return !!session && (isAdmin() || isDiaryOpen(d)); }
function diaryStateLabel(d){
  if(isDiaryOpen(d))
    return d.date === todayISO() ? "🟢 ראשון — ניתן לעריכה עד 12:00"
      : "🟢 ראשון — ניתן לעריכה";
  return d.date === todayISO() ? "🔒 נעול מ־12:00 — רק אורון יכול לערוך"
    : "🔒 נעול — רק אורון יכול לערוך";
}
// A half-filled diary is a draft: going home and back must not wipe
// it, so the home card then says "המשך" instead of "צור יומן חדש".
function hasDraft(){
  return !!(editingDiaryId || $$("#entries .entryRow").length ||
    $$("#equipment .equipmentRow").length || inspectors ||
    ($("#notes")?.value||"").trim() ||
    (isAdmin() && ($$(".staffPresence:checked").length || aconexDailyRemarks.length)));
}
function updateHome(){
  const title=$("#newDiaryTitle"), sub=$("#newDiarySub");
  if(title && sub){
    if(editingDiaryId){
      title.textContent = "המשך עריכת יומן";
      sub.textContent = "היומן השמור שפתחת לעריכה מחכה — שום דבר לא אבד";
    } else if(hasDraft()){
      title.textContent = "המשך את היומן";
      sub.textContent = "התחלת למלא יומן — הוא מחכה כמו שהשארת אותו";
    } else {
      title.textContent = "צור יומן חדש";
      sub.textContent = "מילוי יומן עבודה — עבודות, פועלים, ציוד ופקחים";
    }
  }
  renderTodayDiaries();
  const pill=$("#savedCountPill"), savedSub=$("#savedDiariesSub");
  if(pill){ pill.hidden = !diaries.length; pill.textContent = diaries.length; }
  if(savedSub) savedSub.textContent = diaries.length
    ? `צפייה ביומנים שכבר נשמרו · אחרון: ${fmtDate(diaries[0].date)}`
    : "צפייה ביומנים שכבר נשמרו";
}
// Today's ראשון diary sits on the home screen until 12:00: tap
// it to open it, or press ערוך to fix it right away (everyone).
// From 12:00 it is locked, so it leaves home and lives only in
// the saved diaries (the 60s refresh re-renders this by itself).
function renderTodayDiaries(){
  const box=$("#todayDiaries"); if(!box) return;
  const today=diaries.filter(d=>d.date===todayISO() && isDiaryOpen(d));
  box.hidden = !today.length;
  box.innerHTML = today.length ? `<h3 class="diary-today-title">יומן היום — ראשון, ניתן לעריכה עד 12:00</h3>` +
    today.map(raw=>{
      const d=diarySummaryData(raw);
      return `<div class="diary-today-card">
        <button type="button" class="diary-today-main" data-today-open="${d.id}">
          <strong>${d.shift==="night"?"🌙 לילה":"☀️ בוקר"} · סה״כ ${d.total} עובדים</strong>
          <small>גרסה ${diaryVersionOf(d)} · נשמר על ידי ${esc(d.savedBy||"—")} · לחץ לפתיחה</small>
          ${diaryActivities(d).length?`<span class="diary-activity-preview">${diaryActivities(d).map(e=>`<span>• ${esc(entryActivityText(e))}</span>`).join("")}</span>`:""}
        </button>
        <button type="button" class="diary-today-edit" data-today-edit="${d.id}">✏️ ערוך</button>
      </div>`;
    }).join("") : "";
  $$("#todayDiaries [data-today-edit]").forEach(b=>b.onclick=()=>editDiary(b.dataset.todayEdit));
  $$("#todayDiaries [data-today-open]").forEach(b=>b.onclick=()=>{
    expandedDiaryId=b.dataset.todayOpen; showView("saved");
  });
}
function showView(view){
  diaryView = view;
  historyOpen = view === "saved";
  if($("#homeView")) $("#homeView").hidden = view !== "home";
  if($("#diaryFormView")) $("#diaryFormView").hidden = view !== "form";
  if($("#savedView")) $("#savedView").hidden = view !== "saved";
  if($("#historyCard")) $("#historyCard").hidden = view !== "saved";
  // Save / WhatsApp / copy belong to the form screen only.
  if($("#bottomBar")) $("#bottomBar").hidden = !session || view !== "form";
  if($("#diaryBackRow")) $("#diaryBackRow").hidden = view === "home";
  if(view === "saved") renderHistory();
  if(view === "home") updateHome();
  // Swipe handoff: land instantly where the underlay already was.
  window.scrollTo({top:0,
    behavior: document.body.classList.contains("swipe-handoff") ? "instant" : "smooth"});
}
function labelOf(list, value, he=true){
  const item = list.find(([v])=>v===value);
  return item ? (he ? item[1] : item[2]) : (value || "");
}
function areasFor(place){
  if(place === "station") return AREAS.station;
  if(place.startsWith("entrance")) return AREAS.entrance;
  return AREAS.other;
}
// Top level shows CSCEC once (one skeleton subcontractor doing both
// Infra 1 and Infra 2 work); pressing it opens a sub-window to pick
// אינפרא 1 / אינפרא 2, default אינפרא 2. Saved value stays
// "CSCEC אינפרא 1/2" for the message / history / CSV.
function contractorChipOptions(){
  const others = [...CONTRACTORS, ...extraContractors]
    .filter(n=>n!==DEFAULT_CONTRACTOR && n!==INFRA1 && n!=="אלקטרה");
  return [["CSCEC","CSCEC"], ...[...new Set(others)].map(n=>[n,n]), ["other","אחר"]];
}
// Small square chip buttons (like QA), no dropdown scroll.
function renderChips(box, options, current, onPick){
  box.innerHTML = "";
  for(const [value,label] of options){
    const b = document.createElement("button");
    b.type = "button";
    b.className = "diary-chip" + (String(value)===String(current) ? " active" : "");
    b.textContent = label;
    b.dataset.value = value;
    b.setAttribute("aria-pressed", String(value)===String(current) ? "true" : "false");
    b.onclick = () => onPick(value);
    box.appendChild(b);
  }
}

async function login(){
  const name = $("#loginName").value.trim();
  const code = $("#loginCode").value.trim();
  const hash = await sha256(code);
  let role = null;
  if(hash === DIARY_CODES.main && isMainName(name)) role = "main";
  else if(hash === DIARY_CODES.secondary && name && !isMainName(name)) role = "secondary";
  if(!role){ $("#loginError").textContent = "שם או קוד שגויים."; return; }
  session = {name: role === "main" ? "אורון" : name, role};
  setSession("diary", session);
  showApp();
}

function syncPhoto(row){
  const has = !!row.dataset.photo;
  const img = $(".entryPhotoPreview", row);
  img.hidden = !has; if(has) img.src = row.dataset.photoThumb || row.dataset.photo;
  $(".removePhoto", row).hidden = !has;
}

// One cascade entry row.
function addEntry(preset = {}){
  const row = document.createElement("div");
  row.className = "diary-entry entryRow";
  row.innerHTML = `
    <div class="diary-entry-summary">
      <span class="diary-entry-summary-text"></span>
      <button type="button" class="diary-edit-btn editEntry">ערוך</button>
      <button type="button" class="diary-remove-btn removeEntrySummary">מחק</button>
    </div>
    <div class="diary-photo-row">
      <label class="diary-photo-btn">📷 צרף / צלם תמונה
        <input class="entryPhoto" type="file" accept="image/*" capture="environment" hidden>
      </label>
      <img class="entryPhotoPreview" alt="תמונת משימה" hidden>
      <button type="button" class="diary-remove-btn removePhoto" hidden>הסר תמונה</button>
    </div>
    <div class="diary-cascade">
      <div class="diary-step diary-contractor-step"><label>1 · קבלן</label>
        <input type="hidden" class="contractor" value="${DEFAULT_CONTRACTOR}">
        <div class="contractorBox">
          <div class="diary-chips contractorChips" role="group" aria-label="קבלן"></div>
          <div class="diary-cscec-sub" hidden>
            <div class="diary-cscec-sub-title">CSCEC — אינפרא 1 או אינפרא 2?</div>
            <div class="diary-chips cscecInfraChips" role="group" aria-label="CSCEC אינפרא"></div>
          </div>
          <input class="contractorOther diary-other-input" placeholder="שם הקבלן" hidden>
        </div></div>
      <div class="diary-step"><label>2 · תחנה / כניסה</label>
        <input type="hidden" class="place" value="station">
        <div class="diary-chips placeChips" role="group" aria-label="תחנה או כניסה"></div>
        <input class="placeOther diary-other-input" placeholder="כתוב ידנית" hidden></div>
      <div class="diary-step"><label>3 · אזור</label>
        <input type="hidden" class="area" value="concourse">
        <div class="diary-chips areaChips" role="group" aria-label="אזור"></div>
        <input class="areaOther diary-other-input" placeholder="כתוב ידנית" hidden></div>
      <div class="diary-step sectionStep"><label class="sectionLabel">4 · מקטע</label>
        <input type="hidden" class="section" value="1"><div class="diary-chips diary-chips-small sectionChips" role="group" aria-label="מקטע"></div>
        <input class="sectionOther diary-other-input" placeholder="כתוב ידנית" hidden></div>
      <div class="diary-step"><label class="actionLabel">5 · פעולה</label>
        <input type="hidden" class="action" value="rebar"><div class="diary-chips actionChips" role="group" aria-label="פעולה"></div>
        <input class="actionOther diary-other-input" placeholder="כתוב ידנית" hidden></div>
    </div>
    <div class="diary-detail-foot">
      <span class="diary-count-label">פועלים</span>
      <span class="diary-stepper">
        <button type="button" class="diary-round-btn countMinus" aria-label="הפחת פועל">−</button>
        <input class="count diary-count-input" type="number" min="0" step="1" inputmode="numeric" value="${esc(preset.count ?? "")}" aria-label="מספר פועלים">
        <button type="button" class="diary-round-btn diary-round-plus countPlus" aria-label="הוסף פועל">+</button>
      </span>
      <button type="button" class="diary-remove-btn removeEntry">מחק</button>
    </div>
    <div class="diary-volume-row" hidden>
      <span class="diary-count-label">כמה קוב בטון?</span>
      <input class="volume diary-count-input" type="number" min="0" step="0.1" inputmode="decimal" placeholder="קוב" aria-label="כמות בטון בקוב">
      <span class="diary-count-label">קוב</span>
    </div>
    <div class="diary-volume-row diary-lab-row" hidden>
      <span class="diary-count-label">🧪 מעבדה — נוסף אוטומטית</span>
      <span class="diary-stepper">
        <button type="button" class="diary-round-btn labMinus" aria-label="הפחת איש מעבדה">−</button>
        <input class="labCount diary-count-input" type="number" min="0" step="1" inputmode="numeric" value="0" aria-label="מספר אנשי מעבדה">
        <button type="button" class="diary-round-btn diary-round-plus labPlus" aria-label="הוסף איש מעבדה">+</button>
      </span>
    </div>`;
  const place = $(".place", row), area = $(".area", row), section = $(".section", row),
        action = $(".action", row), contractor = $(".contractor", row);

  function renderLocation(){
    // Level 1: place. Switching place resets the area to that
    // place's first area (station -> קונקורס, entrance -> Base Slab),
    // unless switching between entrances, which keeps the area.
    renderChips($(".placeChips",row), PLACES.map(([v,he])=>[v,he]), place.value, v=>{
      const keepEntranceArea = v.startsWith("entrance") && place.value.startsWith("entrance")
        && AREAS.entrance.some(([x])=>x===area.value);
      place.value = v;
      if(!keepEntranceArea) area.value = areasFor(v)[0][0];
      renderLocation(); fillSections(); recalc();
    });
    // Level 2: area inside the chosen place (station areas differ
    // from entrance areas, exactly like QA).
    if(!areasFor(place.value).some(([x])=>x===area.value)) area.value = areasFor(place.value)[0][0];
    renderChips($(".areaChips",row), areasFor(place.value).map(([v,he])=>[v,he]), area.value, v=>{
      area.value=v; renderLocation(); fillSections(); recalc();
    });
    syncOthers();
  }
  function fillSections(){
    const max = SECTIONS[area.value];
    let opts;
    if(max){
      opts = Array.from({length:max},(_,i)=>[String(i+1), String(i+1)]).concat([["other","אחר"]]);
      if(!opts.some(([v])=>v===section.value)) section.value = "1";
    }else{
      opts = [["","ללא מקטע"],["other","אחר"]];
      if(section.value !== "other") section.value = "";
    }
    renderChips($(".sectionChips",row), opts, section.value, v=>{ section.value=v; fillSections(); recalc(); });
    // No numbered section here (entrance / columns / stairs...):
    // hide the whole step instead of showing "ללא מקטע".
    $(".sectionStep",row).hidden = !max && section.value !== "other";
    $(".sectionLabel",row).textContent = area.value==="sidewall" ? "4 · קיר" : "4 · מקטע";
    $(".actionLabel",row).textContent = $(".sectionStep",row).hidden ? "4 · פעולה" : "5 · פעולה";
    syncOthers();
  }
  function renderAction(){
    renderChips($(".actionChips",row), ACTIONS.map(([v,he])=>[v,he]), action.value, v=>{
      action.value=v; renderAction(); applyDefaultContractor(); syncOthers(); recalc();
    });
  }
  function renderContractor(){
    const isCscec = contractor.value===DEFAULT_CONTRACTOR || contractor.value===INFRA1;
    renderChips($(".contractorChips",row), contractorChipOptions(),
      isCscec ? "CSCEC" : contractor.value, v=>{
      if(v==="CSCEC"){
        // One contractor, two kinds of work: open the sub-window.
        // Default is always אינפרא 2; אינפרא 1 is one tap away.
        contractor.value = DEFAULT_CONTRACTOR;
        row.dataset.contractorManual = "1";
        renderContractor();
        $(".diary-cscec-sub",row).hidden = false;
        renderCscecInfra();
        syncOthers(); recalc();
        return;
      }
      contractor.value = v;
      row.dataset.contractorManual = "1";
      $(".diary-cscec-sub",row).hidden = true;
      renderContractor(); syncOthers(); recalc();
      if(v==="other") $(".contractorOther",row).focus();
    });
  }
  function renderCscecInfra(){
    renderChips($(".cscecInfraChips",row),
      [[DEFAULT_CONTRACTOR,"אינפרא 2"],[INFRA1,"אינפרא 1"]], contractor.value, v=>{
      contractor.value = v;
      row.dataset.contractorManual = "1";
      renderContractor(); renderCscecInfra(); syncOthers(); recalc();
      closeContractorBox();
    });
  }
  // Contractor is step 1 and always visible; only the CSCEC
  // אינפרא 1/2 sub-window opens and closes.
  function closeContractorBox(){
    $(".diary-cscec-sub",row).hidden = true;
  }
  row._renderContractor = renderContractor;
  function syncOthers(){
    $(".placeOther", row).hidden = place.value !== "other";
    $(".areaOther", row).hidden = area.value !== "other";
    $(".sectionOther", row).hidden = section.value !== "other";
    $(".actionOther", row).hidden = action.value !== "other";
    $(".contractorOther", row).hidden = contractor.value !== "other";
    const needsLab = entryNeedsLab(action.value, $(".actionOther",row).value);
    $(".diary-volume-row:not(.diary-lab-row)", row).hidden = !needsLab;
    $(".diary-lab-row", row).hidden = !needsLab;
    // Auto-add one lab worker, unless the user already set the
    // lab count by hand (including deliberately setting it to 0).
    if(needsLab && row.dataset.labManual !== "1" &&
       !(parseInt($(".labCount",row).value||"0",10)>0))
      $(".labCount",row).value = 1;
  }
  $(".contractorOther",row).addEventListener("input", renderContractor);
  $(".actionOther",row).addEventListener("input", syncOthers);
  // Default contractor: Infra 2, except waterproofing / slurry repairs
  // which belong to Infra 1. A manual contractor choice wins afterwards.
  function applyDefaultContractor(){
    if(row.dataset.contractorManual === "1") { renderContractor(); return; }
    contractor.value = INFRA1_ACTIONS.has(action.value) ? INFRA1 : DEFAULT_CONTRACTOR;
    renderContractor();
    syncOthers();
  }

  const countInput = $(".count", row);
  $(".countPlus", row).onclick = () => { countInput.value = (parseInt(countInput.value||"0",10)||0)+1; recalc(); };
  $(".countMinus", row).onclick = () => { countInput.value = Math.max(0,(parseInt(countInput.value||"0",10)||0)-1); recalc(); };
  const labInput = $(".labCount", row);
  $(".labPlus", row).onclick = () => { row.dataset.labManual="1"; labInput.value = (parseInt(labInput.value||"0",10)||0)+1; recalc(); };
  $(".labMinus", row).onclick = () => { row.dataset.labManual="1"; labInput.value = Math.max(0,(parseInt(labInput.value||"0",10)||0)-1); recalc(); };
  labInput.addEventListener("input", ()=>{ row.dataset.labManual="1"; });
  $(".removeEntry", row).onclick = () => { if(confirm("למחוק את שורת העבודה?")){ row.remove(); recalc(); } };
  $(".entryPhoto", row).addEventListener("change", async ev=>{
    const file = ev.target.files?.[0]; if(!file) return;
    try{
      const pair = await photoPairToDataUrls(file);
      row.dataset.photo = pair.photo; row.dataset.photoThumb = pair.thumb;
      $("#formError").textContent = "";
    }catch(e){ $("#formError").textContent = e.message; ev.target.value=""; return; }
    syncPhoto(row); recalc();
  });
  $(".removePhoto", row).onclick = ()=>{ delete row.dataset.photo; delete row.dataset.photoThumb; $(".entryPhoto",row).value=""; syncPhoto(row); recalc(); };
  row.addEventListener("input", recalc);

  // Compact one-line summary in the list; the full cascade lives
  // only inside the modal, so the page stays short.
  function renderEntrySummary(){
    const e = readEntry(row);
    $(".diary-entry-summary-text",row).textContent =
      `${e.locationLabel} · ${e.work}${e.volume?` · ${e.volume} קוב`:""}${e.labCount?` · 🧪 מעבדה ${e.labCount}`:""}${e.photo?" · 📷":""} · ${e.contractor} · ${e.count} פועלים`;
  }
  row._renderSummary = renderEntrySummary;
  $(".editEntry",row).onclick = () => openEntryModal(row, false);
  $(".removeEntrySummary",row).onclick = () => { if(confirm("למחוק את שורת העבודה?")){ row.remove(); recalc(); } };
  // Snapshot so closing the modal without saving reverts an edit.
  row._snapshot = () => ({
    place:place.value, area:area.value, section:section.value,
    action:action.value, contractor:contractor.value,
    contractorManual:row.dataset.contractorManual||"",
    count:countInput.value, volume:$(".volume",row).value, photo:row.dataset.photo||"", photoThumb:row.dataset.photoThumb||"",
    labCount:$(".labCount",row).value, labManual:row.dataset.labManual||"",
    placeOther:$(".placeOther",row).value, areaOther:$(".areaOther",row).value,
    sectionOther:$(".sectionOther",row).value, actionOther:$(".actionOther",row).value,
    contractorOther:$(".contractorOther",row).value
  });
  row._restore = st => {
    place.value=st.place; area.value=st.area; section.value=st.section;
    action.value=st.action; contractor.value=st.contractor;
    if(st.contractorManual) row.dataset.contractorManual=st.contractorManual;
    else delete row.dataset.contractorManual;
    countInput.value=st.count; $(".volume",row).value=st.volume||""; if(st.photo) row.dataset.photo=st.photo; else delete row.dataset.photo; if(st.photoThumb) row.dataset.photoThumb=st.photoThumb; else delete row.dataset.photoThumb; syncPhoto(row);
    $(".labCount",row).value=st.labCount||"0";
    if(st.labManual) row.dataset.labManual=st.labManual; else delete row.dataset.labManual;
    $(".placeOther",row).value=st.placeOther; $(".areaOther",row).value=st.areaOther;
    $(".sectionOther",row).value=st.sectionOther; $(".actionOther",row).value=st.actionOther;
    $(".contractorOther",row).value=st.contractorOther;
    renderLocation(); fillSections(); renderAction(); renderContractor();
    closeContractorBox(); syncOthers(); renderEntrySummary();
  };

  if(preset.placeOther) $(".placeOther",row).value = preset.placeOther;
  if(preset.areaOther) $(".areaOther",row).value = preset.areaOther;
  if(preset.sectionOther) $(".sectionOther",row).value = preset.sectionOther;
  if(preset.actionOther) $(".actionOther",row).value = preset.actionOther;
  if(preset.volume) $(".volume",row).value = preset.volume;
  // A saved lab count (even 0) is a deliberate value: keep it and
  // do not let the auto-add override it when the diary reopens.
  if(preset.labCount !== undefined && preset.labCount !== null){
    $(".labCount",row).value = preset.labCount;
    row.dataset.labManual = "1";
  }
  if(preset.photo){ row.dataset.photo = preset.photo; if(preset.photoThumb) row.dataset.photoThumb=preset.photoThumb; syncPhoto(row); }
  if(preset.place) place.value = preset.place;
  if(preset.area) area.value = preset.area;
  if(preset.section) section.value = String(preset.section);
  if(preset.action) action.value = preset.action;
  renderLocation();
  fillSections();
  renderAction();
  applyDefaultContractor();
  if(preset.contractor){
    const pc = normalizeContractor(preset.contractor);
    if(pc==="אלקטרה"){ contractor.value = DEFAULT_CONTRACTOR; }
    else if(CONTRACTORS.includes(pc)) contractor.value = pc;
    else { contractor.value = "other"; $(".contractorOther",row).value = pc; }
    if(preset.contractorManual) row.dataset.contractorManual = "1";
    renderContractor();
  }
  syncOthers();
  $("#entries").appendChild(row);
  renderEntrySummary();
  return row;
}

// ===== Entry modal: all work actions in a sheet, save closes =====
let entryModalState = null; // {row, isNew, snapshot, placeholder}
function syncModalLock(){
  const open = !$("#entryModal").hidden || !$("#equipmentModal").hidden;
  document.body.classList.toggle("diary-modal-open", open);
}
function openEntryModal(row, isNew){
  if(entryModalState) return;
  const placeholder = document.createComment("entry");
  row.parentNode.insertBefore(placeholder, row);
  entryModalState = {row, isNew, snapshot:row._snapshot(), placeholder};
  $("#entryModalTitle").textContent = isNew ? "הוסף שורת עבודה" : "ערוך שורת עבודה";
  $("#entryModalError").textContent = "";
  row.classList.add("in-modal");
  $("#entryModalSlot").appendChild(row);
  $("#entryModal").hidden = false;
  syncModalLock();
  $(".diary-modal-sheet", $("#entryModal")).focus();
  recalc();
}
function closeEntryModal(){
  $("#entryModal").hidden = true;
  entryModalState = null;
  syncModalLock();
  recalc();
}
function saveEntryModal(openAnother){
  if(!entryModalState) return;
  const {row, placeholder} = entryModalState;
  const count = parseInt($(".count",row).value||"0",10)||0;
  if(count<=0){
    $("#entryModalError").textContent = "יש למלא מספר פועלים.";
    $(".count",row).focus();
    return;
  }
  row.classList.remove("in-modal");
  placeholder.replaceWith(row);
  row._renderSummary();
  closeEntryModal();
  if(openAnother) openEntryModal(createNextEntry(), true);
}
function cancelEntryModal(){
  if(!entryModalState) return;
  const {row, isNew, snapshot, placeholder} = entryModalState;
  row.classList.remove("in-modal");
  if(isNew){ row.remove(); placeholder.remove(); }
  else { row._restore(snapshot); placeholder.replaceWith(row); }
  closeEntryModal();
}
function createNextEntry(){
  // New row copies the previous saved row and advances the section.
  const rows = $$("#entries .entryRow");
  const last = rows[rows.length-1];
  if(!last) return addEntry();
  const prev = readEntry(last);
  const max = SECTIONS[prev.area];
  const n = parseInt(prev.section,10);
  return addEntry({place:prev.place, area:prev.area, action:prev.action,
    section: max && n ? String(Math.min(max, n+1)) : prev.section});
}

function readEntry(row){
  const place = $(".place", row).value, area = $(".area", row).value,
        section = $(".section", row).value, action = $(".action", row).value,
        contractorSel = $(".contractor", row).value;
  const manual = sel => $(sel, row).value.trim();
  const placeHe = place==="other" ? (manual(".placeOther")||"אחר") : labelOf(PLACES, place, true);
  const placeEn = place==="other" ? (manual(".placeOther")||"Other") : labelOf(PLACES, place, false);
  const areaHe = area==="other" ? (manual(".areaOther")||"אחר") : labelOf(areasFor(place), area, true);
  const areaEn = area==="other" ? (manual(".areaOther")||"Other") : labelOf(areasFor(place), area, false);
  const sectionHe = section==="other" ? (manual(".sectionOther")||"אחר") : (section ? `${area==="sidewall"?"קיר":"מקטע"} ${section}` : "");
  const sectionEn = section==="other" ? (manual(".sectionOther")||"Other") : (section ? `${area==="sidewall"?"Wall":"Section"} ${section}` : "");
  const actionHe = action==="other" ? (manual(".actionOther")||"אחר") : labelOf(ACTIONS, action, true);
  const actionEn = action==="other" ? (manual(".actionOther")||"Other") : labelOf(ACTIONS, action, false);
  const contractor = contractorSel==="other" ? (manual(".contractorOther")||"אחר") : contractorSel;
  const locationHe = [placeHe, areaHe, sectionHe].filter(Boolean).join(" · ");
  const locationEn = [placeEn, areaEn, sectionEn].filter(Boolean).join(" · ");
  // Legacy-compatible location code, e.g. station_concourse_3.
  const location = place==="station" && section && section!=="other" ? `station_${area}_${section}`
    : place==="station" ? `station_${area}` : `${place}_${area}`;
  return {
    place, area, section, action, contractor,
    placeOther: manual(".placeOther"), areaOther: manual(".areaOther"),
    sectionOther: manual(".sectionOther"), actionOther: manual(".actionOther"),
    contractorOther: manual(".contractorOther"),
    placeLabel: placeHe, areaLabel: areaHe, sectionLabel: sectionHe,
    location, locationLabel: locationHe, locationLabelEn: locationEn,
    work: actionHe, workEn: actionEn,
    volume: entryNeedsLab(action, manual(".actionOther")) ? (parseFloat($(".volume", row).value)||0) : 0,
    labCount: entryNeedsLab(action, manual(".actionOther"))
      ? Math.max(0, parseInt($(".labCount", row).value || "0", 10) || 0) : 0,
    photo: row.dataset.photo || "", photoThumb: row.dataset.photoThumb || "",
    count: Math.max(0, parseInt($(".count", row).value || "0", 10) || 0)
  };
}

// ===== Equipment: modal sheet, compact summary rows =====
// Tapping a tile opens a modal (location / quantity 1-6 / crane
// owner) instead of pushing the page down. Save closes the modal
// and adds a NEW row; tapping the same tile again adds another
// row (e.g. forklifts in two locations, or one crane ordered by
// CSCEC and another by Electra the same day). Only the row's
// "ערוך" button edits an existing row.
function renderEquipmentRow(row){
  const type=$(".eqType",row).value, loc=$(".eqLoc",row).value;
  const qty=parseInt(row.dataset.quantity||"1",10)||1;
  $(".diary-equipment-summary-text",row).textContent =
    `${EQUIPMENT_ICONS[type]||"🚜"} ${labelOf(EQUIPMENT,type)}${qty>1?` ×${qty}`:""} · ${labelOf(EQUIPMENT_LOCATIONS,loc)}`
    + (row.dataset.owner?` · הזמין: ${row.dataset.owner}`:"")
    + (type==="crane"?` · מפעיל מנוף ×${qty} (נספר בעובדים)`:"");
}
function addEquipmentRow(type="forklift", location="station", quantity=1, owner=""){
  const row=document.createElement("div"); row.className="diary-equipment-row equipmentRow";
  row.innerHTML=`<span class="diary-equipment-summary-text"></span>
    <input type="hidden" class="eqType" value="${esc(type)}">
    <input type="hidden" class="eqLoc" value="${esc(location)}">
    <button type="button" class="diary-edit-btn editEquipment">ערוך</button>
    <button type="button" class="diary-remove-btn removeEquipment">מחק</button>`;
  row.dataset.quantity = quantity;
  row.dataset.owner = type==="crane" ? owner : "";
  $(".editEquipment",row).onclick=()=>openEquipmentModal({
    type:$(".eqType",row).value, location:$(".eqLoc",row).value,
    quantity:parseInt(row.dataset.quantity||"1",10)||1,
    owner:row.dataset.owner||"", editingRow:row});
  $(".removeEquipment",row).onclick=()=>{ if(confirm("למחוק את שורת הציוד?")){ row.remove(); recalc(); } };
  $("#equipment").appendChild(row);
  renderEquipmentRow(row);
  return row;
}

let eqModalState = null; // {type, location, quantity, owner, editingRow}
function renderEqModal(){
  const st = eqModalState; if(!st) return;
  $("#eqModalTitle").textContent =
    `${EQUIPMENT_ICONS[st.type]||"🚜"} ${labelOf(EQUIPMENT,st.type)}`;
  renderChips($("#eqModalLocChips"),
    EQUIPMENT_LOCATIONS.map(([v,he])=>[v,he]), st.location,
    v=>{ st.location=v; renderEqModal(); });
  const qtyBox=$("#eqModalQtyChips"); qtyBox.innerHTML="";
  for(let i=1;i<=MAX_QTY;i++){
    const b=document.createElement("button");
    b.type="button"; b.textContent=i;
    b.className="diary-qty-chip"+(i===st.quantity?" active":"");
    b.onclick=()=>{ st.quantity=i; renderEqModal(); };
    qtyBox.appendChild(b);
  }
  $("#eqModalOwnerWrap").hidden = st.type!=="crane";
  if(st.type==="crane"){
    const box=$("#eqModalOwnerChips"); box.innerHTML="";
    for(const [v,he] of CRANE_OWNERS){
      const b=document.createElement("button");
      b.type="button"; b.textContent=he;
      b.className="diary-qty-chip diary-owner-chip"+(v===st.owner?" active":"");
      b.onclick=()=>{ st.owner=v; $("#eqModalError").textContent=""; renderEqModal(); };
      box.appendChild(b);
    }
  }
}
function openEquipmentModal({type, location="station", quantity=1, owner="", editingRow=null}){
  eqModalState = {type, location, quantity, owner, editingRow};
  $("#eqModalError").textContent="";
  renderEqModal();
  $("#equipmentModal").hidden=false;
  syncModalLock();
  $(".diary-modal-sheet", $("#equipmentModal")).focus();
}
function closeEquipmentModal(){
  $("#equipmentModal").hidden=true;
  eqModalState=null;
  syncModalLock();
  recalc();
}
function saveEquipmentModal(){
  const st=eqModalState; if(!st) return;
  if(st.type==="crane" && !st.owner){
    $("#eqModalError").textContent="למנוף חובה לבחור מי הזמין אותו — CSCEC או אלקטרה.";
    return;
  }
  // Multiple rows of the same type are allowed (different
  // location and/or crane owner), so never merge into an
  // existing row. Only an explicit "ערוך" updates its row.
  const row = st.editingRow ||
    addEquipmentRow(st.type, st.location, st.quantity, st.owner);
  $(".eqLoc",row).value=st.location;
  row.dataset.quantity=st.quantity;
  row.dataset.owner=st.type==="crane"?st.owner:"";
  row.classList.remove("diary-invalid");
  renderEquipmentRow(row);
  clearSaveError();
  $("#formError").textContent = "";
  closeEquipmentModal();
  row.classList.add("diary-flash");
  setTimeout(()=>row.classList.remove("diary-flash"),900);
}
function renderEquipmentQuick(){
  const box=$("#equipmentQuick"); if(!box || box.children.length) return;
  EQUIPMENT.forEach(([v,he],i)=>{
    const b=document.createElement("button");
    b.type="button"; b.className="diary-equipment-quick-btn eq-color-"+i;
    b.innerHTML=`<span aria-hidden="true">${EQUIPMENT_ICONS[v]||"🚜"}</span> ${he}`;
    b.onclick=()=>{
      // Always a fresh row: do not prefill from (or edit) a row
      // already saved for this type.
      openEquipmentModal({type:v});
    };
    box.appendChild(b);
  });
}

function readForm(){
  const entries = $$("#entries .entryRow, #entryModalSlot .entryRow").map(readEntry).filter(e=>e.count>0);
  // Group by contractor for the message / history / CSV (legacy shape).
  const byContractor = new Map();
  for(const e of entries){
    if(!byContractor.has(e.contractor)) byContractor.set(e.contractor, {name:e.contractor, details:[], total:0});
    const c = byContractor.get(e.contractor);
    c.details.push(e); c.total += e.count;
  }
  const labTotal = entries.reduce((s,e)=>s+(e.labCount||0),0);
  if(labTotal>0){
    // Lab manpower as its own line, one detail per casting/filling
    // row, so the message / history / exports show where it was.
    byContractor.set(LAB_CONTRACTOR, {name:LAB_CONTRACTOR, total:labTotal,
      details: entries.filter(e=>e.labCount>0).map(e=>({...e,
        contractor:LAB_CONTRACTOR, action:"lab_test",
        work:"בדיקות מעבדה", workEn:"Lab tests",
        count:e.labCount, volume:0, photo:"", autoLab:true}))});
  }
  const equipment = $$("#equipment .equipmentRow").map(row=>({
    type:$(".eqType",row).value, location:$(".eqLoc",row).value,
    quantity: Math.min(MAX_QTY, Math.max(1, parseInt(row.dataset.quantity||"1",10)||1)),
    ...( $(".eqType",row).value==="crane" ? {owner: row.dataset.owner||""} : {} )
  }));
  const craneOperatorTotal = craneOperatorTotalOf(equipment);
  if(craneOperatorTotal>0){
    byContractor.set(CRANE_OPERATOR_CONTRACTOR, {name:CRANE_OPERATOR_CONTRACTOR,
      total:craneOperatorTotal, details:craneOperatorDetails(equipment)});
  }
  const contractors = [...byContractor.values()];
  // Admin reads presence/notes from the screen. Secondary: presence
  // and existing notes/Aconex come from the preserved copy (never
  // shown), and the simple note field only appends their own note.
  const staffPresence = isAdmin()
    ? staffPresenceFromNames($$(".staffPresence:checked").map(x=>x.value))
    : staffPresenceFromNames((preservedAdminFields.staffPresence||[]).map(x=>x.name));
  const staff = staffPresence.length;
  const subcontractorTotal = entries.reduce((s,e)=>s+e.count,0) + labTotal + craneOperatorTotal;
  const notes = isAdmin()
    ? $("#notes").value.trim()
    : mergeSecondaryNote(preservedAdminFields.notes, $("#notes").value, session?.name);
  return {
    date: $("#date").value, shift: $("#shift").value,
    entries, contractors, equipment, inspectors, notes, aconex: readAconex(),
    staffPresence, staffTemplate: staff, subcontractorTotal, labTotal, craneOperatorTotal, electraTotal: staff,
    total: subcontractorTotal+staff,
    savedBy: session.name, savedAt: new Date().toISOString()
  };
}

function recalc(){
  const d = readForm();
  $("#grandTotal").textContent = d.total;
  if($("#summarySubcontractors")) $("#summarySubcontractors").textContent = d.subcontractorTotal;
  if($("#summaryElectra")) $("#summaryElectra").textContent = d.electraTotal;
  if($("#summaryCraneOperators")) $("#summaryCraneOperators").textContent = d.craneOperatorTotal||0;
  if($("#anatSummary")) $("#anatSummary").textContent = buildAnatSummary(d);
  if($("#aconexRemarksEn")) $("#aconexRemarksEn").textContent = isAdmin() ? buildAconexRemarksEn(d) : "";
  if($("#aconexFieldsEn")) $("#aconexFieldsEn").textContent = isAdmin() ? buildAconexFieldsEn(d) : "";
  if($("#aconexStatus")) $("#aconexStatus").textContent = !isAdmin() ? "" :
    (d.aconex.catalogNumber ? `מספר קטלוג: ${d.aconex.catalogNumber}` : "ממתין למספר הקטלוג");
  $("#inspectors").textContent = inspectors;
  if($("#summaryInspectors")) $("#summaryInspectors").textContent = inspectors;
  if($("#summaryEquipment")) $("#summaryEquipment").textContent =
    (d.equipment||[]).reduce((s,eq)=>s+(eq.quantity||1),0);
  if($("#entriesEmpty")) $("#entriesEmpty").hidden = $$("#entries .entryRow").length>0;
  if($("#equipmentEmpty")) $("#equipmentEmpty").hidden = $$("#equipment .equipmentRow").length>0;
  const msg = buildMessage(d);
  $("#message").textContent = msg;
  $("#waBtn").href = "https://wa.me/?text=" + encodeURIComponent(msg);
  persistDiaryDraft();
}

// סיכום לענת — יוצא אוטומטית, אין צורך להעתיק. ארבע שורות בלבד.
function buildAnatSummary(d){
  const eqTotal=(d.equipment||[]).reduce((s,eq)=>s+(eq.quantity||1),0);
  return [
    `עובדי אלקטרה: ${d.electraTotal||0}`,
    `עובדי קבלני משנה: ${d.subcontractorTotal||0}`,
    `ציוד / צמ״ה: ${eqTotal}`,
    `פקחי תנועה: ${d.inspectors||0}`
  ].join("\n");
}
function buildMessage(d){
  const he = lang === "he";
  const shiftLabel = d.shift==="night" ? (he?"לילה":"Night shift") : (he?"בוקר":"Day shift");
  const lines = [he ? `יומן עבודה — תת״ק קפלן — ${fmtDate(d.date)} — ${shiftLabel}`
                    : `Daily work log — Kaplan UGS — ${fmtDate(d.date)} — ${shiftLabel}`];
  for(const c of d.contractors){
    if(!c.total) continue;
    lines.push(`${c.name}: ${c.total}`);
    for(const det of c.details){
      const loc = he ? (det.locationLabel||det.location) : (det.locationLabelEn||det.location);
      const work = he ? det.work : (det.workEn||det.work);
      const vol = (det.volume ? (he?` — ${det.volume} קוב`:` — ${det.volume} m³`) : "") + ((det.photo||det.hasPhoto) ? " 📷" : "");
      lines.push(`  • ${loc}${work?` — ${work}`:""}${vol}: ${det.count}`);
    }
  }
  if(d.equipment?.length){
    lines.push(he ? "ציוד:" : "Equipment:");
    for(const eq of d.equipment){
      const t=EQUIPMENT.find(([v])=>v===eq.type)||EQUIPMENT[0];
      const loc=EQUIPMENT_LOCATIONS.find(([v])=>v===eq.location)||EQUIPMENT_LOCATIONS[0];
      const qty = eq.quantity && eq.quantity>1 ? ` ×${eq.quantity}` : "";
      const owner = eq.owner ? (he?` (הזמין: ${eq.owner})`:` (ordered by: ${eq.owner})`) : "";
      lines.push(`  • ${he?t[1]:t[2]}${qty} — ${he?loc[1]:loc[2]}${owner}`);
    }
  }
  if(isAdmin() && d.staffPresence?.length){
    lines.push(he ? `עובדי אלקטרה נוכחים: ${d.electraTotal}` : `Electra staff present: ${d.electraTotal}`);
    for(const x of d.staffPresence) lines.push(he ? `  • ${x.name} — ${x.role}` : `  • ${x.nameEn} — ${x.roleEn}`);
  }
  lines.push(he ? `פקחי תנועה: ${d.inspectors}` : `Traffic inspectors: ${d.inspectors}`);
  const eqTotal=(d.equipment||[]).reduce((s,eq)=>s+(eq.quantity||1),0);
  lines.push(he ? "סיכום ברור:" : "Clear summary:");
  lines.push(he ? `  • קבלני משנה: ${d.subcontractorTotal}` : `  • Subcontractors: ${d.subcontractorTotal}`);
  for(const c of d.contractors) if(c.total && c.name!==CRANE_OPERATOR_CONTRACTOR) lines.push(he ? `    - ${c.total} פועלים של ${c.name}` : `    - ${c.total} workers — ${c.name}`);
  if(d.labTotal) lines.push(he ? `  • מעבדה: ${d.labTotal}` : `  • Lab: ${d.labTotal}`);
  if(d.craneOperatorTotal) lines.push(he ? `  • מפעילי מנוף: ${d.craneOperatorTotal}` : `  • Crane operators: ${d.craneOperatorTotal}`);
  lines.push(he ? `  • עובדי אלקטרה: ${d.electraTotal}` : `  • Electra staff: ${d.electraTotal}`);
  lines.push(he ? `  • פקחי תנועה: ${d.inspectors}` : `  • Traffic inspectors: ${d.inspectors}`);
  lines.push(he ? `  • צמ״ה / ציוד: ${eqTotal}` : `  • Equipment: ${eqTotal}`);
  lines.push(he ? `סה״כ פועלים ועובדי אלקטרה: ${d.total}` : `Total workers and Electra staff: ${d.total}`);
  if(isAdmin() && d.notes) lines.push((he?"הערות: ":"Notes: ") + d.notes);
  return lines.join("\n");
}

// Save-error visibility (28/12/2026): #formError is mid-page while the
// save button is in the fixed bottom bar, so a blocked save could look
// like nothing happened (Subi could not save and did not see why).
// Every validate()/save failure also shows a bold banner directly
// above the save button. Mandatory-field rules are unchanged.
function showSaveError(message, action = "לא נשמר"){
  const text = String(message || "").trim();
  $("#formError").textContent = text;
  const banner = $("#saveError");
  if(!text){ clearSaveError(); return; }
  if(banner){
    banner.textContent = text.startsWith("השמירה")
      ? "⚠️ " + text
      : `⚠️ ${action} — ${text}`;
    banner.hidden = false;
    banner.classList.remove("show");
    void banner.offsetWidth; // restart the entrance animation
    banner.classList.add("show");
  }
  document.body.classList.add("diary-save-error-shown");
  // Crane-owner validation opens the equipment modal over the bottom
  // bar, so repeat the reason inside the modal too.
  if(!$("#equipmentModal")?.hidden && $("#eqModalError"))
    $("#eqModalError").textContent = text;
  if(navigator.vibrate) navigator.vibrate([80, 40, 80]);
}
function clearSaveError(){
  const banner = $("#saveError");
  if(banner){ banner.hidden = true; banner.textContent = ""; banner.classList.remove("show"); }
  document.body.classList.remove("diary-save-error-shown");
}

// Mandatory fields: traffic inspectors, and crane owner when a crane
// is listed. Returns an error string, or "" when valid.
function validate(d){
  if(!d.date) return "חסר תאריך.";
  if(!d.entries.length) return "יש למלא לפחות שורת עבודה אחת עם מספר פועלים.";
  const craneRow = $$("#equipment .equipmentRow").find(r=>$(".eqType",r).value==="crane" && !r.dataset.owner);
  if(craneRow){
    craneRow.classList.add("diary-invalid");
    openEquipmentModal({type:"crane", location:$(".eqLoc",craneRow).value,
      quantity:parseInt(craneRow.dataset.quantity||"1",10)||1,
      owner:"", editingRow:craneRow});
    return "למנוף חובה לבחור מי הזמין אותו — CSCEC או אלקטרה.";
  }
  if(!inspectors){
    const card = $("#inspectorsCard");
    card.classList.add("diary-invalid");
    card.scrollIntoView({behavior:"smooth", block:"center"});
    return "חובה למלא מספר פקחי תנועה.";
  }
  return "";
}

async function loadDiaries(){
  const rows = await Store.list("diary", {since: rangeSince(diaryRangeDays)});
  diaries = rows.filter(r=>r.kind==="diary").map(r=>({id:r.id, ...r.payload}));
  if(editingDiaryId && !isAdmin()){
    const current = diaries.find(x=>x.id===editingDiaryId);
    if(current) preservedAdminFields = { notes:current.notes||"",
      staffPresence:diarySummaryData(current).staffPresence||[],
      aconex:normalizeAconex(current.aconex, current.date) };
  }
  renderHistory();
}

function equipmentLabel(eq){
  const t=EQUIPMENT.find(([v])=>v===eq.type);
  const loc=EQUIPMENT_LOCATIONS.find(([v])=>v===eq.location);
  return (t?t[1]:eq.type) + (eq.quantity>1?` ×${eq.quantity}`:"")
    + " — " + (loc?loc[1]:eq.location) + (eq.owner?` (הזמין: ${eq.owner})`:"")
    + (eq.type==="crane"?` · מפעיל מנוף ×${eq.quantity||1}`:"");
}

// Activities must be visible in saved diaries, not buried under the
// Anat summary. Legacy entries may carry only codes (place/area/
// section/action) without Hebrew labels, so derive the labels here.
function entryLocationLabel(e){
  if(e.locationLabel) return e.locationLabel;
  const placeHe = e.place==="other" ? (e.placeOther||e.placeLabel||"אחר") : labelOf(PLACES, e.place||"", true);
  const areaHe = e.area==="other" ? (e.areaOther||e.areaLabel||"אחר")
    : labelOf(areasFor(e.place||"station"), e.area||"", true);
  const sectionHe = e.section==="other" ? (e.sectionOther||e.sectionLabel||"אחר")
    : (e.section ? `${e.area==="sidewall"?"קיר":"מקטע"} ${e.section}` : (e.sectionLabel||""));
  const parts=[placeHe||e.placeLabel, areaHe||e.areaLabel, sectionHe].filter(Boolean);
  return parts.length ? parts.join(" · ") : (e.location||"");
}
function entryWorkLabel(e){
  if(e.work) return e.work;
  if(e.action==="other") return e.actionOther||"אחר";
  return labelOf(ACTIONS, e.action||"", true) || "";
}
function entryActivityText(e){
  // e.g. "3 פועלים בקונקורס · מקטע 1 — ברזל (CSCEC אינפרא 2)"
  const loc=entryLocationLabel(e), work=entryWorkLabel(e);
  const lab = labCountOf(e);
  return `${e.count||0} פועלים${loc?` ב${loc}`:""}${work?` — ${work}`:""}${e.volume?` · ${e.volume} קוב`:""}${lab?` · 🧪 מעבדה ${lab}`:""}${e.contractor?` (${e.contractor})`:""}`;
}
function diaryActivities(d){
  return (diarySummaryData(d).entries||[]).filter(e=>(e.count||0)>0);
}

function diarySummaryData(d){
  const entries=(d.entries?.length?d.entries:(d.contractors||[]).flatMap(c=>(c.details||[]).map(det=>({...det,contractor:c.name}))))
    .filter(e=>e.contractor!=="אלקטרה" && !e.autoLab && !e.autoCraneOperator);
  const labTotal = entries.reduce((s,e)=>s+labCountOf(e),0) || d.labTotal || 0;
  // Crane operators are derived from equipment quantity only — never
  // from a stored total — so a saved diary edited and re-saved counts
  // each crane once, and legacy diaries with a crane show the operator.
  const craneOperatorTotal = craneOperatorTotalOf(d.equipment);
  const subcontractorTotal =
    entries.reduce((s,e)=>s+(e.count||0),0) + labTotal + craneOperatorTotal;
  let staffPresence=d.staffPresence||[];
  if(!staffPresence.length && d.staffTemplate) staffPresence=STAFF.map(([name,role,nameEn,roleEn])=>({name,role,nameEn,roleEn}));
  let contractors=(d.contractors||[]).filter(c=>c.name!=="אלקטרה");
  if(!contractors.length && entries.length){
    const by=new Map();
    for(const e of entries){
      if(!by.has(e.contractor)) by.set(e.contractor,{name:e.contractor,details:[],total:0});
      const c=by.get(e.contractor); c.details.push(e); c.total+=e.count||0;
    }
    contractors=[...by.values()];
  }
  // Drop any stored crane-operator line and rebuild it from equipment,
  // so it appears exactly once however the diary was saved.
  contractors = contractors.filter(c=>c.name!==CRANE_OPERATOR_CONTRACTOR);
  if(craneOperatorTotal>0){
    contractors=[...contractors, {name:CRANE_OPERATOR_CONTRACTOR, total:craneOperatorTotal,
      details:craneOperatorDetails(d.equipment)}];
  }
  if(labTotal>0 && !contractors.some(c=>c.name===LAB_CONTRACTOR) && entries.some(e=>labCountOf(e)>0)){
    contractors=[...contractors, {name:LAB_CONTRACTOR, total:labTotal,
      details: entries.filter(e=>labCountOf(e)>0).map(e=>({...e,
        contractor:LAB_CONTRACTOR, action:"lab_test",
        work:"בדיקות מעבדה", workEn:"Lab tests",
        count:labCountOf(e), volume:0, photo:"", photoThumb:"", autoLab:true}))}];
  }
  return {...d, entries, contractors, subcontractorTotal, labTotal, craneOperatorTotal, staffPresence, electraTotal:staffPresence.length,
    total:subcontractorTotal+staffPresence.length};
}
const diaryPhotoFull = new Map();
function renderHistory(){
  $("#historyCard").hidden = !historyOpen;
  if($("#exportBtn")) $("#exportBtn").hidden = !isAdmin();
  if($("#anatExcelBtn")) $("#anatExcelBtn").hidden = !isAdmin();
  if(!$("#diaryRange")){
    const sel=document.createElement("select"); sel.id="diaryRange"; sel.setAttribute("aria-label","טווח יומנים");
    sel.innerHTML=`<option value="7">שבוע אחרון</option><option value="30">חודש אחרון</option><option value="0">כל היומנים</option>`;
    sel.value=String(diaryRangeDays);
    sel.onchange=async()=>{ diaryRangeDays=Number(sel.value); try{await loadDiaries();}catch(e){$("#formError").textContent=e.message;} };
    $("#historySearch")?.before(sel);
  }
  const q = historyQuery.trim();
  const visible = diaries.filter(raw=>{
    if(!q) return true;
    const d=diarySummaryData(raw);
    const hay=[fmtDate(d.date), d.date, d.shift==="night"?"לילה":"בוקר", d.savedBy||"",
      ...(d.entries||[]).flatMap(e=>[e.contractor||"", e.locationLabel||e.location||"", e.work||""]),
      `גרסה ${diaryVersionOf(d)}`, diaryStateLabel(d),
      ...(isAdmin() ? (d.staffPresence||[]).map(x=>x.name) : [])].join(" ");
    return hay.includes(q);
  });
  const countEl=$("#historyCount");
  if(countEl) countEl.textContent = q
    ? `${visible.length} מתוך ${diaries.length} יומנים`
    : diaries.length===1 ? "יומן אחד" : `${diaries.length} יומנים`;
  updateHome();
  diaryPhotoFull.clear();
  visible.forEach(raw=>diaryActivities(diarySummaryData(raw)).forEach((e,i)=>{ e.id = raw.id+"-"+i; if(e.photo) diaryPhotoFull.set(e.id,e.photo); }));
  $("#history").innerHTML = visible.length ? visible.map(raw=>{
    const d=diarySummaryData(raw);
    const eqTotal=(d.equipment||[]).reduce((s,eq)=>s+(eq.quantity||1),0);
    const isOpen = expandedDiaryId===d.id;
    const isEditing = editingDiaryId===d.id;
    const stat=(num,label)=>`<span class="diary-history-stat"><strong>${num}</strong><small>${label}</small></span>`;
    return `<article class="diary-history-item${isOpen?" expanded":""}${isEditing?" editing":""}" data-diary-card="${d.id}">
    <button type="button" class="diary-history-head" data-expand="${d.id}" aria-expanded="${isOpen}">
      <span class="diary-history-head-main">
        <strong class="diary-history-date">${fmtDate(d.date)} · ${d.shift==="night"?"🌙 לילה":"☀️ בוקר"}</strong>
        <span class="diary-history-total">סה״כ ${d.total} עובדים</span>
        <span class="diary-state-pill ${isDiaryOpen(d)?"open":"locked"}">${diaryStateLabel(d)}</span>
        <span class="diary-version-pill">גרסה ${diaryVersionOf(d)}</span>
      </span>
      <span class="diary-history-chevron" aria-hidden="true">▾</span>
      <span class="diary-history-stats">
        ${stat(d.subcontractorTotal,"קבלני משנה")}${stat(d.electraTotal,"אלקטרה")}${stat(d.craneOperatorTotal||0,"מפעילי מנוף")}${stat(d.inspectors||0,"פקחים")}${stat(eqTotal,"צמ״ה")}
      </span>
      ${diaryActivities(d).length?`<span class="diary-activity-preview">${diaryActivities(d).map(e=>`<span>• ${esc(entryActivityText(e))}</span>`).join("")}</span>`:`<span class="diary-activity-preview diary-activity-none">אין פעילויות ביומן הזה</span>`}
      <span class="diary-history-meta">נשמר על ידי ${esc(d.savedBy||"—")}${d.lastEditedBy&&d.lastEditedBy!==d.savedBy?` · נערך אחרון על ידי ${esc(d.lastEditedBy)}`:""}${isEditing?" · ✏️ בעריכה עכשיו":""} · ${isOpen?"לחץ לסגירה":"לחץ לפתיחה"}</span>
    </button>
    <div class="diary-history-detail"${isOpen?"":" hidden"}>
      <div class="diary-history-actions">
        ${canEditDiary(d)?`<button type="button" class="diary-history-edit" data-edit="${d.id}">✏️ ערוך יומן</button>`
          :`<span class="diary-locked-note">🔒 היומן נעול — רק אורון יכול לערוך</span>`}
        ${isAdmin()?`<button type="button" class="diary-edit-btn" data-export="${d.id}">⬇️ ייצא</button>
        <button type="button" class="red diary-history-del" data-del="${d.id}">מחק</button>`:""}
        <button type="button" class="diary-edit-btn" data-close="${d.id}">סגור</button>
      </div>
      <h3 class="diary-history-sub">פעילויות (${diaryActivities(d).length})</h3>
      ${diaryActivities(d).length ? diaryActivities(d).map((e,ei)=>`<div class="diary-history-entry">${e.photo?`<button type="button" class="diary-history-photo-btn" data-photo-full="${esc(d.id+"-"+ei)}" aria-label="הצג תמונת משימה">${e.photoThumb?`<img class="diary-history-photo" src="${e.photoThumb}" alt="">`:`<span class="diary-history-photo diary-history-photo-icon">📷</span>`}</button>`:""}<span class="diary-history-entry-text"><strong>${esc(entryActivityText(e))}</strong><small>${esc(e.contractor||"")} · ${esc(entryLocationLabel(e))}${entryWorkLabel(e)?` · ${esc(entryWorkLabel(e))}`:""}${e.volume?` · ${e.volume} קוב`:""}</small></span><span class="diary-history-count-pill">${e.count||0} פועלים</span></div>`).join("") : `<p class="muted small">אין פעילויות ביומן הזה.</p>`}
      <h3 class="diary-history-sub">סיכום לענת</h3>
      <pre class="diary-anat-pre">${esc(buildAnatSummary(d))}</pre>
      ${isAdmin()?`<button type="button" class="diary-secondary-btn diary-wide diary-anat-excel-btn" data-anat-excel="${d.id}">⬇️ סיכום לענת באקסל</button>`:""}
      ${isAdmin() && (d.staffPresence||[]).length?`<h3 class="diary-history-sub">נוכחות אלקטרה</h3><div class="diary-history-chips">${d.staffPresence.map(x=>`<span class="diary-history-chip">${esc(x.name)} — ${esc(x.role||"")}</span>`).join("")}</div>`:""}
      ${(d.equipment||[]).length?`<h3 class="diary-history-sub">ציוד / צמ״ה</h3><div class="diary-history-chips">${d.equipment.map(eq=>`<span class="diary-history-chip">${esc(equipmentLabel(eq))}</span>`).join("")}</div>`:""}
      ${d.craneOperatorTotal?`<div class="diary-history-entry"><span class="diary-history-entry-text"><strong>🏗️ מפעיל מנוף: ${d.craneOperatorTotal}</strong><small>מפעיל אחד לכל מנוף · נספר בקבלני משנה ובסה״כ, לא בנוכחות אלקטרה</small></span><span class="diary-history-count-pill">${d.craneOperatorTotal} פועלים</span></div>`:""}
      ${isAdmin() && d.notes?`<h3 class="diary-history-sub">הערות</h3><p class="diary-history-notes">${esc(d.notes)}</p>`:""}
      ${isAdmin() && d.aconex?`<h3 class="diary-history-sub">Aconex</h3><p class="muted small">${normalizeAconex(d.aconex, d.date).permanent.length} הערות קבועות · ${normalizeAconex(d.aconex, d.date).daily.length} יומיות · ${d.aconex.catalogNumber?`קטלוג ${esc(d.aconex.catalogNumber)}`:"ממתין למספר הקטלוג"}</p><pre class="diary-anat-pre" dir="ltr">${esc(buildAconexFieldsEn(d))}</pre><pre class="diary-anat-pre" dir="ltr">${esc(buildAconexRemarksEn(d))}</pre>`:""}
    </div></article>`;}).join("")
    : `<p class="muted diary-history-empty">${q?"לא נמצא יומן שמתאים לחיפוש.":"אין יומנים שמורים עדיין."}</p>`;
  const toggleDiary = (card, force) => {
    const detail=$(".diary-history-detail",card), head=$("[data-expand]",card);
    const open = force!==undefined ? force : detail.hidden;
    expandedDiaryId = open ? card.dataset.diaryCard : null;
    $$("#history .diary-history-detail").forEach(x=>x.hidden=true);
    $$("#history [data-expand]").forEach(x=>x.setAttribute("aria-expanded","false"));
    $$("#history .diary-history-item").forEach(x=>x.classList.remove("expanded"));
    detail.hidden=!open; head.setAttribute("aria-expanded",String(open));
    card.classList.toggle("expanded",open);
    const meta=$(".diary-history-meta",card);
    if(meta) meta.textContent = meta.textContent.replace(/לחץ (לפתיחה|לסגירה)$/, open?"לחץ לסגירה":"לחץ לפתיחה");
    if(open) card.scrollIntoView({behavior:"smooth",block:"start"});
  };
  $$("#history [data-expand]").forEach(b=> b.onclick=()=>toggleDiary(b.closest("[data-diary-card]")));
  // Touching anywhere on a saved diary card opens it (buttons keep
  // their own action).
  $$("#history [data-diary-card]").forEach(card=> card.onclick=(ev)=>{
    if(ev.target.closest("button, a, input, select, textarea, label, pre")) return;
    toggleDiary(card);
  });
  $$("#history [data-close]").forEach(b=> b.onclick = () => toggleDiary(b.closest("[data-diary-card]"), false));
  $$("#history [data-photo-full]").forEach(b=> b.onclick = ev=>{
    ev.stopPropagation();
    const full=diaryPhotoFull.get(b.dataset.photoFull); if(!full) return;
    b.innerHTML=`<img class="diary-history-photo diary-history-photo-full" src="${full}" alt="תמונת משימה">`;
    b.disabled=true;
  });
  $$("#history [data-edit]").forEach(b=> b.onclick = () => editDiary(b.dataset.edit));
  $$("#history [data-export]").forEach(b=> b.onclick = () => exportCsv(b.dataset.export));
  $$("#history [data-anat-excel]").forEach(b=> b.onclick = () => exportAnatExcel(b.dataset.anatExcel));
  $$("#history [data-del]").forEach(b=> b.onclick = async () => {
    if(!isAdmin()) return;
    if(!confirm("למחוק את היומן?")) return;
    if(expandedDiaryId===b.dataset.del) expandedDiaryId=null;
    if(editingDiaryId===b.dataset.del) resetToHome();
    await Store.remove("diary", b.dataset.del); await loadDiaries();
  });
}

function editDiary(id){
  const d = diaries.find(x=>x.id===id);
  if(!d) return;
  if(!canEditDiary(d)){ alert("היומן נעול ורק אורון יכול לערוך אותו."); return; }
  editingDiaryId = id;
  editingDiaryVersion = diaryVersionOf(d);
  editingWasOpen = isDiaryOpen(d);
  $("#date").value = d.date || todayISO();
  $("#shift").value = d.shift === "night" ? "night" : "day";
  $$("#shiftPills button").forEach(b=>b.classList.toggle("active", b.dataset.shift===$("#shift").value));
  $("#entries").innerHTML = "";
  const entries = (d.entries?.length ? d.entries
    : (d.contractors||[]).flatMap(c=>(c.details||[]).map(det=>({...det, contractor:c.name}))))
    .filter(e=>e.contractor!=="אלקטרה" && !e.autoLab && !e.autoCraneOperator);
  for(const e of entries){
    const x = {...e, contractorManual:true};
    if(x.place==="other" && !x.placeOther) x.placeOther = (x.placeLabel||"").replace(/^אחר$/,"");
    if(x.area==="other" && !x.areaOther) x.areaOther = (x.areaLabel||"").replace(/^אחר$/,"");
    if(x.section==="other" && !x.sectionOther) x.sectionOther = (x.sectionLabel||"").replace(/^אחר$/,"");
    if(x.action==="other" && !x.actionOther) x.actionOther = (x.work||"").replace(/^אחר$/,"");
    addEntry(x);
  }
  $("#equipment").innerHTML = "";
  for(const eq of d.equipment||[]) addEquipmentRow(eq.type, eq.location, eq.quantity||1, eq.owner||"");
  inspectors = d.inspectors || 0;
  // Preserve admin-only values either way; only Oron sees them.
  preservedAdminFields = { notes:d.notes||"",
    staffPresence:diarySummaryData(d).staffPresence||[],
    aconex:normalizeAconex(d.aconex, d.date) };
  if(isAdmin()){
    const present = new Set(preservedAdminFields.staffPresence.map(x=>x.name));
    $$(".staffPresence").forEach(x=>{ x.checked=present.has(x.value); x.disabled=false; });
    $("#notes").value = d.notes || "";
  } else {
    $$(".staffPresence").forEach(x=>{ x.checked=false; x.disabled=true; });
    $("#notes").value = ""; // simple add-note field starts empty
  }
  setAconex(d.aconex, d.date);
  applyRoleVisibility();
  const saveBtn = $(".diary-save-btn");
  if(saveBtn) saveBtn.textContent = "שמור שינויים ביומן";
  if($("#cancelEditBtn")) $("#cancelEditBtn").hidden = false;
  document.body.classList.add("diary-editing");
  $("#modeBanner")?.classList.add("editing");
  if($("#homeState")) $("#homeState").innerHTML =
    "✏️ עורך יומן שמור · " + fmtDate(d.date) + " · " + (d.shift==="night"?"לילה":"בוקר") +
    " · גרסה " + diaryVersionOf(d) + " · " + diaryStateLabel(d) +
    "<small>שנה מה שצריך ולחץ «שמור שינויים ביומן» למטה — היומן יתעדכן לגרסה " +
    (diaryVersionOf(d)+1) + " ותחזור למסך הבית.</small>";
  clearSaveError();
  $("#formError").textContent = "";
  recalc();
  showView("form");
}

// Back to the home screen with a clean form behind "צור יומן חדש" —
// nothing left mid-process. Saved diaries are their own screen.
function resetToHome(){
  clearDiaryDraft();
  editingDiaryId = null;
  editingDiaryVersion = null;
  editingWasOpen = false;
  expandedDiaryId = null;
  const saveBtn = $(".diary-save-btn"); if(saveBtn) saveBtn.textContent = "שמור יומן";
  if($("#cancelEditBtn")) $("#cancelEditBtn").hidden = true;
  document.body.classList.remove("diary-editing");
  $("#modeBanner")?.classList.remove("editing");
  if($("#homeState")) $("#homeState").textContent = "יומן עבודה חדש";
  $("#entries").innerHTML = "";
  $("#equipment").innerHTML = "";
  inspectors = 0;
  preservedAdminFields = { notes:"", staffPresence:[],
    aconex:{permanent:defaultPermanentRemarks(),remarksVersion:2,daily:[],catalogNumber:"",status:"awaiting_catalog"} };
  $$(".staffPresence").forEach(x=>x.checked=false);
  $("#notes").value = "";
  if($("#extraName")) $("#extraName").value = "";
  $("#date").value = todayISO();
  $$(".aconexPermanent").forEach(x=>delete x.dataset.manualToggle);
  setAconex({permanent:defaultPermanentRemarks($("#date").value),remarksVersion:2,daily:[],catalogNumber:""}, $("#date").value);
  applyRoleVisibility();
  $("#shift").value = "day";
  $$("#shiftPills button").forEach(b=>b.classList.toggle("active", b.dataset.shift==="day"));
  lang = "he";
  $("#langHe")?.classList.add("active"); $("#langEn")?.classList.remove("active");
  clearSaveError();
  $("#formError").textContent = "";
  recalc();
  showView("home");
}

let diarySaving=false;
async function saveDiary(ev){
  ev.preventDefault();
  if(diarySaving) return;
  const unlock=lockSubmit(ev.target,"שומר…"); if(!unlock) return;
  diarySaving=true;
  try{ await saveDiaryInner(ev); } finally { diarySaving=false; unlock(); }
}
async function saveDiaryInner(ev){
  const d = readForm();
  const err = validate(d);
  if(err){ showSaveError(err); return; }
  clearSaveError();
  $("#formError").textContent = "";
  try{
    let existing = null;
    if(editingDiaryId){
      // Re-read before saving so two people fixing today's ראשון
      // diary do not silently overwrite each other, and so the
      // version always rises from the latest saved one.
      try{ await loadDiaries(); }catch(e){}
      existing = diaries.find(x=>x.id===editingDiaryId) || null;
      if(existing && !isAdmin() && !isDiaryOpen(existing) && !editingWasOpen){
        showSaveError("היומן נעול ורק אורון יכול לערוך אותו.");
        return;
      }
      if(existing && diaryVersionOf(existing) > (editingDiaryVersion||1)){
        const ok = confirm(`היומן כבר עודכן בינתיים לגרסה ${diaryVersionOf(existing)} על ידי ${existing.savedBy||"מישהו אחר"}.\nלשמור את שלך עליו? השמירה שלך תהיה גרסה ${diaryVersionOf(existing)+1}.`);
        if(!ok){ showSaveError("השמירה בוטלה — פתח את היומן מחדש כדי לראות את הגרסה האחרונה."); return; }
      }
    }
    if(existing && !isAdmin()){
      // Re-merge admin-only fields from the freshest saved copy so a
      // secondary save can never wipe Oron's notes/Aconex/presence,
      // even if they changed after this diary was opened. The
      // secondary user's own new note is appended, attributed.
      const summary = diarySummaryData(existing);
      d.notes = mergeSecondaryNote(existing.notes, $("#notes").value, session.name);
      d.staffPresence = summary.staffPresence;
      d.staffTemplate = d.staffPresence.length;
      d.electraTotal = d.staffPresence.length;
      d.total = d.subcontractorTotal + d.electraTotal;
      d.aconex = normalizeAconex(existing.aconex, d.date);
      preservedAdminFields = { notes:d.notes, staffPresence:d.staffPresence, aconex:d.aconex };
    }
    d.diaryVersion = existing ? diaryVersionOf(existing)+1 : 1;
    d.firstSavedBy = existing?.firstSavedBy || existing?.savedBy || session.name;
    d.lastEditedBy = session.name;
    d.lastEditedAt = new Date().toISOString();
    // Slim the stored payload: entries already carry each photo, so
    // the grouped contractors copy must not duplicate megabytes of
    // base64 (that duplication timed out the 31/12/2026 save).
    // hasPhoto keeps the 📷 marker in messages/exports.
    for(const e of d.entries||[]) if(e.photo) e.photo = await shrinkPhotoDataUrl(e.photo);
    const payload = {...d, contractors:(d.contractors||[]).map(c=>({...c,
      details:(c.details||[]).map(det=>({...det, photo:"", photoThumb:"", hasPhoto:!!(det.photo||det.hasPhoto)}))}))};
    await Store.upsert("diary", "diary", editingDiaryId || uid(), payload);
    clearDiaryDraft();
    alert(editingDiaryId ? `היומן עודכן לגרסה ${d.diaryVersion}.` : "היומן נשמר ומרוכז אצל אורון.");
    try{ await loadDiaries(); }catch(e){}
    resetToHome();
  }catch(e){ showSaveError("השמירה נכשלה: " + e.message); }
}

function exportCsv(diaryId){
  if(!isAdmin()) return;
  const list = typeof diaryId==="string" ? diaries.filter(d=>d.id===diaryId) : diaries;
  const rows = [["תאריך","משמרת","גרסת יומן","מצב","נשמר על ידי","קבלן","תחנה/כניסה","אזור","מקטע","פעולה","מיקום","פועלים","פקחי תנועה","סה״כ"]];
  for(const raw of list){ const d=diarySummaryData(raw); for(const c of d.contractors||[]) for(const det of c.details||[])
    rows.push([d.date,d.shift,diaryVersionOf(d),isDiaryOpen(d)?"ראשון":"נעול",d.savedBy,c.name,det.placeLabel||"",det.areaLabel||"",det.sectionLabel||"",det.work||"",det.locationLabel||det.location||"",det.count,d.inspectors,d.total]); }
  for(const raw of list){ const d=diarySummaryData(raw);
    rows.push([d.date,d.shift,diaryVersionOf(d),isDiaryOpen(d)?"ראשון":"נעול",d.savedBy,"עובדי אלקטרה","","","",d.staffPresence.map(x=>x.name).join(", "),"",d.electraTotal,d.inspectors,d.total]); }
  for(const raw of list){ const d=diarySummaryData(raw); for(const eq of d.equipment||[])
    rows.push([d.date,d.shift,diaryVersionOf(d),isDiaryOpen(d)?"ראשון":"נעול",d.savedBy,"ציוד","","","",equipmentLabel(eq),eq.location,eq.quantity||1,d.inspectors,d.total]); }
  downloadCsv(list.length===1 ? `yoman-${list[0].date}.csv` : "yoman-avoda.csv", rows);
}


// סיכום לענת באקסל — same shape as her כ"א לפי מקטעים table:
// מנהל פרויקט | מהנדס ביצוע | תאריך | תתי מקטעי G | עובדים (אלקטרה
// נוכחים) | פועלי קבלני משנה | פקחי תנועה | כלי צמ"ה | סה"כ (=E+F+G).
// A second sheet lists the day's activities, so nothing is hidden.
async function exportAnatExcel(diaryId){
  if(!isAdmin()) return;
  const raw = typeof diaryId==="string" ? diaries.find(d=>d.id===diaryId) : readForm();
  if(!raw) return;
  const d = diarySummaryData(raw);
  const eqTotal=(d.equipment||[]).reduce((s,eq)=>s+(eq.quantity||1),0);
  try{
    if(!window.ExcelJS){
      await new Promise((res,rej)=>{ const sc=document.createElement("script");
        sc.src="https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js";
        sc.onload=res; sc.onerror=rej; document.head.appendChild(sc); });
    }
    const wb=new ExcelJS.Workbook();
    const ws=wb.addWorksheet("כ\"א לפי מקטעים",{views:[{rightToLeft:true}]});
    ws.columns=[{width:18},{width:18},{width:14},{width:16},{width:12},{width:18},{width:16},{width:14},{width:20}];
    const title=ws.addRow(["קו ירוק - אינפרא 02 - כ\"א לפי מקטעים"]);
    ws.mergeCells(title.number,1,title.number,9);
    title.font={bold:true,size:14,color:{argb:"FF0B3D66"}};
    title.alignment={horizontal:"center",vertical:"middle"};
    const head=ws.addRow(["מנהל פרויקט","מהנדס ביצוע","תאריך","תתי מקטעי G","עובדים","פועלי קבלני משנה","פקחי תנועה","כלי צמ\"ה","סה\"כ עובדים במקטע"]);
    head.font={bold:true,color:{argb:"FFFFFFFF"}};
    head.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF0B2A4A"}};
    head.alignment={horizontal:"center",vertical:"middle",wrapText:true};
    head.height=32;
    const row=ws.addRow(["Lidan Shahar","Oron Shlomo",d.date,"G3-2.2 תחנת קפלן",
      d.electraTotal,d.subcontractorTotal,d.inspectors||0,eqTotal,
      {formula:"E3+F3+G3",result:d.electraTotal+d.subcontractorTotal+(d.inspectors||0)}]);
    row.alignment={horizontal:"center",vertical:"middle"};
    row.height=24;
    const note=ws.addRow([`משמרת ${d.shift==="night"?"לילה":"בוקר"} · עובדי אלקטרה נוכחים: ${(d.staffPresence||[]).map(x=>x.name).join(", ")||"—"}${d.labTotal?` · כולל מעבדה: ${d.labTotal}`:""}${d.craneOperatorTotal?` · כולל מפעילי מנוף: ${d.craneOperatorTotal}`:""}`]);
    ws.mergeCells(note.number,1,note.number,9);
    note.font={color:{argb:"FF5B7183"},size:11};
    // Activities sheet — every work row of the diary.
    const act=wb.addWorksheet("פעילויות",{views:[{rightToLeft:true}]});
    act.columns=[{width:52},{width:20},{width:34},{width:18},{width:14},{width:14}];
    const ah=act.addRow(["פעילות","קבלן","מיקום","עבודה","פועלים","קוב בטון"]);
    ah.font={bold:true,color:{argb:"FFFFFFFF"}};
    ah.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF0B2A4A"}};
    ah.alignment={horizontal:"center",vertical:"middle",wrapText:true};
    for(const e of diaryActivities(d)){
      act.addRow([entryActivityText(e),e.contractor||"",entryLocationLabel(e),entryWorkLabel(e),e.count||0,e.volume||""]);
      if(labCountOf(e)>0)
        act.addRow([`🧪 מעבדה — ${entryLocationLabel(e)}`,LAB_CONTRACTOR,entryLocationLabel(e),"בדיקות מעבדה",labCountOf(e),""]);
    }
    for(const det of craneOperatorDetails(d.equipment))
      act.addRow([`🏗️ מפעיל מנוף — ${det.locationLabel}`,CRANE_OPERATOR_CONTRACTOR,det.locationLabel,"מפעיל מנוף",det.count,""]);
    const credit=act.addRow(["Developed by Oron Shlomo"]);
    act.mergeCells(credit.number,1,credit.number,6);
    credit.getCell(1).alignment={horizontal:"center"};
    credit.getCell(1).font={color:{argb:"FF5B7183"},size:10};
    ws.oddFooter={center:{text:"Developed by Oron Shlomo"}};
    act.oddFooter={center:{text:"Developed by Oron Shlomo"}};
    const buf=await wb.xlsx.writeBuffer();
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
    a.download=`דיווח יומי לענת ${String(d.date||"").split("-").reverse().join(".")}.xlsx`;
    a.click(); URL.revokeObjectURL(a.href);
  }catch(e){ alert("ייצוא האקסל נכשל: "+e.message); }
}


// Draft on device (Oron 27/12/2026): closing the browser mid-fill
// must not lose the diary. Saved on every recalc, restored on entry,
// cleared only after a successful save or explicit reset.
const DIARY_DRAFT_KEY="github-apps:diary-draft";
let diaryDraftRestoring=false, diaryDraftTimer=null;
function persistDiaryDraft(){
  if(diaryDraftRestoring || !session) return;
  clearTimeout(diaryDraftTimer);
  diaryDraftTimer=setTimeout(()=>{
    try{
      if(!hasDraft()){ localStorage.removeItem(DIARY_DRAFT_KEY); return; }
      const draft={
        editingDiaryId, editingDiaryVersion, editingWasOpen,
        date:$("#date").value, shift:$("#shift").value, inspectors,
        // notes = what this user typed (all notes for Oron, only the
        // new own note for secondary). Preserved admin values ride
        // along separately so a secondary draft never deletes them,
        // and are never restored into a secondary screen.
        notes:$("#notes").value,
        adminNotes:isAdmin() ? "" : (preservedAdminFields.notes||""),
        author:session.name, authorAdmin:isAdmin(),
        staff:isAdmin() ? $$(".staffPresence:checked").map(x=>x.value)
                        : (preservedAdminFields.staffPresence||[]).map(x=>x.name),
        entries:$$("#entries .entryRow, #entryModalSlot .entryRow").map(r=>r._snapshot()),
        equipment:$$("#equipment .equipmentRow").map(r=>({type:$(".eqType",r).value,location:$(".eqLoc",r).value,quantity:parseInt(r.dataset.quantity||"1",10)||1,owner:r.dataset.owner||""})),
        aconex:readAconex(), savedAt:new Date().toISOString()
      };
      localStorage.setItem(DIARY_DRAFT_KEY, JSON.stringify(draft));
    }catch(e){ /* storage full (photos): keep working, draft is best-effort */ }
  },250);
}
function clearDiaryDraft(){ try{localStorage.removeItem(DIARY_DRAFT_KEY);}catch{} }
function restoreDiaryDraft(){
  let draft=null;
  try{ draft=JSON.parse(localStorage.getItem(DIARY_DRAFT_KEY)||"null"); }catch{}
  if(!draft || hasDraft()) return false;
  diaryDraftRestoring=true;
  try{
    editingDiaryId=draft.editingDiaryId||null;
    editingDiaryVersion=draft.editingDiaryVersion||null;
    editingWasOpen=!!draft.editingWasOpen;
    $("#date").value=draft.date||todayISO();
    $("#shift").value=draft.shift||"day";
    $$("#shiftPills button").forEach(b=>b.classList.toggle("active",b.dataset.shift===$("#shift").value));
    inspectors=draft.inspectors||0;
    preservedAdminFields = { notes:draft.adminNotes||"",
      staffPresence:staffPresenceFromNames(draft.staff||[]),
      aconex:normalizeAconex(draft.aconex, draft.date) };
    if(isAdmin()){
      // A secondary user's draft note joins the preserved notes,
      // attributed, in Oron's full notes field.
      $("#notes").value = draft.authorAdmin===false
        ? mergeSecondaryNote(draft.adminNotes, draft.notes, draft.author)
        : (draft.notes||"");
      $$(".staffPresence").forEach(x=>x.checked=(draft.staff||[]).includes(x.value));
    } else {
      // Never show Oron's draft notes to a secondary user; only
      // their own unsaved note comes back.
      $("#notes").value = draft.authorAdmin===false ? (draft.notes||"") : "";
      $$(".staffPresence").forEach(x=>x.checked=false);
    }
    (draft.entries||[]).forEach(st=>{ const row=addEntry(st); row._restore(st); });
    (draft.equipment||[]).forEach(eq=>addEquipmentRow(eq.type,eq.location,eq.quantity,eq.owner));
    if(draft.aconex) setAconex(draft.aconex, draft.date);
    applyRoleVisibility();
    if(editingDiaryId){ const b=$(".diary-save-btn"); if(b) b.textContent="שמור שינויים ביומן"; }
  }finally{ diaryDraftRestoring=false; }
  recalc();
  return true;
}

async function showApp(){
  $("#login").hidden = !!session;
  $("#app").hidden = !session;
  document.body.classList.toggle("diary-logged-in", !!session);
  renderEquipmentQuick();
  // Entering the app lands on the home screen: צור יומן חדש /
  // יומנים שמורים — not straight into the form.
  showView("home");
  applyRoleVisibility();
  if(!session) return;
  $("#who").textContent = `${session.name} · ${session.role==="main"?"משתמש ראשי":"משתמש משני"}`;
  $("#date").value ||= todayISO();
  restoreDiaryDraft();
  recalc();
  try{ await loadDiaries(); }catch(e){ $("#formError").textContent = e.message; }
}

$("#loginBtn").onclick = login;
$("#switchBtn").onclick = () => {
  session = null; setSession("diary", null);
  $("#notes").value = "";
  $$(".staffPresence").forEach(x=>x.checked=false);
  setAconex(preservedAdminFields.aconex, $("#date").value || todayISO());
  applyRoleVisibility();
  showApp();
};
$("#refreshBtn").onclick = () => loadDiaries();
$("#inspPlus").onclick = () => { inspectors++; $("#inspectorsCard").classList.remove("diary-invalid"); clearSaveError(); $("#formError").textContent = ""; recalc(); };
$("#inspMinus").onclick = () => { inspectors = Math.max(0, inspectors-1); recalc(); };
$("#addEntryBtn").onclick = () => openEntryModal(createNextEntry(), true);
$("#entryModalSave").onclick = () => saveEntryModal(false);
$("#entryModalSaveMore").onclick = () => saveEntryModal(true);
$("#entryModalCancel").onclick = cancelEntryModal;
$("#entryModalClose").onclick = cancelEntryModal;
$("#entryModal").addEventListener("click", ev => {
  if(ev.target === $("#entryModal")) cancelEntryModal();
});
$("#eqModalSave").onclick = saveEquipmentModal;
$("#eqModalCancel").onclick = closeEquipmentModal;
$("#eqModalClose").onclick = closeEquipmentModal;
$("#equipmentModal").addEventListener("click", ev => {
  if(ev.target === $("#equipmentModal")) closeEquipmentModal();
});
document.addEventListener("keydown", ev => {
  if(ev.key !== "Escape") return;
  if(!$("#equipmentModal").hidden) closeEquipmentModal();
  else if(!$("#entryModal").hidden) cancelEntryModal();
});
$("#addContractorBtn").onclick = () => {
  const name = $("#extraName").value.trim(); if(!name) return;
  name = normalizeContractor(name);
  if(name==="אלקטרה"){ $("#formError").textContent="אין קבלן משנה בשם אלקטרה — נוכחות צוות אלקטרה מסומנת בנפרד."; return; }
  if(!CONTRACTORS.includes(name) && !extraContractors.includes(name)) extraContractors.push(name);
  // Refresh every entry's contractor chips, keeping current choices.
  $$("#entries .entryRow, #entryModalSlot .entryRow").forEach(row=> row._renderContractor && row._renderContractor());
  $("#extraName").value=""; recalc();
};
$("#diaryForm").addEventListener("input", recalc);
$("#diaryForm").addEventListener("change", recalc);
$("#diaryForm").addEventListener("submit", saveDiary);
$("#langHe").onclick = () => { lang="he"; $("#langHe").classList.add("active"); $("#langEn").classList.remove("active"); recalc(); };
$("#langEn").onclick = () => { lang="en"; $("#langEn").classList.add("active"); $("#langHe").classList.remove("active"); recalc(); };
function guardSend(ev){
  const err = validate(readForm());
  if(err){ showSaveError(err, "לא נשלח"); ev.preventDefault(); return false; }
  clearSaveError();
  $("#formError").textContent = "";
  return true;
}
$("#waBtn").addEventListener("click", guardSend);
$("#copyBtn").onclick = async (ev) => {
  if(!guardSend(ev)) return;
  await navigator.clipboard.writeText($("#message").textContent);
  $("#copyBtn").textContent="הועתק"; setTimeout(()=>$("#copyBtn").textContent="העתק",1500);
};
$("#exportBtn").onclick = () => exportCsv();
if($("#anatExcelBtn")) $("#anatExcelBtn").onclick = () => exportAnatExcel();
$$("#shiftPills [data-shift]").forEach(b=> b.onclick = () => {
  $("#shift").value = b.dataset.shift;
  $$("#shiftPills [data-shift]").forEach(x=>x.classList.toggle("active", x===b));
  recalc();
});
syncBanner($("#sync"));
showApp();
setInterval(()=>{ if(session) loadDiaries().catch(()=>{}); }, 60000);

document.getElementById("newDiaryBtn")?.addEventListener("click",()=>showView("form"));
document.getElementById("savedDiariesBtn")?.addEventListener("click",()=>showView("saved"));
// Back arrow (WhatsApp-style): one step back, like the swipe.
// Open sheet closes, an open saved diary collapses to the list,
// editing asks before discarding, form / saved return home.
function diaryGoBack(){
  if(!session) return false;
  const help = document.getElementById("helpOverlay");
  if(help){ help.querySelector(".help-close")?.click(); return true; }
  if(!$("#equipmentModal").hidden){ closeEquipmentModal(); return true; }
  if(!$("#entryModal").hidden){ cancelEntryModal(); return true; }
  if(diaryView === "saved" && expandedDiaryId){
    expandedDiaryId = null; renderHistory(); return true;
  }
  if(diaryView === "form" && editingDiaryId){
    if(!confirm("לבטל את העריכה? שינויים שלא נשמרו יאבדו, והיומן השמור לא ישתנה.")) return true;
    resetToHome(); showView("home"); return true;
  }
  if(diaryView !== "home"){ showView("home"); return true; }
  return false;
}
document.getElementById("diaryBackBtn")?.addEventListener("click",()=>{
  if(diaryGoBack() && navigator.vibrate) navigator.vibrate(15);
});
// Easy horizontal drag = back one step, same as the arrow and as QA:
// a short right-to-left drag like in WhatsApp, or left-to-right.
// Home and login are already the first screen — the drag does nothing there.
let diarySwipe = null;
let diarySuppressClickUntil = 0;
document.addEventListener("click", e=>{
  if(Date.now() < diarySuppressClickUntil){ e.preventDefault(); e.stopPropagation(); }
}, true);
// WhatsApp-style interactive back drag: the screen follows the
// finger 1:1 (like WhatsApp / iOS) fully opaque (no fade/ghosting), revealing the
// previous screen behind it with iOS parallax. Release decides
// by position + velocity projection, like WhatsApp; releasing
// short springs the screen back into place.
const diaryReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const diarySwipeEls = ()=>[document.querySelector(".diary-shell"), document.getElementById("bottomBar")].filter(Boolean);
// WhatsApp back direction: RTL drags right-to-left, LTR left-to-right.
const diaryBackDir = ()=> document.documentElement.dir === "ltr" ? 1 : -1;
function diaryCanSwipeBack(){
  return !!session && diaryView !== "home"
    && $("#equipmentModal").hidden && $("#entryModal").hidden
    && !document.getElementById("helpOverlay");
}

let diaryUnderlay = null;
// Build the previous screen as a fixed clone under the current one,
// so dragging reveals where "back" actually goes (WhatsApp-style),
// with parallax + dim that resolve as the drag progresses.
function diaryBuildUnderlay(){
  if(diaryUnderlay || diarySwipeInstant()) return;
  const shell = document.querySelector(".diary-shell");
  if(!shell) return;
  const clone = shell.cloneNode(true);
  clone.classList.remove("swipe-dragging","swipe-settling");
  clone.removeAttribute("style");
  const sec = id => clone.querySelector("#" + id);
  let prevScroll = window.scrollY || 0;
  if(diaryView === "saved" && expandedDiaryId){
    clone.querySelectorAll(".diary-history-detail").forEach(el=>el.hidden = true);
    clone.querySelectorAll(".diary-history-item.expanded").forEach(el=>el.classList.remove("expanded"));
  } else { // form / saved -> home
    if(sec("homeView")) sec("homeView").hidden = false;
    if(sec("diaryFormView")) sec("diaryFormView").hidden = true;
    if(sec("savedView")) sec("savedView").hidden = true;
    if(sec("historyCard")) sec("historyCard").hidden = true;
    if(sec("diaryBackRow")) sec("diaryBackRow").hidden = true;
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
  if(false){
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
  diaryUnderlay = wrap;
}
function diaryUnderlayVisual(dx){
  if(!diaryUnderlay) return;
  diaryUnderlay.classList.remove("swipe-settling");
  const w = window.innerWidth || 390;
  const p = Math.min(Math.abs(dx) / w, 1);
  const dir = dx < 0 ? -1 : 1;
  // Parallax: starts shifted toward the revealed side, settles at 0;
  // dimmed at first, full brightness when the drag completes.
  diaryUnderlay.style.transform = `translateX(${-dir * (1 - p) * w * 0.30}px)`;
  const dim = diaryUnderlay.querySelector(".swipe-underlay-dim");
  if(dim) dim.style.opacity = String(0.22 * (1 - p));
}
function diaryRemoveUnderlay(){
  if(diaryUnderlay){ diaryUnderlay.remove(); diaryUnderlay = null; }
}
function diarySettleUnderlay(toPlace, dx, dur){
  if(!diaryUnderlay) return;
  const w = window.innerWidth || 390;
  const dir = dx < 0 ? -1 : 1;
  diaryUnderlay.classList.add("swipe-settling");
  if(dur) diaryUnderlay.style.transitionDuration = dur + "ms";
  void diaryUnderlay.offsetWidth;
  diaryUnderlay.style.transform = toPlace ? "translateX(0px)"
    : `translateX(${-dir * w * 0.30}px)`;
  const dim = diaryUnderlay.querySelector(".swipe-underlay-dim");
  if(dim) dim.style.opacity = toPlace ? "0" : "0.22";
}
function diarySwipeVisual(dx){
  if(diaryReducedMotion.matches) return;
  // WhatsApp-style: only the back direction moves the screen (the
  // opposite drag does nothing), it follows the finger 1:1 and
  // stays fully opaque, revealing the previous screen behind it.
  // The bottom bar slides with it as one sheet; app chrome (help
  // button, version badge) stays put, like the status bar.
  const dir = diaryBackDir();
  const eff = dir > 0 ? Math.max(0, dx) : Math.min(0, dx);
  const w = window.innerWidth || 390;
  diaryBuildUnderlay();
  diarySwipeEls().forEach(el=>{
    el.classList.add("swipe-dragging");
    el.style.transform = `translateX(${eff}px)`;
    el.style.opacity = "1";
  });
  diaryUnderlayVisual(eff);
}
function diarySwipeInstant(){
  return diaryReducedMotion.matches
    || (diaryView === "form" && !!editingDiaryId)
    || !$("#equipmentModal").hidden || !$("#entryModal").hidden
    || !!document.getElementById("helpOverlay");
}
function diarySwipeReset(animate, dx, vel){
  const dur = animate && !diaryReducedMotion.matches
    ? Math.round(Math.min(320, Math.max(160, Math.abs(dx || 0) / Math.max(Math.abs(vel || 0), 0.7)))) : 0;
  if(animate && diaryUnderlay){
    diarySettleUnderlay(false, dx || 1, dur);
    const stale = diaryUnderlay;
    setTimeout(()=>{ if(diaryUnderlay === stale) diaryRemoveUnderlay(); }, dur + 40);
  } else if(!animate) diaryRemoveUnderlay();
  diarySwipeEls().forEach(el=>{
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
function diarySwipeFinish(dx, vel){
  const dir = dx < 0 ? -1 : 1;
  // No fade-out before a confirm dialog or over an open sheet —
  // spring back first, then let diaryGoBack decide.
  const instant = diarySwipeInstant();
  const done = ()=>{
    // Seamless handoff (no end-of-drag jump): the underlay already IS
    // the destination screen, in place and undimmed. Render the real
    // destination underneath it first — entrance animation suppressed
    // (.swipe-handoff) and scroll landed instantly at the position the
    // underlay was showing — then remove the underlay and clear the
    // slide transform in the same frame, so nothing moves.
    const keepY = window.scrollY || 0;
    document.body.classList.add("swipe-handoff");
    const went = diaryGoBack();
    window.scrollTo({top: diaryView === "home" ? 0 : keepY, behavior:"instant"});
    diaryRemoveUnderlay();
    diarySwipeReset(false);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      document.body.classList.remove("swipe-handoff");
    }));
    if(went && navigator.vibrate) navigator.vibrate(15);
  };
  if(instant){ const d = diarySwipeReset(true, dx, vel);
    setTimeout(done, d ? d + 30 : 0); return; }
  const w = window.innerWidth || 390;
  const dur = Math.round(Math.min(340, Math.max(180,
    (w * 1.02 - Math.abs(dx)) / Math.max(Math.abs(vel || 0), 0.9))));
  diarySwipeEls().forEach(el=>{
    el.classList.remove("swipe-dragging");
    el.classList.add("swipe-settling");
    el.style.transitionDuration = dur + "ms";
    void el.offsetWidth;
    el.style.transform = `translateX(${dir * w * 1.02}px)`;
    el.style.opacity = "1";
  });
  diarySettleUnderlay(true, dx, dur);
  setTimeout(done, dur + 30);
}
document.addEventListener("touchstart", e=>{
  if(e.touches.length !== 1){ diarySwipe = null; return; }
  const t = e.touches[0], target = e.target;
  // Never hijack typing, the draggable help button, modal sheets, or
  // anything that scrolls sideways on its own.
  if(!diaryCanSwipeBack() || !target.closest || target.closest("input,textarea,select,[contenteditable],#helpFab,.help-sheet,.diary-modal-sheet")){
    diarySwipe = null; return;
  }
  for(let el = target; el && el !== document.body; el = el.parentElement){
    if(el.scrollWidth > el.clientWidth + 24 && /auto|scroll/.test(getComputedStyle(el).overflowX)){
      diarySwipe = null; return;
    }
  }
  diarySwipe = {id:t.identifier, x:t.clientX, y:t.clientY, at:Date.now(), locked:false, pts:[{x:t.clientX, at:Date.now()}]};
}, {passive:true});
document.addEventListener("touchmove", e=>{
  if(!diarySwipe || e.touches.length !== 1) return;
  const t = [...e.touches].find(c=>c.identifier === diarySwipe.id);
  if(!t) return;
  const dx = t.clientX - diarySwipe.x, dy = t.clientY - diarySwipe.y;
  if(diarySwipe.committed){ e.preventDefault(); return; } // already going back
  if(!diarySwipe.locked){
    // Vertical scroll wins — hand the gesture back to the browser.
    if(Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.2){ diarySwipe = null; return; }
    if(dx * diaryBackDir() <= 6 || Math.abs(dx) < Math.abs(dy)) return;
    diarySwipe.locked = true;
    diarySwipe.lockDx = dx; // compensate, so locking does not jump
  }
  e.preventDefault();
  diarySwipe.pts.push({x:t.clientX, at:Date.now()});
  if(diarySwipe.pts.length > 8) diarySwipe.pts.shift();
  diarySwipe.lastDx = dx - (diarySwipe.lockDx || 0);
  diarySwipeVisual(diarySwipe.lastDx);
  // No mid-drag yank: like WhatsApp, release decides.
}, {passive:false});
document.addEventListener("touchend", e=>{
  if(!diarySwipe) return;
  const start = diarySwipe; diarySwipe = null;
  if(start.committed){ e.preventDefault(); return; } // finished mid-drag; swallow click
  const t = [...e.changedTouches].find(c=>c.identifier === start.id);
  if(!t){ diarySwipeReset(true, start.lastDx || 1); return; }
  const dx = (t.clientX - start.x) - (start.lockDx || 0), dy = t.clientY - start.y;
  const w = window.innerWidth || 390;
  // Flick velocity over the last ~120ms, like WhatsApp: a short
  // quick swipe back counts even if it did not travel far.
  const now = Date.now(), pts = (start.pts || []).filter(p=>now - p.at <= 140);
  const vel = pts.length > 1 && now > pts[0].at
    ? (t.clientX - pts[0].x) / (now - pts[0].at) : 0;
  const dir = diaryBackDir(), dist = dx * dir, velDir = vel * dir;
  const projected = dist + velDir * 160; // where the flick is heading
  const isSwipeBack = start.locked && dist > 0
    && Math.abs(dx) >= Math.abs(dy) * 0.8
    && (dist >= w * 0.65 || velDir >= -0.3) // reverse flick cancels
    && (dist >= Math.max(64, w * 0.18)
      || (dist >= 32 && projected >= w * 0.30)
      || (dist >= 18 && velDir >= 0.5));
  if(start.locked) diarySuppressClickUntil = Date.now() + 400;
  if(isSwipeBack){ e.preventDefault(); diarySwipeFinish(dx, vel); }
  else if(start.locked){ e.preventDefault(); diarySwipeReset(true, dx, vel); } // spring back
}, {passive:false});
document.addEventListener("touchcancel", ()=>{
  if(diarySwipe?.committed){ diarySwipe = null; return; } // let the finish play out
  const lastDx = diarySwipe?.lastDx || 1; diarySwipe = null; diarySwipeReset(true, lastDx);
}, {passive:true});
document.getElementById("cancelEditBtn")?.addEventListener("click",()=>{
  if(editingDiaryId && !confirm("לבטל את העריכה? שינויים שלא נשמרו יאבדו, והיומן השמור לא ישתנה.")) return;
  resetToHome();
});
document.getElementById("historySearch")?.addEventListener("input",ev=>{
  historyQuery = ev.target.value; renderHistory();
});

$$(".staffPresence").forEach(x=>x.addEventListener("change",recalc));
applyRoleVisibility();

setAconex({permanent:defaultPermanentRemarks(),remarksVersion:2,daily:[],catalogNumber:""}, todayISO());
$$(".aconexPermanent").forEach(x=>x.addEventListener("change",()=>{ x.dataset.manualToggle="1"; recalc(); }));
$("#date")?.addEventListener("change",()=>{
  // Remark 4 defaults on from 27/12/2026, off before — unless Oron
  // toggled it himself in this form (then his toggle wins).
  const box=$$(".aconexPermanent").find(x=>parseInt(x.value,10)===ACONEX_DEVIATIONS_REMARK_ID);
  if(box && !box.dataset.manualToggle && !editingDiaryId)
    box.checked = ($("#date").value||"") >= ACONEX_DEVIATIONS_START_DATE;
  recalc();
});
$$(".aconexField").forEach(x=>x.addEventListener("change",recalc));
$$(".aconexFieldText").forEach(x=>x.addEventListener("input",recalc));
$("#aconexCatalog")?.addEventListener("input",recalc);
$("#addAconexRemarkBtn")?.addEventListener("click",()=>{
  if(!isAdmin()) return;
  const textHe=$("#aconexDailyHe").value.trim(), textEn=$("#aconexDailyEn").value.trim();
  if(!textHe && !textEn){ $("#formError").textContent="יש לכתוב הערה יומית לאקונקס."; return; }
  aconexDailyRemarks.push({category:$("#aconexCategory").value, textHe:textHe||textEn, textEn});
  $("#aconexDailyHe").value=""; $("#aconexDailyEn").value="";
  renderAconexDaily(); recalc();
});
$("#addSsrRemarkBtn")?.addEventListener("click",()=>{
  if(!isAdmin()) return;
  const textHe=$("#aconexDailyHe").value.trim(), textEn=$("#aconexDailyEn").value.trim();
  if($("#aconexSupreme")) $("#aconexSupreme").value="yes";
  aconexDailyRemarks.push({category:"ssr",
    textHe:textHe||"התקיים פיקוח עליון (SSR) היום.",
    textEn:textEn||"SSR (top supervision) inspection was held today."});
  $("#aconexDailyHe").value=""; $("#aconexDailyEn").value="";
  renderAconexDaily(); recalc();
});
$("#copyAconexBtn")?.addEventListener("click",async()=>{
  if(!isAdmin()) return;
  await navigator.clipboard.writeText($("#aconexRemarksEn").textContent);
  $("#copyAconexBtn").textContent="הועתק"; setTimeout(()=>$("#copyAconexBtn").textContent="העתק הערות Aconex באנגלית",1500);
});
