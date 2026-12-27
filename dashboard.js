"use strict";
// דשבורד מהנדס ביצוע — מסך אחד: יומנים, בקרת איכות, יציקות, צ׳קליסטים, לו״ז, סיכומים, חשבון.
// קורא מ־Supabase app_records כמו diary/qa (Store מ־common.js, config.js).
const MAIN_HASH = "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92"; // קוד דשבורד
const MAIN_NAME = "אורון שלמה";
let diaries = [], defects = [], checklists = [], schedule = [];
let month = todayISO().slice(0,7); // YYYY-MM

const num = v => parseFloat(v) || 0;
const monthOf = d => String(d||"").slice(0,7);
const inMonth = d => monthOf(d) === month;
const diaryEntries = d => (d.entries && d.entries.length) ? d.entries
  : (d.contractors||[]).flatMap(c => (c.details||[]).map(x => ({...x, contractor:c.name})));
const isCasting = e => e.action === "casting" || /יציק/.test(e.work||"") || num(e.volume) > 0;
const castingsOf = d => diaryEntries(d).filter(isCasting);
const monthDiaries = () => diaries.filter(d => inMonth(d.date));
const monthVolume = () => monthDiaries().reduce((s,d)=>s+castingsOf(d).reduce((a,e)=>a+num(e.volume),0),0);
const monthWorkers = () => monthDiaries().reduce((s,d)=>s+num(d.total),0);
const byContractor = () => {
  const m = new Map();
  for(const d of monthDiaries()) for(const e of diaryEntries(d)){
    const k = e.contractor || "אחר";
    if(!m.has(k)) m.set(k,{name:k,workers:0,volume:0,days:new Set()});
    const c = m.get(k); c.workers += num(e.count); c.volume += num(e.volume); c.days.add(d.date);
  }
  return [...m.values()].sort((a,b)=>b.workers-a.workers);
};

async function loadAll(){
  const [dRows,qRows,cRows,sRows] = await Promise.all([
    Store.list("diary"), Store.list("qa"), Store.list("dashboard"), Store.list("dashboard")
  ]).catch(async e => { // dashboard kind עדיין לא קיים — לא חוסם
    const [d,q] = await Promise.all([Store.list("diary"), Store.list("qa")]);
    return [d,q,[],[]];
  });
  diaries = dRows.filter(r=>r.kind==="diary").map(r=>({id:r.id,...r.payload}))
    .sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  defects = qRows.filter(r=>r.kind==="defect").map(r=>({id:r.id,...r.payload}));
  checklists = cRows.filter(r=>r.kind==="checklist").map(r=>({id:r.id,...r.payload}));
  schedule = sRows.filter(r=>r.kind==="schedule").map(r=>({id:r.id,...r.payload}))
    .sort((a,b)=>String(a.date).localeCompare(String(b.date)));
}

function kpi(label,value,sub=""){
  return `<div class="kpi"><div class="kpi-num">${esc(value)}</div><div class="kpi-label">${esc(label)}</div>${sub?`<div class="kpi-sub">${esc(sub)}</div>`:""}</div>`;
}
function card(title,body,link=""){
  return `<section class="card"><div class="card-head"><h2>${esc(title)}</h2>${link}</div>${body}</section>`;
}
const empty = t => `<p class="empty">${esc(t)}</p>`;

