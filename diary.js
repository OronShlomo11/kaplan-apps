"use strict";
// Entry codes are stored only as SHA-256 hashes. Change them before
// publishing if needed (see README) — short codes are guessable.
const DIARY_CODES = {
  main: "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4",
  secondary: "0ffe1abd1a08215353c233d6e009613e95eec4253832a761af28ff37ac5a150c"
};
const PRESET = ["CSCEC", "אלקו", "M&E", "אלקטרה", "חמזה א״ט", "אינפרא 1"];
const LOCATIONS = [
  ["A", "כניסה A לסקוב", "Entrance A Laskov"],
  ["B", "כניסה B טוסקניני", "Entrance B Toscanini"],
  ["C", "כניסה C קפלן", "Entrance C Kaplan"],
  ["concourse", "קונקורס", "Concourse"],
  ["platform", "פלטפורמה", "Platform"],
  ["station", "תחנה", "Station"],
  ["other", "אחר", "Other"]
];
const EQUIPMENT = [
  ["forklift","מלגזה","Forklift"],["crane","מנוף","Crane"],["backhoe","מחפרון","Backhoe loader"],
  ["excavator","באגר","Excavator"],["truck_crane","משאית מנוף","Truck crane"],["lift","במת הרמה","Aerial lift"]
];
const EQUIPMENT_LOCATIONS = [["station","תחנה","Station"],["A","כניסה A לסקוב","Entrance A Laskov"],["B","כניסה B טוסקניני","Entrance B Toscanini"],["C","כניסה C קפלן","Entrance C Kaplan"]];
let session = getSession("diary");
let inspectors = 0, lang = "he", diaries = [];
const contractorNames = [...PRESET];

function isMainName(name){ return ["אורון", "Oron", "oron"].includes(name.trim()); }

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

function contractorCard(name){
  const wrap = document.createElement("section");
  wrap.className = "diary-card diary-contractor"; wrap.dataset.contractor = name;
  wrap.innerHTML = `<div class="diary-contractor-head"><h3>${esc(name)}</h3><span class="diary-contractor-total"><span class="cTotal">0</span> פועלים</span></div><div class="rows"></div>
    <button type="button" class="diary-secondary-btn diary-wide addRow">＋ הוסף מיקום / עבודה</button>`;
  const addRow = (loc="concourse", work="", count="") => {
    const row = document.createElement("div"); row.className = "diary-detail-row detailRow";
    row.innerHTML = `
      <div class="diary-detail-grid">
        <div><label>מיקום</label><select class="loc">${LOCATIONS.map(([v,he])=>`<option value="${v}" ${v===loc?"selected":""}>${he}</option>`).join("")}</select></div>
        <div><label>עבודה</label><input class="work" value="${esc(work)}" placeholder="${name==="חמזה א״ט" ? "פועלים יומיים כלליים" : "לדוגמה: ברזל / תבניות"}"></div>
      </div>
      <div class="diary-detail-foot">
        <span class="diary-count-label">פועלים</span>
        <span class="diary-stepper">
          <button type="button" class="diary-round-btn countMinus" aria-label="הפחת פועל">−</button>
          <input class="count diary-count-input" type="number" min="0" step="1" inputmode="numeric" value="${esc(count)}" aria-label="מספר פועלים">
          <button type="button" class="diary-round-btn diary-round-plus countPlus" aria-label="הוסף פועל">+</button>
        </span>
        <button type="button" class="diary-remove-btn removeRow">מחק</button>
      </div>`;
    const countInput = row.querySelector(".count");
    row.querySelector(".countPlus").onclick = () => { countInput.value = (parseInt(countInput.value||"0",10)||0)+1; recalc(); };
    row.querySelector(".countMinus").onclick = () => { countInput.value = Math.max(0,(parseInt(countInput.value||"0",10)||0)-1); recalc(); };
    row.querySelector(".removeRow").onclick = () => { row.remove(); recalc(); };
    row.addEventListener("input", recalc);
    row.addEventListener("change", recalc);
    wrap.querySelector(".rows").appendChild(row);
  };
  wrap.querySelector(".addRow").onclick = () => addRow();
  addRow("concourse", name === "חמזה א״ט" ? "פועלים יומיים כלליים" : "");
  return wrap;
}

