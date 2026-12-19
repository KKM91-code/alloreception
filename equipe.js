// Portail Collaborateurs Allo Réception (equipe.html)
// Verrou client + verrou serveur strict : identifiants @alloreception.ca uniquement.
(function () {
  "use strict";

  const cfg = window.ALLO_CONFIG || {};
  if (!cfg.supabaseUrl || !cfg.supabaseCleAnon || !window.supabase) return;

  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseCleAnon);
  const URL_FN = `${cfg.supabaseUrl.replace(/\/+$/, "")}/functions/v1/collaborateurs`;

  const blocConnexion = document.getElementById("bloc-connexion");
  const blocEspace = document.getElementById("bloc-espace");
  const btnDeconnexion = document.getElementById("btn-deconnexion");
  const msgConnexion = document.getElementById("message");
  const msgEspace = document.getElementById("eq-message");
  const msgMdp = document.getElementById("eq-mdp-message");
  const formConnexion = document.getElementById("form-equipe-connexion");
  const formMdp = document.getElementById("form-changer-mdp");
  const formJournal = document.getElementById("form-eq-journal");
  const elNom = document.getElementById("eq-nom");
  const elMeta = document.getElementById("eq-meta");
  const elTaches = document.getElementById("eq-taches");
  const elHistorique = document.getElementById("eq-historique");
  const blocParcours = document.getElementById("bloc-parcours");
  const parEtape = document.getElementById("par-etape");
  const parTitre = document.getElementById("par-titre");
  const parMsg = document.getElementById("par-message");
  const parMdp = document.getElementById("par-panneau-mdp");
  const parAccord = document.getElementById("par-panneau-accord");
  const formParcoursMdp = document.getElementById("form-parcours-mdp");
  const formParcoursAccord = document.getElementById("form-parcours-accord");
  const elAccordTexte = document.getElementById("par-accord-texte");
  const btnSigner = document.getElementById("btn-signer");
  const btnOubli = document.getElementById("btn-oubli");
  const elIntro = document.getElementById("eq-intro");
  const btnIntroOk = document.getElementById("btn-intro-ok");

  let modeRecuperation = false;   // vrai quand la personne arrive par le lien « mot de passe oublié »
  let versionAccord = "";
  let accordCharge = false;
  const CLE_INTRO = "equipe_intro_vue";

  function estCourrielPro(mail) {
    return /^[a-z0-9._%+-]+@alloreception\.ca$/i.test(String(mail || "").trim());
  }

  function afficherMsg(el, texte, estErreur) {
    if (!el) return;
    el.textContent = texte;
    el.className = "message " + (estErreur ? "message-erreur" : "message-succes");
    el.hidden = !texte;
  }

  async function appelerServeur(corps) {
    const { data: sess } = await sb.auth.getSession();
    const jeton = sess?.session?.access_token;
    if (!jeton) throw new Error("Session expirée. Reconnectez-vous.");
    const rep = await fetch(URL_FN, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": cfg.supabaseCleAnon,
        "Authorization": `Bearer ${jeton}`,
      },
      body: JSON.stringify(corps),
    });
    const d = await rep.json().catch(() => ({}));
    if (!rep.ok) throw new Error(d.erreur || `Erreur serveur (${rep.status})`);
    return d;
  }

  function rendreTaches(taches) {
    elTaches.textContent = "";
    if (!taches.length) {
      const p = document.createElement("p");
      p.style.opacity = "0.8";
      p.textContent = "Aucune tâche assignée pour le moment.";
      elTaches.appendChild(p);
      return;
    }
    const libelles = { a_faire: "À faire", en_cours: "En cours", termine: "Terminé" };
    for (const t of taches) {
      const carte = document.createElement("div");
      carte.style.cssText = "padding:14px;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.03)";
      const titre = document.createElement("strong");
      titre.textContent = t.titre;
      carte.appendChild(titre);
      if (t.description) {
        const desc = document.createElement("p");
        desc.style.cssText = "margin:6px 0 10px;font-size:.9rem;opacity:.85";
        desc.textContent = t.description;
        carte.appendChild(desc);
      }
      const barre = document.createElement("div");
      barre.style.cssText = "display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap";
      const select = document.createElement("select");
      select.style.cssText = "padding:6px 10px;border-radius:6px;background:#0F172A;color:#fff;border:1px solid rgba(255,255,255,.25)";
      for (const [val, lab] of Object.entries(libelles)) {
        const opt = document.createElement("option");
        opt.value = val;
        opt.textContent = lab;
        if (t.statut === val) opt.selected = true;
        select.appendChild(opt);
      }
      select.addEventListener("change", async () => {
        try {
          afficherMsg(msgEspace, "", false);
          await appelerServeur({ action: "maj_tache", id: t.id, statut: select.value });
          afficherMsg(msgEspace, "Statut de la tâche mis à jour et consigné dans votre journal.", false);
          await chargerEspace();
        } catch (err) {
          afficherMsg(msgEspace, err.message, true);
        }
      });
      barre.appendChild(select);
      carte.appendChild(barre);
      elTaches.appendChild(carte);
    }
  }

  function rendreHistorique(entrees) {
    if (!elHistorique) return;
    elHistorique.textContent = "";
    if (!entrees.length) {
      const p = document.createElement("p");
      p.style.opacity = "0.8";
      p.textContent = "Aucune avancée enregistrée pour le moment.";
      elHistorique.appendChild(p);
      return;
    }
    const libType = { journal: "Avancée", vision: "Vision / Idée", tache: "Tâche", connexion: "Connexion" };
    for (const e of entrees) {
      const bloc = document.createElement("div");
      bloc.style.cssText = "padding:12px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.02)";
      const entete = document.createElement("div");
      entete.style.cssText = "display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:.82rem;opacity:.85;margin-bottom:4px";
      const gauche = document.createElement("strong");
      gauche.textContent = `${e.jour} · ${libType[e.type] || e.type}`;
      const droite = document.createElement("span");
      droite.textContent = e.valide ? "Validé ✅" : "En attente de revue";
      entete.appendChild(gauche);
      entete.appendChild(droite);
      const corps = document.createElement("p");
      corps.style.cssText = "margin:0;font-size:.92rem;white-space:pre-wrap";
      corps.textContent = e.contenu;
      bloc.appendChild(entete);
      bloc.appendChild(corps);
      elHistorique.appendChild(bloc);
    }
  }

  function toutCacher() {
    blocConnexion.hidden = true;
    blocEspace.hidden = true;
    blocParcours.hidden = true;
  }

  function montrerConnexion() {
    toutCacher();
    blocConnexion.hidden = false;
    btnDeconnexion.hidden = true;
  }

  // Écran du parcours : « Étape n sur 3 » + explication en français et en anglais.
  function montrerParcours(etape) {
    toutCacher();
    blocParcours.hidden = false;
    btnDeconnexion.hidden = false;
    afficherMsg(parMsg, "", false);
    parMdp.hidden = etape !== "mot_de_passe";
    parAccord.hidden = etape !== "accord";
    if (etape === "mot_de_passe") {
      parEtape.textContent = modeRecuperation ? "Réinitialisation · Password reset" : "Étape 1 sur 3 · Step 1 of 3";
      parTitre.textContent = "Choisissez votre mot de passe / Choose your password";
    } else {
      parEtape.textContent = "Étape 2 sur 3 · Step 2 of 3";
      parTitre.textContent = "Accord de confidentialité / Confidentiality agreement";
      chargerAccord();
    }
  }

  // Le texte de l'accord vient du serveur (réservé aux collaborateurs connectés) ; on refuse de signer
  // si sa version ne correspond pas à celle que le serveur attend.
  async function chargerAccord() {
    if (accordCharge) return;
    btnSigner.disabled = true;
    try {
      const rep = await appelerServeur({ action: "lire_accord" });
      if (!rep.texte || rep.version !== versionAccord) throw new Error("version différente");
      elAccordTexte.textContent = rep.texte;
      accordCharge = true;
      btnSigner.disabled = false;
    } catch (_) {
      elAccordTexte.textContent = "Le texte de l'accord n'a pas pu être chargé. Rechargez la page. / The agreement could not be loaded. Please reload the page.";
      afficherMsg(parMsg, "Impossible de signer pour le moment : le texte de l'accord est indisponible. / Cannot sign right now: the agreement text is unavailable.", true);
    }
  }

  function introDejaVue() {
    try { return localStorage.getItem(CLE_INTRO) === "1"; } catch (_) { return false; }
  }

  async function chargerEspace() {
    const { data: sess } = await sb.auth.getSession();
    const user = sess?.session?.user;
    if (!user?.email) {
      montrerConnexion();
      return;
    }
    if (!estCourrielPro(user.email)) {
      await sb.auth.signOut();
      montrerConnexion();
      afficherMsg(msgConnexion, "Accès refusé : utilisez obligatoirement un identifiant @alloreception.ca.", true);
      return;
    }
    try {
      const st = await appelerServeur({ action: "statut" });
      versionAccord = st.version_accord || "";
      if (modeRecuperation || st.etape === "mot_de_passe") { montrerParcours("mot_de_passe"); return; }
      if (st.etape === "accord") { montrerParcours("accord"); return; }

      const res = await appelerServeur({ action: "mon_espace" });
      toutCacher();
      blocEspace.hidden = false;
      btnDeconnexion.hidden = false;
      elIntro.hidden = introDejaVue();
      elNom.textContent = `Bonjour ${res.profil.nom}`;
      const entente = res.profil.entente_signee ? "Accord signé ✅" : "Accord en attente de signature";
      elMeta.textContent = `${res.profil.courriel} · Rôle : ${res.profil.role_libelle} · ${entente}`;
      rendreTaches(res.taches || []);
      rendreHistorique(res.historique || []);
    } catch (err) {
      await sb.auth.signOut();
      montrerConnexion();
      afficherMsg(msgConnexion, err.message, true);
    }
  }

  formConnexion?.addEventListener("submit", async (e) => {
    e.preventDefault();
    afficherMsg(msgConnexion, "", false);
    const mail = String(formConnexion.courriel.value || "").trim().toLowerCase();
    const mdp = String(formConnexion.motdepasse.value || "");
    if (!estCourrielPro(mail)) {
      afficherMsg(msgConnexion, "Seuls les identifiants professionnels @alloreception.ca sont acceptés.", true);
      return;
    }
    const { error } = await sb.auth.signInWithPassword({ email: mail, password: mdp });
    if (error) {
      afficherMsg(msgConnexion, "Identifiant @alloreception.ca ou mot de passe incorrect.", true);
      return;
    }
    await chargerEspace();
  });

  formJournal?.addEventListener("submit", async (e) => {
    e.preventDefault();
    afficherMsg(msgEspace, "", false);
    try {
      await appelerServeur({
        action: "ajouter_entree",
        type: formJournal.type.value,
        contenu: formJournal.contenu.value,
      });
      formJournal.reset();
      afficherMsg(msgEspace, "Avancée enregistrée dans votre journal quotidien.", false);
      await chargerEspace();
    } catch (err) {
      afficherMsg(msgEspace, err.message, true);
    }
  });

  formMdp?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const zone = msgMdp || msgEspace;
    const btn = formMdp.querySelector("button[type=submit]");
    afficherMsg(zone, "", false);
    const nouveau = String(formMdp.nouveau.value || "");
    if (nouveau.length < 10) {
      afficherMsg(zone, "Le mot de passe doit contenir au moins 10 caractères.", true);
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = "Mise à jour…"; }
    const { error } = await sb.auth.updateUser({ password: nouveau });
    if (btn) { btn.disabled = false; btn.textContent = "Mettre à jour le mot de passe"; }
    if (error) {
      const texteErr = /different from the old password/i.test(error.message || "")
        ? "Ce mot de passe est déjà le vôtre. Choisissez-en un nouveau."
        : error.message;
      afficherMsg(zone, texteErr, true);
      return;
    }
    formMdp.reset();
    afficherMsg(zone, "✅ Votre mot de passe a bien été mis à jour.", false);
  });

  // Étape 1 : choisir son propre mot de passe.
  formParcoursMdp?.addEventListener("submit", async (e) => {
    e.preventDefault();
    afficherMsg(parMsg, "", false);
    const nouveau = String(formParcoursMdp.nouveau.value || "");
    const confirmation = String(formParcoursMdp.confirmation.value || "");
    if (nouveau.length < 10) {
      afficherMsg(parMsg, "10 caractères minimum. / At least 10 characters.", true);
      return;
    }
    if (nouveau !== confirmation) {
      afficherMsg(parMsg, "Les deux mots de passe ne sont pas identiques. / The two passwords do not match.", true);
      return;
    }
    const { error } = await sb.auth.updateUser({ password: nouveau });
    if (error) {
      afficherMsg(parMsg, "Mot de passe refusé : " + error.message + " (choisissez-en un différent du temporaire / choose one different from the temporary one).", true);
      return;
    }
    try {
      await appelerServeur({ action: "mdp_change" });
    } catch (err) {
      afficherMsg(parMsg, err.message, true);
      return;
    }
    formParcoursMdp.reset();
    modeRecuperation = false;
    if (location.hash) history.replaceState(null, "", location.pathname);
    await chargerEspace();
  });

  // Étape 2 : lire et signer l'accord.
  formParcoursAccord?.addEventListener("submit", async (e) => {
    e.preventDefault();
    afficherMsg(parMsg, "", false);
    if (!accordCharge) return;
    btnSigner.disabled = true;
    try {
      await appelerServeur({
        action: "signer_accord",
        version: versionAccord,
        nom: formParcoursAccord.nom.value,
        adresse: formParcoursAccord.adresse.value,
        accepte: formParcoursAccord.accepte.checked === true,
      });
      formParcoursAccord.reset();
      try { localStorage.removeItem(CLE_INTRO); } catch (_) { /* facultatif */ }
      await chargerEspace();
    } catch (err) {
      afficherMsg(parMsg, err.message, true);
      btnSigner.disabled = false;
    }
  });

  // Étape 3 : l'introduction du tableau de bord se ferme une fois comprise (mémorisé dans ce navigateur).
  btnIntroOk?.addEventListener("click", () => {
    elIntro.hidden = true;
    try { localStorage.setItem(CLE_INTRO, "1"); } catch (_) { /* facultatif */ }
  });

  // « Mot de passe oublié » : envoie un lien de réinitialisation à l'adresse @alloreception.ca saisie.
  btnOubli?.addEventListener("click", async () => {
    afficherMsg(msgConnexion, "", false);
    const mail = String(formConnexion.courriel.value || "").trim().toLowerCase();
    if (!estCourrielPro(mail)) {
      afficherMsg(msgConnexion, "Inscrivez d'abord votre identifiant @alloreception.ca. / Enter your @alloreception.ca username first.", true);
      return;
    }
    await sb.auth.resetPasswordForEmail(mail, { redirectTo: location.origin + location.pathname });
    // Même réponse que l'adresse existe ou non, pour ne pas révéler qui a un compte.
    afficherMsg(msgConnexion, "Si cette adresse a un compte, un lien vient d'être envoyé. / If this address has an account, a link has just been sent.", false);
  });

  // Arrivée par le lien du courriel : on demande un nouveau mot de passe.
  sb.auth.onAuthStateChange((evt) => {
    if (evt === "PASSWORD_RECOVERY") {
      modeRecuperation = true;
      setTimeout(chargerEspace, 0);
    }
  });

  btnDeconnexion?.addEventListener("click", async () => {
    modeRecuperation = false;
    await sb.auth.signOut();
    afficherMsg(msgConnexion, "Vous êtes déconnecté.", false);
    await chargerEspace();
  });

  chargerEspace();
})();