function render(){
  const md = monthDiaries();
  const open = defects.filter(d=>d.status==="open").length;
  const awaiting = defects.filter(d=>d.status==="awaiting").length;
  const closed = defects.filter(d=>d.status==="closed").length;
  const castList = md.flatMap(d=>castingsOf(d).map(e=>({...e,date:d.date,shift:d.shift})))
    .sort((a,b)=>String(b.date).localeCompare(String(a.date)));

  $("#kpis").innerHTML =
    kpi("קוב בטון בחודש", monthVolume().toLocaleString("he-IL"), `${castList.length} יציקות`) +
    kpi("ימי פועל בחודש", monthWorkers().toLocaleString("he-IL"), `${md.length} יומנים`) +
    kpi("ליקויים פתוחים", open, awaiting?`${awaiting} ממתינים לבדיקה`:"") +
    kpi("ליקויים סגורים", closed, `סה״כ ${defects.length}`);

  $("#diaryCard").innerHTML = card("יומני עבודה",
    md.length ? `<ul class="rows">${md.slice(0,10).map(d=>`<li><b>${fmtDate(d.date)}</b>
      <span>${d.shift==="night"?"לילה":"יום"} · ${num(d.total)} עובדים · ${num(d.inspectors)} פקחים · ${castingsOf(d).reduce((s,e)=>s+num(e.volume),0)} קוב</span>
      <small>${esc(d.savedBy||"")}</small></li>`).join("")}</ul>` : empty("אין יומנים בחודש זה"),
    `<a class="open-app" href="diary.html">פתח יומן</a>`);

  const byCat = {};
  for(const d of defects.filter(x=>x.status!=="closed")) byCat[d.category||"אחר"]=(byCat[d.category||"אחר"]||0)+1;
  $("#qaCard").innerHTML = card("בקרת איכות",
    `<div class="chips"><span class="chip red">פתוחים ${open}</span><span class="chip orange">ממתינים ${awaiting}</span><span class="chip green">סגורים ${closed}</span></div>` +
    (Object.keys(byCat).length?`<ul class="rows">${Object.entries(byCat).map(([k,v])=>`<li><span>${esc(k)}</span><b>${v}</b></li>`).join("")}</ul>`:empty("אין ליקויים פתוחים")) +
    (defects.filter(d=>d.status!=="closed").slice(0,5).map(d=>`<p class="defect">ליקוי ${esc(d.number??"")} · ${esc(d.description||"")}</p>`).join("")),
    `<a class="open-app" href="qa.html">פתח בקרת איכות</a>`);

  $("#castingCard").innerHTML = card("יציקות בחודש",
    castList.length ? `<ul class="rows">${castList.map(e=>`<li><b>${fmtDate(e.date)}</b>
      <span>${esc(e.locationLabel||"")} · ${esc(e.work||"יציקה")}</span><b>${num(e.volume)} קוב</b></li>`).join("")}</ul>
      <p class="total">סה״כ ${monthVolume().toLocaleString("he-IL")} קוב</p>` : empty("אין יציקות עם קוב בחודש זה"));

  $("#checklistCard").innerHTML = card("צ׳קליסטים",
    (checklists.length ? checklists.map(c=>`<div class="checklist"><b>${esc(c.title||"צ׳קליסט")}</b>
      ${(c.items||[]).map((it,i)=>`<label class="check"><input type="checkbox" data-cl="${esc(c.id)}" data-i="${i}" ${it.done?"checked":""}> ${esc(it.text||it)}</label>`).join("")}
      </div>`).join("") : empty("אין צ׳קליסטים")) +
    `<form id="newChecklist" class="inline-form"><input name="title" placeholder="צ׳קליסט חדש" required>
     <input name="items" placeholder="פריטים מופרדים בפסיק"><button>הוסף</button></form>`);

  const upcoming = schedule.filter(s=>String(s.date)>=todayISO()).slice(0,10);
  $("#scheduleCard").innerHTML = card("לו״ז קרוב",
    (upcoming.length ? `<ul class="rows">${upcoming.map(s=>`<li><b>${fmtDate(s.date)}</b><span>${esc(s.title||"")}</span><small>${esc(s.note||"")}</small></li>`).join("")}</ul>` : empty("אין אירועים קרובים")) +
    `<form id="newSchedule" class="inline-form"><input type="date" name="date" required>
     <input name="title" placeholder="אירוע / יציקה" required><button>הוסף</button></form>`);

  $("#summaryCard").innerHTML = card("סיכום חודשי לפי קבלן",
    byContractor().length ? `<table class="tbl"><thead><tr><th>קבלן</th><th>ימי פועל</th><th>ימים</th><th>קוב</th></tr></thead>
      <tbody>${byContractor().map(c=>`<tr><td>${esc(c.name)}</td><td>${c.workers}</td><td>${c.days.size}</td><td>${c.volume}</td></tr>`).join("")}</tbody></table>`
      : empty("אין נתונים בחודש זה"));

  bindForms();
}

function bindForms(){
  $("#newChecklist")?.addEventListener("submit", async ev=>{
    ev.preventDefault();
    const f = new FormData(ev.target);
    const items = String(f.get("items")||"").split(",").map(t=>t.trim()).filter(Boolean).map(text=>({text,done:false}));
    const c = {title:String(f.get("title")).trim(), items, createdAt:new Date().toISOString()};
    await Store.upsert("dashboard","checklist",uid(),c); await refresh();
  });
  $("#newSchedule")?.addEventListener("submit", async ev=>{
    ev.preventDefault();
    const f = new FormData(ev.target);
    await Store.upsert("dashboard","schedule",uid(),{date:f.get("date"),title:String(f.get("title")).trim()});
    await refresh();
  });
  $$("input[data-cl]").forEach(cb=>cb.addEventListener("change", async ()=>{
    const c = checklists.find(x=>x.id===cb.dataset.cl); if(!c) return;
    c.items[+cb.dataset.i].done = cb.checked;
    const {id,...payload} = c;
    await Store.upsert("dashboard","checklist",id,payload);
  }));
}

// הפק חשבון: סיכום חודשי לקבלן מהיומנים — ימי פועל וקוב, להורדה כ־CSV לאקסל.
function produceAccount(){
  const rows = [["חשבון חודשי — תת״ק קפלן", month],[],
    ["קבלן","ימי פועל","ימי עבודה","קוב בטון"],
    ...byContractor().map(c=>[c.name,c.workers,c.days.size,c.volume]),[],
    ["סה״כ קוב בחודש", monthVolume()],
    ["סה״כ ימי פועל", monthWorkers()],
    ["ליקויים פתוחים", defects.filter(d=>d.status==="open").length]];
  downloadCsv(`heshbon-${month}.csv`, rows);
}

async function refresh(){
  $("#status").textContent = "טוען…";
  try{ await loadAll(); render(); $("#status").textContent = ""; }
  catch(e){ $("#status").textContent = "טעינה נכשלה: " + e.message; }
}

async function login(ev){
  ev.preventDefault();
  const name = $("#name").value.trim().replace(/\s+/g," "), code = $("#code").value.trim();
  if(name !== MAIN_NAME || await sha256(code) !== MAIN_HASH){ $("#loginError").textContent = "שם או קוד שגויים"; return; }
  setSession("dashboard",{name:MAIN_NAME,role:"main"});
  showApp();
}
function showApp(){
  $("#login").hidden = true; $("#app").hidden = false;
  $("#month").value = month;
  refresh();
}
document.addEventListener("DOMContentLoaded", ()=>{
  $("#loginForm").addEventListener("submit", login);
  $("#month").addEventListener("change", e=>{ month = e.target.value || month; render(); });
  $("#refreshBtn").addEventListener("click", refresh);
  $("#accountBtn").addEventListener("click", produceAccount);
  $("#logoutBtn").addEventListener("click", ()=>{ setSession("dashboard",null); location.reload(); });
  const s = getSession("dashboard");
  if(s?.role === "main" && s?.name === MAIN_NAME) showApp(); else if(s) setSession("dashboard",null);
});
