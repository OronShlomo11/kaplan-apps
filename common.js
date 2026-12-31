"use strict";
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid = () => crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random()*16|0; return (c==="x"?r:(r&0x3|0x8)).toString(16); });
const todayISO = () => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const fmtDate = iso => { if(!iso) return ""; const [y,m,d]=iso.split("-"); return `${d}.${m}.${y}`; };

async function sha256(text){
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,"0")).join("");
}

// Storage: Supabase REST when config.js is filled; otherwise localStorage
// on this device only (clearly labelled in the UI as not synced).
//
// The live table's check constraint (supabase/schema.sql) only allows
// app in ('diary','qa'). Dashboard records — support_request from the
// floating help button, plus checklist/schedule — were saved with
// app="dashboard" and Postgres rejected every insert, which is why the
// help form showed "השליחה נכשלה". They are therefore stored in the 'qa'
// bucket, distinguished by kind; the QA/diary UIs filter by kind, so
// these rows never appear there. list("dashboard") reads them back from
// that bucket (kind-filtered, so defect photos are not re-downloaded),
// plus any real app="dashboard" rows if the constraint is ever widened.
const DASH_KINDS = ["support_request", "checklist", "schedule"];
const bucketOf = app => app === "dashboard" ? "qa" : app;
const Store = {
  get configured(){ return !!(window.APP_CONFIG?.supabaseUrl && window.APP_CONFIG?.supabaseAnonKey); },
  headers(extra={}){ const k=window.APP_CONFIG.supabaseAnonKey; const h={apikey:k, "Content-Type":"application/json", ...extra}; if(!k.startsWith("sb_")) h.Authorization=`Bearer ${k}`; return h; },
  base(){ return window.APP_CONFIG.supabaseUrl.replace(/\/$/,"") + "/rest/v1/app_records"; },
  localKey(app){ return `github-apps:${app}`; },
  localAll(app){ try{ return JSON.parse(localStorage.getItem(this.localKey(app))||"[]"); }catch{ return []; } },
  localSave(app, rows){ localStorage.setItem(this.localKey(app), JSON.stringify(rows)); },
  async fail(res, what){
    let detail = "";
    try{ const b = await res.json(); detail = b.message || b.hint || b.code || ""; }catch{}
    throw new Error(`Supabase ${what} failed (${res.status})${detail ? ": " + detail : ""}`);
  },
  async list(app, opts={}){
    const since = opts.since || "";
    if(!this.configured){
      if(app !== "dashboard"){
        let rows=this.localAll(app);
        if(since && app==="diary") rows=rows.filter(r=>r.kind!=="diary" || String(r.payload?.date||"")>=since);
        if(since && app==="qa") rows=rows.filter(r=>r.kind!=="defect" || String(r.payload?.openedAt||"")>=since || r.payload?.status!=="closed");
        return rows;
      }
      const seen = new Set(), rows = [];
      for(const r of [...this.localAll("dashboard"),
                      ...this.localAll("qa").filter(r=>DASH_KINDS.includes(r.kind))])
        if(!seen.has(r.id)){ seen.add(r.id); rows.push(r); }
      return rows;
    }
    let filter = app === "dashboard"
      ? `or=(app.eq.dashboard,and(app.eq.qa,kind.in.(${DASH_KINDS.join(",")})))`
      : `app=eq.${encodeURIComponent(app)}`;
    // Traffic cut (Oron 27/12/2026): default load is the last week.
    // Diary rows filter on the diary date; QA keeps every non-closed
    // defect (work must not disappear) plus closed ones from the range.
    if(since && app==="diary") filter += `&kind=eq.diary&payload-%3E%3Edate=gte.${encodeURIComponent(since)}`;
    if(since && app==="qa") filter += `&kind=eq.defect&or=%28payload-%3E%3EopenedAt.gte.${encodeURIComponent(since)}%2Cpayload-%3E%3Estatus.neq.closed%29`;
    const res = await fetch(`${this.base()}?${filter}&select=*&order=created_at.desc`, {headers:this.headers()});
    if(!res.ok) await this.fail(res, "load");
    const rows = await res.json();
    if(app !== "dashboard") return rows;
    const seen = new Set();
    return rows.filter(r=>!seen.has(r.id) && seen.add(r.id));
  },
  async maxQaNumber(){
    if(!this.configured) return Math.max(0,...this.localAll("qa").filter(r=>r.kind==="defect").map(r=>r.payload?.number||0));
    const res=await fetch(`${this.base()}?app=eq.qa&kind=eq.defect&select=number%3Apayload-%3Enumber&order=payload-%3Enumber.desc&limit=1`,{headers:this.headers()});
    if(!res.ok) await this.fail(res,"load");
    const rows=await res.json(); return Number(rows[0]?.number)||0;
  },
  async upsert(app, kind, id, payload){
    const bucket = bucketOf(app);
    const row = {id, app:bucket, kind, payload, updated_at:new Date().toISOString()};
    if(!this.configured){
      const rows = this.localAll(bucket).filter(r=>r.id!==id);
      rows.unshift({created_at:new Date().toISOString(), ...row});
      this.localSave(bucket, rows); return row;
    }
    // return=minimal: a diary payload can be megabytes of photos;
    // echoing the whole row back doubled the transfer and helped
    // trip the statement timeout (31/12/2026). No caller uses the
    // returned row. One retry on a 5xx is safe: same id, same
    // payload, merge-duplicates is idempotent.
    const body = JSON.stringify(row);
    for(let attempt=0; attempt<2; attempt++){
      const res = await fetch(this.base(), {method:"POST", headers:this.headers({Prefer:"resolution=merge-duplicates,return=minimal"}), body});
      if(res.ok) return row;
      if(res.status<500 || attempt===1) await this.fail(res, "save");
      await new Promise(r=>setTimeout(r,800));
    }
    return row;
  },
  async remove(app, id){
    if(!this.configured){ this.localSave(app, this.localAll(app).filter(r=>r.id!==id)); return; }
    const res = await fetch(`${this.base()}?id=eq.${encodeURIComponent(id)}`, {method:"DELETE", headers:this.headers()});
    if(!res.ok) throw new Error(`Supabase delete failed (${res.status})`);
  }
};

