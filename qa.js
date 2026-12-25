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
let view = "home"; // home | list | new
let navTab = "all"; // all | concourse | sidewall | more
let navSection = null; // section/wall number, entrance letter, or "other"
let expandedId = null;
let formElement = "concourse", formSection = "1", formCategory = "rebar", formSource = "plan";
const role = () => preview || session?.role;
const isPreview = () => !!preview && preview !== "main";
const en = () => role() === "contractor";
const canAct = () => !!session && !isPreview() && role() !== "contractor";
const photosOf = d => d.photos?.length ? d.photos : (d.photo ? [d.photo] : []);
const closurePhotosOf = d => d.closure?.photos?.length ? d.closure.photos : (d.closure?.photo ? [d.closure.photo] : []);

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
  setSession("qa", session); preview = null; view = "home";
  await showApp();
}

function elementLabel(d){
  const el = ELEMENTS[d.element] || ELEMENTS.other;
  const base = en() ? el.en : el.he;
  if(!d.section) return base;
  if(d.element === "entrance") return (ENTRANCES[d.section]||[base+" "+d.section,base+" "+d.section])[en()?1:0];
  return en() ? `${base} ${el.sectionEn} ${d.section}` : `${base} ${el.sectionHe} ${d.section}`;
}

async function loadDefects(){
  const rows = await Store.list("qa");
  defects = rows.filter(r=>r.kind==="defect").map(r=>({id:r.id, ...r.payload}))
    .sort((a,b)=> (a.status===b.status ? String(b.openedAt).localeCompare(String(a.openedAt)) : a.status==="open" ? -1 : 1));
  [...defects].sort((a,b)=>String(a.openedAt).localeCompare(String(b.openedAt))).forEach((d,i)=>{ if(!d.number) d.number=i+1; });
  render();
}

function matchesNav(d){
  if(navTab === "all") return true;
  if(navTab === "concourse" || navTab === "sidewall")
    return d.element === navTab && (!navSection || String(d.section) === navSection);
  if(navTab === "more"){
    if(!navSection) return d.element === "entrance" || d.element === "other";
    if(navSection === "other") return d.element === "other";
    return d.element === "entrance" && d.section === navSection;
  }
  return true;
}

function visibleDefects(){
  const q = $("#search").value.trim().toLowerCase();
  return defects.filter(d=>{
    if(!matchesNav(d)) return false;
    if(statusFilter === "open" && d.status !== "open") return false;
    if(statusFilter === "closed" && d.status !== "closed") return false;
    if(statusFilter === "mine" && d.opener !== session.name) return false;
    if(q && !JSON.stringify(d).toLowerCase().includes(q) && !String(d.number||"").includes(q)) return false;
    return true;
  });
}

function openCountWhere(fn){ return defects.filter(d=>d.status==="open" && fn(d)).length; }
function markFor(fn){
  const open = openCountWhere(fn);
  if(open) return {text:`● ${open}`, cls:"has-open"};
  if(defects.some(fn)) return {text:"✓", cls:"all-closed"};
  return {text:"—", cls:""};
}

