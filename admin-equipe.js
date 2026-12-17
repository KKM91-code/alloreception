// Gestion de l'onglet Équipe dans admin.html (isolé de admin.js pour ne rien casser)
(function () {
  "use strict";

  const cfg = window.ALLO_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || !window.supabase) return;

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const URL_FN = `${cfg.SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/collaborateurs`;

  const msg = document.getElementById("eq-admin-msg");
  const formCollab = document.getElementById("form-admin-creer-collab");
  const formTache = document.getElementById("form-admin-creer-tache");
  const selCollab = document.getElementById("eq-admin-select-collab");
  const tbCollabs = document.getElementById("eq-admin-liste-collabs");
  const tbTaches = document.getElementById("eq-admin-liste-taches");
  const tbHistorique = document.getElementById("eq-admin-liste-historique");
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
        "apikey": cfg.SUPABASE_ANON_KEY,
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
      for (const c of collabs) {
        const opt = document.createElement("option");
        opt.value = c.id;
        opt.textContent = `${c.nom} (${c.courriel})`;
        selCollab.appendChild(opt);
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
        const tdEnt = document.createElement("td");
        const btnEnt = document.createElement("button");
        btnEnt.type = "button";
        btnEnt.className = "bouton bouton-contour-clair bouton-petit";
        btnEnt.textContent = c.entente_signee ? "Signée ✅" : "En attente";
        btnEnt.addEventListener("click", async () => {
          try {
            await appeler({ action: "admin_maj_collaborateur", id: c.id, entente_signee: !c.entente_signee });
            await charger();
          } catch (err) {
            afficher(err.message, true);
          }
        });
        tdEnt.appendChild(btnEnt);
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
        tr.appendChild(tdAct);
        tbCollabs.appendChild(tr);
      }

      tbTaches.textContent = "";
      const libStatut = { a_faire: "À faire", en_cours: "En cours", termine: "Terminé" };
      for (const t of taches) {
        const tr = document.createElement("tr");
        const nomCollab = parId[t.collaborateur_id]?.nom || "—";
        for (const v of [nomCollab, t.titre, t.priorite, libStatut[t.statut] || t.statut]) {
          const td = document.createElement("td");
          td.textContent = v;
          tr.appendChild(td);
        }
        tbTaches.appendChild(tr);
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

  document.querySelector('.admin-nav a[data-vers="equipe"]')?.addEventListener("click", () => {
    charger();
  });
  if (location.hash === "#equipe") setTimeout(charger, 800);
})();
