"use strict";
// Separate entry code per role, stored only as SHA-256 hashes.
// Change them before publishing if needed (see README).
const QA_CODES = {
  main: "b2229d52a60393e204cb71c96bef0dbfb9a69f57f126175986b34a30de099834",
  qa: "7069629ab7f2f77eaaa2dd95d223ddb388a16ad69bea44d6a13ff778d6815a90",
  contractor: "9a25e6b2ac29a5e96329d59f453d85ace350960b8680aba5364137fa716c9fb7"
};
const ELEMENTS = {
  concourse:{he:"קונקורס", en:"Concourse", sections:["1","2","3","4","5","6","7"], sectionHe:"מקטע", sectionEn:"Section"},
  sidewall:{he:"קיר צד", en:"Side Wall", sections:["1","2","3","4","5","6","7","8","9","10","11","12"], sectionHe:"קיר", sectionEn:"Wall"},
  entrance:{he:"כניסה", en:"Entrance", sections:["A","B","C"], sectionHe:"איזו כניסה?", sectionEn:"Entrance"},
  other:{he:"אחר", en:"Other", sections:[], sectionHe:"", sectionEn:""}
};
const ENTRANCES={A:["כניסה A לסקוב","Entrance A Laskov"],B:["כניסה B טוסקניני","Entrance B Toscanini"],C:["כניסה C קפלן","Entrance C Kaplan"]};
const CATEGORIES={rebar:["ברזל","Rebar"],concrete:["בטון","Concrete"],cover:["כיסוי","Cover"],grounding:["הארקות","Grounding"],formwork:["תבניות","Formwork"],other:["אחר","Other"]};
const SOURCES = {plan:["תוכנית","Plan"], no_plan:["אין תוכנית","No plan"], supervision:["פיקוח","Supervision"], other:["אחר","Other"]};

let session = getSession("qa");
let defects = [], statusFilter = "all", preview = null; // preview: main user viewing qa/contractor
const role = () => preview || session?.role;
const isPreview = () => !!preview && preview !== "main";
const en = () => role() === "contractor";

function isMainName(name){ return ["אורון","Oron","oron","Oran","Oren","אורן"].includes(name.trim()); }

async function login(){
  const name = $("#loginName").value.trim();
  const hash = await sha256($("#loginCode").value.trim());
  let r = null;
  if(hash === QA_CODES.main && isMainName(name)) r = "main";
  else if(hash === QA_CODES.qa && name && !isMainName(name)) r = "qa";
  else if(hash === QA_CODES.contractor && name) r = "contractor";
  if(!r){ $("#loginError").textContent = "שם או קוד שגויים / Wrong name or code."; return; }
  session = {name: r==="main" ? "Oron" : name, role: r};
  setSession("qa", session); preview = null;
  await showApp();
}

function elementLabel(d){
  const el = ELEMENTS[d.element] || ELEMENTS.other;
  const base = en() ? el.en : el.he;
  if(!d.section) return base;
  if(d.element === "entrance") return (ENTRANCES[d.section]||[base+" "+d.section,base+" "+d.section])[en()?1:0];
  return en() ? `${base} ${el.sectionEn} ${d.section}` : `${base} ${el.sectionHe} ${d.section}`;
}

function syncSections(){
  const el = ELEMENTS[$("#element").value];
  $("#sectionWrap").hidden = !el.sections.length;
  $("#sectionLabel").textContent = el.sectionHe;
  $("#section").innerHTML = el.sections.map(s=>`<option value="${s}">${$("#element").value==="entrance" ? ENTRANCES[s][0] : s}</option>`).join("");
}

async function loadDefects(){
  const rows = await Store.list("qa");
  defects = rows.filter(r=>r.kind==="defect").map(r=>({id:r.id, ...r.payload}))
    .sort((a,b)=> (a.status===b.status ? String(b.openedAt).localeCompare(String(a.openedAt)) : a.status==="open" ? -1 : 1));
  [...defects].sort((a,b)=>String(a.openedAt).localeCompare(String(b.openedAt))).forEach((d,i)=>{ if(!d.number) d.number=i+1; });
  render();
}

