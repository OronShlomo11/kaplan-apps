"use strict";
// Entry codes are stored only as SHA-256 hashes. Change them before
// publishing if needed (see README) — short codes are guessable.
const DIARY_CODES = {
  main: "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4",
  secondary: "0ffe1abd1a08215353c233d6e009613e95eec4253832a761af28ff37ac5a150c"
};

// ===== Cascade: place -> area -> section -> action -> contractor =====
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
    ["platform", "פלטפורם", "Platform"],
    ["sidewall", "קיר צד", "Side Wall"],
    ["top_of_box", "Top of Box", "Top of Box"],
    ["columns", "עמודים", "Columns"],
    ["blast_room", "חדר פיצוץ", "Blast Room"],
    ["north_stair", "חדר מדרגות צפוני", "North Stair Room"],
    ["south_stair", "חדר מדרגות דרומי", "South Stair Room"],
    ["other", "אחר", "Other"]
  ],
  entrance: [
    ["base_slab", "Base Slab", "Base Slab"],
    ["inner_walls", "קירות פנים", "Inner Walls"],
    ["concrete_elements", "אלמנטי בטון", "Concrete Elements"],
    ["other", "אחר", "Other"]
  ],
  other: [["other", "אחר", "Other"]]
};
// Sections per area; areas not listed have no numbered section.
const SECTIONS = { concourse: 7, platform: 7, sidewall: 12 };
const ACTIONS = [
  ["rebar", "ברזל", "Rebar"],
  ["formwork", "טפסנות", "Formwork"],
  ["casting", "יציקה", "Casting"],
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
const CONTRACTORS = ["CSCEC אינפרא 2", "CSCEC אינפרא 1", "אלקו", "M&E", "אלקטרה", "חמזה א״ט"];
const DEFAULT_CONTRACTOR = "CSCEC אינפרא 2";
const INFRA1 = "CSCEC אינפרא 1";
// Old saved/preset names -> current contractor names.
const CONTRACTOR_ALIASES = {"אינפרא 1": INFRA1, "אינפרא 2": DEFAULT_CONTRACTOR, "CSCEC": DEFAULT_CONTRACTOR};
function normalizeContractor(name){ return CONTRACTOR_ALIASES[name] || name; }
// Combined place+area in ONE tap (shorter: no separate place then area
// steps). value = "place|area"; entrances then show their own area chips.
const LOCATION_CHIPS = [
  ["station|concourse", "קונקורס"],
  ["station|platform", "פלטפורם"],
  ["station|sidewall", "קיר צד"],
  ["station|top_of_box", "Top of Box"],
  ["station|columns", "עמודים"],
  ["station|blast_room", "חדר פיצוץ"],
  ["station|north_stair", "מדרגות צפוני"],
  ["station|south_stair", "מדרגות דרומי"],
  ["entranceA|base_slab", "כניסה A לסקוב"],
  ["entranceB|base_slab", "כניסה B טוסקניני"],
  ["entranceC|base_slab", "כניסה C קפלן"],
  ["other|other", "אחר"]
];

const EQUIPMENT = [
  ["forklift","מלגזה","Forklift"],["crane","מנוף","Crane"],["backhoe","מחפרון","Backhoe loader"],
  ["excavator","באגר","Excavator"],["truck_crane","משאית מנוף","Truck crane"],["lift","במת הרמה","Aerial lift"],["concrete_pump","משאבת בטון","Concrete pump"]
];
const EQUIPMENT_ICONS = {forklift:"🏗️",crane:"🏗️",backhoe:"🚜",excavator:"⛏️",truck_crane:"🚛",lift:"🪜",concrete_pump:"🚚"};
const EQUIPMENT_LOCATIONS = [["station","תחנה","Station"],["A","כניסה A לסקוב","Entrance A Laskov"],["B","כניסה B טוסקניני","Entrance B Toscanini"],["C","כניסה C קפלן","Entrance C Kaplan"]];
const CRANE_OWNERS = [["CSCEC","CSCEC"],["אלקטרה","אלקטרה"]]; // מי הזמין את המנוף
const MAX_QTY = 6;

let session = getSession("diary");
let inspectors = 0, lang = "he", diaries = [];
const extraContractors = [];

function isMainName(name){ return ["אורון", "Oron", "oron"].includes(name.trim()); }
function labelOf(list, value, he=true){
  const item = list.find(([v])=>v===value);
  return item ? (he ? item[1] : item[2]) : (value || "");
}
function areasFor(place){
  if(place === "station") return AREAS.station;
  if(place.startsWith("entrance")) return AREAS.entrance;
  return AREAS.other;
}
function contractorChipOptions(){
  return [...CONTRACTORS, ...extraContractors].map(n=>[n,n]).concat([["other","אחר"]]);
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

// One cascade entry row.
function addEntry(preset = {}){
  const row = document.createElement("div");
  row.className = "diary-entry entryRow";
  row.innerHTML = `
    <div class="diary-cascade">
      <div class="diary-step"><label>1 · מיקום</label>
        <input type="hidden" class="place" value="station"><input type="hidden" class="area" value="concourse">
        <div class="diary-chips locationChips" role="group" aria-label="מיקום"></div>
        <div class="diary-chips entranceAreaChips" role="group" aria-label="אזור בכניסה" hidden></div>
        <input class="placeOther diary-other-input" placeholder="כתוב ידנית" hidden>
        <input class="areaOther diary-other-input" placeholder="כתוב ידנית" hidden></div>
      <div class="diary-step sectionStep"><label>2 · מקטע</label>
        <input type="hidden" class="section" value="1"><div class="diary-chips diary-chips-small sectionChips" role="group" aria-label="מקטע"></div>
        <input class="sectionOther diary-other-input" placeholder="כתוב ידנית" hidden></div>
      <div class="diary-step"><label>3 · פעולה</label>
        <input type="hidden" class="action" value="rebar"><div class="diary-chips actionChips" role="group" aria-label="פעולה"></div>
        <input class="actionOther diary-other-input" placeholder="כתוב ידנית" hidden></div>
      <div class="diary-step diary-contractor-step">
        <input type="hidden" class="contractor" value="${DEFAULT_CONTRACTOR}">
        <button type="button" class="diary-contractor-toggle" aria-expanded="false"></button>
        <div class="contractorBox" hidden>
          <div class="diary-chips contractorChips" role="group" aria-label="קבלן"></div>
          <input class="contractorOther diary-other-input" placeholder="שם הקבלן" hidden>
        </div></div>
    </div>
    <div class="diary-detail-foot">
      <span class="diary-count-label">פועלים</span>
      <span class="diary-stepper">
        <button type="button" class="diary-round-btn countMinus" aria-label="הפחת פועל">−</button>
        <input class="count diary-count-input" type="number" min="0" step="1" inputmode="numeric" value="${esc(preset.count ?? "")}" aria-label="מספר פועלים">
        <button type="button" class="diary-round-btn diary-round-plus countPlus" aria-label="הוסף פועל">+</button>
      </span>
      <button type="button" class="diary-remove-btn removeEntry">מחק</button>
    </div>`;
  const place = $(".place", row), area = $(".area", row), section = $(".section", row),
        action = $(".action", row), contractor = $(".contractor", row);

  function locationValue(){
    if(place.value.startsWith("entrance")) return place.value + "|base_slab";
    return place.value + "|" + area.value;
  }
  function renderLocation(){
    renderChips($(".locationChips",row), LOCATION_CHIPS, locationValue(), v=>{
      const [pl,ar] = v.split("|");
      // Switching entrance keeps the chosen entrance area; entering an
      // entrance from the station starts at Base Slab.
      const keepEntranceArea = pl.startsWith("entrance") && place.value.startsWith("entrance")
        && AREAS.entrance.some(([x])=>x===area.value);
      place.value = pl;
      area.value = keepEntranceArea ? area.value : ar;
      renderLocation(); fillSections(); recalc();
    });
    const isEntrance = place.value.startsWith("entrance");
    const box = $(".entranceAreaChips",row);
    box.hidden = !isEntrance;
    if(isEntrance){
      if(!AREAS.entrance.some(([x])=>x===area.value)) area.value = "base_slab";
      renderChips(box, AREAS.entrance.map(([v,he])=>[v,he]), area.value, v=>{
        area.value=v; renderLocation(); fillSections(); recalc();
      });
    }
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
    syncOthers();
  }
  function syncOthers(){
    $(".placeOther", row).hidden = place.value !== "other";
    $(".areaOther", row).hidden = area.value !== "other";
    $(".sectionOther", row).hidden = section.value !== "other";
    $(".actionOther", row).hidden = action.value !== "other";
    $(".contractorOther", row).hidden = contractor.value !== "other";
  }
  $(".contractorOther",row).addEventListener("input", renderContractor);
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
  $(".removeEntry", row).onclick = () => { row.remove(); recalc(); };
  row.addEventListener("input", recalc);

  if(preset.place) place.value = preset.place;
  if(preset.area) area.value = preset.area;
  if(preset.section) section.value = String(preset.section);
  if(preset.action) action.value = preset.action;
  renderLocation();
  fillSections();
  renderAction();
  applyDefaultContractor();
  if(preset.contractor){
    contractor.value = normalizeContractor(preset.contractor);
    if(preset.contractorManual) row.dataset.contractorManual = "1";
    renderContractor();
  }
  syncOthers();
  $("#entries").appendChild(row);
  return row;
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
  const sectionHe = section==="other" ? (manual(".sectionOther")||"אחר") : (section ? `מקטע ${section}` : "");
  const sectionEn = section==="other" ? (manual(".sectionOther")||"Other") : (section ? `Section ${section}` : "");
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
    placeLabel: placeHe, areaLabel: areaHe, sectionLabel: sectionHe,
    location, locationLabel: locationHe, locationLabelEn: locationEn,
    work: actionHe, workEn: actionEn,
    count: Math.max(0, parseInt($(".count", row).value || "0", 10) || 0)
  };
}

// ===== Equipment: one row per type+location, quantity chips 1-6 =====
function addEquipmentRow(type="forklift", location="station", quantity=1, owner=""){
  // Type is set directly by tapping the equipment tile above — no
  // second type selection in the row. Only location, quantity and
  // (for a crane) owner are chosen here.
  const row=document.createElement("div"); row.className="diary-equipment-row equipmentRow";
  row.innerHTML=`<div class="diary-equipment-icon" aria-hidden="true">${EQUIPMENT_ICONS[type]||"🚜"}</div>
  <div class="diary-equipment-fields">
    <div class="diary-eq-title">${esc(labelOf(EQUIPMENT,type))}</div>
    <input type="hidden" class="eqType" value="${esc(type)}">
    <div class="diary-eq-loc-wrap"><label>מיקום</label>
      <input type="hidden" class="eqLoc" value="${esc(location)}">
      <div class="diary-chips eqLocChips" role="group" aria-label="מיקום הציוד"></div></div>
    <div class="diary-eq-qty-wrap"><label>כמות</label>
      <div class="diary-qty-chips" role="group" aria-label="כמות">
        ${Array.from({length:MAX_QTY},(_,i)=>`<button type="button" class="diary-qty-chip${i+1===quantity?" active":""}" data-qty="${i+1}">${i+1}</button>`).join("")}
      </div></div>
    <div class="diary-eq-owner-wrap" ${type==="crane"?"":"hidden"}><label>מי הזמין את המנוף? *</label>
      <div class="diary-qty-chips diary-owner-chips" role="group" aria-label="מזמין המנוף">
        ${CRANE_OWNERS.map(([v,he])=>`<button type="button" class="diary-qty-chip diary-owner-chip${v===owner?" active":""}" data-owner="${esc(v)}">${he}</button>`).join("")}
      </div></div>
  </div>
  <button type="button" class="diary-remove-btn removeEquipment">מחק</button>`;
  row.dataset.quantity = quantity;
  row.dataset.owner = type==="crane" ? owner : "";
  const eqLoc = $(".eqLoc",row);
  function renderEqLoc(){
    renderChips($(".eqLocChips",row), EQUIPMENT_LOCATIONS.map(([v,he])=>[v,he]), eqLoc.value,
      v=>{ eqLoc.value=v; renderEqLoc(); recalc(); });
  }
  renderEqLoc();
  $$(".diary-qty-chip[data-qty]",row).forEach(b=> b.onclick=()=>{
    row.dataset.quantity=b.dataset.qty;
    $$(".diary-qty-chip[data-qty]",row).forEach(x=>x.classList.toggle("active",x===b));
    recalc();
  });
  $$(".diary-owner-chip",row).forEach(b=> b.onclick=()=>{
    row.dataset.owner=b.dataset.owner;
    $$(".diary-owner-chip",row).forEach(x=>x.classList.toggle("active",x===b));
    row.classList.remove("diary-invalid");
    recalc();
  });
  $(".removeEquipment",row).onclick=()=>{row.remove();recalc();};
  row.addEventListener("input",recalc); row.addEventListener("change",recalc);
  $("#equipment").appendChild(row);
  return row;
}
function renderEquipmentQuick(){
  const box=$("#equipmentQuick"); if(!box || box.children.length) return;
  EQUIPMENT.forEach(([v,he],i)=>{
    const b=document.createElement("button");
    b.type="button"; b.className="diary-equipment-quick-btn eq-color-"+i;
    b.innerHTML=`<span aria-hidden="true">${EQUIPMENT_ICONS[v]||"🚜"}</span> ${he}`;
    b.onclick=()=>{
      // Pressing a type that already has a row at the station does not
      // add a duplicate — it jumps to that row to pick the quantity.
      const existing = $$("#equipment .equipmentRow").find(r=>$(".eqType",r).value===v && $(".eqLoc",r).value==="station");
      const row = existing || addEquipmentRow(v,"station");
      row.scrollIntoView({behavior:"smooth", block:"center"});
      row.classList.add("diary-flash");
      setTimeout(()=>row.classList.remove("diary-flash"), 900);
      recalc();
    };
    box.appendChild(b);
  });
}

function readForm(){
  const entries = $$("#entries .entryRow").map(readEntry).filter(e=>e.count>0);
  // Group by contractor for the message / history / CSV (legacy shape).
  const byContractor = new Map();
  for(const e of entries){
    if(!byContractor.has(e.contractor)) byContractor.set(e.contractor, {name:e.contractor, details:[], total:0});
    const c = byContractor.get(e.contractor);
    c.details.push(e); c.total += e.count;
  }
  const contractors = [...byContractor.values()];
  const equipment = $$("#equipment .equipmentRow").map(row=>({
    type:$(".eqType",row).value, location:$(".eqLoc",row).value,
    quantity: Math.min(MAX_QTY, Math.max(1, parseInt(row.dataset.quantity||"1",10)||1)),
    ...( $(".eqType",row).value==="crane" ? {owner: row.dataset.owner||""} : {} )
  }));
  return {
    date: $("#date").value, shift: $("#shift").value,
    entries, contractors, equipment, inspectors, notes: $("#notes").value.trim(),
    total: entries.reduce((s,e)=>s+e.count,0),
    savedBy: session.name, savedAt: new Date().toISOString()
  };
}

function recalc(){
  const d = readForm();
  $("#grandTotal").textContent = d.total;
  $("#inspectors").textContent = inspectors;
  if($("#summaryInspectors")) $("#summaryInspectors").textContent = inspectors;
  if($("#summaryEquipment")) $("#summaryEquipment").textContent =
    (d.equipment||[]).reduce((s,eq)=>s+(eq.quantity||1),0);
  const msg = buildMessage(d);
  $("#message").textContent = msg;
  $("#waBtn").href = "https://wa.me/?text=" + encodeURIComponent(msg);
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
      lines.push(`  • ${loc}${work?` — ${work}`:""}: ${det.count}`);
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
  lines.push(he ? `פקחי תנועה: ${d.inspectors}` : `Traffic inspectors: ${d.inspectors}`);
  lines.push(he ? `סה״כ פועלים: ${d.total}` : `Total workers: ${d.total}`);
  if(d.notes) lines.push((he?"הערות: ":"Notes: ") + d.notes);
  return lines.join("\n");
}

// Mandatory fields: traffic inspectors, and crane owner when a crane
// is listed. Returns an error string, or "" when valid.
function validate(d){
  if(!d.date) return "חסר תאריך.";
  if(!d.entries.length) return "יש למלא לפחות שורת עבודה אחת עם מספר פועלים.";
  const craneRow = $$("#equipment .equipmentRow").find(r=>$(".eqType",r).value==="crane" && !r.dataset.owner);
  if(craneRow){
    craneRow.classList.add("diary-invalid");
    craneRow.scrollIntoView({behavior:"smooth", block:"center"});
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
  const rows = await Store.list("diary");
  diaries = rows.filter(r=>r.kind==="diary").map(r=>({id:r.id, ...r.payload}));
  renderHistory();
}

function equipmentLabel(eq){
  const t=EQUIPMENT.find(([v])=>v===eq.type);
  const loc=EQUIPMENT_LOCATIONS.find(([v])=>v===eq.location);
  return (t?t[1]:eq.type) + (eq.quantity>1?` ×${eq.quantity}`:"")
    + " — " + (loc?loc[1]:eq.location) + (eq.owner?` (הזמין: ${eq.owner})`:"");
}
function renderHistory(){
  if(session.role !== "main") return;
  $("#historyCard").hidden = false;
  $("#history").innerHTML = diaries.length ? diaries.map(d=>`
    <div class="diary-history-item"><strong>${fmtDate(d.date)}</strong> · ${esc(d.savedBy||"")} · סה״כ ${d.total||0} פועלים · ${d.inspectors||0} פקחים
    <div class="muted small">${(d.contractors||[]).filter(c=>c.total).map(c=>`${esc(c.name)}: ${c.total}`).join(" · ")}</div>
    ${d.equipment?.length?`<div class="muted small">ציוד: ${d.equipment.map(eq=>esc(equipmentLabel(eq))).join(" · ")}</div>`:""}
    <button class="red" data-del="${d.id}">מחק יומן</button></div>`).join("")
    : `<p class="muted">אין יומנים שמורים עדיין.</p>`;
  $$("#history [data-del]").forEach(b=> b.onclick = async () => {
    if(!confirm("למחוק את היומן?")) return;
    await Store.remove("diary", b.dataset.del); await loadDiaries();
  });
}

async function saveDiary(ev){
  ev.preventDefault();
  const d = readForm();
  const err = validate(d);
  $("#formError").textContent = err;
  if(err) return;
  try{
    await Store.upsert("diary", "diary", uid(), d);
    alert("היומן נשמר ומרוכז אצל אורון.");
    if(session.role === "main") await loadDiaries();
  }catch(e){ $("#formError").textContent = "השמירה נכשלה: " + e.message; }
}

function exportCsv(){
  const rows = [["תאריך","משמרת","נשמר על ידי","קבלן","תחנה/כניסה","אזור","מקטע","פעולה","מיקום","פועלים","פקחי תנועה","סה״כ"]];
  for(const d of diaries) for(const c of d.contractors||[]) for(const det of c.details||[])
    rows.push([d.date,d.shift,d.savedBy,c.name,det.placeLabel||"",det.areaLabel||"",det.sectionLabel||"",det.work||"",det.locationLabel||det.location||"",det.count,d.inspectors,d.total]);
  for(const d of diaries) for(const eq of d.equipment||[])
    rows.push([d.date,d.shift,d.savedBy,"ציוד","","","",equipmentLabel(eq),eq.location,eq.quantity||1,d.inspectors,d.total]);
  downloadCsv("yoman-avoda.csv", rows);
}

async function showApp(){
  $("#login").hidden = !!session;
  $("#app").hidden = !session;
  if($("#bottomBar")) $("#bottomBar").hidden = !session;
  document.body.classList.toggle("diary-logged-in", !!session);
  renderEquipmentQuick();
  if(!session) return;
  $("#who").textContent = `${session.name} · ${session.role==="main"?"משתמש ראשי":"משתמש משני"}`;
  if(!$("#entries").children.length) addEntry();
  $("#date").value ||= todayISO();
  recalc();
  if(session.role === "main"){ try{ await loadDiaries(); }catch(e){ $("#formError").textContent = e.message; } }
}

$("#loginBtn").onclick = login;
$("#switchBtn").onclick = () => { session = null; setSession("diary", null); showApp(); };
$("#refreshBtn").onclick = () => session?.role==="main" ? loadDiaries() : recalc();
$("#inspPlus").onclick = () => { inspectors++; $("#inspectorsCard").classList.remove("diary-invalid"); recalc(); };
$("#inspMinus").onclick = () => { inspectors = Math.max(0, inspectors-1); recalc(); };
$("#addEntryBtn").onclick = () => {
  // New row copies the previous row (same location/action/contractor)
  // and advances the section by one — usually only the count is left.
  const rows = $$("#entries .entryRow");
  const last = rows[rows.length-1];
  if(last){
    const prev = readEntry(last);
    const max = SECTIONS[prev.area];
    const n = parseInt(prev.section,10);
    addEntry({place:prev.place, area:prev.area, action:prev.action,
      contractor:prev.contractor, contractorManual:last.dataset.contractorManual==="1",
      section: max && n ? String(Math.min(max, n+1)) : prev.section});
  } else addEntry();
  recalc();
};
$("#addContractorBtn").onclick = () => {
  const name = $("#extraName").value.trim(); if(!name) return;
  name = normalizeContractor(name);
  if(!CONTRACTORS.includes(name) && !extraContractors.includes(name)) extraContractors.push(name);
  // Refresh every entry's contractor chips, keeping current choices.
  $$("#entries .entryRow").forEach(row=> row._renderContractor && row._renderContractor());
  $("#extraName").value=""; recalc();
};
$("#diaryForm").addEventListener("input", recalc);
$("#diaryForm").addEventListener("change", recalc);
$("#diaryForm").addEventListener("submit", saveDiary);
$("#langHe").onclick = () => { lang="he"; $("#langHe").classList.add("active"); $("#langEn").classList.remove("active"); recalc(); };
$("#langEn").onclick = () => { lang="en"; $("#langEn").classList.add("active"); $("#langHe").classList.remove("active"); recalc(); };
function guardSend(ev){
  const err = validate(readForm());
  $("#formError").textContent = err;
  if(err){ ev.preventDefault(); return false; }
  return true;
}
$("#waBtn").addEventListener("click", guardSend);
$("#copyBtn").onclick = async (ev) => {
  if(!guardSend(ev)) return;
  await navigator.clipboard.writeText($("#message").textContent);
  $("#copyBtn").textContent="הועתק"; setTimeout(()=>$("#copyBtn").textContent="העתק",1500);
};
$("#exportBtn").onclick = exportCsv;
$$("#shiftPills [data-shift]").forEach(b=> b.onclick = () => {
  $("#shift").value = b.dataset.shift;
  $$("#shiftPills [data-shift]").forEach(x=>x.classList.toggle("active", x===b));
  recalc();
});
syncBanner($("#sync"));
showApp();
setInterval(()=>{ if(session?.role==="main") loadDiaries().catch(()=>{}); }, 60000);