const EQUIPMENT_ICONS = {forklift:"🏗️",crane:"🏗️",backhoe:"🚜",excavator:"⛏️",truck_crane:"🚛",lift:"🪜"};
function addEquipmentRow(type="forklift", location="station"){
  const row=document.createElement("div"); row.className="diary-equipment-row equipmentRow";
  row.innerHTML=`<div class="diary-equipment-icon" aria-hidden="true">${EQUIPMENT_ICONS[type]||"🚜"}</div>
  <div class="diary-equipment-fields">
    <div><label>סוג ציוד</label><select class="eqType">${EQUIPMENT.map(([v,he])=>`<option value="${v}" ${v===type?"selected":""}>${he}</option>`).join("")}</select></div>
    <div><label>מיקום</label><select class="eqLoc">${EQUIPMENT_LOCATIONS.map(([v,he])=>`<option value="${v}" ${v===location?"selected":""}>${he}</option>`).join("")}</select></div>
  </div>
  <button type="button" class="diary-remove-btn removeEquipment">מחק</button>`;
  row.querySelector(".eqType").addEventListener("change",e=>{ row.querySelector(".diary-equipment-icon").textContent=EQUIPMENT_ICONS[e.target.value]||"🚜"; });
  row.querySelector(".removeEquipment").onclick=()=>{row.remove();recalc();};
  row.addEventListener("input",recalc); row.addEventListener("change",recalc);
  $("#equipment").appendChild(row);
}
function renderEquipmentQuick(){
  const box=$("#equipmentQuick"); if(!box || box.children.length) return;
  EQUIPMENT.forEach(([v,he],i)=>{
    const b=document.createElement("button");
    b.type="button"; b.className="diary-equipment-quick-btn eq-color-"+i;
    b.innerHTML=`<span aria-hidden="true">${EQUIPMENT_ICONS[v]||"🚜"}</span> ${he}`;
    b.onclick=()=>{ addEquipmentRow(v,"station"); recalc(); };
    box.appendChild(b);
  });
}
function readForm(){
  const contractors = $$("#contractors [data-contractor]").map(card => {
    const details = $$(".detailRow", card).map(row => ({
      location: $(".loc", row).value,
      work: $(".work", row).value.trim(),
      count: Math.max(0, parseInt($(".count", row).value || "0", 10) || 0)
    })).filter(d => d.count > 0 || d.work);
    return {name: card.dataset.contractor, details, total: details.reduce((s,d)=>s+d.count,0)};
  });
  const equipment = $$("#equipment .equipmentRow").map(row=>({type:$(".eqType",row).value, location:$(".eqLoc",row).value}));
  return {
    date: $("#date").value, shift: $("#shift").value,
    contractors, equipment, inspectors, notes: $("#notes").value.trim(),
    total: contractors.reduce((s,c)=>s+c.total,0),
    savedBy: session.name, savedAt: new Date().toISOString()
  };
}

function recalc(){
  const d = readForm();
  $$("#contractors [data-contractor]").forEach((card,i)=> $(".cTotal",card).textContent = d.contractors[i].total);
  $("#grandTotal").textContent = d.total;
  $("#inspectors").textContent = inspectors;
  if($("#summaryInspectors")) $("#summaryInspectors").textContent = inspectors;
  if($("#summaryEquipment")) $("#summaryEquipment").textContent = (d.equipment||[]).length;
  const msg = buildMessage(d);
  $("#message").textContent = msg;
  $("#waBtn").href = "https://wa.me/?text=" + encodeURIComponent(msg);
}

function buildMessage(d){
  const he = lang === "he";
  const shift = {day: he?"משמרת בוקר":"Day shift", night: he?"משמרת לילה":"Night shift", both: he?"בוקר + לילה":"Day + night shift"}[d.shift];
  const lines = [he ? `יומן עבודה — תת״ק קפלן — ${fmtDate(d.date)} — ${shift}`
                    : `Daily work log — Kaplan UGS — ${fmtDate(d.date)} — ${shift}`];
  for(const c of d.contractors){
    if(!c.total && !c.details.length) continue;
    lines.push(`${c.name}: ${c.total}`);
    for(const det of c.details){
      const loc = LOCATIONS.find(([v])=>v===det.location);
      lines.push(`  • ${he?loc[1]:loc[2]}${det.work?` — ${det.work}`:""}: ${det.count}`);
    }
  }
  if(d.equipment?.length){
    lines.push(he ? "ציוד:" : "Equipment:");
    for(const eq of d.equipment){
      const t=EQUIPMENT.find(([v])=>v===eq.type)||EQUIPMENT[0];
      const loc=EQUIPMENT_LOCATIONS.find(([v])=>v===eq.location)||EQUIPMENT_LOCATIONS[0];
      lines.push(`  • ${he?t[1]:t[2]} — ${he?loc[1]:loc[2]}`);
    }
  }
  lines.push(he ? `פקחי תנועה: ${d.inspectors}` : `Traffic inspectors: ${d.inspectors}`);
  lines.push(he ? `סה״כ פועלים: ${d.total}` : `Total workers: ${d.total}`);
  if(d.notes) lines.push((he?"הערות: ":"Notes: ") + d.notes);
  return lines.join("\n");
}