function visibleDefects(){
  const q = $("#search").value.trim().toLowerCase();
  const fe = $("#filterElement").value;
  return defects.filter(d=>{
    if(statusFilter === "open" && d.status !== "open") return false;
    if(statusFilter === "closed" && d.status !== "closed") return false;
    if(statusFilter === "mine" && d.opener !== session.name) return false;
    if(fe && d.element !== fe) return false;
    if(q && !JSON.stringify(d).toLowerCase().includes(q)) return false;
    return true;
  });
}

function render(){
  const open = defects.filter(d=>d.status==="open").length;
  $("#openCount").textContent = open;
  $("#closedCount").textContent = defects.length - open;
  $("#totalCount").textContent = defects.length;
  const canAct = !isPreview() && role() !== "contractor";
  $("#openNewBtn").hidden = !canAct;
  if(!canAct) $("#newForm").hidden = true;
  $("#exportWrap").hidden = !(session.role==="main" && !isPreview());
  $("#mineTab").hidden = role() !== "qa";
  $("#previewTabs").hidden = session.role !== "main";
  $("#previewBanner").hidden = !isPreview();
  document.documentElement.lang = en() ? "en" : "he";
  document.documentElement.dir = en() ? "ltr" : "rtl";
  const tabLabels = en() ? ["All","Open","Closed","Mine"] : ["הכול","פתוחים","סגורים","שלי"];
  $$("#statusTabs button").forEach((b,i)=> b.textContent = tabLabels[i]);
  $("#filterLabel").textContent = en() ? "Element filter" : "סינון אלמנט";
  $("#searchLabel").textContent = en() ? "Search" : "חיפוש";
  $$("[data-i18n]").forEach(el=> el.textContent = en() ? {open:"Open",closed:"Closed",total:"Total"}[el.dataset.i18n] : {open:"פתוחים",closed:"סגורים",total:"סה״כ"}[el.dataset.i18n]);
  $("#title").textContent = en() ? "Quality Control" : "בקרת איכות";
  $("#who").textContent = en() ? `Signed in: ${session.name} · CSCEC (view only)`
    : `מחובר: ${session.name} · ${session.role==="main"?"משתמש ראשי":session.role==="qa"?"בקרת איכות":"קבלן משנה"}`;
  // Date rule: only the main user may change the date; QA is fixed to today.
  const dateInput = $("#openedAt");
  dateInput.value = session.role === "main" ? (dateInput.value || todayISO()) : todayISO();
  dateInput.disabled = session.role !== "main";
  $("#dateNote").textContent = session.role === "main" ? "" : "התאריך קבוע להיום, אי אפשר לשנות.";

  const list = visibleDefects();
  $("#list").innerHTML = list.length ? list.map(d=>{
    const desc = en() ? (d.descriptionEn || d.description) : d.description;
    const closeDesc = en() ? (d.closure?.descriptionEn || d.closure?.description) : d.closure?.description;
    return `<article class="card">
      <div class="row"><div><strong>${en()?"Defect No.":"ליקוי מספר"} ${d.number||""} · ${esc(elementLabel(d))}</strong></div>
      <span class="chip ${d.status}">${d.status==="open" ? (en()?"Open":"פתוח") : (en()?"Closed":"סגור")}</span></div>
      ${(d.photos?.length?d.photos:(d.photo?[d.photo]:[])).map(src=>`<img class="photo" src="${src}" alt="">`).join("")}
      <p>${esc(desc)}</p>
      <p class="muted small">${en()?"Opened":"נפתח"}: ${fmtDate(d.openedAt)} · ${en()?"By":"על ידי"}: ${esc(d.opener)} ·
      ${en()?"Type":"סוג"}: ${esc((CATEGORIES[d.category]||CATEGORIES.other)[en()?1:0])} · ${en()?"Source":"מקור"}: ${esc((SOURCES[d.sourceType]||SOURCES.other)[en()?1:0])}${d.sourceDetail?` — ${esc(d.sourceDetail)}`:""}</p>
      ${d.status==="closed" && d.closure ? `
        <div class="card"><strong>${en()?"Closure reply":"תגובת סגירה"}</strong>
        ${(d.closure.photos?.length?d.closure.photos:(d.closure.photo?[d.closure.photo]:[])).map(src=>`<img class="photo" src="${src}" alt="">`).join("")}
        <p>${esc(closeDesc||"")}</p>
        <p class="muted small">${en()?"Closed":"נסגר"}: ${fmtDate(d.closure.closedAt)} · ${en()?"By":"על ידי"}: ${esc(d.closure.closedBy)}</p></div>` : ""}
      ${d.status==="open" && canAct ? `
        <form class="closeForm" data-id="${d.id}">
          <label>תיאור הסגירה — מה תוקן? *</label>
          <textarea class="closeDesc" required placeholder="לדוגמה: הושלמו שלושה מוטות Ø18 ונבדק המרווח"></textarea>
          <label>תמונה שמראה שהליקוי תוקן *</label>
          <label class="photoPick">צלם או בחר תמונות (אפשר יותר מאחת)<input class="closePhoto" type="file" accept="image/*" multiple required></label>
          <p class="muted small">נסגר על ידי: ${esc(session.name)} · תאריך סגירה: ${fmtDate(todayISO())} (היום)</p>
          <button type="submit" class="green">סגור ליקוי כתגובה</button>
        </form>` : ""}
      ${session.role==="main" && !isPreview() ? `<button class="red" data-del="${d.id}">מחק ליקוי</button>` : ""}
    </article>`;
  }).join("") : `<p class="muted">${en()?"No defects.":"אין ליקויים."}</p>`;

  $$("#list .closeForm").forEach(f=> f.addEventListener("submit", ev=>closeDefect(ev, f)));
  $$("#list [data-del]").forEach(b=> b.onclick = async ()=>{
    if(!confirm("למחוק את הליקוי לצמיתות?")) return;
    await Store.remove("qa", b.dataset.del); await loadDefects();
  });
}