function renderHome(){
  const open = defects.filter(d=>d.status==="open").length;
  const closed = defects.length - open;
  const mineOpen = defects.filter(d=>d.status==="open" && d.opener===session.name).length;
  const mine = defects.filter(d=>d.opener===session.name).length;
  $("#greeting").textContent = en() ? `Hello, ${session.name}` : `שלום, ${session.name}`;
  $("#greetingSub").textContent = en()
    ? "View open and closed defects. View only — defects are opened and closed by the QA team."
    : role()==="qa" ? "כאן רואים את הליקויים שלך ואת כל הליקויים, ופותחים ליקוי חדש."
    : "כל הליקויים מרוכזים כאן. פותחים עם תמונה, סוגרים עם תמונת הוכחה.";
  $("#openNewBtn").hidden = !canAct();
  $("#openNewBtn").textContent = "＋ פתח ליקוי חדש";
  let cards;
  if(en()){
    cards = [
      {num:open, label:"Open defects", sub:"Tap to view", act:()=>goList("open")},
      {num:closed, label:"Closed defects", sub:"Tap to view", act:()=>goList("closed")},
      {num:defects.length, label:"All defects", sub:"Tap to view", act:()=>goList("all")}
    ];
  } else if(role() === "qa"){
    cards = [
      {num:mineOpen, label:"הליקויים שלי", sub:`${mine} סה״כ · הקש לצפייה`, act:()=>goList("mine")},
      {num:open, label:"כל הליקויים", sub:`${defects.length} סה״כ · הקש לצפייה`, act:()=>goList("all")}
    ];
  } else {
    cards = [
      {num:open, label:"ליקויים פתוחים", sub:"הקש לצפייה", act:()=>goList("open")},
      {num:closed, label:"ליקויים סגורים", sub:"הקש לצפייה", act:()=>goList("closed")},
      {num:defects.length, label:"כל הליקויים", sub:"הקש לצפייה", act:()=>goList("all")},
      {num:"⬇", label:"ייצוא לאקסל", sub:"עם תמונות פתיחה וסגירה", cls:"qa-home-excel", act:()=>{ if(!isPreview()) exportCsv(); }}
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
  const tabs = en()
    ? [["all","All"],["concourse","Concourse"],["sidewall","Side walls"],["more","More elements"]]
    : [["all","הכל"],["concourse","קונקורס"],["sidewall","קירות צד"],["more","אלמנטים נוספים"]];
  $("#navTabs").innerHTML = tabs.map(([v,l])=>
    `<button type="button" data-nav="${v}" class="${navTab===v?"active":""}">${l}</button>`).join("");
  $$("#navTabs [data-nav]").forEach(b=> b.onclick = ()=>{ navTab=b.dataset.nav; navSection=null; render(); });

  const grid = $("#navGrid"), more = $("#navMore");
  grid.innerHTML = ""; more.innerHTML = "";
  if(navTab === "concourse" || navTab === "sidewall"){
    const el = ELEMENTS[navTab];
    grid.className = "qa-number-grid " + (navTab==="concourse" ? "cols-7" : "cols-6");
    grid.innerHTML = el.sections.map(s=>{
      const m = markFor(d=>d.element===navTab && String(d.section)===s);
      return `<button type="button" data-sec="${s}" class="${navSection===s?"active":""}">
        <span class="qa-num-big">${s}</span><span class="qa-num-mark ${m.cls}">${m.text}</span></button>`;
    }).join("");
    $$("#navGrid [data-sec]").forEach(b=> b.onclick = ()=>{
      navSection = navSection===b.dataset.sec ? null : b.dataset.sec; render();
    });
  } else if(navTab === "more"){
    const chips = ["A","B","C"].map(a=>{
      const m = markFor(d=>d.element==="entrance" && d.section===a);
      const label = en() ? ENTRANCES[a][1] : ENTRANCES[a][0];
      return `<button type="button" data-sec="${a}" class="${navSection===a?"active":""}">${esc(label)} ${m.text}</button>`;
    });
    const mOther = markFor(d=>d.element==="other");
    chips.push(`<button type="button" data-sec="other" class="${navSection==="other"?"active":""}">${en()?"Other":"אחר"} ${mOther.text}</button>`);
    more.innerHTML = chips.join("");
    $$("#navMore [data-sec]").forEach(b=> b.onclick = ()=>{
      navSection = navSection===b.dataset.sec ? null : b.dataset.sec; render();
    });
  }
}

function ageChip(d){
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
    ? {open:"Open", closed:"Closed", all:"All", mine:"Mine"}
    : {open:"פתוחים", closed:"סגורים", all:"הכל", mine:"שלי"};
  const counts = {
    open: defects.filter(d=>d.status==="open").length,
    closed: defects.filter(d=>d.status!=="open").length,
    all: defects.length,
    mine: defects.filter(d=>d.opener===session.name).length
  };
  $$("#statusTabs button").forEach(b=>{
    b.textContent = `${labels[b.dataset.status]} (${counts[b.dataset.status]})`;
    b.classList.toggle("active", statusFilter===b.dataset.status);
  });
  $("#mineTab").hidden = role() !== "qa";
  $("#search").placeholder = en() ? "Search: defect no., section, plan, description…" : "חיפוש: מספר ליקוי, מקטע, תוכנית, תיאור…";
  $("#homeBtn").textContent = en() ? "⌂ Home" : "⌂ מסך בית";
  $("#showAllBtn").textContent = en() ? "Show all" : "הצג הכל";

  const list = visibleDefects();
  const openInList = list.filter(d=>d.status==="open").length;
  $("#listTitle").textContent = en()
    ? {open:"Open defects",closed:"Closed defects",all:"All defects",mine:"My defects"}[statusFilter]
    : {open:"ליקויים פתוחים",closed:"ליקויים סגורים",all:"כל הליקויים",mine:"הליקויים שלי"}[statusFilter];
  $("#listSub").textContent = en()
    ? `${openInList} open · ${list.length-openInList} closed`
    : `${openInList} פתוחים · ${list.length-openInList} סגורים · הישנים קודם`;

  $("#list").innerHTML = list.length ? list.map(d=>{
    const desc = en() ? (d.descriptionEn || d.description) : d.description;
    const closeDesc = en() ? (d.closure?.descriptionEn || d.closure?.description) : d.closure?.description;
    const photos = photosOf(d), cPhotos = closurePhotosOf(d);
    const expanded = expandedId === d.id;
    return `<article class="qa-defect">
      <div class="qa-defect-main" data-toggle="${d.id}" role="button" tabindex="0">
        ${photos[0] ? `<img class="qa-thumb" src="${photos[0]}" alt="">` : `<div class="qa-thumb qa-thumb-empty">📷</div>`}
        <div class="qa-defect-body">
          <div class="qa-defect-title-row">
            <span class="qa-defect-title">${esc(elementLabel(d))}</span>
            <span class="qa-badge ${d.status}">${d.status==="open" ? (en()?"Open":"פתוח") : (en()?"Closed ✓":"סגור ✓")}</span>
          </div>
          <p class="qa-defect-desc">${esc(desc)}</p>
          <p class="qa-defect-meta">#${d.number||""} · ${en()?"Defect No.":"ליקוי מספר"} ${d.number||""} · ${en()?"Opened by":"נפתח על ידי"}: ${esc(d.opener)} · ${fmtDate(d.openedAt)} · ${esc((CATEGORIES[d.category]||CATEGORIES.other)[en()?1:0])} · ${en()?"Source":"מקור"}: ${esc((SOURCES[d.sourceType]||SOURCES.other)[en()?1:0])}${d.sourceDetail?` — ${esc(d.sourceDetail)}`:""}</p>
          ${ageChip(d)}
        </div>
      </div>
      ${expanded ? `<div class="qa-defect-detail">
        ${photos.length ? `<div class="qa-photo-grid">${photos.map(src=>`<img src="${src}" alt="">`).join("")}</div>` : ""}
        ${d.status==="closed" && d.closure ? `
          <div class="qa-closure-box"><h3>${en()?"Closure reply":"תגובת סגירה"}</h3>
          ${cPhotos.length ? `<div class="qa-photo-grid">${cPhotos.map(src=>`<img src="${src}" alt="">`).join("")}</div>` : ""}
          <p>${esc(closeDesc||"")}</p>
          <p class="muted small">${en()?"Closed":"נסגר"}: ${fmtDate(d.closure.closedAt)} · ${en()?"By":"על ידי"}: ${esc(d.closure.closedBy)}</p></div>` : ""}
        ${d.status==="open" && canAct() ? `
          <form class="closeForm" data-id="${d.id}">
            <label>תיאור הסגירה — מה תוקן? *</label>
            <textarea class="closeDesc" required placeholder="לדוגמה: הושלמו שלושה מוטות Ø18 ונבדק המרווח"></textarea>
            <label>תמונות שמראות שהליקוי תוקן *</label>
            <label class="photoPick">צלם או בחר תמונות — אפשר כמה בבת אחת<input class="closePhoto" type="file" accept="image/*" multiple required></label>
            <p class="muted small">נסגר על ידי: ${esc(session.name)} · תאריך סגירה: ${fmtDate(todayISO())} (היום)</p>
            <button type="submit" class="qa-big-yellow">סגור ליקוי כתגובה</button>
          </form>` : ""}
        ${session.role==="main" && !isPreview() ? `<button type="button" class="qa-delete-btn" data-del="${d.id}">🗑 מחק ליקוי מספר ${d.number||""}</button>` : ""}
      </div>` : ""}
    </article>`;
  }).join("") : `<p class="muted">${en()?"No defects.":"אין ליקויים."}</p>`;

  $$("#list [data-toggle]").forEach(el=>{
    const toggle = ()=>{ expandedId = expandedId===el.dataset.toggle ? null : el.dataset.toggle; render(); };
    el.onclick = toggle;
    el.onkeydown = e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); toggle(); } };
  });
  $$("#list .closeForm").forEach(f=> f.addEventListener("submit", ev=>closeDefect(ev, f)));
  $$("#list [data-del]").forEach(b=> b.onclick = async ()=>{
    if(!confirm("למחוק את הליקוי לצמיתות?")) return;
    await Store.remove("qa", b.dataset.del); expandedId = null; await loadDefects();
  });
}

