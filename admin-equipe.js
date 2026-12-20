// Gestion de l'onglet Équipe dans admin.html (isolé de admin.js pour ne rien casser)
(function () {
  "use strict";

  const cfg = window.ALLO_CONFIG || {};
  if (!cfg.supabaseUrl || !cfg.supabaseCleAnon || !window.supabase) return;

  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseCleAnon);
  const URL_FN = `${cfg.supabaseUrl.replace(/\/+$/, "")}/functions/v1/collaborateurs`;

  const msg = document.getElementById("eq-admin-msg");
  const formCollab = document.getElementById("form-admin-creer-collab");
  const formTache = document.getElementById("form-admin-creer-tache");
  const selCollab = document.getElementById("eq-admin-select-collab");
  const tbCollabs = document.getElementById("eq-admin-liste-collabs");
  const tbTaches = document.getElementById("eq-admin-liste-taches");
  const tbHistorique = document.getElementById("eq-admin-liste-historique");
  const tbContribs = document.getElementById("eq-admin-liste-contribs");
  const formContrib = document.getElementById("form-admin-creer-contrib");
  const selContrib = document.getElementById("contrib-collab");
  if (!formCollab || !formTache) return;

  function afficher(texte, estErreur) {
    if (!msg) return;
    msg.textContent = texte;
    msg.className = "message " + (estErreur ? "message-erreur" : "message-succes");
    msg.hidden = !texte;
  }

  async function appeler(corps) {
    const { data: sess } = await sb.auth.getSession();
    const jeton = sess?.session?.access_token;
    if (!jeton) throw new Error("Connexion administrateur requise.");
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
    if (!rep.ok) throw new Error(d.erreur || `Erreur (${rep.status})`);
    return d;
  }

  async function charger() {
    try {
      const d = await appeler({ action: "admin_lister" });
      const collabs = d.collaborateurs || [];
      const taches = d.taches || [];
      const roles = d.roles || {};
      const parId = Object.fromEntries(collabs.map((c) => [c.id, c]));

      selCollab.textContent = "";
      if (selContrib) selContrib.textContent = "";
      for (const c of collabs) {
        const opt = document.createElement("option");
        opt.value = c.id;
        opt.textContent = `${c.nom} (${c.courriel})`;
        selCollab.appendChild(opt);
        if (selContrib) selContrib.appendChild(opt.cloneNode(true));
      }

      tbCollabs.textContent = "";
      for (const c of collabs) {
        const tr = document.createElement("tr");
        const cells = [c.nom, c.courriel, roles[c.role] || c.role];
        for (const v of cells) {
          const td = document.createElement("td");
          td.textContent = v;
          tr.appendChild(td);
        }
        // Lecture seule : la seule façon de signer est la page de signature (equipe.html).
        const tdEnt = document.createElement("td");
        tdEnt.textContent = c.entente_signee ? "Signée ✅" : "En attente";
        tr.appendChild(tdEnt);

        const tdAct = document.createElement("td");
        const btnAct = document.createElement("button");
        btnAct.type = "button";
        btnAct.className = "bouton bouton-contour-clair bouton-petit";
        btnAct.textContent = c.actif ? "Actif ✅" : "Désactivé";
        btnAct.addEventListener("click", async () => {
          try {
            await appeler({ action: "admin_maj_collaborateur", id: c.id, actif: !c.actif });
            await charger();
          } catch (err) {
            afficher(err.message, true);
          }
        });
        tdAct.appendChild(btnAct);
        // Envoie le courriel « Nouvelle tâche disponible » pour la tâche active (une seule fois, sauf confirmation).
        const btnAnn = document.createElement("button");
        btnAnn.type = "button";
        btnAnn.className = "bouton bouton-contour-clair bouton-petit";
        btnAnn.textContent = "Annoncer la tâche active";
        btnAnn.addEventListener("click", async () => {
          try {
            let r = await appeler({ action: "admin_annoncer_tache", collaborateur_id: c.id });
            if (!r.envoye && r.raison === "déjà annoncée") {
              if (!window.confirm(`La tâche « ${r.titre} » a déjà été annoncée à ${c.nom}. La réannoncer ?`)) return;
              r = await appeler({ action: "admin_annoncer_tache", collaborateur_id: c.id, forcer: true });
            }
            afficher(r.envoye ? `Courriel envoyé à ${c.nom} : « ${r.titre} ».` : `Rien envoyé (${r.raison || "raison inconnue"}).`, !r.envoye);
          } catch (err) {
            afficher(err.message, true);
          }
        });
        tdAct.appendChild(document.createTextNode(" "));
        tdAct.appendChild(btnAnn);
        tr.appendChild(tdAct);
        tbCollabs.appendChild(tr);
      }

      tbTaches.textContent = "";
      const libStatut = { a_faire: "À faire", en_cours: "En cours", termine: "Terminé" };
      for (const t of taches) {
        const tr = document.createElement("tr");
        const nomCollab = parId[t.collaborateur_id]?.nom || "—";
        // Ordre de la tâche, et laquelle est « active » (la seule visible par la personne) : la première non approuvée.
        const siennes = taches.filter((x) => x.collaborateur_id === t.collaborateur_id && x.points == null)
          .sort((a, b) => (a.ordre || 0) - (b.ordre || 0) || String(a.cree_le).localeCompare(String(b.cree_le)));
        const etat = t.points != null ? "" : (siennes[0] && siennes[0].id === t.id ? " · ACTIVE" : " · en attente");
        for (const v of [nomCollab, "#" + (t.ordre || 0) + " " + t.titre, t.priorite, (libStatut[t.statut] || t.statut) + etat]) {
          const td = document.createElement("td");
          td.textContent = v;
          tr.appendChild(td);
        }
        // Approbation : seulement pour une tâche terminée. Le propriétaire choisit 1, 2 ou 3 points selon la taille.
        const tdApp = document.createElement("td");
        if (t.statut !== "termine") {
          tdApp.textContent = "—";
        } else if (t.points) {
          tdApp.textContent = "Approuvée · " + t.points + " pt" + (t.points > 1 ? "s" : "") + " ";
          const btnRetirer = document.createElement("button");
          btnRetirer.type = "button";
          btnRetirer.className = "bouton bouton-contour-clair bouton-petit";
          btnRetirer.textContent = "Retirer";
          btnRetirer.addEventListener("click", async () => {
            try {
              await appeler({ action: "admin_approuver_tache", id: t.id, points: 0 });
              await charger();
            } catch (err) {
              afficher(err.message, true);
            }
          });
          tdApp.appendChild(btnRetirer);
        } else {
          const sel = document.createElement("select");
          sel.setAttribute("aria-label", "Points de la tâche");
          for (const [v, lib] of [["1", "1 point (petite)"], ["2", "2 points (moyenne)"], ["3", "3 points (grosse)"]]) {
            const o = document.createElement("option");
            o.value = v;
            o.textContent = lib;
            sel.appendChild(o);
          }
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "bouton bouton-jaune bouton-petit";
          btn.textContent = "Approuver";
          btn.addEventListener("click", async () => {
            btn.disabled = true;
            try {
              await appeler({ action: "admin_approuver_tache", id: t.id, points: Number(sel.value) });
              await charger();
            } catch (err) {
              afficher(err.message, true);
              btn.disabled = false;
            }
          });
          tdApp.appendChild(sel);
          tdApp.appendChild(btn);
        }
        tr.appendChild(tdApp);
        tbTaches.appendChild(tr);
      }

      // Contributions hors tâche : même approbation 1/2/3 points qu'une tâche.
      if (tbContribs) {
        tbContribs.textContent = "";
        const libType = { pull_request: "Pull request", journal: "Journal" };
        for (const k of d.contributions || []) {
          const tr = document.createElement("tr");
          const tdTitre = document.createElement("td");
          if (k.reference && /^https:\/\//.test(k.reference)) {
            const a = document.createElement("a");
            a.href = k.reference;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.textContent = k.titre;
            tdTitre.appendChild(a);
          } else {
            tdTitre.textContent = k.titre + (k.reference ? " (" + k.reference + ")" : "");
          }
          for (const v of [parId[k.collaborateur_id]?.nom || "—", libType[k.type] || k.type]) {
            const td = document.createElement("td");
            td.textContent = v;
            tr.appendChild(td);
          }
          tr.appendChild(tdTitre);
          const tdApp = document.createElement("td");
          const agir = (corps, btn) => async () => {
            if (btn) btn.disabled = true;
            try {
              await appeler(corps());
              await charger();
            } catch (err) {
              afficher(err.message, true);
              if (btn) btn.disabled = false;
            }
          };
          if (k.points) {
            tdApp.textContent = "Approuvée · " + k.points + " pt" + (k.points > 1 ? "s" : "") + " ";
            const b = document.createElement("button");
            b.type = "button";
            b.className = "bouton bouton-contour-clair bouton-petit";
            b.textContent = "Retirer";
            b.addEventListener("click", agir(() => ({ action: "admin_approuver_contribution", id: k.id, points: 0 }), b));
            tdApp.appendChild(b);
          } else {
            const sel = document.createElement("select");
            sel.setAttribute("aria-label", "Points de la contribution");
            for (const [v, lib] of [["1", "1 point (petite)"], ["2", "2 points (moyenne)"], ["3", "3 points (grosse)"]]) {
              const o = document.createElement("option");
              o.value = v;
              o.textContent = lib;
              sel.appendChild(o);
            }
            const b = document.createElement("button");
            b.type = "button";
            b.className = "bouton bouton-jaune bouton-petit";
            b.textContent = "Approuver";
            b.addEventListener("click", agir(() => ({ action: "admin_approuver_contribution", id: k.id, points: Number(sel.value) }), b));
            const bs = document.createElement("button");
            bs.type = "button";
            bs.className = "bouton bouton-contour-clair bouton-petit";
            bs.textContent = "Supprimer";
            bs.addEventListener("click", agir(() => ({ action: "admin_supprimer_contribution", id: k.id }), bs));
            tdApp.appendChild(sel);
            tdApp.appendChild(b);
            tdApp.appendChild(document.createTextNode(" "));
            tdApp.appendChild(bs);
          }
          tr.appendChild(tdApp);
          tbContribs.appendChild(tr);
        }
      }

      if (tbHistorique) {
        tbHistorique.textContent = "";
        const hist = d.historique || [];
        const libType = { journal: "Avancée", vision: "Vision", tache: "Tâche", connexion: "Connexion" };
        for (const h of hist) {
          const tr = document.createElement("tr");
          const nomCollab = parId[h.collaborateur_id]?.nom || "—";
          for (const v of [h.jour || "—", nomCollab, libType[h.type] || h.type, h.contenu]) {
            const td = document.createElement("td");
            td.textContent = v;
            tr.appendChild(td);
          }
          const tdVal = document.createElement("td");
          const btnVal = document.createElement("button");
          btnVal.type = "button";
          btnVal.className = "bouton bouton-contour-clair bouton-petit";
          btnVal.textContent = h.valide ? "Validé ✅" : "En attente";
          btnVal.addEventListener("click", async () => {
            try {
              await appeler({ action: "admin_valider_entree", id: h.id, valide: !h.valide });
              await charger();
            } catch (err) {
              afficher(err.message, true);
            }
          });
          tdVal.appendChild(btnVal);
          tr.appendChild(tdVal);
          tbHistorique.appendChild(tr);
        }
      }
    } catch {
      // Silencieux avant connexion admin
    }
  }

  formCollab.addEventListener("submit", async (e) => {
    e.preventDefault();
    afficher("", false);
    try {
      const res = await appeler({
        action: "admin_creer_collaborateur",
        courriel: formCollab.courriel.value,
        nom: formCollab.nom.value,
        pseudo_github: formCollab.pseudo_github.value,
        role: formCollab.role.value,
      });
      formCollab.reset();
      if (res.mot_de_passe_temporaire) {
        afficher(
          `Accès créé pour ${res.collaborateur.courriel} ! Mot de passe temporaire (à copier maintenant, affiché une seule fois) : ${res.mot_de_passe_temporaire}`,
          false,
        );
      } else {
        afficher(`Collaborateur ${res.collaborateur.courriel} mis à jour (compte Auth déjà existant).`, false);
      }
      await charger();
    } catch (err) {
      afficher(err.message, true);
    }
  });

  formTache.addEventListener("submit", async (e) => {
    e.preventDefault();
    afficher("", false);
    try {
      await appeler({
        action: "admin_creer_tache",
        collaborateur_id: formTache.collaborateur_id.value,
        titre: formTache.titre.value,
        description: formTache.description.value,
        priorite: formTache.priorite.value,
      });
      formTache.reset();
      afficher("Tâche assignée avec succès.", false);
      await charger();
    } catch (err) {
      afficher(err.message, true);
    }
  });

  if (formContrib) {
    formContrib.addEventListener("submit", async (e) => {
      e.preventDefault();
      afficher("", false);
      try {
        await appeler({
          action: "admin_creer_contribution",
          collaborateur_id: document.getElementById("contrib-collab").value,
          type: document.getElementById("contrib-type").value,
          titre: document.getElementById("contrib-titre").value,
          reference: document.getElementById("contrib-ref").value,
        });
        formContrib.reset();
        afficher("Contribution ajoutée, en attente d'approbation.", false);
        await charger();
      } catch (err) {
        afficher(err.message, true);
      }
    });
  }

  document.querySelector('.admin-nav a[data-vers="equipe"]')?.addEventListener("click", () => {
    charger();
  });
  if (location.hash === "#equipe") setTimeout(charger, 800);
})();