async function createDefect(ev){
  ev.preventDefault();
  if(isPreview() || role()==="contractor") return;
  const files = [...$("#photo").files];
  if(!files.length){ $("#formError").textContent = "חובה לצרף תמונה."; return; }
  $("#formError").textContent = "";
  try{
    const description = $("#description").value.trim();
    const defect = {
      number: Math.max(0, ...defects.map(d=>d.number||0)) + 1,
      element: $("#element").value,
      section: ELEMENTS[$("#element").value].sections.length ? $("#section").value : "",
      category: $("#category").value,
      description, descriptionEn: await translateHeToEn(description),
      sourceType: $("#sourceType").value, sourceDetail: $("#sourceDetail").value.trim(),
      opener: session.name,
      openedAt: session.role==="main" ? $("#openedAt").value : todayISO(),
      photos: await Promise.all(files.map(photoToDataUrl)),
      status: "open", closure: null
    };
    await Store.upsert("qa", "defect", uid(), defect);
    ev.target.reset(); $("#photoPreview").innerHTML = ""; syncSections();
    $("#newForm").hidden=true; $("#openNewBtn").hidden=false; await loadDefects(); window.scrollTo({top:0,behavior:"smooth"});
  }catch(e){ $("#formError").textContent = "הפתיחה נכשלה: " + e.message; }
}

async function closeDefect(ev, form){
  ev.preventDefault();
  if(isPreview() || role()==="contractor") return; // contractor can never close
  const d = defects.find(x=>x.id===form.dataset.id);
  const files = [...$(".closePhoto", form).files];
  const description = $(".closeDesc", form).value.trim();
  if(!d || !files.length || !description) return;
  const {id, ...payload} = d;
  payload.status = "closed";
  payload.closure = {
    description, descriptionEn: await translateHeToEn(description),
    photos: await Promise.all(files.map(photoToDataUrl)),
    closedBy: session.name, closedAt: todayISO()
  };
  await Store.upsert("qa", "defect", id, payload);
  await loadDefects();
}