function renderForm(){
  const elTabs = [["concourse","קונקורס"],["sidewall","קיר צד"],["entrance","כניסה"],["other","אחר"]];
  $("#formElementTabs").innerHTML = elTabs.map(([v,l])=>
    `<button type="button" data-el="${v}" class="${formElement===v?"active":""}">${l}</button>`).join("");
  $$("#formElementTabs [data-el]").forEach(b=> b.onclick = ()=>{
    formElement = b.dataset.el;
    formSection = ELEMENTS[formElement].sections[0] || "";
    renderForm();
  });
  const grid = $("#formSectionGrid");
  const sections = ELEMENTS[formElement].sections;
  if(formElement === "entrance"){
    grid.className = "qa-number-grid cols-3";
    grid.innerHTML = sections.map(s=>
      `<button type="button" data-sec="${s}" class="${formSection===s?"active":""}"><span class="qa-num-big">${s}</span><span class="qa-num-mark">${esc(ENTRANCES[s][0].replace(`כניסה ${s} `,""))}</span></button>`).join("");
  } else if(sections.length){
    grid.className = "qa-number-grid " + (formElement==="concourse" ? "cols-7" : "cols-6");
    grid.innerHTML = sections.map(s=>{
      const m = markFor(d=>d.element===formElement && String(d.section)===s);
      return `<button type="button" data-sec="${s}" class="${formSection===s?"active":""}"><span class="qa-num-big">${s}</span><span class="qa-num-mark ${m.cls}">${m.text}</span></button>`;
    }).join("");
  } else grid.innerHTML = "";
  $$("#formSectionGrid [data-sec]").forEach(b=> b.onclick = ()=>{ formSection=b.dataset.sec; renderForm(); });

  $("#formCategoryChips").innerHTML = Object.entries(CATEGORIES).map(([v,l])=>
    `<button type="button" data-cat="${v}" class="${formCategory===v?"active":""}">${l[0]}</button>`).join("");
  $$("#formCategoryChips [data-cat]").forEach(b=> b.onclick = ()=>{ formCategory=b.dataset.cat; renderForm(); });

  $("#formSourceChips").innerHTML = Object.entries(SOURCES).map(([v,l])=>
    `<button type="button" data-src="${v}" class="${formSource===v?"active":""}">${l[0]}</button>`).join("");
  $$("#formSourceChips [data-src]").forEach(b=> b.onclick = ()=>{ formSource=b.dataset.src; renderForm(); });

  const dateInput = $("#openedAt");
  dateInput.value = session.role === "main" ? (dateInput.value || todayISO()) : todayISO();
  dateInput.disabled = session.role !== "main";
  $("#dateNote").textContent = session.role === "main" ? "" : "התאריך קבוע להיום, אי אפשר לשנות.";
}