function sessionKey(app){ return `github-apps:session:${app}`; }
function getSession(app){ try{ return JSON.parse(localStorage.getItem(sessionKey(app))||"null"); }catch{ return null; } }
function setSession(app, s){ s ? localStorage.setItem(sessionKey(app), JSON.stringify(s)) : localStorage.removeItem(sessionKey(app)); }

// Compress a chosen photo in-browser (Oron 27/12/2026): full photo
// max 1024px at quality 0.7, plus a ~20KB thumbnail for lists and
// Excel. A decode failure is a clear Hebrew error — never store a
// huge original file silently.
async function decodePhoto(file){
  if(!file) throw new Error("לא נבחרה תמונה.");
  const raw = await new Promise((resolve,reject)=>{
    const r=new FileReader(); r.onload=()=>resolve(r.result); r.onerror=()=>reject(new Error("קריאת התמונה נכשלה. נסה לצלם שוב.")); r.readAsDataURL(file);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const i=new Image(); i.onload=()=>resolve(i); i.onerror=reject; i.src=raw;
    });
  }catch{ throw new Error("לא ניתן לקרוא את התמונה הזו. צלם תמונה חדשה או בחר תמונה אחרת."); }
}
function drawPhoto(img, maxSide, quality){
  const scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
  return canvas.toDataURL("image/jpeg",quality);
}
async function photoPairToDataUrls(file){
  const img=await decodePhoto(file);
  // Cap the stored size: detailed site photos at 1024px/q0.7 reached
  // ~490K chars each and a 5-photo diary timed out on save.
  let photo=drawPhoto(img,1024,0.7);
  if(photo.length>240000) photo=drawPhoto(img,800,0.62);
  if(photo.length>240000) photo=drawPhoto(img,720,0.55);
  if(photo.length>240000) photo=drawPhoto(img,640,0.5);
  let thumb=drawPhoto(img,320,0.62);
  if(thumb.length>42000) thumb=drawPhoto(img,240,0.5);
  if(thumb.length>42000) thumb=drawPhoto(img,180,0.45);
  return {photo, thumb};
}
async function photoToDataUrl(file){ return (await photoPairToDataUrls(file)).photo; }
async function thumbFromDataUrl(src){
  if(!src) return "";
  try{
    const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src;});
    let thumb=drawPhoto(img,320,0.62);
    if(thumb.length>42000) thumb=drawPhoto(img,240,0.5);
    return thumb;
  }catch{ return ""; }
}
// Recompress an already-stored oversized photo before re-saving an
// old diary, so editing it does not re-upload megabytes. On any
// failure keep the original — never lose the photo to save space.
async function shrinkPhotoDataUrl(src, maxChars=240000){
  if(!src || src.length<=maxChars) return src;
  try{
    const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src;});
    let out=drawPhoto(img,800,0.62);
    if(out.length>maxChars) out=drawPhoto(img,720,0.55);
    if(out.length>maxChars) out=drawPhoto(img,640,0.5);
    return out.length<src.length ? out : src;
  }catch{ return src; }
}
// Lock a submit button while saving: double-tap with gloves or slow
// reception must not create two records.
function lockSubmit(form, savingText="שומר…"){
  // The diary save button lives OUTSIDE form#diaryForm (in the fixed
  // bottom bar) and is associated via form="diaryForm" — searching only
  // inside the form found nothing, returned null, and saveDiary bailed
  // before saving, so tapping "שמור יומן" silently did nothing.
  let btn=form?.querySelector('button[type="submit"], .diary-save-btn');
  if(!btn && form?.id){
    const id=window.CSS?.escape ? window.CSS.escape(form.id) : form.id;
    btn=document.querySelector(`button[form="${id}"]`);
  }
  if(!btn && form?.id==="diaryForm") btn=document.querySelector(".diary-save-btn");
  // No button to lock must never block the save itself.
  if(!btn) return ()=>{};
  if(btn.disabled) return null;
  const old=btn.textContent; btn.disabled=true; btn.textContent=savingText;
  return ()=>{ btn.disabled=false; btn.textContent=old; };
}
function rangeSince(days){
  if(!days) return "";
  const d=new Date(todayISO()+"T12:00:00"); d.setDate(d.getDate()-(days-1));
  return d.toISOString().slice(0,10);
}

