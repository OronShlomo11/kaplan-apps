"use strict";
/* נראות אתר v1 — skeleton.
   Flow: admin adds/imports report items (title, description, photo);
   foreman/assistant opens each item, sees the original photo+description,
   uploads a response photo+description and marks it done; admin exports
   the report (print/PDF, Excel, CSV).
   PDF auto-parse plugs in later WITHOUT changing this app: Johnny parses
   the PDF outside the app into the import JSON documented in
   parseImport() below, the admin pastes/uploads it in "ייבוא דוח", and
   importItems() creates the items. window.VisibilityImport.importItems
   is the same entry point for a future in-app parser.
   Storage: Supabase app_records via common.js Store. The table check
   constraint only allows app in ('diary','qa'), so — like dashboard
   records — items live in the 'qa' bucket as kind='visibility_item';
   the QA UI filters by kind='defect', so they never appear there.
   No schema change needed to go live. Photos are compressed on-device
   (photoPairToDataUrls) and stored once per item/response. */
// Entry codes, SHA-256 hashes only — same codes as the diary app:
// admin = diary main code (Oron only), team = diary secondary code.
const VIS_CODES = {
  admin: "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4",
  team: "0ffe1abd1a08215353c233d6e009613e95eec4253832a761af28ff37ac5a150c"
};
const KIND = "visibility_item";
let session = getSession("visibility");
let items = [];           // [{id, ...payload}]
let statusFilter = "open";
let expandedId = null;
let addPhotoPair = null;  // {photo, thumb} pending in the add form
const responsePairs = new Map(); // itemId -> {photo, thumb} pending upload

const isAdmin = () => session?.role === "admin";
const isAdminName = name => ["אורון", "Oron", "oron"].includes((name || "").trim());

/* ---------- storage ---------- */
async function loadItems() {
  if (!Store.configured) {
    return Store.localAll("qa").filter(r => r.kind === KIND)
      .map(r => ({ id: r.id, ...r.payload }));
  }
  const res = await fetch(
    `${Store.base()}?app=eq.qa&kind=eq.${KIND}&select=*&order=created_at.asc`,
    { headers: Store.headers() });
  if (!res.ok) await Store.fail(res, "load");
  return (await res.json()).map(r => ({ id: r.id, ...r.payload }));
}
async function saveItem(item) {
  const { id, ...payload } = item;
  await Store.upsert("qa", KIND, id, payload);
}

/* ---------- login ---------- */
async function login() {
  const name = $("#loginName").value.trim();
  const code = $("#loginCode").value.trim();
  if (!name) { $("#loginError").textContent = "חובה להזין שם אישי."; return; }
  const hash = await sha256(code);
  let role = null;
  if (hash === VIS_CODES.admin && isAdminName(name)) role = "admin";
  else if (hash === VIS_CODES.team && !isAdminName(name)) role = "team";
  if (!role) { $("#loginError").textContent = "שם או קוד שגויים."; return; }
  session = { name: role === "admin" ? "אורון" : name, role };
  setSession("visibility", session);
  await showApp();
}

