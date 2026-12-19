/*
 * INVENTORY-TOOLS.JS — import et export Excel
 * -------------------------------------------
 * Ce module est indépendant de l'interface de recherche et du scanner.
 * Il s'active uniquement sur inventaire.html, après authentification.
 *
 * IMPORTANT : le classeur importé est traité comme l'inventaire complet.
 * Les références absentes du classeur seront supprimées par la fonction SQL
 * après aperçu ET confirmation explicite.
 */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const fields = [
    "colonne","ligne","taille","marque","famille","typologie","forme_pointe",
    "fibres_naturelles","fibres_synthetiques","code_barres","reference_magasin","commentaire"
  ];
  const headers = {
    colonne:"Colonne", ligne:"Ligne", taille:"Taille", marque:"Marque",
    famille:"Famille", typologie:"Typologie", forme_pointe:"Forme de pointe",
    fibres_naturelles:"Fibres naturelles", fibres_synthetiques:"Fibres synthétiques",
    code_barres:"Code-barres", reference_magasin:"Référence magasin", commentaire:"Commentaire"
  };
  let pendingRows = null;
  let pendingFileName = "";

  const norm = value => String(value ?? "").trim().toLocaleLowerCase("fr");
  function status(message, error = false) {
    const node = $("excelStatus");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("error", error);
  }
  function parseBoolean(value, field, line) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0 || value === "" || value == null) return false;
    const normalized = norm(value);
    if (["oui","true","vrai","1","yes"].includes(normalized)) return true;
    if (["non","false","faux","0","no"].includes(normalized)) return false;
    throw new Error(`Ligne ${line} : valeur incorrecte pour ${headers[field]}.`);
  }
  function readCell(row, field) {
    if (Object.prototype.hasOwnProperty.call(row, field)) return row[field];
    if (Object.prototype.hasOwnProperty.call(row, headers[field])) return row[headers[field]];
    return "";
  }
  function parseFile(file) {
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Le fichier ne peut pas être lu."));
      reader.onload = event => {
        try {
          const workbook = XLSX.read(event.target.result, { type:"array" });
          const sheet = workbook.Sheets[workbook.SheetNames[0]];
          if (!sheet) throw new Error("Aucune feuille Excel trouvée.");
          const sourceRows = XLSX.utils.sheet_to_json(sheet, { defval:"", raw:false });
          if (!sourceRows.length) throw new Error("La feuille Excel est vide.");
          const rows = sourceRows.map((source,index) => {
            const row = {};
            fields.forEach(field => {
              const value = readCell(source,field);
              row[field] = field.startsWith("fibres_")
                ? parseBoolean(value,field,index+2)
                : String(value ?? "").trim();
            });
            if (!row.reference_magasin) throw new Error(`Ligne ${index+2} : référence magasin manquante.`);
            if (row.fibres_naturelles && row.fibres_synthetiques) {
              throw new Error(`Ligne ${index+2} : les deux types de fibres sont cochés.`);
            }
            return row;
          });
          const seen = new Set();
          rows.forEach((row,index) => {
            const key = norm(row.reference_magasin);
            if (seen.has(key)) throw new Error(`Référence en double dans Excel : ${row.reference_magasin} (ligne ${index+2}).`);
            seen.add(key);
          });
          resolve(rows);
        } catch (error) { reject(error); }
      };
      reader.readAsArrayBuffer(file);
    });
  }
  async function fetchRows() {
    const user = await window.PinceauApp.getCurrentUser();
    if (!user) throw new Error("Session expirée. Reconnecte-toi.");
    const { data,error } = await window.PinceauApp.db.from("pinceaux").select("*");
    if (error) throw error;
    return data || [];
  }
  function compare(imported, current) {
    const currentMap = new Map(current.map(row => [norm(row.reference_magasin),row]));
    const importMap = new Map(imported.map(row => [norm(row.reference_magasin),row]));
    let added=0, updated=0, same=0;
    imported.forEach(row => {
      const old = currentMap.get(norm(row.reference_magasin));
      if (!old) { added++; return; }
      const changed = fields.some(field => {
        if (field.startsWith("fibres_")) return Boolean(old[field]) !== Boolean(row[field]);
        return String(old[field] ?? "").trim() !== String(row[field] ?? "").trim();
      });
      if (changed) updated++; else same++;
    });
    const deleted = current.filter(row => !importMap.has(norm(row.reference_magasin))).length;
    return { added,updated,same,deleted };
  }
  function showPreview(counts,fileName) {
    $("syncFileName").textContent = `${fileName} · ${pendingRows.length} ligne(s) valides`;
    $("syncAddCount").textContent = counts.added;
    $("syncUpdateCount").textContent = counts.updated;
    $("syncDeleteCount").textContent = counts.deleted;
    $("syncSameCount").textContent = counts.same;
    $("syncWarnings").textContent = counts.deleted
      ? `Attention : ${counts.deleted} fiche(s) seront supprimées car absentes du fichier.`
      : "Aucune suppression prévue.";
    $("syncPreview").classList.remove("hidden");
  }

  function init() {
    if (!window.XLSX) { status("La bibliothèque Excel n'a pas été chargée.",true); return; }

    $("exportExcelBtn")?.addEventListener("click", async () => {
      try {
        status("Préparation de l'export…");
        const rows = await fetchRows();
        const exportRows = rows.map(record => Object.fromEntries(
          fields.map(field => [headers[field],record[field] ?? ""])
        ));
        const sheet = XLSX.utils.json_to_sheet(exportRows);
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book,sheet,"Inventaire");
        XLSX.writeFile(book,`inventaire_pinceaux_${new Date().toISOString().slice(0,10)}.xlsx`);
        status(`${rows.length} fiche(s) exportée(s).`);
      } catch (error) { status("Export impossible : "+error.message,true); }
    });

    $("chooseExcelBtn")?.addEventListener("click",()=>$("excelFileInput").click());
    $("excelFileInput")?.addEventListener("change",async event => {
      const file = event.target.files?.[0];
      if (!file) return;
      pendingRows = null;
      $("syncPreview").classList.add("hidden");
      try {
        status("Lecture et contrôle du fichier…");
        const imported = await parseFile(file);
        const current = await fetchRows();
        const counts = compare(imported,current);
        pendingRows = imported;
        pendingFileName = file.name;
        showPreview(counts,file.name);
        status("Fichier vérifié. Contrôle le bilan avant de confirmer.");
      } catch (error) { status("Import impossible : "+error.message,true); }
      finally { event.target.value = ""; }
    });

    $("cancelSyncBtn")?.addEventListener("click",() => {
      pendingRows = null;
      pendingFileName = "";
      $("syncPreview").classList.add("hidden");
      status("Synchronisation annulée.");
    });

    $("confirmSyncBtn")?.addEventListener("click",async () => {
      if (!pendingRows) return;
      const count = Number($("syncDeleteCount").textContent || 0);
      const warning = count
        ? `\\n\\nATTENTION : ${count} fiche(s) seront supprimées.`
        : "";
      if (!window.confirm(`Synchroniser avec ${pendingFileName} ?${warning}\\n\\nCette opération remplace l'inventaire complet.`)) return;
      const button = $("confirmSyncBtn");
      button.disabled = true;
      try {
        const { data,error } = await window.PinceauApp.db.rpc("synchroniser_inventaire_excel",{p_pinceaux:pendingRows});
        if (error) throw error;
        const result = Array.isArray(data) ? data[0] : data;
        status(`Terminé : ${result.ajoutes} ajout(s), ${result.mis_a_jour} mise(s) à jour, ${result.supprimes} suppression(s).`);
        window.alert("Synchronisation terminée. La page va se recharger.");
        window.location.reload();
      } catch (error) {
        status("Synchronisation impossible : "+error.message,true);
        button.disabled = false;
      }
    });
  }

  document.addEventListener("pinceau:authenticated",init,{once:true});
})();