// Free Hebrew -> English translation for the contractor view.
// Note: the description text is sent to the MyMemory translation service.
async function translateHeToEn(text){
  if(!text || !/[\u0590-\u05FF]/.test(text)) return text || "";
  try{
    const url = "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(text.slice(0,450)) + "&langpair=he|en";
    const res = await fetch(url);
    const data = await res.json();
    return data?.responseData?.translatedText || text;
  }catch{ return text; }
}

function downloadCsv(filename, rows){
  const csv = "\uFEFF" + rows.map(r=>r.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(",")).join("\r\n");
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  a.download=filename; a.click(); URL.revokeObjectURL(a.href);
}

function syncBanner(el){
  el.className = "banner" + (Store.configured ? " ok" : "");
  el.textContent = Store.configured
    ? "מחובר ל־Supabase — כל המשתמשים רואים את אותם נתונים."
    : "מצב מקומי: config.js עדיין לא מולא, הנתונים נשמרים רק במכשיר הזה ולא מסונכרנים. ראו README.";
}
document.addEventListener('click',e=>{if(e.target.closest('button')&&navigator.vibrate)navigator.vibrate(15)});
// Admin: Oron Shlomo — deter copying the apps.
document.addEventListener("contextmenu", e=>{ if(!e.target.closest("input,textarea")) e.preventDefault(); });
document.addEventListener("dragstart", e=>e.preventDefault());