/* ---------- render ---------- */
function visibleItems() {
  const q = $("#search").value.trim();
  return items
    .filter(it => statusFilter === "all" || it.status === statusFilter)
    .filter(it => !q || [it.number, it.title, it.location, it.description]
      .some(v => String(v ?? "").includes(q)))
    .sort((a, b) => (a.number || 0) - (b.number || 0));
}
function render() {
  $("#openCount").textContent = items.filter(i => i.status !== "done").length;
  $("#doneCount").textContent = items.filter(i => i.status === "done").length;
  $("#totalCount").textContent = items.length;
  const list = visibleItems();
  $("#list").innerHTML = list.length ? list.map(itemHtml).join("")
    : `<div class="vis-card"><p class="muted" style="margin:0;text-align:center">אין סעיפים להצגה.</p></div>`;
  bindList();
}
function itemHtml(it) {
  const done = it.status === "done";
  const open = expandedId === it.id;
  const thumb = it.photoThumb || it.photo;
  return `<article class="vis-item" data-id="${esc(it.id)}">
    <div class="vis-item-head" data-toggle="${esc(it.id)}">
      ${thumb ? `<img class="vis-thumb" src="${esc(thumb)}" alt="">`
              : `<div class="vis-thumb vis-thumb-empty">📷</div>`}
      <div class="vis-item-body">
        <div class="vis-title-row">
          <span class="vis-title">#${esc(it.number ?? "")} ${esc(it.title || "")}</span>
          <span class="vis-badge ${done ? "done" : "open"}">${done ? "בוצע" : "פתוח"}</span>
        </div>
        <p class="vis-desc">${esc(it.description || "")}</p>
        <p class="vis-meta">${esc(it.location || "")}${it.reportTitle ? " · " + esc(it.reportTitle) : ""}</p>
      </div>
    </div>
    ${open ? detailHtml(it) : ""}
  </article>`;
}
function detailHtml(it) {
  const r = it.response || {};
  return `<div class="vis-detail">
    <h3>המפגע</h3>
    <p class="vis-full">${esc(it.description || "")}</p>
    ${it.photo ? `<img class="vis-photo" src="${esc(it.photo)}" alt="תמונת המפגע">` : ""}
    <p class="vis-meta">נפתח ${esc(fmtDate((it.createdAt || "").slice(0, 10)))}${it.createdBy ? " · " + esc(it.createdBy) : ""}</p>
    ${it.status === "done" ? `<div class="vis-response">
      <h3>טופל ✓</h3>
      <p class="vis-full">${esc(r.description || "")}</p>
      ${r.photo ? `<img class="vis-photo" src="${esc(r.photo)}" alt="תמונת טיפול">` : ""}
      <p class="vis-meta">${esc(r.by || "")} · ${esc(fmtDate((r.at || "").slice(0, 10)))}</p>
    </div>` : ""}
    <form data-response="${esc(it.id)}">
      <h3>${it.status === "done" ? "עדכון טיפול" : "טיפול בסעיף"}</h3>
      <label>תיאור הטיפול *</label>
      <textarea name="respDesc" placeholder="מה נעשה?">${esc(r.description || "")}</textarea>
      <label>תמונת טיפול ${r.photo ? "(אפשר להחליף)" : "*"}</label>
      <label class="photoPick">צלם או בחר תמונה
        <input type="file" accept="image/*" data-resp-photo="${esc(it.id)}">
      </label>
      <div data-resp-preview="${esc(it.id)}">${r.photoThumb || r.photo
        ? `<img class="vis-photo" src="${esc(r.photoThumb || r.photo)}" alt="">` : ""}</div>
      <p class="error" data-resp-error="${esc(it.id)}"></p>
      <button type="submit" class="vis-yellow">שמור וסמן בוצע ✓</button>
    </form>
    ${isAdmin() ? `<div class="vis-row">
      ${it.status === "done" ? `<button type="button" class="vis-btn" data-reopen="${esc(it.id)}">פתח מחדש</button>` : ""}
      <button type="button" class="vis-danger" data-delete="${esc(it.id)}">מחק סעיף</button>
    </div>` : ""}
  </div>`;
}
function bindList() {
  $$("[data-toggle]").forEach(el => el.onclick = () => {
    expandedId = expandedId === el.dataset.toggle ? null : el.dataset.toggle;
    render();
  });
  $$("[data-resp-photo]").forEach(input => input.onchange = async () => {
    const id = input.dataset.respPhoto;
    try {
      const pair = await photoPairToDataUrls(input.files[0]);
      responsePairs.set(id, pair);
      $(`[data-resp-preview="${CSS.escape(id)}"]`).innerHTML =
        `<img class="vis-photo" src="${esc(pair.thumb)}" alt="">`;
    } catch (e) { $(`[data-resp-error="${CSS.escape(id)}"]`).textContent = e.message; }
  });
  $$("form[data-response]").forEach(form => form.onsubmit = async ev => {
    ev.preventDefault();
    const id = form.dataset.response;
    const it = items.find(i => i.id === id);
    const err = $(`[data-resp-error="${CSS.escape(id)}"]`);
    const desc = form.respDesc.value.trim();
    const pair = responsePairs.get(id);
    if (!desc) { err.textContent = "חובה לכתוב תיאור טיפול."; return; }
    if (!pair && !it.response?.photo) { err.textContent = "חובה לצרף תמונת טיפול."; return; }
    const unlock = lockSubmit(form, "שומר…");
    if (!unlock) return;
    try {
      it.response = {
        description: desc,
        photo: pair ? pair.photo : it.response.photo,
        photoThumb: pair ? pair.thumb : it.response.photoThumb,
        by: session.name, at: new Date().toISOString()
      };
      it.status = "done";
      await saveItem(it);
      responsePairs.delete(id);
      expandedId = null;
      render();
    } catch (e) { err.textContent = "השמירה נכשלה: " + e.message; }
    finally { unlock(); }
  });
  $$("[data-reopen]").forEach(b => b.onclick = async () => {
    const it = items.find(i => i.id === b.dataset.reopen);
    it.status = "open";
    try { await saveItem(it); render(); }
    catch (e) { $("#listError").textContent = "השמירה נכשלה: " + e.message; }
  });
  $$("[data-delete]").forEach(b => b.onclick = async () => {
    if (!confirm("למחוק את הסעיף?")) return;
    try {
      await Store.remove("qa", b.dataset.delete);
      items = items.filter(i => i.id !== b.dataset.delete);
      expandedId = null; render();
    } catch (e) { $("#listError").textContent = "המחיקה נכשלה: " + e.message; }
  });
}