async function loadDiaries(){
  const rows = await Store.list("diary");
  diaries = rows.filter(r=>r.kind==="diary").map(r=>({id:r.id, ...r.payload}));
  renderHistory();
}

function renderHistory(){
  if(session.role !== "main") return;
  $("#historyCard").hidden = false;
  $("#history").innerHTML = diaries.length ? diaries.map(d=>`
    <div class="diary-history-item"><strong>${fmtDate(d.date)}</strong> · ${esc(d.savedBy||"")} · סה״כ ${d.total||0} פועלים · ${d.inspectors||0} פקחים
    <div class="muted small">${(d.contractors||[]).filter(c=>c.total).map(c=>`${esc(c.name)}: ${c.total}`).join(" · ")}</div>
    ${d.equipment?.length?`<div class="muted small">ציוד: ${d.equipment.map(eq=>{const t=EQUIPMENT.find(([v])=>v===eq.type);const loc=EQUIPMENT_LOCATIONS.find(([v])=>v===eq.location);return esc((t?t[1]:eq.type)+" — "+(loc?loc[1]:eq.location));}).join(" · ")}</div>`:""}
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
  if(!d.date){ $("#formError").textContent = "חסר תאריך."; return; }
  $("#formError").textContent = "";
  try{
    await Store.upsert("diary", "diary", uid(), d);
    alert("היומן נשמר ומרוכז אצל אורון.");
    if(session.role === "main") await loadDiaries();
  }catch(e){ $("#formError").textContent = "השמירה נכשלה: " + e.message; }
}

function exportCsv(){
  const rows = [["תאריך","משמרת","נשמר על ידי","קבלן","מיקום","עבודה","פועלים","פקחי תנועה","סה״כ"]];
  for(const d of diaries) for(const c of d.contractors||[]) for(const det of c.details||[])
    rows.push([d.date,d.shift,d.savedBy,c.name,det.location,det.work,det.count,d.inspectors,d.total]);
  for(const d of diaries) for(const eq of d.equipment||[])
    rows.push([d.date,d.shift,d.savedBy,"ציוד",eq.location,(EQUIPMENT.find(([v])=>v===eq.type)||[])[1]||eq.type,"",d.inspectors,d.total]);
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
  if(!$("#contractors").children.length) contractorNames.forEach(n=> $("#contractors").appendChild(contractorCard(n)));
  $("#date").value ||= todayISO();
  recalc();
  if(session.role === "main"){ try{ await loadDiaries(); }catch(e){ $("#formError").textContent = e.message; } }
}

$("#loginBtn").onclick = login;
$("#switchBtn").onclick = () => { session = null; setSession("diary", null); showApp(); };
$("#refreshBtn").onclick = () => session?.role==="main" ? loadDiaries() : recalc();
$("#inspPlus").onclick = () => { inspectors++; recalc(); };
$("#inspMinus").onclick = () => { inspectors = Math.max(0, inspectors-1); recalc(); };
$("#addContractorBtn").onclick = () => {
  const name = $("#extraName").value.trim(); if(!name) return;
  $("#contractors").appendChild(contractorCard(name)); $("#extraName").value=""; recalc();
};
$("#addEquipmentBtn").onclick=()=>{addEquipmentRow();recalc();};
$("#diaryForm").addEventListener("input", recalc);
$("#diaryForm").addEventListener("change", recalc);
$("#diaryForm").addEventListener("submit", saveDiary);
$("#langHe").onclick = () => { lang="he"; $("#langHe").classList.add("active"); $("#langEn").classList.remove("active"); recalc(); };
$("#langEn").onclick = () => { lang="en"; $("#langEn").classList.add("active"); $("#langHe").classList.remove("active"); recalc(); };
$("#copyBtn").onclick = async () => { await navigator.clipboard.writeText($("#message").textContent); $("#copyBtn").textContent="הועתק"; setTimeout(()=>$("#copyBtn").textContent="העתק",1500); };
$("#exportBtn").onclick = exportCsv;
$$("#shiftPills [data-shift]").forEach(b=> b.onclick = () => {
  $("#shift").value = b.dataset.shift;
  $$("#shiftPills [data-shift]").forEach(x=>x.classList.toggle("active", x===b));
  recalc();
});
syncBanner($("#sync"));
showApp();
setInterval(()=>{ if(session?.role==="main") loadDiaries().catch(()=>{}); }, 60000);