// ── Version badge: top-right corner of every app ────────────────────────
// The number is derived from the ?v= of this page's own app script
// (diary.js / qa.js / dashboard.js; common.js on the landing page), so it
// always shows the version actually loaded on this device — if a phone is
// still on a cached old version, the badge says so.
// A strip is reserved above the page (body padding-top) so the fixed badge
// sits in its own row and never covers the RTL header title under it.
(function versionBadge(){
  // common.js runs before the app script tag below it is even parsed,
  // so wait for the full document — otherwise the badge falls back to
  // common.js's own version and looks stale (v236 while QA was v248).
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", versionBadge, {once:true});
    return;
  }
  const page = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/,"");
  const scripts = [...document.querySelectorAll("script[src]")].map(el=>{
    try{ const u = new URL(el.getAttribute("src"), location.href);
      return {name:u.pathname.split("/").pop(), v:new URLSearchParams(u.search).get("v")}; }
    catch{ return null; }
  }).filter(s=>s && s.v);
  const own = scripts.find(s=>s.name === page + ".js") || scripts.find(s=>s.name === "common.js");
  if(!own || document.getElementById("appVersionBadge")) return;
  const style = document.createElement("style");
  style.textContent = "body{padding-top:calc(34px + env(safe-area-inset-top))!important}"
    + "@media print{#appVersionBadge{display:none!important}body{padding-top:0!important}}";
  document.head.appendChild(style);
  const badge = document.createElement("div");
  badge.id = "appVersionBadge";
  badge.textContent = "גרסה v" + own.v;
  badge.title = scripts.map(s=>s.name.replace(/\.js$/,"") + " v" + s.v).join(" · ");
  badge.style.cssText = "position:fixed;top:calc(6px + env(safe-area-inset-top));right:10px;z-index:99998;pointer-events:none;padding:2px 9px;border-radius:999px;background:rgba(11,42,61,.55);color:#fff;font:700 12px/1.5 -apple-system,'Segoe UI',Arial,sans-serif;letter-spacing:.02em;box-shadow:0 2px 10px rgba(0,0,0,.18);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)";
  (document.body || document.documentElement).appendChild(badge);
})();

