/*
 * INVENTORY-MAP.JS — vue visuelle de l'inventaire
 * ------------------------------------------------
 * Ce module ne gère ni la connexion ni les requêtes Supabase directement.
 * Il attend l'événement "pinceau:authenticated" émis par app.js, puis utilise
 * l'API publique window.PinceauApp.loadUserPinceaux().
 */
(() => {
  "use strict";
  const mount = document.getElementById("inventoryVisual");
  if (!mount) return;

  const columns = Array.from({ length: 16 }, (_, index) => String(index + 1).padStart(2, "0"));
  const norm = value => String(value ?? "").trim().toLocaleLowerCase("fr");
  const sortText = (a,b) => String(a ?? "").localeCompare(String(b ?? ""), "fr", { numeric:true, sensitivity:"base" });
  const esc = value => window.PinceauApp.escapeHtml(value);
  let zoom = 1;

  function typeClass(value) {
    const type = norm(value);
    if (type.includes("aquarelle")) return "typologie-aquarelle";
    if (type.includes("huile")) return "typologie-huile";
    if (type.includes("scolaire")) return "typologie-scolaire";
    if (type.includes("multi")) return "typologie-multi";
    return "";
  }

  function lineMarkup(line, rows) {
    // Regroupe visuellement les pinceaux d'une même ligne par famille.
    const groups = new Map();
    rows.forEach(row => {
      const key = [row.marque,row.typologie,row.forme_pointe,row.famille].map(norm).join("|");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    });
    const familyMarkup = [...groups.values()].map(group => {
      group.sort((a,b) => sortText(a.taille,b.taille) || sortText(a.reference_magasin,b.reference_magasin));
      return `<div class="iv-family ${typeClass(group[0].typologie)}">${group.map(row =>
        `<div class="iv-brush"><span class="iv-size">${esc(row.taille || "—")}</span><span class="iv-ref">${esc(row.reference_magasin || "—")}</span></div>`
      ).join("")}</div>`;
    }).join("");
    return `<section class="iv-line"><div class="iv-line-head">LIGNE ${esc(line)}</div>${familyMarkup}</section>`;
  }

  function render(records) {
    const mainRecords = records.filter(row => columns.includes(String(row.colonne ?? "").trim().padStart(2,"0")));
    const html = columns.map(column => {
      const rows = mainRecords.filter(row => String(row.colonne ?? "").trim().padStart(2,"0") === column);
      const lineGroups = new Map();
      rows.forEach(row => {
        const line = String(row.ligne ?? "").trim() || "—";
        if (!lineGroups.has(line)) lineGroups.set(line, []);
        lineGroups.get(line).push(row);
      });
      const lines = [...lineGroups.entries()].sort((a,b) => sortText(a[0],b[0]))
        .map(([line,items]) => lineMarkup(line,items)).join("");
      return `<section class="iv-column"><div class="iv-column-head">${column}</div>${lines || '<p class="small">Vide</p>'}</section>`;
    }).join("");
    const extra = records.filter(row => !columns.includes(String(row.colonne ?? "").trim().padStart(2,"0")));
    const extraGroups = new Map();
    extra.forEach(row => {
      const key = String(row.colonne ?? "").trim() || "Sans colonne";
      if (!extraGroups.has(key)) extraGroups.set(key, []);
      extraGroups.get(key).push(row);
    });
    mount.innerHTML = `
      <div class="iv-controls">
        <button class="secondary" id="ivZoomOut" type="button">−</button>
        <span id="ivZoomLabel" class="small">100 %</span>
        <button class="secondary" id="ivZoomIn" type="button">+</button>
        <button class="secondary" id="ivFit" type="button">Ajuster</button>
      </div>
      <div class="iv-viewport" id="ivViewport"><div class="iv-world" id="ivWorld">${html}</div></div>
      ${extraGroups.size ? `<h3>Autres emplacements</h3><div class="iv-extra-grid">${[...extraGroups.entries()].sort((a,b)=>sortText(a[0],b[0])).map(([name,items]) =>
        `<section class="iv-column"><div class="iv-column-head">${esc(name)}</div>${lineMarkup("Toutes",items)}</section>`
      ).join("")}</div>` : ""}
      <p class="iv-status">${records.length} pinceau(x) affiché(s).</p>`;

    const viewport = document.getElementById("ivViewport");
    const world = document.getElementById("ivWorld");
    const label = document.getElementById("ivZoomLabel");
    function setZoom(value) {
      zoom = Math.max(.2, Math.min(2.5, value));
      const zoomStep = Math.round(zoom * 10) * 10;
      world.dataset.zoom = String(zoomStep);
      label.textContent = `${zoomStep} %`;
    }
    document.getElementById("ivZoomOut").addEventListener("click", () => setZoom(zoom / 1.2));
    document.getElementById("ivZoomIn").addEventListener("click", () => setZoom(zoom * 1.2));
    document.getElementById("ivFit").addEventListener("click", () => {
      setZoom(Math.min(1, (viewport.clientWidth - 20) / 1600));
      viewport.scrollTo({ left: 0, top: 0 });
    });
    document.getElementById("ivFit").click();
  }

  document.addEventListener("pinceau:authenticated", async () => {
    try {
      const records = await window.PinceauApp.loadUserPinceaux();
      render(records);
    } catch (error) {
      mount.textContent = "Chargement de l'inventaire impossible : " + error.message;
    }
  }, { once: true });
})();