/* ---------- admin: manual add ---------- */
async function addItem(data) {
  const number = Math.max(0, ...items.map(i => i.number || 0)) + 1;
  const item = {
    id: uid(), number, status: "open",
    title: data.title || "", description: data.description || "",
    location: data.location || "", reportTitle: data.reportTitle || "",
    photo: data.photo || "", photoThumb: data.photoThumb || "",
    source: data.source || "manual",
    createdAt: new Date().toISOString(), createdBy: session.name,
    response: null
  };
  await saveItem(item);
  items.push(item);
  return item;
}

/* ---------- admin: JSON import (PDF-parse plug-in point) ----------
   Accepted shapes:
     {"reportTitle":"...","items":[{title,description,location,photo}]}
     [{title,description,location,photo}, ...]
   photo = data URL (from the parsed PDF) or http(s) URL. Oversized
   data-URL photos are recompressed before saving; a thumbnail is
   derived so lists stay light. */
function parseImport(text) {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : data.items;
  if (!Array.isArray(list) || !list.length)
    throw new Error("לא נמצאו סעיפים בקובץ הייבוא.");
  return {
    reportTitle: Array.isArray(data) ? "" : (data.reportTitle || ""),
    items: list.map((raw, i) => ({
      title: String(raw.title || `סעיף ${i + 1}`),
      description: String(raw.description || ""),
      location: String(raw.location || ""),
      photo: String(raw.photo || "")
    }))
  };
}
async function importItems(parsed) {
  let added = 0;
  for (const raw of parsed.items) {
    let photo = raw.photo, thumb = "";
    if (photo.startsWith("data:")) {
      photo = await shrinkPhotoDataUrl(photo);
      thumb = await thumbFromDataUrl(photo);
    }
    await addItem({ ...raw, photo, photoThumb: thumb,
      reportTitle: parsed.reportTitle, source: "import" });
    added++;
  }
  return added;
}
window.VisibilityImport = { parseImport, importItems };