// ── Auto-update: no new link needed ─────────────────────────────────────
// GitHub Pages + iOS Safari/home-screen cache the HTML, so a saved link
// keeps loading old script versions. This checker fetches the page's own
// HTML bypassing cache, compares the ?v= of its scripts/styles with the
// ones actually loaded, and if they differ reloads via a version-stamped
// URL (same path — the saved link/bookmark never changes). Release flow
// stays as before: bump ?v= in the HTML and upload; users update alone.
// Auto-reload only on the first check right after opening, before any
// interaction; later (mid-work) it shows a banner instead of yanking the
// page and losing unsaved input.
(function autoUpdate(){
  if(!/^https?:$/.test(location.protocol)) return;
  const startedAt = Date.now();
  let interacted = false, lastCheck = 0, checking = false, bannerHash = "";
  ["pointerdown","keydown","input","change"].forEach(ev =>
    document.addEventListener(ev, ()=>{ interacted = true; }, {capture:true, passive:true}));

  const assetVersions = doc => {
    const map = {};
    doc.querySelectorAll("script[src], link[rel=stylesheet][href]").forEach(el=>{
      try{
        const u = new URL(el.getAttribute("src") || el.getAttribute("href"), location.href);
        if(u.origin === location.origin && /\.(js|css)$/.test(u.pathname))
          map[u.pathname] = u.search;
      }catch{}
    });
    return map;
  };
  const hashOf = map => {
    const s = Object.keys(map).sort().map(k=>k+map[k]).join("|");
    let h = 5381; for(let i=0;i<s.length;i++) h = ((h<<5)+h+s.charCodeAt(i))>>>0;
    return h.toString(36);
  };
  const targetUrl = hash => location.pathname + "?_u=" + hash;

  function showBanner(hash){
    if(bannerHash === hash || sessionStorage.getItem("autoupdate:dismissed") === hash) return;
    bannerHash = hash;
    const bar = document.createElement("div");
    bar.setAttribute("role","alert");
    // Inline width:auto on the buttons is load-bearing: common.css sets
    // button{width:100%} on mobile, which otherwise inflates "עדכן עכשיו"
    // to the full bar width and pushes the banner off-screen (RTL: left).
    bar.style.cssText = "position:fixed;inset-inline:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:99999;box-sizing:border-box;max-width:calc(100vw - 24px);display:flex;gap:10px;align-items:center;justify-content:space-between;padding:12px 14px;border-radius:16px;background:rgba(11,42,61,.92);color:#fff;font:600 15px -apple-system,'Segoe UI',Arial,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.35);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)";
    const text = document.createElement("span");
    text.textContent = "יש גרסה חדשה של האפליקציה";
    text.style.cssText = "flex:1 1 auto;min-width:0;line-height:1.35";
    const btn = document.createElement("button");
    btn.textContent = "עדכן עכשיו";
    btn.style.cssText = "flex:0 0 auto;width:auto;min-width:0;min-height:44px;white-space:nowrap;box-shadow:none;border:0;border-radius:999px;padding:9px 16px;background:#ffd60a;color:#0b2a3d;font:700 15px inherit;cursor:pointer";
    btn.onclick = ()=> location.replace(targetUrl(hash));
    const x = document.createElement("button");
    x.textContent = "✕"; x.setAttribute("aria-label","סגור");
    x.style.cssText = "flex:0 0 auto;width:auto;min-width:0;min-height:44px;box-shadow:none;border:0;background:transparent;color:#fff;font-size:16px;cursor:pointer;padding:6px";
    x.onclick = ()=>{ sessionStorage.setItem("autoupdate:dismissed", hash); bar.remove(); bannerHash=""; };
    bar.append(text, btn, x);
    (document.body || document.documentElement).appendChild(bar);
  }

  async function check(first){
    const now = Date.now();
    if(checking || (!first && now - lastCheck < 15000)) return;
    checking = true; lastCheck = now;
    try{
      const res = await fetch(location.pathname + "?_fresh=" + now,
        {cache:"no-store", credentials:"same-origin"});
      if(!res.ok) return;
      const fresh = assetVersions(new DOMParser().parseFromString(await res.text(), "text/html"));
      const loaded = assetVersions(document);
      const changed = Object.keys(fresh).some(k => fresh[k] !== loaded[k]);
      if(!changed){ sessionStorage.removeItem("autoupdate:attempted"); return; }
      const hash = hashOf(fresh);
      const justOpened = first && !interacted && Date.now() - startedAt < 8000;
      // Loop guard: already redirected for this exact version set and it
      // still mismatches (CDN inconsistency) — banner, never a reload loop.
      if(justOpened && sessionStorage.getItem("autoupdate:attempted") !== hash){
        sessionStorage.setItem("autoupdate:attempted", hash);
        location.replace(targetUrl(hash));
      } else showBanner(hash);
    }catch{ /* offline / transient — stay silent, next check retries */ }
    finally{ checking = false; }
  }

  check(true);
  setInterval(()=>check(false), 60000);
  document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) check(false); });
  window.addEventListener("pageshow", e=>{ if(e.persisted) check(false); }); // iOS bfcache restore
  window.addEventListener("focus", ()=>check(false));
})();

