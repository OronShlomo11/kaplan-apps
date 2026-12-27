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
const Store = {
  get configured(){ return !!(window.APP_CONFIG?.supabaseUrl && window.APP_CONFIG?.supabaseAnonKey); },
  headers(extra={}){ const k=window.APP_CONFIG.supabaseAnonKey; const h={apikey:k, "Content-Type":"application/json", ...extra}; if(!k.startsWith("sb_")) h.Authorization=`Bearer ${k}`; return h; },
  base(){ return window.APP_CONFIG.supabaseUrl.replace(/\/$/,"") + "/rest/v1/app_records"; },
  localKey(app){ return `github-apps:${app}`; },
  localAll(app){ try{ return JSON.parse(localStorage.getItem(this.localKey(app))||"[]"); }catch{ return []; } },
  localSave(app, rows){ localStorage.setItem(this.localKey(app), JSON.stringify(rows)); },
  async list(app){
    if(!this.configured) return this.localAll(app);
    const res = await fetch(`${this.base()}?app=eq.${encodeURIComponent(app)}&select=*&order=created_at.desc`, {headers:this.headers()});
    if(!res.ok) throw new Error(`Supabase load failed (${res.status})`);
    return res.json();
  },
  async upsert(app, kind, id, payload){
    const row = {id, app, kind, payload, updated_at:new Date().toISOString()};
    if(!this.configured){
      const rows = this.localAll(app).filter(r=>r.id!==id);
      rows.unshift({created_at:new Date().toISOString(), ...row});
      this.localSave(app, rows); return row;
    }
    const res = await fetch(this.base(), {method:"POST", headers:this.headers({Prefer:"resolution=merge-duplicates,return=representation"}), body:JSON.stringify(row)});
    if(!res.ok) throw new Error(`Supabase save failed (${res.status})`);
    return (await res.json())[0];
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

// Compress a chosen photo in-browser. Falls back to the raw file as a
// data URL if decoding fails (e.g. some HEIC files), instead of blocking.
async function photoToDataUrl(file){
  if(!file) return "";
  const raw = await new Promise((resolve,reject)=>{
    const r=new FileReader(); r.onload=()=>resolve(r.result); r.onerror=reject; r.readAsDataURL(file);
  });
  try{
    const img = await new Promise((resolve,reject)=>{
      const i=new Image(); i.onload=()=>resolve(i); i.onerror=reject; i.src=raw;
    });
    const scale = Math.min(1, 1280/Math.max(img.naturalWidth, img.naturalHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",0.72);
  }catch{ return raw; }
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