function render(){
  if(!session) return;
  const open = defects.filter(d=>d.status==="open").length;
  $("#openCount").textContent = open;
  $("#closedCount").textContent = defects.length - open;
  $("#totalCount").textContent = defects.length;
  document.documentElement.lang = en() ? "en" : "he";
  document.documentElement.dir = en() ? "ltr" : "rtl";
  $("#title").textContent = en() ? "Quality Control" : "בקרת איכות";
  $("#subtitle").textContent = en()
    ? "All defects in one place. View open and closed defects."
    : "כל הליקויים מרוכזים כאן. פותחים עם תמונה, סוגרים עם תמונת הוכחה.";
  $("#who").textContent = en() ? `Signed in: ${session.name} · CSCEC (view only)`
    : `מחובר: ${session.name} · ${role()==="main"?"משתמש ראשי":role()==="qa"?"בקרת איכות":"קבלן משנה"}`;
  $("#refreshBtn").textContent = en() ? "Refresh" : "רענון";
  $("#switchBtn").textContent = en() ? "Switch user" : "החלף משתמש";
  $$("[data-i18n]").forEach(el=> el.textContent = en() ? {open:"Open",closed:"Closed",total:"Total"}[el.dataset.i18n] : {open:"פתוחים",closed:"סגורים",total:"סה״כ"}[el.dataset.i18n]);

  $("#previewWrap").hidden = session.role !== "main";
  $$("#previewTabs button").forEach(b=> b.classList.toggle("active", (preview||"main")===b.dataset.view));
  $("#previewBanner").hidden = !isPreview();

  if(!canAct() && view === "new") view = "home";
  $("#homeView").hidden = view !== "home";
  $("#listView").hidden = view !== "list";
  $("#newForm").hidden = view !== "new";
  $("#bottomNewBtn").hidden = !canAct();
  $("#bottomNewBtn").textContent = "＋ פתח ליקוי חדש";
  $("#exportBtn").hidden = !(session.role === "main" && !isPreview());
  $("#bottomBar").hidden = view !== "list" || (!canAct() && $("#exportBtn").hidden);

  if(view === "home") renderHome();
  else if(view === "list") renderList();
  else renderForm();
}

