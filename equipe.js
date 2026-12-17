// Portail Collaborateurs Allo Réception (equipe.html)
// Verrou client + verrou serveur strict : identifiants @alloreception.ca uniquement.
(function () {
  "use strict";

  const cfg = window.ALLO_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || !window.supabase) return;

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const URL_FN = `${cfg.SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/collaborateurs`;

  const blocConnexion = document.getElementById("bloc-connexion");
  const blocEspace = document.getElementById("bloc-espace");
  const btnDeconnexion = document.getElementById("btn-deconnexion");
  const msgConnexion = document.getElementById("message");
  const msgEspace = document.getElementById("eq-message");
  const formConnexion = document.getElementById("form-equipe-connexion");
  const formMdp = document.getElementById("form-changer-mdp");
  const formJournal = document.getElementById("form-eq-journal");
  const elNom = document.getElementById("eq-nom");
  const elMeta = document.getElementById("eq-meta");
  const elTaches = document.getElementById("eq-taches");
  const elHistorique = document.getElementById("eq-historique");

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
        "apikey": cfg.SUPABASE_ANON_KEY,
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

  async function chargerEspace() {
    const { data: sess } = await sb.auth.getSession();
    const user = sess?.session?.user;
    if (!user?.email) {
      blocConnexion.hidden = false;
      blocEspace.hidden = true;
      btnDeconnexion.hidden = true;
      return;
    }
    if (!estCourrielPro(user.email)) {
      await sb.auth.signOut();
      blocConnexion.hidden = false;
      blocEspace.hidden = true;
      btnDeconnexion.hidden = true;
      afficherMsg(msgConnexion, "Accès refusé : utilisez obligatoirement un identifiant @alloreception.ca.", true);
      return;
    }
    try {
      const res = await appelerServeur({ action: "mon_espace" });
      blocConnexion.hidden = true;
      blocEspace.hidden = false;
      btnDeconnexion.hidden = false;
      elNom.textContent = `Bonjour ${res.profil.nom}`;
      const entente = res.profil.entente_signee ? "Entente signée ✅" : "Entente en attente de signature";
      elMeta.textContent = `${res.profil.courriel} · Rôle : ${res.profil.role_libelle} · ${entente}`;
      rendreTaches(res.taches || []);
      rendreHistorique(res.historique || []);
    } catch (err) {
      await sb.auth.signOut();
      blocConnexion.hidden = false;
      blocEspace.hidden = true;
      btnDeconnexion.hidden = true;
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
    const nouveau = String(formMdp.nouveau.value || "");
    const { error } = await sb.auth.updateUser({ password: nouveau });
    if (error) {
      afficherMsg(msgEspace, error.message, true);
      return;
    }
    formMdp.reset();
    afficherMsg(msgEspace, "Votre mot de passe a bien été mis à jour.", false);
  });

  btnDeconnexion?.addEventListener("click", async () => {
    await sb.auth.signOut();
    afficherMsg(msgConnexion, "Vous êtes déconnecté.", false);
    await chargerEspace();
  });

  chargerEspace();
})();