/* ---------- admin: export ---------- */
const exportRows = () => [...items].sort((a, b) => (a.number || 0) - (b.number || 0));
function exportCsv() {
  downloadCsv(`נראות-אתר-${todayISO()}.csv`, [
    ["מספר", "כותרת", "מיקום", "תיאור המפגע", "סטטוס", "תיאור טיפול", "טופל על ידי", "תאריך טיפול"],
    ...exportRows().map(it => [it.number, it.title, it.location, it.description,
      it.status === "done" ? "בוצע" : "פתוח", it.response?.description || "",
      it.response?.by || "", (it.response?.at || "").slice(0, 10)])
  ]);
}
function exportExcel() {
  // Excel-compatible HTML table; thumbnails ride along as images.
  const cell = v => `<td style="vertical-align:top;border:1px solid #999;padding:6px">${esc(v ?? "")}</td>`;
  const img = src => src ? `<td style="border:1px solid #999;padding:6px"><img src="${esc(src)}" width="180"></td>` : cell("");
  const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head>
  <body dir="rtl"><table dir="rtl">
  <tr>${["מספר", "כותרת", "מיקום", "תיאור המפגע", "תמונת מפגע", "סטטוס", "תיאור טיפול", "תמונת טיפול", "טופל על ידי"].map(h => `<th style="border:1px solid #999;padding:6px;background:#0b3d66;color:#fff">${h}</th>`).join("")}</tr>
  ${exportRows().map(it => `<tr>${cell(it.number)}${cell(it.title)}${cell(it.location)}${cell(it.description)}${img(it.photoThumb || it.photo)}${cell(it.status === "done" ? "בוצע" : "פתוח")}${cell(it.response?.description || "")}${img(it.response?.photoThumb || it.response?.photo)}${cell(it.response?.by || "")}</tr>`).join("")}
  </table></body></html>`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + html], { type: "application/vnd.ms-excel" }));
  a.download = `נראות-אתר-${todayISO()}.xls`;
  a.click(); URL.revokeObjectURL(a.href);
}
function exportPdf() {
  $("#printReport").innerHTML = `<h1>דוח נראות אתר — תת״ק קפלן</h1>
    <p class="pr-meta" style="text-align:center">${esc(fmtDate(todayISO()))} · פתוחים ${items.filter(i => i.status !== "done").length} · בוצעו ${items.filter(i => i.status === "done").length}</p>
    ${exportRows().map(it => `<div class="pr-item">
      <h2>#${esc(it.number ?? "")} ${esc(it.title || "")} — ${it.status === "done" ? "בוצע ✓" : "פתוח"}</h2>
      <p class="pr-meta">${esc(it.location || "")}${it.reportTitle ? " · " + esc(it.reportTitle) : ""}</p>
      <div class="pr-cols">
        <div><b>המפגע</b><p>${esc(it.description || "")}</p>${it.photo ? `<img src="${esc(it.photo)}">` : ""}</div>
        <div><b>הטיפול</b><p>${esc(it.response?.description || "טרם טופל")}</p>${it.response?.photo ? `<img src="${esc(it.response.photo)}">` : ""}
        <p class="pr-meta">${esc(it.response?.by || "")} ${esc(fmtDate((it.response?.at || "").slice(0, 10)))}</p></div>
      </div></div>`).join("")}
    <p style="text-align:center;color:#555">Developed by Oron Shlomo</p>`;
  window.print();
}

/* ---------- wiring ---------- */
async function refresh() {
  $("#listError").textContent = "";
  try { items = await loadItems(); render(); }
  catch (e) { $("#listError").textContent = "הטעינה נכשלה: " + e.message; }
}
async function showApp() {
  document.body.classList.add("vis-logged-in");
  $("#login").hidden = true;
  $("#app").hidden = false;
  $("#headerApp").hidden = false;
  $("#who").textContent = `${session.name} · ${isAdmin() ? "מנהל" : "צוות"}`;
  $("#adminBar").hidden = !isAdmin();
  syncBanner($("#sync"));
  await refresh();
}
function init() {
  syncBanner($("#sync"));
  $("#loginBtn").onclick = login;
  $("#loginCode").addEventListener("keydown", e => { if (e.key === "Enter") login(); });
  $("#refreshBtn").onclick = refresh;
  $("#switchBtn").onclick = () => { setSession("visibility", null); location.reload(); };
  $$("#statusTabs button").forEach(b => b.onclick = () => {
    statusFilter = b.dataset.status;
    $$("#statusTabs button").forEach(x => x.classList.toggle("active", x === b));
    render();
  });
  $("#search").oninput = render;

  // Manual add (admin)
  $("#addBtn").onclick = () => { $("#addForm").hidden = false; $("#importCard").hidden = true; };
  $("#addCancel").onclick = () => { $("#addForm").hidden = true; };
  $("#addPhoto").onchange = async e => {
    try {
      addPhotoPair = await photoPairToDataUrls(e.target.files[0]);
      $("#addPreview").innerHTML = `<img class="vis-photo" src="${esc(addPhotoPair.thumb)}" alt="">`;
    } catch (err) { $("#addError").textContent = err.message; }
  };
  $("#addForm").onsubmit = async ev => {
    ev.preventDefault();
    const title = $("#addTitle").value.trim(), desc = $("#addDesc").value.trim();
    if (!title || !desc) { $("#addError").textContent = "חובה כותרת ותיאור."; return; }
    const unlock = lockSubmit(ev.target, "שומר…");
    if (!unlock) return;
    try {
      await addItem({ title, description: desc, location: $("#addLocation").value.trim(),
        photo: addPhotoPair?.photo || "", photoThumb: addPhotoPair?.thumb || "" });
      ev.target.reset(); addPhotoPair = null; $("#addPreview").innerHTML = "";
      $("#addForm").hidden = true; render();
    } catch (e) { $("#addError").textContent = "השמירה נכשלה: " + e.message; }
    finally { unlock(); }
  };

  // Import (admin)
  $("#importBtn").onclick = () => { $("#importCard").hidden = false; $("#addForm").hidden = true; };
  $("#importCancel").onclick = () => { $("#importCard").hidden = true; };
  $("#importFile").onchange = async e => {
    const f = e.target.files[0];
    if (f) $("#importText").value = await f.text();
  };
  $("#importRun").onclick = async () => {
    $("#importError").textContent = ""; $("#importOk").textContent = "";
    try {
      const parsed = parseImport($("#importText").value);
      const n = await importItems(parsed);
      $("#importOk").textContent = `יובאו ${n} סעיפים ✓`;
      $("#importText").value = "";
      render();
    } catch (e) { $("#importError").textContent = "הייבוא נכשל: " + e.message; }
  };

  $("#exportCsvBtn").onclick = exportCsv;
  $("#exportExcelBtn").onclick = exportExcel;
  $("#exportPdfBtn").onclick = exportPdf;

  if (session?.name && session?.role) showApp();
  else $("#login").hidden = false;
}
document.addEventListener("DOMContentLoaded", init);