async function exportCsv(){
  if(!window.ExcelJS){
    await new Promise((res,rej)=>{ const sc=document.createElement("script"); sc.src="https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js"; sc.onload=res; sc.onerror=rej; document.head.appendChild(sc); });
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("בקרת איכות", {views:[{rightToLeft:true}]});
  ws.columns = [
    {header:"ליקוי מספר",width:12},{header:"אלמנט",width:22},{header:"סוג ליקוי",width:14},
    {header:"תיאור",width:42},{header:"תמונת ליקוי",width:24},{header:"מקור",width:16},
    {header:"פתח",width:14},{header:"תאריך פתיחה",width:14},{header:"סטטוס",width:12},
    {header:"תיאור סגירה",width:42},{header:"תמונת סגירה",width:24},{header:"סגר",width:14},{header:"תאריך סגירה",width:14}
  ];
  ws.getRow(1).font = {bold:true, color:{argb:"FFFFFFFF"}};
  ws.getRow(1).fill = {type:"pattern", pattern:"solid", fgColor:{argb:"FF0B2A4A"}};
  const addPhotos = (photos, col, rowIdx) => {
    (photos||[]).slice(0,3).forEach((src,i)=>{
      const m = String(src).match(/^data:image\/(\w+);base64,(.*)$/); if(!m) return;
      const imgId = wb.addImage({base64:m[2], extension:m[1]==="jpg"?"jpeg":m[1]});
      ws.addImage(imgId, {tl:{col:col+i*0.55, row:rowIdx-1}, ext:{width:70, height:70}});
    });
  };
  defects.forEach((d,i)=>{
    const r = ws.addRow([d.number||"", elementLabel(d), CATEGORIES[d.category]?.[0]||"", d.description, "",
      (SOURCES[d.sourceType]?.[0]||d.sourceType)+(d.sourceDetail?" — "+d.sourceDetail:""),
      d.opener, d.openedAt, d.status==="open"?"פתוח":"סגור",
      d.closure?.description||"", "", d.closure?.closedBy||"", d.closure?.closedAt||""]);
    r.height = 78; r.alignment = {vertical:"middle", wrapText:true};
    addPhotos(d.photos?.length?d.photos:(d.photo?[d.photo]:[]), 4, r.number);
    addPhotos(d.closure?.photos?.length?d.closure.photos:(d.closure?.photo?[d.closure.photo]:[]), 10, r.number);
  });
  const buf = await wb.xlsx.writeBuffer();
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  a.download="bikoret-eichut.xlsx"; a.click(); URL.revokeObjectURL(a.href);
}

async function showApp(){
  $("#login").hidden = !!session;
  $("#app").hidden = !session;
  if(!session) return;
  syncSections();
  try{ await loadDefects(); }catch(e){ $("#listError").textContent = e.message; render(); }
}

$("#loginBtn").onclick = login;
$("#switchBtn").onclick = ()=>{ session=null; preview=null; setSession("qa",null); showApp(); };
$("#refreshBtn").onclick = ()=>loadDefects().catch(e=>$("#listError").textContent=e.message);
$("#element").onchange = syncSections;
$("#newForm").addEventListener("submit", createDefect);
$("#photo").addEventListener("change", async e=>{
  const urls = await Promise.all([...e.target.files].map(photoToDataUrl));
  $("#photoPreview").innerHTML = urls.map(u=>`<img class="photo" src="${u}" alt="">`).join("");
});
$$("#statusTabs button").forEach(b=> b.onclick=()=>{
  statusFilter=b.dataset.status;
  $$("#statusTabs button").forEach(x=>x.classList.toggle("active",x===b)); render();
});
$("#filterElement").onchange = render;
$("#search").addEventListener("input", render);
$("#exportBtn").onclick = exportCsv;
$$("#previewTabs button").forEach(b=> b.onclick=()=>{
  preview = b.dataset.view === "main" ? null : b.dataset.view;
  $$("#previewTabs button").forEach(x=>x.classList.toggle("active",x===b)); render();
});
$("#openNewBtn").onclick = ()=>{ $("#newForm").hidden=false; $("#openNewBtn").hidden=true; $("#newForm").scrollIntoView({behavior:"smooth"}); };
$("#cancelNewBtn").onclick = ()=>{ $("#newForm").hidden=true; $("#openNewBtn").hidden=false; window.scrollTo({top:0,behavior:"smooth"}); };
syncBanner($("#sync"));
showApp();
setInterval(()=>{ if(session) loadDefects().catch(()=>{}); }, 60000);
