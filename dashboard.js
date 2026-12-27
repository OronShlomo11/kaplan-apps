"use strict";
// דשבורד מהנדס ביצוע — מסך אחד: יומנים, בקרת איכות, יציקות, צ׳קליסטים, לו״ז, סיכומים, חשבון.
// קורא מ־Supabase app_records כמו diary/qa (Store מ־common.js, config.js).
const MAIN_HASH = "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92"; // קוד דשבורד
const MAIN_NAME = "אורון שלמה";
let diaries = [], defects = [], checklists = [], schedule = [];

// לו״ז CSCEC: תחנה 18/12/2026, כניסות 26/12/2026, מצגת/לו״ז דו־שבועי ותיקוני ישיבה 27/12/2026.
// במקום שיש סתירה בין מקורות היא מסומנת "לבדיקה", לא הוכרעה כאן.
const CSCEC_SCHEDULE = [
  {title:"ברזל כניסת קפלן Base Slab", start:"2026-12-27", end:"2027-01-05", source:"לו״ז כניסות", note:"במצגת עד 03/01 — לבדיקה", check:true},
  {title:"העברת תמיכות קונקורס מקטע 1 ← 3", start:"2026-12-28", end:"2027-01-03", source:"מצגת דו־שבועית"},
  {title:"קונקורס מקטע 7 — הקמת פיגומים", start:"2026-12-25", end:"2027-01-01", source:"לו״ז תחנה 18/12"},
  {title:"חדר מדרגות צפוני — ברזל ותבניות", start:"2026-12-25", end:"2027-01-01", source:"לו״ז תחנה 18/12"},
  {title:"חדר פיצוץ — תבניות", start:"2026-12-29", end:"2026-12-30", source:"לו״ז תחנה 18/12"},
  {title:"יציקת קיר מקטע 9", start:"2026-12-30", end:"2026-12-30", source:"ישיבה 27/12", casting:true},
  {title:"פיקוח הארקות קונקורס מקטע 7", start:"2026-12-30", end:"2026-12-30", source:"ישיבה 27/12"},
  {title:"כניסה A לסקוב — פירוק תמיכות פלדה +13", start:"2026-12-30", end:"2027-01-04", source:"לו״ז כניסות"},
  {title:"יציקת חדר פיצוץ", start:"2026-12-31", end:"2026-12-31", source:"לו״ז תחנה 18/12", casting:true},
  {title:"קונקורס מקטע 7 — ברזל", start:"2027-01-03", end:"2027-01-10", source:"לו״ז תחנה 18/12"},
  {title:"יציקת חדר מדרגות צפוני", start:"2027-01-03", end:"2027-01-03", source:"לו״ז תחנה 18/12", casting:true},
  {title:"יציקת קיר מקטע 10", start:"2027-01-03", end:"2027-01-03", source:"מצגת דו־שבועית", casting:true},
  {title:"פיקוח עליון והארקות כניסת קפלן Base Slab", start:"2027-01-04", end:"2027-01-04", source:"ישיבה 27/12"},
  {title:"ברזל קונקורס מקטע 3", start:"2027-01-04", end:"2027-01-04", source:"מצגת דו־שבועית", note:"בלו״ז תחנה ברזל רק מ־25/01 — לבדיקה", check:true},
  {title:"חדר פיצוץ — תבניות", start:"2027-01-05", end:"2027-01-07", source:"לו״ז תחנה 18/12"},
  {title:"כניסה A לסקוב — פירוק Waler beam", start:"2027-01-05", end:"2027-01-07", source:"לו״ז כניסות"},
  {title:"יציקת כניסת קפלן Base Slab — 290 קוב", start:"2027-01-06", end:"2027-01-06", source:"לו״ז כניסות", note:"במצגת 04/01 — לבדיקה", casting:true, check:true},
  {title:"יציקת קיר מקטע 12", start:"2027-01-06", end:"2027-01-06", source:"מצגת דו־שבועית", casting:true},
  {title:"פיקוח הארקות וכניסת חשמל לצנרת קונקורס מקטע 3", start:"2027-01-07", end:"2027-01-07", source:"ישיבה 27/12"},
  {title:"אשפרה כניסת קפלן Base Slab", start:"2027-01-07", end:"2027-01-07", source:"לו״ז כניסות"},
  {title:"יציקת חדר פיצוץ", start:"2027-01-08", end:"2027-01-08", source:"לו״ז תחנה 18/12", casting:true},
  {title:"כניסת קפלן Side Wall-A — איטום", start:"2027-01-08", end:"2027-01-11", source:"לו״ז כניסות", note:"No design at now", check:true},
  {title:"כניסה A לסקוב — פירוק Corbel", start:"2027-01-08", end:"2027-01-10", source:"לו״ז כניסות"},
  {title:"יציקת קיר מקטע 11", start:"2027-01-10", end:"2027-01-10", source:"מצגת דו־שבועית", casting:true},
  {title:"יציקת קונקורס מקטע 7", start:"2027-01-11", end:"2027-01-11", source:"לו״ז תחנה 18/12", casting:true},
  {title:"כניסה A לסקוב — ניקוי לגראוט", start:"2027-01-11", end:"2027-01-13", source:"לו״ז כניסות"},
  {title:"כניסת קפלן Side Wall-A — ברזל", start:"2027-01-12", end:"2027-01-18", source:"לו״ז כניסות", note:"No design at now", check:true},
  {title:"איטום כניסה A לסקוב", start:"2027-01-15", end:"2027-01-22", source:"לו״ז כניסות", note:"במצגת 27/12 — לבדיקה", check:true},
  {title:"קונקורס מקטע 3 — הקמת פיגומים", start:"2027-01-17", end:"2027-01-24", source:"לו״ז תחנה 18/12"},
  {title:"קונקורס מקטע 3 — ברזל", start:"2027-01-25", end:"2027-02-01", source:"לו״ז תחנה 18/12"},
  {title:"יציקת קונקורס מקטע 3", start:"2027-02-02", end:"2027-02-02", source:"לו״ז תחנה 18/12", casting:true},
];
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

