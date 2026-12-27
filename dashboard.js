"use strict";
// דשבורד מהנדס ביצוע — מסך אחד: יומנים, בקרת איכות, יציקות, צ׳קליסטים, לו״ז, סיכומים, חשבון.
// קורא מ־Supabase app_records כמו diary/qa (Store מ־common.js, config.js).
const MAIN_HASH = "8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92"; // קוד דשבורד
const MAIN_NAME = "אורון שלמה";
const num = v => parseFloat(v) || 0;
let diaries = [], defects = [], checklists = [], schedule = [], supportRequests = [];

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
let query = "", lastLoaded = null;
let inspectorRate = num(localStorage.getItem("dashboard:inspectorRate")) || 0;
let calView = "month", calFilter = "all", selectedDay = todayISO();
let taskState = {}; try{ taskState = JSON.parse(localStorage.getItem("dashboard:taskState")||"{}"); }catch{}
let materials = {}; try{ materials = JSON.parse(localStorage.getItem("dashboard:materials")||"{}"); }catch{}
let activeTab = localStorage.getItem("dashboard:tab") || "overview";
const TABS = ["overview","requests","schedule","execution","quality","accounts"];
let reqFilter = "all"; // all | pending | approved | rejected
function setTab(name){
  if(!TABS.includes(name)) name = "overview";
  activeTab = name; localStorage.setItem("dashboard:tab", name);
  for(const t of TABS){ const p = document.getElementById("panel-"+t); if(p) p.hidden = t !== name; }
  $$(".tab").forEach(b=>{ const on = b.dataset.tab === name; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
}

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
  const [dRows,qRows,dashRows] = await Promise.all([
    Store.list("diary"), Store.list("qa"), Store.list("dashboard")
  ]).catch(async e => { // dashboard kind עדיין לא קיים — לא חוסם
    const [d,q] = await Promise.all([Store.list("diary"), Store.list("qa")]);
    return [d,q,[]];
  });
  diaries = dRows.filter(r=>r.kind==="diary").map(r=>({id:r.id,...r.payload}))
    .sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  defects = qRows.filter(r=>r.kind==="defect").map(r=>({id:r.id,...r.payload}));
  checklists = dashRows.filter(r=>r.kind==="checklist").map(r=>({id:r.id,...r.payload}));
  schedule = dashRows.filter(r=>r.kind==="schedule").map(r=>({id:r.id,...r.payload}))
    .sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  // בקשות מהכפתור הצף (common.js): app="dashboard", kind="support_request"
  supportRequests = dashRows.filter(r=>r.kind==="support_request")
    .map(r=>({id:r.id, rowCreatedAt:r.created_at, ...r.payload}))
    .sort((a,b)=>String(b.createdAt||b.rowCreatedAt||"").localeCompare(String(a.createdAt||a.rowCreatedAt||"")));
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

const taskKey = t => t.title + "|" + t.start;
const saveTaskState = () => localStorage.setItem("dashboard:taskState", JSON.stringify(taskState));
function calTasks(){ return CSCEC_SCHEDULE.filter(t =>
  calFilter==="all" || (calFilter==="casting" && t.casting) || (calFilter==="check" && t.check)); }
function renderCalendar(){
  const today = todayISO();
  const [y,m] = month.split("-").map(Number);
  const first = Date.UTC(y,m-1,1);
  let startMs, count;
  if(calView==="week"){
    const sel = parseDay(selectedDay);
    startMs = sel - new Date(sel).getUTCDay()*dayMs; count = 7;
  } else { startMs = first - new Date(first).getUTCDay()*dayMs; count = 42; }
  const title = calView==="week"
    ? `שבוע ${fmtDate(isoOf(startMs))} – ${fmtDate(isoOf(startMs+6*dayMs))}`
    : new Intl.DateTimeFormat("he-IL",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(first));
  const cells = Array.from({length:count},(_,i)=>{
    const iso = isoOf(startMs+i*dayMs);
    const evs = calTasks().filter(t=>t.start<=iso && iso<=t.end);
    const diary = diaries.find(d=>d.date===iso);
    return `<button type="button" class="cal-day${iso.slice(0,7)!==month&&calView==="month"?" other":""}${iso===today?" today":""}${iso===selectedDay?" selected":""}" data-day="${iso}" title="פתח יום ${fmtDate(iso)}">
      <span class="cal-num">${Number(iso.slice(8))}</span>${evs.length?`<span class="cal-count">${evs.length}</span>`:""}
      ${evs.slice(0,calView==="week"?6:3).map(t=>`<span class="cal-ev${t.casting?" casting":""}${t.check?" check":""}">${esc(t.title)}</span>`).join("")}
      ${evs.length>(calView==="week"?6:3)?`<span class="cal-ev">+${evs.length-(calView==="week"?6:3)} נוספות</span>`:""}
      <span class="cal-dots">${evs.map(t=>`<span class="dot${t.casting?" casting":""}${t.check?" check":""}"></span>`).join("")}${diary?`<span class="dot" title="יש יומן"></span>`:""}</span>
    </button>`;
  }).join("");
  const upcoming = CSCEC_SCHEDULE.filter(t=>t.end>=today)
    .sort((a,b)=>a.start.localeCompare(b.start) || a.end.localeCompare(b.end)).slice(0,12);
  const rows = upcoming.map(t=>{
    const c = taskCountdown(t,today);
    const range = t.start===t.end ? fmtDate(t.start) : `${fmtDate(t.start)} – ${fmtDate(t.end)}`;
    return `<li><span><b>${esc(t.title)}</b><br><small>התחלה ${range} · ${esc(t.source)}${t.note?` · ${esc(t.note)}`:""}</small></span>
      <span class="task-days ${c.cls}">${c.text}</span></li>`;
  }).join("");
  const tool = (attr,val,label)=>`<button type="button" data-${attr}="${val}" class="${(attr==="calview"?calView:calFilter)===val?"on":""}">${label}</button>`;
  $("#calendarCard").innerHTML = card("קלנדר לו״ז CSCEC",
    `<div class="cal-head"><b>${esc(title)}</b><small>לחץ על יום לפתיחה · צהוב = יציקה · אדום = לבדיקה</small></div>
     <div class="cal-tools">
       ${tool("calview","month","חודש")}${tool("calview","week","שבוע")}
       ${tool("calfilter","all","הכול")}${tool("calfilter","casting","יציקות")}${tool("calfilter","check","לבדיקה")}
       <button type="button" data-caltoday="1">היום</button>
     </div>
     <div class="cal-grid">${["א׳","ב׳","ג׳","ד׳","ה׳","ו׳","ש׳"].map(d=>`<div class="cal-dow">${d}</div>`).join("")}${cells}</div>
     <h3>משימות קרובות</h3>
     ${upcoming.length?`<ul class="rows">${rows}</ul>`:empty("אין משימות קרובות בלו״ז")}`);
}
function renderDay(){
  const iso = selectedDay;
  const tasks = CSCEC_SCHEDULE.filter(t=>t.start<=iso && iso<=t.end);
  const dayDiaries = diaries.filter(d=>d.date===iso);
  const casts = dayDiaries.flatMap(d=>castingsOf(d).map(e=>({...e,shift:d.shift})));
  const opened = defects.filter(d=>defectDate(d)===iso);
  const workers = dayDiaries.reduce((s,d)=>s+num(d.total),0);
  const insp = dayDiaries.reduce((s,d)=>s+num(d.inspectors),0);
  const vol = casts.reduce((s,e)=>s+num(e.volume),0);
  const dow = new Intl.DateTimeFormat("he-IL",{weekday:"long",timeZone:"UTC"}).format(new Date(parseDay(iso)));
  $("#dayCard").innerHTML = `<section class="card" style="margin:0 0 14px">
    <div class="day-head"><h2>יום ${esc(dow)} · ${fmtDate(iso)}${iso===todayISO()?" · היום":""}</h2>
    <div class="quick" style="margin:0">
      <button type="button" data-daynav="-1">‹ יום קודם</button>
      <button type="button" data-daynav="1">יום הבא ›</button>
      <button type="button" data-copyday="1">📋 העתק סיכום יום</button>
    </div></div>
    <div class="day-kpis">
      <div class="day-kpi"><b>${tasks.length}</b>משימות לו״ז</div>
      <div class="day-kpi"><b>${workers}</b>עובדים ביומן</div>
      <div class="day-kpi"><b>${vol}</b>קוב יציקה</div>
      <div class="day-kpi"><b>${insp}</b>פקחים</div>
      <div class="day-kpi"><b>${opened.length}</b>ליקויים נפתחו</div>
    </div>
    <h3>משימות</h3>
    ${tasks.length?`<ul class="rows">${tasks.map(t=>{const c=taskCountdown(t,todayISO());
      return `<li><span><b>${esc(t.title)}</b> ${t.casting?`<span class="task-badge casting">יציקה</span>`:""}${t.check?`<span class="task-badge check">לבדיקה</span>`:""}
      <br><small>${fmtDate(t.start)} – ${fmtDate(t.end)} · ${esc(t.source)}${t.note?` · ${esc(t.note)}`:""}</small></span>
      <span class="task-days ${c.cls}">${c.text}</span></li>`;}).join("")}</ul>`:empty("אין משימות לו״ז ביום זה")}
    <h3>יומן ויציקות</h3>
    ${dayDiaries.length?`<ul class="rows">${dayDiaries.map(d=>`<li><span>${d.shift==="night"?"לילה":"יום"} · ${num(d.total)} עובדים · ${num(d.inspectors)} פקחים</span><small>${esc(d.savedBy||"")}</small></li>`).join("")}
      ${casts.map(e=>`<li><span>🧱 ${esc(e.locationLabel||e.work||"יציקה")}</span><b>${num(e.volume)} קוב</b></li>`).join("")}</ul>`
      :empty("אין יומן עבודה ליום זה")}
    <h3>ליקויים שנפתחו</h3>
    ${opened.length?opened.map(d=>`<p class="defect">ליקוי ${esc(d.number??"")} · ${esc(d.description||"")} <small>(${esc(d.status||"")})</small></p>`).join(""):empty("לא נפתחו ליקויים ביום זה")}
    <form id="dayEventForm" class="inline-form"><input name="title" placeholder="הוסף אירוע ליום זה" required><button>הוסף ללו״ז</button></form>
  </section>`;
  $("#dayEventForm")?.addEventListener("submit", async ev=>{
    ev.preventDefault();
    const title = String(new FormData(ev.target).get("title")).trim();
    await Store.upsert("dashboard","schedule",uid(),{date:iso,title});
    await refresh();
  });
}
function renderTaskAlerts(){
  const today = todayISO();
  const items = [];
  for(const t of CSCEC_SCHEDULE){
    const st = taskState[taskKey(t)] || {};
    if(st.done || (st.snooze && st.snooze > today)) continue;
    const dStart = daysBetween(today,t.start), dEnd = daysBetween(today,t.end);
    if(t.casting && dStart>=0 && dStart<=2)
      items.push({t,sev:"🧱",text:`יציקה ${dStart===0?"היום":dStart===1?"מחר":`בעוד ${dStart} ימים`}: ${t.title} — תוכנית יציקה, משאבות, פקחים, אשפרה`});
    else if(dStart===1) items.push({t,sev:"⏰",text:`מתחילה מחר: ${t.title}`});
    else if(dStart===0) items.push({t,sev:"▶️",text:`מתחילה היום: ${t.title}`});
    else if(dEnd===0 && t.start<today) items.push({t,sev:"🏁",text:`מסתיימת היום: ${t.title}`});
    if(t.check && dStart>=0 && dStart<=7)
      items.push({t,sev:"🔴",text:`סתירת לו״ז לבדיקה לפני ${fmtDate(t.start)}: ${t.title}${t.note?` — ${t.note}`:""}`});
  }
  $("#taskAlertsCard").innerHTML = `<section class="card" style="margin:14px 0">
    <div class="card-head"><h2>התראות משימות (${items.length})</h2><small>בוצע / דחה ליום — נשמר במכשיר</small></div>
    ${items.length?items.map(x=>`<div class="task-alert"><span>${x.sev} ${esc(x.text)}</span>
      <span class="acts"><button type="button" data-taskdone="${esc(taskKey(x.t))}">בוצע ✓</button>
      <button type="button" data-tasksnooze="${esc(taskKey(x.t))}">דחה ליום</button></span></div>`).join("")
      :`<div class="alert green"><span class="ico">🟢</span><span>אין התראות משימות פעילות</span></div>`}
  </section>`;
}
function renderMaterials(){
  const prevMonth = (()=>{const [y,m]=month.split("-").map(Number);
    return new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);})();
  const prev = diaries.filter(d=>monthOf(d.date)===prevMonth);
  const prevVol = prev.reduce((s,d)=>s+castingsOf(d).reduce((a,e)=>a+num(e.volume),0),0);
  const prevWorkers = prev.reduce((s,d)=>s+num(d.total),0);
  const prevInsp = prev.reduce((s,d)=>s+num(d.inspectors),0);
  const plannedCast = CSCEC_SCHEDULE.filter(t=>t.casting && monthOf(t.start)===month)
    .reduce((s,t)=>{const m=/(\d+(?:\.\d+)?)\s*קוב/.exec(t.title); return s+(m?num(m[1]):0);},0);
  const delta = (now,before)=> before?`<span class="${now>=before?"delta-down":"delta-up"}">${now>=before?"▲":"▼"} ${Math.abs(Math.round((now-before)/before*100))}%</span>`:"—";
  const rows = [
    {key:"concrete",label:"בטון (קוב)",planned:materials.concretePlanned ?? plannedCast,actual:monthVolume(),auto:true},
    {key:"rebar",label:"ברזל (טון)",planned:materials.rebarPlanned ?? "",actual:materials.rebarActual ?? ""},
    {key:"formwork",label:"תבניות (מ״ר)",planned:materials.formworkPlanned ?? "",actual:materials.formworkActual ?? ""},
    {key:"waterproofing",label:"איטום (מ״ר)",planned:materials.waterproofingPlanned ?? "",actual:materials.waterproofingActual ?? ""},
  ];
  $("#materialsCard").innerHTML = card("השוואת חומרים — מתוכנן מול בפועל",
    `<table class="tbl"><thead><tr><th>חומר</th><th>מתוכנן</th><th>בפועל</th><th>פער</th></tr></thead><tbody>
     ${rows.map(r=>{const p=num(r.planned),a=num(r.actual),gap=a-p;
       return `<tr><td>${r.label}${r.auto?" <small>(בפועל מהיומנים)</small>":""}</td>
       <td><input class="mat-input" type="number" min="0" step="any" data-mat="${r.key}Planned" value="${r.planned}" placeholder="0"></td>
       <td>${r.auto?`<b>${a.toLocaleString("he-IL")}</b>`:`<input class="mat-input" type="number" min="0" step="any" data-mat="${r.key}Actual" value="${r.actual}" placeholder="0">`}</td>
       <td class="${gap>0?"delta-up":gap<0?"delta-down":""}">${p||a?`${gap>0?"+":""}${gap.toLocaleString("he-IL")}${p?` (${Math.round(gap/p*100)}%)`:""}`:"—"}</td></tr>`;}).join("")}
     </tbody></table>
     <h3>החודש מול חודש קודם (${prevMonth})</h3>
     <table class="tbl"><thead><tr><th>מדד</th><th>החודש</th><th>קודם</th><th>שינוי</th></tr></thead><tbody>
     <tr><td>קוב בטון</td><td>${monthVolume()}</td><td>${prevVol}</td><td>${delta(monthVolume(),prevVol)}</td></tr>
     <tr><td>ימי פועל</td><td>${monthWorkers()}</td><td>${prevWorkers}</td><td>${delta(monthWorkers(),prevWorkers)}</td></tr>
     <tr><td>ימי פקח</td><td>${monthInspectorDays()}</td><td>${prevInsp}</td><td>${delta(monthInspectorDays(),prevInsp)}</td></tr>
     <tr><td>ליקויים פתוחים</td><td>${defects.filter(d=>d.status==="open").length}</td><td>—</td><td>—</td></tr>
     </tbody></table>`);
  $$("input[data-mat]").forEach(inp=>inp.addEventListener("change", ()=>{
    materials[inp.dataset.mat] = num(inp.value);
    localStorage.setItem("dashboard:materials", JSON.stringify(materials));
    renderMaterials();
  }));
}


// ── בקשות עזרה/תוספת מהכפתור הצף ─────────────────────────────────────
// שום דבר לא מתבצע אוטומטית: אורון רואה כאן כל בקשה, מאשר או דוחה,
// וההחלטה נשמרת חזרה לאותה רשומה (status + מי החליט ומתי).
const REQ_TYPES = {feature:"➕ בקשת תוספת", problem:"⚠️ בעיה", help:"❓ עזרה"};
const REQ_STATUS = {pending:"ממתינה לאישור", approved:"אושרה ✓", rejected:"נדחתה"};
const reqStatus = r => REQ_STATUS[r.status] ? r.status : "pending";
const pendingRequests = () => supportRequests.filter(r=>reqStatus(r)==="pending");
function fmtDateTime(iso){
  if(!iso) return "";
  const d = new Date(iso);
  if(isNaN(d)) return String(iso);
  return new Intl.DateTimeFormat("he-IL",{timeZone:"Asia/Jerusalem",
    day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(d);
}
function renderRequests(){
  const badge = $("#badgeRequests");
  const pending = pendingRequests().length;
  if(badge){ badge.hidden = !pending; badge.textContent = pending; }
  const counts = {all:supportRequests.length, pending,
    approved:supportRequests.filter(r=>reqStatus(r)==="approved").length,
    rejected:supportRequests.filter(r=>reqStatus(r)==="rejected").length};
  const shown = supportRequests
    .filter(r=>reqFilter==="all" || reqStatus(r)===reqFilter)
    .slice().sort((a,b)=>(reqStatus(a)==="pending"?0:1)-(reqStatus(b)==="pending"?0:1)
      || String(b.createdAt||b.rowCreatedAt||"").localeCompare(String(a.createdAt||a.rowCreatedAt||"")));
  const filterBtn = (val,label)=>`<button type="button" data-reqfilter="${val}" class="${reqFilter===val?"on":""}">${label} (${counts[val]})</button>`;
  const row = r=>{
    const st = reqStatus(r);
    const decided = st!=="pending" && (r.decidedAt || r.decidedBy)
      ? `<p class="req-decided">${esc(REQ_STATUS[st])}${r.decidedBy?` על ידי ${esc(r.decidedBy)}`:""}${r.decidedAt?` · ${esc(fmtDateTime(r.decidedAt))}`:""}</p>` : "";
    const actions = st==="pending"
      ? `<button type="button" class="approve" data-reqdecide="approved" data-reqid="${esc(r.id)}">אשר ✓</button>
         <button type="button" class="reject" data-reqdecide="rejected" data-reqid="${esc(r.id)}">דחה</button>`
      : `<button type="button" data-reqdecide="pending" data-reqid="${esc(r.id)}">פתח מחדש</button>`;
    return `<article class="req ${st}">
      <div class="req-head">
        <span class="req-type">${esc(REQ_TYPES[r.type] || r.type || "בקשה")}</span>
        <span class="req-status ${st}">${esc(REQ_STATUS[st])}</span>
        <span class="req-meta">${esc(r.name || "לא צוין שם")} · ${esc(r.appName || r.app || "")}${r.version?` · גרסה ${esc(r.version)}`:""} · ${esc(fmtDateTime(r.createdAt || r.rowCreatedAt))}</span>
      </div>
      <p class="req-text">${esc(r.text || "")}</p>
      ${decided}
      <div class="req-actions">${actions}</div>
    </article>`;
  };
  $("#requestsCard").innerHTML = card(`בקשות מהצוות (${supportRequests.length})`,
    `<p class="empty" style="margin-top:0">בקשות תוספת, בעיות ועזרה מהכפתור הצף באפליקציות. שום דבר לא מתבצע אוטומטית — רק אחרי אישור שלך.</p>
     <div class="req-filters">${filterBtn("all","הכול")}${filterBtn("pending","ממתינות")}${filterBtn("approved","אושרו")}${filterBtn("rejected","נדחו")}</div>
     ${shown.length ? `<div class="req-list">${shown.map(row).join("")}</div>`
       : empty(supportRequests.length ? "אין בקשות בסינון הזה" : "עדיין אין בקשות — כשתישלח בקשה מהכפתור הצף היא תופיע כאן")}`);
}
async function decideRequest(id, status, btn){
  const r = supportRequests.find(x=>x.id===id); if(!r) return;
  if(btn) btn.disabled = true;
  const {id:_id, rowCreatedAt:_rc, ...payload} = r;
  if(status === "pending"){ delete payload.decidedAt; delete payload.decidedBy; }
  else { payload.decidedAt = new Date().toISOString(); payload.decidedBy = MAIN_NAME; }
  payload.status = status;
  try{
    await Store.upsert("dashboard","support_request",id,payload);
    await refresh();
    $("#status").textContent = status==="approved" ? "הבקשה אושרה ✓"
      : status==="rejected" ? "הבקשה נדחתה" : "הבקשה נפתחה מחדש";
  }catch(e){
    if(btn) btn.disabled = false;
    $("#status").textContent = "שמירת ההחלטה נכשלה: " + e.message;
  }
}

// ניתוח מהיר בסקירה: רק המספרים שדורשים החלטה, בלי להעמיס את המסך.
function renderInsights(){
  const md = monthDiaries();
  const days = new Set(md.map(d=>d.date)).size;
  const avgWorkers = days ? Math.round(monthWorkers()/days) : 0;
  const closed = defects.filter(d=>d.status==="closed").length;
  const closureRate = defects.length ? Math.round(closed/defects.length*100) : 100;
  const openOld = defects.filter(d=>d.status==="open");
  const oldest = openOld.length ? Math.max(...openOld.map(d=>ageDays(defectDate(d)))) : 0;
  const awaiting = defects.filter(d=>d.status==="awaiting").length;
  const today = todayISO();
  const nextCast = CSCEC_SCHEDULE.filter(t=>t.casting && t.start>=today)
    .sort((a,b)=>a.start.localeCompare(b.start))[0];
  const checks = CSCEC_SCHEDULE.filter(t=>t.check && t.end>=today && daysBetween(today,t.start)<=14).length;
  const top = byContractor()[0];
  const topShare = top && monthWorkers() ? Math.round(top.workers/monthWorkers()*100) : 0;
  const focus = awaiting ? `מחכים לאישורך: ${awaiting} תיקוני קבלן בבקרת איכות`
    : pendingRequests().length ? `מחכות לאישורך: ${pendingRequests().length} בקשות מהצוות — בטאב בקשות`
    : checks ? `${checks} סתירות לו״ז לבדיקה בשבועיים הקרובים`
    : nextCast ? `היציקה הבאה: ${nextCast.title} · ${fmtDate(nextCast.start)}`
    : "אין פעולה דחופה — המצב תקין";
  const tile = (value,label)=>`<div class="insight"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
  $("#insightsCard").innerHTML = `<section class="card"><div class="card-head"><h2>ניתוח מהיר</h2>
    <small>החודש הנבחר</small></div>
    <p class="focus-line">🎯 ${esc(focus)}</p>
    <div class="insights">
      ${tile(avgWorkers, `עובדים בממוצע ליום · ${days} ימי יומן`)}
      ${tile(closureRate + "%", `ליקויים נסגרו · ${closed} מתוך ${defects.length}`)}
      ${tile(oldest ? oldest + " ימים" : "—", "גיל הליקוי הפתוח הישן ביותר")}
      ${tile(nextCast ? fmtDate(nextCast.start) : "—", nextCast ? "יציקה הבאה: " + nextCast.title : "אין יציקה קרובה בלו״ז")}
      ${tile(top ? topShare + "%" : "—", top ? `חלק ${top.name} מימי הפועל` : "אין נתוני קבלן החודש")}
      ${tile(checks, "סתירות לו״ז לבדיקה · 14 יום")}
    </div></section>`;
  const bq = $("#badgeQuality"), bo = $("#badgeOverview");
  if(bq){ const n = openOld.length + awaiting; bq.hidden = !n; bq.textContent = n; }
  if(bo){ const n = buildAlerts().length; bo.hidden = !n; bo.textContent = n; }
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
    kpi("ליקויים סגורים", closed, `סה״כ ${defects.length}`) +
    kpi("ימי פקח בחודש", monthInspectorDays(), inspectorRate?`${(monthInspectorDays()*inspectorRate).toLocaleString("he-IL")} ₪ לתשלום`:"הזן תעריף בחשבון פקחים");

  renderTasks();
  renderAlerts();
  renderInsights();
  renderRequests();
  renderTaskAlerts();
  renderCalendar();
  renderDay();
  renderMaterials();
  renderCharts();
  renderInspectors();
  renderSearch();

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


// ---------- v5: התראות חריגות, חיפוש, גרפים, יצוא, פקחים, קיצורים ----------
const defectDate = d => String(d.openedAt || d.date || "").slice(0,10);
const ageDays = iso => iso ? Math.max(0, daysBetween(iso, todayISO())) : 0;
const monthInspectorDays = () => monthDiaries().reduce((s,d)=>s+num(d.inspectors),0);

function buildAlerts(){
  const today = todayISO(), out = [];
  const reqs = pendingRequests();
  if(reqs.length) out.push({sev:"orange",ico:"🙋",text:`${reqs.length} בקשות מהצוות ממתינות לאישור שלך — בטאב בקשות`});
  const old = defects.filter(d=>d.status==="open" && ageDays(defectDate(d))>7);
  if(old.length) out.push({sev:"red",ico:"🔴",text:`${old.length} ליקויים פתוחים מעל 7 ימים — הישן ביותר ${Math.max(...old.map(d=>ageDays(defectDate(d))))} ימים`});
  const wait = defects.filter(d=>d.status==="awaiting");
  if(wait.length) out.push({sev:"orange",ico:"🟠",text:`${wait.length} תיקוני קבלן ממתינים לבדיקה ואישור שלך`});
  const noVol = monthDiaries().flatMap(d=>castingsOf(d).filter(e=>!num(e.volume)).map(e=>({...e,date:d.date})));
  if(noVol.length) out.push({sev:"orange",ico:"🟠",text:`${noVol.length} יציקות החודש בלי כמות קוב ביומן`});
  const noInsp = monthDiaries().filter(d=>!num(d.inspectors));
  if(noInsp.length) out.push({sev:"orange",ico:"🟠",text:`${noInsp.length} יומנים החודש בלי פקחי תנועה`});
  const dow = new Date(parseDay(today)).getUTCDay();
  if(dow!==6 && !diaries.some(d=>d.date===today))
    out.push({sev:"blue",ico:"🔵",text:"עדיין אין יומן עבודה להיום"});
  const soon = CSCEC_SCHEDULE.filter(t=>t.check && t.end>=today && daysBetween(today,t.start)<=7);
  if(soon.length) out.push({sev:"red",ico:"🔴",text:`${soon.length} משימות לו״ז קרובות עם סתירה בין מקורות — לבדיקה: ${soon.map(t=>t.title).join(", ")}`});
  const castSoon = CSCEC_SCHEDULE.filter(t=>t.casting && daysBetween(today,t.start)>=0 && daysBetween(today,t.start)<=2);
  for(const t of castSoon) out.push({sev:"blue",ico:"🧱",text:`יציקה קרובה: ${t.title} · ${fmtDate(t.start)} — לוודא תוכנית יציקה, משאבות ופקחים`});
  const byDay = {};
  for(const t of CSCEC_SCHEDULE.filter(t=>t.casting && t.end>=today)) (byDay[t.start] ||= []).push(t.title);
  for(const [day,list] of Object.entries(byDay)) if(list.length>1)
    out.push({sev:"orange",ico:"🟠",text:`שתי יציקות באותו יום ${fmtDate(day)}: ${list.join(" + ")}`});
  return out;
}
function renderAlerts(){
  const a = buildAlerts();
  $("#alertsCard").innerHTML = `<section class="card"><div class="card-head"><h2>התראות חריגות (${a.length})</h2>
    <small>${lastLoaded?`עודכן ${lastLoaded}`:""}</small></div>
    ${a.length ? a.map(x=>`<div class="alert ${x.sev}"><span class="ico">${x.ico}</span><span>${esc(x.text)}</span></div>`).join("")
      : `<div class="alert green"><span class="ico">🟢</span><span>אין חריגות — הכול תקין</span></div>`}
    </section>`;
}

const hl = text => { const t = String(text??""); if(!query) return esc(t);
  const i = t.toLowerCase().indexOf(query.toLowerCase());
  return i<0 ? esc(t) : esc(t.slice(0,i)) + "<mark>" + esc(t.slice(i,i+query.length)) + "</mark>" + esc(t.slice(i+query.length)); };
const match = (...parts) => parts.join(" ").toLowerCase().includes(query.toLowerCase());
function renderSearch(){
  const box = $("#searchCard");
  if(!query){ box.hidden = true; box.innerHTML = ""; return; }
  const tasks = CSCEC_SCHEDULE.filter(t=>match(t.title,t.source,t.note||""));
  const defs = defects.filter(d=>match(d.description||"",d.locationLabel||"",d.category||"",String(d.number??"")));
  const casts = diaries.flatMap(d=>castingsOf(d).map(e=>({...e,date:d.date})))
    .filter(e=>match(e.locationLabel||"",e.work||"",e.contractor||""));
  const dias = diaries.filter(d=>match(d.date,d.savedBy||"",diaryEntries(d).map(e=>e.contractor).join(" ")));
  const reqs = supportRequests.filter(r=>match(r.text||"",r.name||"",r.appName||"",REQ_TYPES[r.type]||""));
  const group = (title,rows)=> rows.length?`<div class="search-group"><h3>${title} (${rows.length})</h3><ul class="rows">${rows.join("")}</ul></div>`:"";
  box.hidden = false;
  box.innerHTML = `<section class="card"><div class="card-head"><h2>תוצאות חיפוש: ${esc(query)}</h2>
    <button type="button" id="clearSearchBtn">נקה ✕</button></div>` +
    (group("משימות לו״ז", tasks.slice(0,10).map(t=>`<li><span>${hl(t.title)}<br><small>${fmtDate(t.start)} · ${esc(t.source)}</small></span></li>`)) +
     group("ליקויים", defs.slice(0,10).map(d=>`<li><span>ליקוי ${esc(d.number??"")} · ${hl(d.description||"")}<br><small>${esc(d.locationLabel||"")} · ${esc(d.status||"")}</small></span></li>`)) +
     group("יציקות", casts.slice(0,10).map(e=>`<li><span>${hl(e.locationLabel||e.work||"יציקה")}<br><small>${fmtDate(e.date)} · ${num(e.volume)} קוב</small></span></li>`)) +
     group("יומנים", dias.slice(0,10).map(d=>`<li><span>${fmtDate(d.date)} · ${num(d.total)} עובדים · ${num(d.inspectors)} פקחים</span><small>${esc(d.savedBy||"")}</small></li>`)) +
     group("בקשות", reqs.slice(0,10).map(r=>`<li><span>${esc(REQ_TYPES[r.type]||"בקשה")} · ${hl(r.text||"")}<br><small>${esc(r.name||"")} · ${esc(REQ_STATUS[reqStatus(r)])} · ${esc(fmtDateTime(r.createdAt||r.rowCreatedAt))}</small></span></li>`))
     || empty("לא נמצאו תוצאות")) + `</section>`;
  $("#clearSearchBtn")?.addEventListener("click", ()=>{ query=""; $("#searchInput").value=""; renderSearch(); });
}

function bars(rows, cls=""){
  const max = Math.max(1, ...rows.map(r=>r.value));
  return `<div class="bars">${rows.map(r=>`<div class="bar-row"><span>${esc(r.label)}</span>
    <div class="bar-track"><div class="bar-fill ${cls}" style="width:${Math.round(r.value/max*100)}%"></div></div>
    <b>${r.value.toLocaleString("he-IL")}</b></div>`).join("")}</div>`;
}
function renderCharts(){
  const md = monthDiaries();
  const byDay = {};
  for(const d of md) byDay[d.date] = (byDay[d.date]||0) + num(d.total);
  const days = Object.keys(byDay).sort().slice(-14);
  const maxDay = Math.max(1, ...days.map(d=>byDay[d]));
  const dayBars = days.length ? `<div class="daybars">${days.map(d=>`<div class="daybar" title="${fmtDate(d)} · ${byDay[d]} עובדים">
    <b>${byDay[d]}</b><div class="col" style="height:${Math.max(4,Math.round(byDay[d]/maxDay*72))}%"></div>
    <small>${d.slice(8)}/${d.slice(5,7)}</small></div>`).join("")}</div>` : empty("אין יומנים בחודש זה");
  const catRows = {};
  for(const d of defects.filter(x=>x.status!=="closed")) catRows[d.category||"אחר"]=(catRows[d.category||"אחר"]||0)+1;
  $("#chartsCard").innerHTML = card("גרפים",
    `<h3>עובדים לפי יום</h3>${dayBars}
     <h3>ימי פועל לפי קבלן</h3>${byContractor().length?bars(byContractor().map(c=>({label:c.name,value:c.workers}))):empty("אין נתונים")}
     <h3>קוב לפי קבלן</h3>${byContractor().some(c=>c.volume)?bars(byContractor().filter(c=>c.volume).map(c=>({label:c.name,value:c.volume})),"yellow"):empty("אין קוב בחודש זה")}
     <h3>ליקויים פתוחים לפי סוג</h3>${Object.keys(catRows).length?bars(Object.entries(catRows).map(([label,value])=>({label,value})),"red"):empty("אין ליקויים פתוחים")}`);
}

// חשבון פקחים ביומיות מהיומנים: ימי פקח בחודש × תעריף ניתן לעריכה.
function renderInspectors(){
  const md = monthDiaries().slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const days = monthInspectorDays(), total = days * inspectorRate;
  const morning = md.filter(d=>d.shift!=="night").reduce((s,d)=>s+num(d.inspectors),0);
  const night = md.filter(d=>d.shift==="night").reduce((s,d)=>s+num(d.inspectors),0);
  $("#inspectorsCard").innerHTML = card("חשבון פקחים — ביומיות",
    `<div class="chips"><span class="chip green">ימי פקח בחודש ${days}</span>
     <span class="chip">בוקר ${morning}</span><span class="chip orange">לילה ${night}</span></div>
     <div class="rate-row"><label for="inspectorRate">תעריף ליום פקח ₪</label>
     <input id="inspectorRate" type="number" min="0" step="any" inputmode="decimal" value="${inspectorRate||""}" placeholder="0">
     <span>סה״כ לתשלום</span><span class="big-total">${total.toLocaleString("he-IL")} ₪</span></div>
     ${md.length?`<ul class="rows">${md.map(d=>`<li><b>${fmtDate(d.date)}</b>
       <span>${d.shift==="night"?"לילה":"יום"} · ${num(d.inspectors)} פקחים</span>
       <b>${(num(d.inspectors)*inspectorRate).toLocaleString("he-IL")} ₪</b></li>`).join("")}</ul>`
       : empty("אין יומנים בחודש זה")}
     <div class="quick"><button type="button" id="inspectorsCsvBtn">⬇ יצוא חשבון פקחים</button></div>`);
  $("#inspectorRate")?.addEventListener("change", e=>{
    inspectorRate = num(e.target.value);
    localStorage.setItem("dashboard:inspectorRate", String(inspectorRate));
    renderInspectors();
  });
  $("#inspectorsCsvBtn")?.addEventListener("click", ()=>{
    downloadCsv(`pakachim-${month}.csv`, [["חשבון פקחים ביומיות — תת״ק קפלן", month],[],
      ["תאריך","משמרת","פקחים","תעריף","סכום"],
      ...md.map(d=>[d.date, d.shift==="night"?"לילה":"יום", num(d.inspectors), inspectorRate, num(d.inspectors)*inspectorRate]),[],
      ["סה״כ ימי פקח", days],["סה״כ לתשלום ₪", total]]);
  });
}

function exportMonth(){
  downloadCsv(`dashboard-${month}.csv`, [["דשבורד מהנדס ביצוע — תת״ק קפלן", month],[],
    ["קוב בטון בחודש", monthVolume()],["ימי פועל", monthWorkers()],
    ["ימי פקח", monthInspectorDays()],["תעריף פקח", inspectorRate],
    ["סה״כ פקחים ₪", monthInspectorDays()*inspectorRate],
    ["ליקויים פתוחים", defects.filter(d=>d.status==="open").length],
    ["ממתינים לבדיקה", defects.filter(d=>d.status==="awaiting").length],[],
    ["קבלן","ימי פועל","ימי עבודה","קוב"],
    ...byContractor().map(c=>[c.name,c.workers,c.days.size,c.volume]),[],
    ["תאריך","משמרת","עובדים","פקחים","קוב"],
    ...monthDiaries().map(d=>[d.date,d.shift||"day",num(d.total),num(d.inspectors),
      castingsOf(d).reduce((s,e)=>s+num(e.volume),0)])]);
}
async function copySummary(){
  const today = todayISO();
  const todays = CSCEC_SCHEDULE.filter(t=>t.start<=today && today<=t.end);
  const text = [`דשבורד תת״ק קפלן · ${fmtDate(today)}`,
    `משימות היום: ${todays.length ? todays.map(t=>t.title).join(", ") : "אין"}`,
    `קוב בחודש: ${monthVolume()} · ימי פועל: ${monthWorkers()} · ימי פקח: ${monthInspectorDays()}`,
    `ליקויים פתוחים: ${defects.filter(d=>d.status==="open").length} · ממתינים: ${defects.filter(d=>d.status==="awaiting").length}`].join("\n");
  try{ await navigator.clipboard.writeText(text); $("#status").textContent = "הסיכום הועתק ✓"; }
  catch{ $("#status").textContent = text; }
}
function shiftMonth(delta){
  const [y,m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m-1+delta, 1));
  month = d.toISOString().slice(0,7); $("#month").value = month; render();
}
function renderHelp(){
  const box = $("#helpCard"); box.hidden = !box.hidden;
  if(!box.hidden) box.innerHTML = `<section class="card"><h2>קיצורי מקלדת</h2>
    <ul class="rows">
    <li><span><kbd>/</kbd> חיפוש</span><span><kbd>Esc</kbd> ניקוי חיפוש</span></li>
    <li><span><kbd>R</kbd> רענון</span><span><kbd>A</kbd> הפק חשבון</span></li>
    <li><span><kbd>P</kbd> הדפסה / PDF</span><span><kbd>?</kbd> עזרה</span></li>
    <li><span><kbd>1</kbd>–<kbd>6</kbd> מעבר בין טאבים (2 = בקשות)</span><span><kbd>←</kbd><kbd>→</kbd> חודש קודם / הבא</span></li>
    </ul></section>`;
}

// הפק חשבון: סיכום חודשי לקבלן מהיומנים — ימי פועל וקוב, להורדה כ־CSV לאקסל.
function produceAccount(){
  const rows = [["חשבון חודשי — תת״ק קפלן", month],[],
    ["קבלן","ימי פועל","ימי עבודה","קוב בטון"],
    ...byContractor().map(c=>[c.name,c.workers,c.days.size,c.volume]),[],
    ["סה״כ קוב בחודש", monthVolume()],
    ["סה״כ ימי פועל", monthWorkers()],
    ["ימי פקח", monthInspectorDays()],
    ["תעריף פקח ₪", inspectorRate],
    ["סה״כ פקחים ₪", monthInspectorDays()*inspectorRate],
    ["ליקויים פתוחים", defects.filter(d=>d.status==="open").length]];
  downloadCsv(`heshbon-${month}.csv`, rows);
}

async function refresh(){
  $("#status").textContent = "טוען…";
  try{ await loadAll(); lastLoaded = new Date().toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit"}); render(); $("#status").textContent = ""; }
  catch(e){ $("#status").textContent = "טעינה נכשלה: " + e.message; }
}

async function login(ev){
  ev.preventDefault();
  const name = $("#name").value.replace(/[​-‏‪-‮]/g,"").trim().replace(/\s+/g," ");
  const code = $("#code").value.replace(/\D/g,"");
  if(name !== MAIN_NAME || await sha256(code) !== MAIN_HASH){ $("#loginError").textContent = "שם או קוד שגויים"; return; }
  setSession("dashboard",{name:MAIN_NAME,role:"main"});
  showApp();
}
function showApp(){
  $("#login").hidden = true; $("#app").hidden = false;
  $("#month").value = month;
  setTab(activeTab);
  renderTasks(); // לו״ז מקומי — מוצג מיד, גם לפני טעינת הנתונים
  renderRequests();
  refresh();
}
document.addEventListener("DOMContentLoaded", ()=>{
  $("#loginForm").addEventListener("submit", login);
  $("#month").addEventListener("change", e=>{ month = e.target.value || month; render(); });
  $("#refreshBtn").addEventListener("click", refresh);
  $("#accountBtn").addEventListener("click", produceAccount);
  $("#logoutBtn").addEventListener("click", ()=>{ setSession("dashboard",null); location.reload(); });
  $("#searchInput").addEventListener("input", e=>{ query = e.target.value.trim(); renderSearch(); });
  $("#prevMonthBtn").addEventListener("click", ()=>shiftMonth(-1));
  $("#nextMonthBtn").addEventListener("click", ()=>shiftMonth(1));
  $("#thisMonthBtn").addEventListener("click", ()=>{ month = todayISO().slice(0,7); $("#month").value = month; render(); });
  $("#exportBtn").addEventListener("click", exportMonth);
  $("#copyBtn").addEventListener("click", copySummary);
  $("#printBtn").addEventListener("click", ()=>window.print());
  $("#helpBtn").addEventListener("click", renderHelp);
  $("#stickyAccountBtn").addEventListener("click", produceAccount);
  $("#stickyInspectorsBtn").addEventListener("click", ()=>{ setTab("accounts"); $("#inspectorsCard").scrollIntoView({behavior:"smooth"}); });
  $$(".tab").forEach(b=>b.addEventListener("click", ()=>setTab(b.dataset.tab)));
  $("#stickyTopBtn").addEventListener("click", ()=>window.scrollTo({top:0,behavior:"smooth"}));
  document.addEventListener("keydown", e=>{
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||"");
    if(e.key === "/" && !typing){ e.preventDefault(); $("#searchInput").focus(); }
    else if(e.key === "Escape"){ query=""; $("#searchInput").value=""; renderSearch(); }
    else if(typing) return;
    else if(e.key.toLowerCase() === "r") refresh();
    else if(e.key.toLowerCase() === "a") produceAccount();
    else if(e.key.toLowerCase() === "p") window.print();
    else if(e.key === "?") renderHelp();
    else if(e.key === "ArrowRight") shiftMonth(-1);
    else if(e.key === "ArrowLeft") shiftMonth(1);
    else if(/^[1-6]$/.test(e.key)) setTab(TABS[+e.key-1]);
  });
  document.addEventListener("click", async e=>{
    const rf = e.target.closest("[data-reqfilter]");
    if(rf){ reqFilter = rf.dataset.reqfilter; renderRequests(); return; }
    const rd = e.target.closest("[data-reqdecide]");
    if(rd){ await decideRequest(rd.dataset.reqid, rd.dataset.reqdecide, rd); return; }
    const day = e.target.closest("[data-day]");
    if(day){ selectedDay = day.dataset.day; month = selectedDay.slice(0,7); $("#month").value = month;
      renderCalendar(); renderDay(); $("#dayCard").scrollIntoView({behavior:"smooth"}); return; }
    const cv = e.target.closest("[data-calview]"); if(cv){ calView = cv.dataset.calview; renderCalendar(); return; }
    const cf = e.target.closest("[data-calfilter]"); if(cf){ calFilter = cf.dataset.calfilter; renderCalendar(); return; }
    if(e.target.closest("[data-caltoday]")){ selectedDay = todayISO(); month = selectedDay.slice(0,7);
      $("#month").value = month; render(); return; }
    const nav = e.target.closest("[data-daynav]");
    if(nav){ selectedDay = isoOf(parseDay(selectedDay) + (+nav.dataset.daynav)*dayMs);
      month = selectedDay.slice(0,7); $("#month").value = month; render(); return; }
    const done = e.target.closest("[data-taskdone]");
    if(done){ (taskState[done.dataset.taskdone] ||= {}).done = true; saveTaskState(); renderTaskAlerts(); return; }
    const snz = e.target.closest("[data-tasksnooze]");
    if(snz){ (taskState[snz.dataset.tasksnooze] ||= {}).snooze = isoOf(parseDay(todayISO())+dayMs);
      saveTaskState(); renderTaskAlerts(); return; }
    if(e.target.closest("[data-copyday]")){
      const tasks = CSCEC_SCHEDULE.filter(t=>t.start<=selectedDay && selectedDay<=t.end);
      const dd = diaries.filter(d=>d.date===selectedDay);
      const text = [`יום ${fmtDate(selectedDay)} — תת״ק קפלן`,
        `משימות: ${tasks.length?tasks.map(t=>t.title).join(", "):"אין"}`,
        `עובדים: ${dd.reduce((s,d)=>s+num(d.total),0)} · פקחים: ${dd.reduce((s,d)=>s+num(d.inspectors),0)} · קוב: ${dd.reduce((s,d)=>s+castingsOf(d).reduce((a,x)=>a+num(x.volume),0),0)}`].join("\n");
      try{ await navigator.clipboard.writeText(text); $("#status").textContent = "סיכום היום הועתק ✓"; }
      catch{ $("#status").textContent = text; }
    }
  });
  const s = getSession("dashboard");
  if(s?.role === "main" && s?.name === MAIN_NAME) showApp(); else if(s) setSession("dashboard",null);
});
