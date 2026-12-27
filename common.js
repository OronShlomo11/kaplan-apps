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
