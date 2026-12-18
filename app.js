/*
 * APP.JS — cœur de l'application Pinceau Finder
 * =============================================
 * Responsabilités de ce fichier :
 * 1. créer le client Supabase ;
 * 2. gérer la connexion et la déconnexion ;
 * 3. fournir les fonctions communes de lecture et d'affichage ;
 * 4. initialiser les fonctions correspondant à la page ouverte.
 *
 * Le scanner, l'inventaire visuel et Excel sont séparés dans leurs propres
 * fichiers : un module ne doit pas contenir le CSS ou le code d'un autre.
 */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const TABLE = "pinceaux";

  if (!window.supabase?.createClient) {
    console.error("Supabase JS n'est pas chargé.");
    return;
  }
  if (!window.PINCEAU_SUPABASE_URL || !window.PINCEAU_SUPABASE_ANON_KEY) {
    console.error("La configuration Supabase est absente de config.js.");
    return;
  }

  const db = window.supabase.createClient(
    window.PINCEAU_SUPABASE_URL,
    window.PINCEAU_SUPABASE_ANON_KEY
  );

  /** Échappe les caractères HTML avant insertion dans une chaîne HTML. */
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
  }
  const normalize = value => String(value ?? "").trim().toLocaleLowerCase("fr");

  async function getCurrentUser() {
    const { data, error } = await db.auth.getUser();
    if (error) throw error;
    return data.user;
  }

  async function loadUserPinceaux() {
    const { data, error } = await db.from(TABLE).select("*")
      .order("ligne", { ascending: true })
      .order("colonne", { ascending: true });
    if (error) throw error;
    return data || [];
  }

  async function signOut() {
    const { error } = await db.auth.signOut();
    if (error) throw error;
    window.location.reload();
  }

  /** Construit le formulaire de connexion. */
  function renderLogin() {
    const area = $("loginArea");
    if (!area) return;
    area.innerHTML = `
      <section class="card auth-card">
        <h2>Connexion</h2>
        <p class="small">Connecte-toi pour accéder à l'inventaire de pinceaux.</p>
        <label for="authEmail">Adresse e-mail</label>
        <input id="authEmail" type="email" autocomplete="username">
        <label for="authPassword">Mot de passe</label>
        <input id="authPassword" type="password" autocomplete="current-password">
        <div class="actions"><button class="primary" id="loginBtn" type="button">Se connecter</button></div>
        <p id="authMessage" class="small" role="status"></p>
      </section>`;
    $("loginBtn").addEventListener("click", async () => {
      const message = $("authMessage");
      message.textContent = "Connexion en cours…";
      const { error } = await db.auth.signInWithPassword({
        email: $("authEmail").value.trim(),
        password: $("authPassword").value
      });
      if (error) message.textContent = "Connexion impossible : " + error.message;
      else window.location.reload();
    });
  }

  /** Vérifie la session avant de révéler le contenu protégé. */
  async function requireAuthentication() {
    let user = null;
    try { user = await getCurrentUser(); }
    catch (error) { console.warn("Vérification de session :", error); }

    if (!user) {
      renderLogin();
      return null;
    }

    $("loginArea")?.replaceChildren();
    $("appContent")?.classList.remove("hidden");
    $("headerActions")?.classList.remove("hidden");
    $("logoutBtn")?.addEventListener("click", signOut);
    return user;
  }

  function typologyClass(value) {
    const v = normalize(value);
    if (v.includes("aquarelle")) return "typologie-aquarelle";
    if (v.includes("huile")) return "typologie-huile";
    if (v.includes("scolaire")) return "typologie-scolaire";
    if (v.includes("multi")) return "typologie-multi";
    return "";
  }

  function brushCard(record) {
    const fibre = record.fibres_naturelles ? "Naturelles"
      : record.fibres_synthetiques ? "Synthétiques" : "Non renseignées";
    return `<article class="result ${typologyClass(record.typologie)}">
      <div class="itemtop">
        <strong>${escapeHtml(record.marque || "Marque non renseignée")} · ${escapeHtml(record.famille || "Famille non renseignée")}</strong>
        <span class="pill">${escapeHtml(record.typologie || "—")}</span>
      </div>
      <div class="loc">
        <div><span class="small">COLONNE</span><strong>${escapeHtml(record.colonne || "—")}</strong></div>
        <div><span class="small">LIGNE</span><strong>${escapeHtml(record.ligne || "—")}</strong></div>
      </div>
      <div class="itemmeta">
        Taille : ${escapeHtml(record.taille || "—")}<br>
        Forme : ${escapeHtml(record.forme_pointe || "—")}<br>
        Fibres : ${escapeHtml(fibre)}<br>
        Code-barres : ${escapeHtml(record.code_barres || "—")}<br>
        Référence : ${escapeHtml(record.reference_magasin || "—")}
      </div>
      ${record.commentaire ? `<p class="itemmeta"><strong>Commentaire :</strong> ${escapeHtml(record.commentaire)}</p>` : ""}
      <div class="actions">
        <a class="btn secondary" href="ajouter.html?id=${encodeURIComponent(record.id)}">Modifier</a>
        <button class="danger" type="button" data-delete-id="${escapeHtml(record.id)}">Supprimer</button>
      </div>
    </article>`;
  }

  function renderResults(target, rows) {
    const container = $(target);
    if (!container) return;
    container.innerHTML = rows.length
      ? rows.map(brushCard).join("")
      : '<p class="small">Aucun pinceau ne correspond à ces critères.</p>';
    container.querySelectorAll("[data-delete-id]").forEach(button => {
      button.addEventListener("click", () => deleteBrush(button.dataset.deleteId));
    });
  }

  async function deleteBrush(id) {
    if (!window.confirm("Supprimer définitivement cette fiche ?")) return;
    const { error } = await db.from(TABLE).delete().eq("id", id);
    if (error) window.alert("Suppression impossible : " + error.message);
    else window.location.reload();
  }

  async function initQuickSearch() {
    const rows = await loadUserPinceaux();
    const run = () => {
      const value = normalize($("query").value);
      if (!value) { $("searchResults").replaceChildren(); return; }
      renderResults("searchResults", rows.filter(row =>
        normalize(row.code_barres) === value || normalize(row.reference_magasin) === value
      ));
    };
    $("searchBtn").addEventListener("click", run);
    $("query").addEventListener("keydown", event => {
      if (event.key === "Enter") run();
    });
    window.PinceauScanner?.attach("scanBtn", value => {
      $("query").value = value;
      run();
    });
  }

  async function initAdvancedSearch() {
    const rows = await loadUserPinceaux();
    const fields = [
      ["colonne","adv_colonne"], ["ligne","adv_ligne"], ["marque","adv_marque"],
      ["famille","adv_famille"], ["typologie","adv_typologie"],
      ["forme_pointe","adv_forme_pointe"], ["taille","adv_taille"],
      ["code_barres","adv_code_barres"], ["reference_magasin","adv_reference_magasin"]
    ];
    $("advancedSearchBtn").addEventListener("click", () => {
      const criteria = fields.map(([field,id]) => [field, $(id).value.trim()])
        .filter(([,value]) => value !== "");
      const fibre = $("adv_fibres").value;
      const comment = normalize($("adv_commentaire").value);
      if (!criteria.length && !fibre && !comment) {
        $("searchResults").innerHTML = '<p class="small">Renseigne au moins un critère.</p>';
        return;
      }
      const matches = rows.filter(row => {
        const fieldsMatch = criteria.every(([field,value]) =>
          normalize(row[field]) === normalize(value));
        const fibreMatch = !fibre ||
          (fibre === "naturelles" && row.fibres_naturelles === true) ||
          (fibre === "synthetiques" && row.fibres_synthetiques === true);
        return fieldsMatch && fibreMatch &&
          (!comment || normalize(row.commentaire).includes(comment));
      });
      renderResults("searchResults", matches);
    });
    $("resetAdvancedBtn").addEventListener("click", () => {
      fields.forEach(([,id]) => { $(id).value = ""; });
      $("adv_fibres").value = "";
      $("adv_commentaire").value = "";
      $("searchResults").replaceChildren();
    });
    window.PinceauScanner?.attach("advScanBtn", value => {
      $("adv_code_barres").value = value;
      $("advancedSearchBtn").click();
    });
  }

  function readForm() {
    const fibre = document.querySelector('input[name="type_fibres"]:checked')?.value || "aucune";
    return {
      colonne: $("colonne").value.trim(),
      ligne: $("ligne").value.trim(),
      taille: $("taille").value.trim(),
      marque: $("marque").value,
      famille: $("famille").value.trim(),
      typologie: $("typologie").value,
      forme_pointe: $("forme_pointe").value,
      fibres_naturelles: fibre === "naturelles",
      fibres_synthetiques: fibre === "synthetiques",
      code_barres: $("code_barres").value.trim(),
      reference_magasin: $("reference_magasin").value.trim(),
      commentaire: $("commentaire").value.trim()
    };
  }

  function fillForm(row) {
    ["colonne","ligne","taille","marque","famille","typologie","forme_pointe","code_barres","reference_magasin","commentaire"]
      .forEach(key => { $(key).value = row[key] ?? ""; });
    const fibre = row.fibres_naturelles ? "naturelles"
      : row.fibres_synthetiques ? "synthetiques" : "aucune";
    const radio = document.querySelector(`input[name="type_fibres"][value="${fibre}"]`);
    if (radio) radio.checked = true;
  }

  async function initAddForm() {
    const editingId = new URLSearchParams(window.location.search).get("id");
    if (editingId) {
      const { data, error } = await db.from(TABLE).select("*").eq("id", editingId).single();
      if (error) throw error;
      fillForm(data);
      $("formTitle").textContent = "Modifier un pinceau";
      $("saveBtn").textContent = "Enregistrer les modifications";
      $("cancelBtn").classList.remove("hidden");
    }

    $("saveBtn").addEventListener("click", async () => {
      const button = $("saveBtn");
      button.disabled = true;
      try {
        const values = readForm();
        if (!values.colonne || !values.ligne) {
          window.alert("Renseigne au minimum la colonne et la ligne.");
          return;
        }
        const user = await getCurrentUser();

        // Vérification des doublons par requêtes séparées : les références
        // ne sont jamais injectées dans une expression PostgREST .or().
        for (const [field, value] of [
          ["code_barres", values.code_barres],
          ["reference_magasin", values.reference_magasin]
        ]) {
          if (!value) continue;
          let query = db.from(TABLE).select("id").eq(field, value).limit(2);
          const { data, error } = await query;
          if (error) throw error;
          const duplicate = (data || []).some(row => row.id !== editingId);
          if (duplicate && !window.confirm(`Un pinceau possède déjà cette valeur (${field}). Enregistrer quand même ?`)) return;
        }

        const operation = editingId
          ? db.from(TABLE).update(values).eq("id", editingId)
          : db.from(TABLE).insert({ ...values, user_id: user.id });
        const { error } = await operation;
        if (error) throw error;

        if (editingId) {
          window.alert("Fiche modifiée.");
          window.location.href = "index.html";
        } else {
          ["code_barres","reference_magasin","taille","commentaire"].forEach(id => { $(id).value = ""; });
          $("saveMessage").textContent = "Pinceau enregistré. Tu peux saisir le suivant.";
          $("code_barres").focus();
        }
      } catch (error) {
        window.alert("Enregistrement impossible : " + error.message);
      } finally {
        button.disabled = false;
      }
    });
    $("cancelBtn").addEventListener("click", () => { window.location.href = "index.html"; });
    $("clearComment").addEventListener("click", () => { $("commentaire").value = ""; });
    window.PinceauScanner?.attach("openScanner", value => { $("code_barres").value = value; });
  }

  async function init() {
    try {
      const user = await requireAuthentication();
      if (!user) return;
      const page = document.body.dataset.page;
      if (page === "search") await initQuickSearch();
      if (page === "advanced") await initAdvancedSearch();
      if (page === "add") await initAddForm();
      if (page === "inventory") {
        // Les modules inventaire s'abonnent à cet événement après authentification.
        document.dispatchEvent(new CustomEvent("pinceau:authenticated", { detail: { userId: user.id } }));
      }
    } catch (error) {
      console.error("Initialisation Pinceau Finder :", error);
      const area = $("loginArea");
      if (area) area.innerHTML = `<section class="card"><p role="alert">Erreur de chargement : ${escapeHtml(error.message)}</p></section>`;
    }
  }

  // API publique minimale consommée par inventory-map.js et inventory-tools.js.
  window.PinceauApp = { db, table: TABLE, $, escapeHtml, normalize, loadUserPinceaux, getCurrentUser };
  document.addEventListener("DOMContentLoaded", init);
})();
