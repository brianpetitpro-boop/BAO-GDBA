(() => {
  const db = window.supabase.createClient(window.PINCEAU_SUPABASE_URL, window.PINCEAU_SUPABASE_ANON_KEY);
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[c]));
  let infos = [], meetings = [], currentUser = null;

  function message(id, text, error=false) {
    const el = $(id); if (!el) return;
    el.textContent = text; el.classList.toggle("error", error);
  }
  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  }
  function dateLabel(value) {
    if (!value) return "";
    return new Date(`${value}T12:00:00`).toLocaleDateString("fr-FR");
  }
  function statusOf(item) {
    const today = todayISO();
    if (item.date_debut && item.date_debut > today) return "À venir";
    if (item.date_fin && item.date_fin < today) return "Terminée";
    return "En cours";
  }
  function dateRange(item) {
    if (!item.date_debut && !item.date_fin) return "Sans limite de dates";
    if (item.date_debut && item.date_fin) return `Du ${dateLabel(item.date_debut)} au ${dateLabel(item.date_fin)}`;
    if (item.date_debut) return `À partir du ${dateLabel(item.date_debut)}`;
    return `Jusqu'au ${dateLabel(item.date_fin)}`;
  }
  function infoCard(item) {
    const status = statusOf(item);
    const priority = item.priorite || "normal";
    return `<article class="info-card priority-${esc(priority)}">
      <div class="info-card-top"><span class="category">${esc(item.categorie || "Général")}</span>
      <span class="status ${status === "En cours" ? "status-live" : status === "À venir" ? "status-soon" : "status-done"}">${status}</span></div>
      <h3>${esc(item.titre)}</h3><p class="info-content">${esc(item.contenu).replace(/\n/g,"<br>")}</p>
      <div class="info-meta">${esc(dateRange(item))}${priority !== "normal" ? ` · ${priority === "urgent" ? "Prioritaire" : "Importante"}` : ""}</div>
      <div class="card-actions"><button class="secondary edit-info" data-id="${esc(item.id)}" type="button">Modifier</button><button class="danger delete-info" data-id="${esc(item.id)}" type="button">Supprimer</button></div>
    </article>`;
  }
  function renderInfos() {
    const active = infos.filter(x => statusOf(x) === "En cours").sort((a,b) =>
      ({urgent:0,important:1,normal:2}[a.priorite||"normal"] - {urgent:0,important:1,normal:2}[b.priorite||"normal"]) ||
      new Date(b.created_at) - new Date(a.created_at));
    const upcoming = infos.filter(x => statusOf(x) === "À venir").sort((a,b) => (a.date_debut||"").localeCompare(b.date_debut||""));
    const archived = infos.filter(x => statusOf(x) === "Terminée").sort((a,b) => (b.date_fin||"").localeCompare(a.date_fin||""));
    $("infosLoading").classList.add("hidden");
    $("activeInfos").innerHTML = `<h3 class="list-heading">En cours <span>${active.length}</span></h3>${active.length ? `<div class="info-grid">${active.map(infoCard).join("")}</div>` : `<div class="empty-state">Aucune information en cours pour le moment.</div>`}`;
    $("upcomingInfos").innerHTML = upcoming.length ? `<h3 class="list-heading">À venir <span>${upcoming.length}</span></h3><div class="info-grid">${upcoming.map(infoCard).join("")}</div>` : "";
    $("archivedInfos").innerHTML = archived.length ? `<div class="info-grid">${archived.map(infoCard).join("")}</div>` : `<p class="small">Aucune information terminée.</p>`;
    $("archiveCount").textContent = `(${archived.length})`;
    document.querySelectorAll(".edit-info").forEach(b => b.onclick = () => editInfo(b.dataset.id));
    document.querySelectorAll(".delete-info").forEach(b => b.onclick = () => deleteInfo(b.dataset.id));
  }
  async function loadInfos() {
    const {data,error} = await db.from("informations").select("*").order("created_at",{ascending:false});
    if (error) throw error; infos = data || []; renderInfos();
  }
  function resetInfoForm() {
    $("infoForm").reset(); $("infoId").value = ""; $("infoFormTitle").textContent = "Créer une information";
    $("infoFormCard").classList.add("hidden"); message("infoFormMessage","");
  }
  function editInfo(id) {
    const x = infos.find(i => i.id === id); if (!x) return;
    $("infoId").value=x.id; $("infoTitle").value=x.titre; $("infoContent").value=x.contenu;
    $("infoCategory").value=x.categorie||"Général"; $("infoPriority").value=x.priorite||"normal";
    $("infoStart").value=x.date_debut||""; $("infoEnd").value=x.date_fin||"";
    $("infoFormTitle").textContent="Modifier l'information"; $("infoFormCard").classList.remove("hidden");
    $("infoFormCard").scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function deleteInfo(id) {
    const x=infos.find(i=>i.id===id); if (!x || !confirm(`Supprimer « ${x.titre} » ? Cette action est définitive.`)) return;
    const {error}=await db.from("informations").delete().eq("id",id);
    if(error) return message("pageMessage","Suppression impossible : "+error.message,true);
    await loadInfos(); message("pageMessage","Information supprimée.");
  }
  $("newInfoBtn").onclick=()=>{$("infoForm").reset();$("infoId").value="";$("infoFormTitle").textContent="Créer une information";$("infoFormCard").classList.remove("hidden");$("infoFormCard").scrollIntoView({behavior:"smooth"});};
  $("cancelInfoBtn").onclick=resetInfoForm;
  $("infoForm").onsubmit=async e=>{
    e.preventDefault();
    const start=$("infoStart").value||null, end=$("infoEnd").value||null;
    if(start&&end&&end<start) return message("infoFormMessage","La date de fin doit être postérieure à la date de début.",true);
    const id=$("infoId").value;
    const values={titre:$("infoTitle").value.trim(),contenu:$("infoContent").value.trim(),categorie:$("infoCategory").value,priorite:$("infoPriority").value,date_debut:start,date_fin:end};
    try {
      const result=id ? await db.from("informations").update(values).eq("id",id) : await db.from("informations").insert({...values,created_by:currentUser.id});
      if(result.error) throw result.error;
      resetInfoForm(); await loadInfos(); message("pageMessage",id?"Information modifiée.":"Information ajoutée.");
    } catch(err){message("infoFormMessage","Enregistrement impossible : "+err.message,true);}
  };

  function meetingCard(m) {
    const agenda=(m.ordre_du_jour||"").split("\n").map(s=>s.trim()).filter(Boolean);
    return `<article class="meeting-card"><div class="meeting-date">${dateLabel(m.date_reunion)}${m.heure ? " · "+esc(m.heure.slice(0,5)) : ""}</div>
      <h3>${esc(m.titre)}</h3><div class="meeting-columns"><section><h4>Ordre du jour</h4>${agenda.length?`<ol>${agenda.map(s=>`<li>${esc(s)}</li>`).join("")}</ol>`:"<p class='small'>Non renseigné.</p>"}</section>
      <section><h4>Compte rendu & décisions</h4><p>${m.compte_rendu?esc(m.compte_rendu).replace(/\n/g,"<br>"):"<span class='small'>À compléter après la réunion.</span>"}</p></section>
      <section><h4>Actions à suivre</h4><p>${m.actions?esc(m.actions).replace(/\n/g,"<br>"):"<span class='small'>Aucune action renseignée.</span>"}</p></section></div>
      <div class="card-actions"><button class="secondary edit-meeting" data-id="${esc(m.id)}" type="button">Modifier</button><button class="danger delete-meeting" data-id="${esc(m.id)}" type="button">Supprimer</button></div></article>`;
  }
  function renderMeetings() {
    $("meetingsLoading").classList.add("hidden");
    $("meetingsList").innerHTML=meetings.length?meetings.map(meetingCard).join(""):`<div class="empty-state">Aucune réunion enregistrée. Créez la première pour partager son ordre du jour.</div>`;
    document.querySelectorAll(".edit-meeting").forEach(b=>b.onclick=()=>editMeeting(b.dataset.id));
    document.querySelectorAll(".delete-meeting").forEach(b=>b.onclick=()=>deleteMeeting(b.dataset.id));
  }
  async function loadMeetings() {
    const {data,error}=await db.from("reunions").select("*").order("date_reunion",{ascending:false}).order("created_at",{ascending:false});
    if(error) throw error; meetings=data||[]; renderMeetings();
  }
  function resetMeetingForm() {
    $("meetingForm").reset();$("meetingId").value="";$("meetingFormTitle").textContent="Préparer une réunion";$("meetingFormCard").classList.add("hidden");message("meetingFormMessage","");
  }
  function editMeeting(id) {
    const m=meetings.find(x=>x.id===id);if(!m)return;
    $("meetingId").value=m.id;$("meetingTitle").value=m.titre;$("meetingDate").value=m.date_reunion;
    $("meetingTime").value=m.heure||"";$("meetingAgenda").value=m.ordre_du_jour||"";
    $("meetingNotes").value=m.compte_rendu||"";$("meetingActions").value=m.actions||"";
    $("meetingFormTitle").textContent="Modifier la réunion";$("meetingFormCard").classList.remove("hidden");$("meetingFormCard").scrollIntoView({behavior:"smooth"});
  }
  async function deleteMeeting(id) {
    const m=meetings.find(x=>x.id===id);if(!m||!confirm(`Supprimer la réunion « ${m.titre} » ?`))return;
    const {error}=await db.from("reunions").delete().eq("id",id);
    if(error)return message("pageMessage","Suppression impossible : "+error.message,true);
    await loadMeetings();message("pageMessage","Réunion supprimée.");
  }
  $("newMeetingBtn").onclick=()=>{$("meetingForm").reset();$("meetingId").value="";$("meetingFormTitle").textContent="Préparer une réunion";$("meetingFormCard").classList.remove("hidden");$("meetingFormCard").scrollIntoView({behavior:"smooth"});};
  $("cancelMeetingBtn").onclick=resetMeetingForm;
  $("meetingForm").onsubmit=async e=>{
    e.preventDefault();const id=$("meetingId").value;
    const values={titre:$("meetingTitle").value.trim(),date_reunion:$("meetingDate").value,heure:$("meetingTime").value||null,ordre_du_jour:$("meetingAgenda").value.trim(),compte_rendu:$("meetingNotes").value.trim(),actions:$("meetingActions").value.trim()};
    try{
      const result=id?await db.from("reunions").update(values).eq("id",id):await db.from("reunions").insert({...values,created_by:currentUser.id});
      if(result.error)throw result.error;resetMeetingForm();await loadMeetings();message("pageMessage",id?"Réunion modifiée.":"Réunion enregistrée.");
    }catch(err){message("meetingFormMessage","Enregistrement impossible : "+err.message,true);}
  };

  document.querySelectorAll(".tab").forEach(btn=>btn.onclick=()=>{
    document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b===btn));
    $("infosPanel").classList.toggle("hidden",btn.dataset.tab!=="infos");
    $("reunionsPanel").classList.toggle("hidden",btn.dataset.tab!=="reunions");
  });
  async function startApp(user) {
    currentUser=user;$("appContent").classList.remove("hidden");$("logoutBtn").classList.remove("hidden");
    try{await Promise.all([loadInfos(),loadMeetings()]);}
    catch(err){message("pageMessage","Chargement impossible : "+err.message,true);}
  }
  async function init() {
    const {data:{user},error}=await db.auth.getUser();
    if(error) console.warn(error);
    if(user){await startApp(user);return;}
    $("loginArea").innerHTML=`<section class="card auth-card"><h2>Connexion</h2><p class="small">Connectez-vous avec votre compte BAO pour consulter et gérer les informations de l'équipe.</p>
      <label for="authEmail">Adresse e-mail</label><input id="authEmail" type="email" autocomplete="username" placeholder="nom@exemple.fr">
      <label for="authPassword">Mot de passe</label><input id="authPassword" type="password" autocomplete="current-password">
      <div class="actions"><button class="primary" id="loginBtn" type="button">Se connecter</button></div><p id="authMessage" class="small" role="status"></p></section>`;
    $("loginBtn").onclick=async()=>{
      message("authMessage","Connexion en cours…");
      const {data,error}=await db.auth.signInWithPassword({email:$("authEmail").value.trim(),password:$("authPassword").value});
      if(error)return message("authMessage",error.message,true);
      $("loginArea").innerHTML="";await startApp(data.user);
    };
  }
  $("logoutBtn").onclick=async()=>{await db.auth.signOut();location.reload();};
  init();
})();