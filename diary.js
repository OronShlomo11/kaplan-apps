"use strict";
// Entry codes are stored only as SHA-256 hashes. Change them before
// publishing if needed (see README) — short codes are guessable.
const DIARY_CODES = {
  main: "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4",
  secondary: "0ffe1abd1a08215353c233d6e009613e95eec4253832a761af28ff37ac5a150c"
};
const PRESET = ["CSCEC", "אלקו", "M&E", "אלקטרה", "חמזה א״ט"];
const LOCATIONS = [
  ["A", "כניסה A לסקוב", "Entrance A Laskov"],
  ["B", "כניסה B טוסקניני", "Entrance B Toscanini"],
  ["C", "כניסה C קפלן", "Entrance C Kaplan"],
  ["concourse", "קונקורס", "Concourse"],
  ["platform", "פלטפורמה", "Platform"],
  ["station", "תחנה", "Station"],
  ["other", "אחר", "Other"]
];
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
  wrap.className = "card"; wrap.dataset.contractor = name;
  wrap.innerHTML = `<h3>${esc(name)} — סה״כ <span class="cTotal">0</span></h3><div class="rows"></div>
    <button type="button" class="secondary addRow">הוסף מיקום / עבודה</button>`;
  const addRow = (loc="concourse", work="", count="") => {
    const row = document.createElement("div"); row.className = "row detailRow";
    row.innerHTML = `
      <div><label>מיקום</label><select class="loc">${LOCATIONS.map(([v,he])=>`<option value="${v}" ${v===loc?"selected":""}>${he}</option>`).join("")}</select></div>
      <div><label>עבודה</label><input class="work" value="${esc(work)}" placeholder="${name==="חמזה א״ט" ? "פועלים יומיים כלליים" : "לדוגמה: ברזל / תבניות"}"></div>
      <div><label>פועלים</label><input class="count" type="number" min="0" step="1" inputmode="numeric" value="${esc(count)}"></div>
      <button type="button" class="secondary narrow removeRow">מחק</button>`;
    row.querySelector(".removeRow").onclick = () => { row.remove(); recalc(); };
    row.addEventListener("input", recalc);
    wrap.querySelector(".rows").appendChild(row);
  };
  wrap.querySelector(".addRow").onclick = () => addRow();
  addRow("concourse", name === "חמזה א״ט" ? "פועלים יומיים כלליים" : "");
  return wrap;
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
  return {
    date: $("#date").value, shift: $("#shift").value,
    contractors, inspectors, notes: $("#notes").value.trim(),
    total: contractors.reduce((s,c)=>s+c.total,0),
    savedBy: session.name, savedAt: new Date().toISOString()
  };
}

function recalc(){
  const d = readForm();
  $$("#contractors [data-contractor]").forEach((card,i)=> $(".cTotal",card).textContent = d.contractors[i].total);
  $("#grandTotal").textContent = d.total;
  $("#inspectors").textContent = inspectors;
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
    <div class="card"><strong>${fmtDate(d.date)}</strong> · ${esc(d.savedBy||"")} · סה״כ ${d.total||0} פועלים · ${d.inspectors||0} פקחים
    <div class="muted small">${(d.contractors||[]).filter(c=>c.total).map(c=>`${esc(c.name)}: ${c.total}`).join(" · ")}</div>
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
  downloadCsv("yoman-avoda.csv", rows);
}

async function showApp(){
  $("#login").hidden = !!session;
  $("#app").hidden = !session;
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
$("#diaryForm").addEventListener("input", recalc);
$("#diaryForm").addEventListener("submit", saveDiary);
$("#langHe").onclick = () => { lang="he"; $("#langHe").classList.add("active"); $("#langEn").classList.remove("active"); recalc(); };
$("#langEn").onclick = () => { lang="en"; $("#langEn").classList.add("active"); $("#langHe").classList.remove("active"); recalc(); };
$("#copyBtn").onclick = async () => { await navigator.clipboard.writeText($("#message").textContent); $("#copyBtn").textContent="הועתק"; setTimeout(()=>$("#copyBtn").textContent="העתק הודעה",1500); };
$("#exportBtn").onclick = exportCsv;
syncBanner($("#sync"));
showApp();
setInterval(()=>{ if(session?.role==="main") loadDiaries().catch(()=>{}); }, 60000);