const dayMs = 86400000;
const parseDay = iso => { const [y,m,d] = iso.split("-").map(Number); return Date.UTC(y,m-1,d); };
const isoOf = ms => new Date(ms).toISOString().slice(0,10);
const daysBetween = (a,b) => Math.round((parseDay(b)-parseDay(a))/dayMs);
function taskCountdown(t, today){
  if(today < t.start){
    const n = daysBetween(today,t.start);
    return {text:n===1 ? "מתחיל מחר" : `בעוד ${n} ימים`, cls:n<=3 ? "urgent" : ""};
  }
  if(today <= t.end){
    const n = daysBetween(today,t.end);
    return {text:n===0 ? "מסתיים היום" : `בביצוע · נותרו ${n} ימים`, cls:"ongoing"};
  }
  return {text:"הסתיים", cls:""};
}
// משימות לו״ז CSCEC בראש המסך: מה קורה היום, מחר ובשבוע הקרוב.
function renderTasks(){
  const today = todayISO();
  const tomorrow = isoOf(parseDay(today)+dayMs);
  const weekEnd = isoOf(parseDay(today)+7*dayMs);
  const byStart = (a,b)=>a.start.localeCompare(b.start) || a.end.localeCompare(b.end);
  const groups = [
    {title:`היום · ${fmtDate(today)}`, cls:"today-group", empty:"אין משימות היום",
     tasks:CSCEC_SCHEDULE.filter(t=>t.start<=today && today<=t.end).sort(byStart)},
    {title:`מחר · ${fmtDate(tomorrow)}`, cls:"", empty:"אין משימות שמתחילות מחר",
     tasks:CSCEC_SCHEDULE.filter(t=>t.start===tomorrow).sort(byStart)},
    {title:"השבוע הקרוב · 7 ימים", cls:"", empty:"אין משימות שמתחילות בשבוע הקרוב",
     tasks:CSCEC_SCHEDULE.filter(t=>t.start>tomorrow && t.start<=weekEnd).sort(byStart)},
  ];
  const row = t=>{
    const c = taskCountdown(t,today);
    const range = t.start===t.end ? fmtDate(t.start) : `${fmtDate(t.start)} – ${fmtDate(t.end)}`;
    return `<li><div class="task-title">${esc(t.title)}
      ${t.casting?`<span class="task-badge casting">יציקה</span>`:""}
      ${t.check?`<span class="task-badge check">לבדיקה</span>`:""}</div>
      <div class="task-meta"><span>📅 ${range}</span>
      <span class="task-days ${c.cls}">${c.text}</span>
      <span>${esc(t.source)}${t.note?` · ${esc(t.note)}`:""}</span></div></li>`;
  };
  $("#tasksCard").innerHTML = `<section class="tasks-hero">
    <h2>משימות לו״ז CSCEC</h2>
    <p class="tasks-sub">מה קורה היום, מחר ובשבוע הקרוב — לפי הלו״ז שהועלה לדשבורד</p>
    <div class="tasks-cols">${groups.map(g=>`<div class="tasks-group ${g.cls}">
      <h3>${esc(g.title)} (${g.tasks.length})</h3>
      ${g.tasks.length?`<ul class="tasks-list">${g.tasks.map(row).join("")}</ul>`
        :`<p class="tasks-empty">${esc(g.empty)}</p>`}
    </div>`).join("")}</div></section>`;
}
function renderCalendar(){
  const today = todayISO();
  const [y,m] = month.split("-").map(Number);
  const first = Date.UTC(y,m-1,1);
  const gridStart = first - new Date(first).getUTCDay()*dayMs;
  const monthName = new Intl.DateTimeFormat("he-IL",{month:"long",year:"numeric",timeZone:"UTC"})
    .format(new Date(first));
  const cells = Array.from({length:42},(_,i)=>{
    const iso = isoOf(gridStart+i*dayMs);
    const evs = CSCEC_SCHEDULE.filter(t=>t.start<=iso && iso<=t.end);
    return `<div class="cal-day${iso.slice(0,7)!==month?" other":""}${iso===today?" today":""}">
      <div class="cal-num">${Number(iso.slice(8))}</div>
      ${evs.slice(0,3).map(t=>`<span class="cal-ev${t.casting?" casting":""}${t.check?" check":""}" title="${esc(t.title)}">${esc(t.title)}</span>`).join("")}
      ${evs.length>3?`<span class="cal-ev">+${evs.length-3} נוספות</span>`:""}
    </div>`;
  }).join("");
  const upcoming = CSCEC_SCHEDULE.filter(t=>t.end>=today)
    .sort((a,b)=>a.start.localeCompare(b.start) || a.end.localeCompare(b.end)).slice(0,12);
  const rows = upcoming.map(t=>{
    const c = taskCountdown(t,today);
    const range = t.start===t.end ? fmtDate(t.start) : `${fmtDate(t.start)} – ${fmtDate(t.end)}`;
    return `<li><span><b>${esc(t.title)}</b><br><small>התחלה ${range} · ${esc(t.source)}${t.note?` · ${esc(t.note)}`:""}</small></span>
      <span class="task-days ${c.cls}">${c.text}</span></li>`;
  }).join("");
  $("#calendarCard").innerHTML = card("קלנדר לו״ז CSCEC",
    `<div class="cal-head"><b>${esc(monthName)}</b><small>צהוב = יציקה · אדום = סתירה בין מקורות, לבדיקה</small></div>
     <div class="cal-grid">${["א׳","ב׳","ג׳","ד׳","ה׳","ו׳","ש׳"].map(d=>`<div class="cal-dow">${d}</div>`).join("")}${cells}</div>
     <h3>משימות קרובות</h3>
     ${upcoming.length?`<ul class="rows">${rows}</ul>`:empty("אין משימות קרובות בלו״ז")}`);
}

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

  renderTasks();
  renderCalendar();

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
  renderTasks(); // לו״ז מקומי — מוצג מיד, גם לפני טעינת הנתונים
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