// ── Floating help button (all apps) ─────────────────────────────────────
// Draggable "עזרה" button that does not block the main screen: tap opens
// a request form (תוספת / בעיה / עזרה), drag moves it and the position is
// remembered on this device. Requests are saved via Store as
// kind="support_request", status "pending" (see bucketOf above for why
// they land in the 'qa' bucket) — nothing is implemented automatically;
// Oron approves first in the dashboard "בקשות" tab.
(function helpFab(){
  if(document.getElementById("helpFab")) return;
  const page = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/,"");
  const APP_NAMES = {diary:"יומן עבודה", qa:"בקרת איכות", dashboard:"דשבורד", index:"דף האפליקציות"};
  const appName = APP_NAMES[page] || page;
  const versionOf = () => {
    const srcs = [...document.querySelectorAll("script[src]")].map(s=>s.getAttribute("src")||"");
    const own = srcs.find(s=>new RegExp("(^|/)"+page+"\\.js").test(s)) || srcs.find(s=>/(^|\/)common\.js/.test(s)) || "";
    const v = new URLSearchParams(own.split("?")[1]||"").get("v");
    return v ? "v"+v : "";
  };
  const sessionName = () => {
    for(const app of [page,"diary","qa","dashboard"]){
      const s = getSession(app);
      if(s?.name) return s.name;
    }
    return "";
  };

  const fab = document.createElement("button");
  fab.id = "helpFab";
  fab.type = "button";
  fab.setAttribute("aria-label","עזרה ובקשות — לחיצה לפתיחה, גרירה להזזה");
  fab.title = "עזרה / בקשה (אפשר לגרור)";
  fab.innerHTML = '<span class="help-fab-icon" aria-hidden="true">?</span><span class="help-fab-label">עזרה</span>';
  document.body.appendChild(fab);

  // Position: remembered per device, clamped inside the viewport.
  const POS_KEY = "helpFab:pos";
  const clampPos = (x,y) => {
    const r = fab.getBoundingClientRect();
    return {
      x: Math.min(Math.max(6, x), Math.max(6, innerWidth - r.width - 6)),
      y: Math.min(Math.max(6, y), Math.max(6, innerHeight - r.height - 6))
    };
  };
  const place = (x,y) => { const p = clampPos(x,y); fab.style.left = p.x+"px"; fab.style.top = p.y+"px"; fab.style.right = "auto"; fab.style.bottom = "auto"; return p; };
  try{
    const saved = JSON.parse(localStorage.getItem(POS_KEY)||"null");
    if(saved && isFinite(saved.x) && isFinite(saved.y)) place(saved.x, saved.y);
  }catch{}
  addEventListener("resize", ()=>{
    if(fab.style.left) place(parseFloat(fab.style.left), parseFloat(fab.style.top));
  });

  // Drag vs tap: movement under the threshold is a tap (opens the form).
  let drag = null, suppressClickUntil = 0;
  fab.addEventListener("pointerdown", e=>{
    const r = fab.getBoundingClientRect();
    drag = {id:e.pointerId, startX:e.clientX, startY:e.clientY, baseX:r.left, baseY:r.top, moved:false};
    fab.setPointerCapture(e.pointerId);
  });
  fab.addEventListener("pointermove", e=>{
    if(!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if(!drag.moved && Math.hypot(dx,dy) < 7) return;
    drag.moved = true;
    fab.classList.add("dragging");
    place(drag.baseX + dx, drag.baseY + dy);
  });
  const endDrag = e=>{
    if(!drag || e.pointerId !== drag.id) return;
    if(drag.moved){
      suppressClickUntil = Date.now() + 350;
      const r = fab.getBoundingClientRect();
      try{ localStorage.setItem(POS_KEY, JSON.stringify({x:r.left, y:r.top})); }catch{}
    }
    drag = null;
    fab.classList.remove("dragging");
  };
  fab.addEventListener("pointerup", endDrag);
  fab.addEventListener("pointercancel", endDrag);
  fab.addEventListener("click", ()=>{
    if(Date.now() < suppressClickUntil) return;
    openHelp();
  });

  function openHelp(){
    if(document.getElementById("helpOverlay")) return;
    const overlay = document.createElement("div");
    overlay.id = "helpOverlay";
    overlay.className = "help-overlay";
    overlay.innerHTML = `
      <div class="help-sheet" role="dialog" aria-modal="true" aria-label="עזרה ובקשות">
        <div class="help-sheet-head">
          <h2>עזרה / בקשה</h2>
          <button type="button" class="help-close" aria-label="סגור">✕</button>
        </div>
        <div class="help-types" role="radiogroup" aria-label="סוג הבקשה">
          <button type="button" class="help-type" data-type="feature" role="radio" aria-checked="true">➕ בקשת תוספת</button>
          <button type="button" class="help-type" data-type="problem" role="radio" aria-checked="false">⚠️ בעיה</button>
          <button type="button" class="help-type" data-type="help" role="radio" aria-checked="false">❓ עזרה</button>
        </div>
        <label class="help-label" for="helpText">מה צריך?</label>
        <textarea id="helpText" rows="4" placeholder="לדוגמה: אני רוצה להוסיף ככה וככה… / נתקלתי בבעיה כש…"></textarea>
        <label class="help-label" for="helpName">שם *</label>
        <input id="helpName" type="text" autocomplete="name" placeholder="השם שלך" required aria-required="true">
        <p class="help-meta">${esc(appName)}${versionOf() ? " · גרסה " + esc(versionOf()) : ""}</p>
        <p class="help-status" role="status"></p>
        <div class="help-actions">
          <button type="button" class="help-send">שליחת בקשה</button>
          <button type="button" class="help-cancel">ביטול</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const $q = s => overlay.querySelector(s);
    let type = "feature";
    const paintTypes = () => overlay.querySelectorAll(".help-type").forEach(b=>{
      const on = b.dataset.type === type;
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on);
    });
    paintTypes();
    overlay.querySelectorAll(".help-type").forEach(b=> b.onclick = ()=>{ type = b.dataset.type; paintTypes(); });
    $q("#helpName").value = sessionName();
    const close = ()=> overlay.remove();
    $q(".help-close").onclick = close;
    $q(".help-cancel").onclick = close;
    overlay.addEventListener("click", e=>{ if(e.target === overlay) close(); });
    document.addEventListener("keydown", function escKey(e){
      if(e.key === "Escape"){ close(); document.removeEventListener("keydown", escKey); }
    });
    setTimeout(()=> $q("#helpText").focus(), 60);

    $q(".help-send").onclick = async ()=>{
      const text = $q("#helpText").value.trim();
      const name = $q("#helpName").value.trim();
      const status = $q(".help-status");
      if(!text){ status.textContent = "צריך לכתוב מה הבקשה."; status.className = "help-status err"; $q("#helpText").focus(); return; }
      if(!name){ status.textContent = "צריך למלא שם."; status.className = "help-status err"; $q("#helpName").focus(); return; }
      const sendBtn = $q(".help-send");
      sendBtn.disabled = true;
      status.textContent = "שולח…"; status.className = "help-status";
      const payload = {
        type, text, name,
        app: page, appName, version: versionOf(),
        status: "pending", createdAt: new Date().toISOString(),
        userAgent: navigator.userAgent
      };
      try{
        await Store.upsert("dashboard", "support_request", uid(), payload);
        status.textContent = Store.configured
          ? "הבקשה נשלחה ✓ אורון יראה אותה ויאשר לפני ביצוע."
          : "הבקשה נשמרה במכשיר הזה בלבד (אין חיבור לשרת).";
        status.className = "help-status ok";
        $q("#helpText").value = "";
        setTimeout(close, 1600);
      }catch(err){
        sendBtn.disabled = false;
        status.textContent = "השליחה נכשלה — בדוק חיבור ונסה שוב. הטקסט לא אבד.";
        status.className = "help-status err";
      }
    };
  }
})();