async function createDefect(ev){
  ev.preventDefault();
  if(!canAct()) return;
  const files = [...$("#photo").files];
  if(!files.length){ $("#formError").textContent = "חובה לצרף תמונה."; return; }
  $("#formError").textContent = "";
  try{
    const description = $("#description").value.trim();
    const defect = {
      number: Math.max(0, ...defects.map(d=>d.number||0)) + 1,
      element: formElement,
      section: ELEMENTS[formElement].sections.length ? formSection : "",
      category: formCategory,
      description, descriptionEn: await translateHeToEn(description),
      sourceType: formSource, sourceDetail: $("#sourceDetail").value.trim(),
      opener: session.name,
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
  const heLabel = d => {
    const el = ELEMENTS[d.element] || ELEMENTS.other;
    if(!d.section) return el.he;
    if(d.element === "entrance") return (ENTRANCES[d.section]||[el.he+" "+d.section])[0];
    return `${el.he} ${el.sectionHe} ${d.section}`;
  };
  defects.forEach(d=>{
    const r = ws.addRow([d.number||"", heLabel(d), CATEGORIES[d.category]?.[0]||"", d.description, "",
      (SOURCES[d.sourceType]?.[0]||d.sourceType)+(d.sourceDetail?" — "+d.sourceDetail:""),
      d.opener, d.openedAt, d.status==="open"?"פתוח":"סגור",
      d.closure?.description||"", "", d.closure?.closedBy||"", d.closure?.closedAt||""]);
    r.height = 78; r.alignment = {vertical:"middle", wrapText:true};
    addPhotos(photosOf(d), 4, r.number);
    addPhotos(closurePhotosOf(d), 10, r.number);
  });
  const buf = await wb.xlsx.writeBuffer();
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  a.download="bikoret-eichut.xlsx"; a.click(); URL.revokeObjectURL(a.href);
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
$("#exportBtn").onclick = exportCsv;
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
$("#showAllBtn").onclick = ()=>{ navTab="all"; navSection=null; statusFilter="all"; $("#search").value=""; expandedId=null; render(); };
syncBanner($("#sync"));
showApp();
setInterval(()=>{ if(session) loadDefects().catch(()=>{}); }, 60000);
