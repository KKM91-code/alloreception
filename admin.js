// ===== Page d'administration Allo Réception (admin.html) =====
// Les données viennent de la fonction serveur « admin-clients », qui vérifie que le compte
// connecté est bien l'administrateur. Tout autre visiteur est renvoyé vers la page de connexion.
(function () {
  var C = window.ALLO_CONFIG || {};
  var zoneMsg = document.getElementById("message");
  function message(texte, type) {
    zoneMsg.textContent = texte || "";
    zoneMsg.className = "message" + (type ? " message-" + type : "");
    zoneMsg.hidden = !texte;
  }
  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function tel(n) {
    var m = String(n || "").match(/^\+1(\d{3})(\d{3})(\d{4})$/);
    return m ? "+1 " + m[1] + " " + m[2] + "-" + m[3] : (n || "—");
  }
  function versConnexion() { location.replace("connexion.html?retour=admin.html"); }

  if (!window.supabase || !C.supabaseUrl) { versConnexion(); return; }
  var sb = window.supabase.createClient(C.supabaseUrl, C.supabaseCleAnon);

  async function charger() {
    var s = (await sb.auth.getSession()).data.session;
    if (!s) return versConnexion();
    var aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!aal.data || aal.data.currentLevel !== "aal2") return versConnexion();
    // Loi 25 : traitement forcé au Canada
    var r = await sb.functions.invoke("admin-clients?forceFunctionRegion=ca-central-1", { body: {} });
    if (r.error) {
      var statut = r.error.context && r.error.context.status;
      if (statut === 401 || statut === 403) { await sb.auth.signOut(); return versConnexion(); }
      return message("Impossible de charger les clients. Réessayez dans un instant.", "erreur");
    }
    afficher(r.data);
  }

  function afficher(d) {
    var liste = d.clients || [];
    var nb = function (code) { return liste.filter(function (c) { return c.statut_code === code; }).length; };
    document.getElementById("a-total").textContent = liste.length;
    document.getElementById("a-actifs").textContent = nb("actif");
    document.getElementById("a-essais").textContent = nb("essai");
    document.getElementById("a-appels").textContent = liste.reduce(function (t, c) { return t + c.appels_ce_mois; }, 0);
    var corps = document.getElementById("liste-clients");
    corps.innerHTML = liste.length ? liste.map(function (c) {
      var date = c.inscrit_le ? new Date(c.inscrit_le).toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" }) : "—";
      return "<tr>" +
        '<th scope="row">' + esc(c.nom) + "</th>" +
        "<td>" + esc(c.courriel) + "</td>" +
        "<td>" + esc(c.forfait) +
          (c.statut_code === "gratuit"
            ? (c.bonus_accorde ? '<br><span class="etat-pastille">Bonus accordé ✅</span>'
              : '<br><button type="button" class="bouton bouton-contour-clair bouton-petit bouton-bonus" data-id="' + esc(c.id) + '">Accorder le bonus</button>')
            : "") + "</td>" +
        '<td><span class="pastille-statut statut-' + esc(c.statut_code) + '">' + esc(c.statut) + "</span></td>" +
        "<td>" + esc(date) + "</td>" +
        (c.numero ? '<td class="mono">' + esc(tel(c.numero)) + "</td>"
          : c.en_attente ? '<td><span class="etat-pastille pastille-attention">En attente</span>' +
              '<span class="attente-raison">' + esc(c.attente_raison || "") + "</span>" +
              '<button type="button" class="bouton bouton-contour-clair bouton-petit bouton-numero" data-id="' + esc(c.id) + '">Créer le numéro</button></td>'
          : '<td class="mono">' + esc(c.installation_complete ? "—" : "à installer") + "</td>") +
        "<td>" + esc(c.appels_ce_mois) + "</td>" +
        "<td>" + (c.stripe_url ? '<button type="button" class="bouton bouton-contour-clair bouton-petit bouton-stripe" data-idx="' + esc(liste.indexOf(c)) + '">Ouvrir</button>' : "—") + "</td>" +
        "</tr>";
    }).join("") : '<tr><td colspan="8" class="vide-admin">Aucun client pour l\'instant.</td></tr>';
    var dlgStripe = document.getElementById("dialog-stripe");
    if (dlgStripe) {
      var btnFermer = document.getElementById("fermer-stripe");
      if (btnFermer && !btnFermer.dataset.ok) {
        btnFermer.dataset.ok = "1";
        btnFermer.addEventListener("click", function () { dlgStripe.close(); });
      }
      corps.querySelectorAll(".bouton-stripe").forEach(function (b) {
        b.addEventListener("click", function () {
          var c = liste[Number(b.getAttribute("data-idx"))];
          if (!c) return;
          document.getElementById("stripe-titre").textContent = c.nom || "Client";
          var cid = (c.stripe_url || "").split("/customers/")[1] || "—";
          document.getElementById("stripe-details").innerHTML =
            "<div><strong>Courriel :</strong> " + esc(c.courriel) + "</div>" +
            "<div><strong>Forfait :</strong> " + esc(c.forfait) + "</div>" +
            "<div><strong>Statut :</strong> " + esc(c.statut) + "</div>" +
            "<div><strong>Numéro :</strong> " + esc(tel(c.numero)) + "</div>" +
            "<div><strong>Appels ce mois :</strong> " + esc(c.appels_ce_mois) + "</div>" +
            '<div><strong>ID client Stripe :</strong> <span class="mono">' + esc(cid) + "</span></div>";
          document.getElementById("stripe-lien-zone").innerHTML =
            /^https:\/\/dashboard\.stripe\.com\//.test(c.stripe_url || "") ? 'Note : Stripe bloque l\'affichage intégré ; <a href="' + esc(c.stripe_url) + '" target="_blank" rel="noopener">ouvrir quand même dans Stripe ↗</a>' : "";
          dlgStripe.showModal();
        });
      });
    }
    // Campagne bonus : 6 appels de 2 min, une seule fois par compte, 10 comptes au maximum, jusqu'au 30 décembre 2026
    corps.querySelectorAll(".bouton-bonus").forEach(function (b) {
      b.addEventListener("click", async function () {
        if (b.disabled) return;
        if (!window.confirm("Accorder 6 appels bonus de 2 minutes à ce compte ? (une seule fois par compte, 10 comptes au maximum)")) return;
        b.disabled = true; b.textContent = "Envoi…";
        var resultat;
        try {
          var r = await sb.functions.invoke("admin-clients?forceFunctionRegion=ca-central-1", { body: { action: "accorder_bonus", id: b.getAttribute("data-id") } });
          var d2 = r.data || {};
          resultat = (r.error || !d2.message) ? ["Le bonus n'a pas pu être accordé. Réessayez dans un instant.", "erreur"] : [d2.message, d2.ok ? "succes" : "erreur"];
        } catch (e) {
          resultat = ["Le bonus n'a pas pu être accordé. Réessayez dans un instant.", "erreur"];
        }
        await charger().catch(function () {});
        message(resultat[0], resultat[1]);
      });
    });
    // Bouton « Créer le numéro » d'un client en attente (un seul envoi à la fois)
    corps.querySelectorAll(".bouton-numero").forEach(function (b) {
      b.addEventListener("click", async function () {
        if (b.disabled) return;
        b.disabled = true; b.textContent = "Création…";
        var resultat;
        try {
          var r = await sb.functions.invoke("admin-installer?forceFunctionRegion=ca-central-1", { body: { entreprise_id: b.getAttribute("data-id") } });
          var d2 = r.data || {};
          resultat = (r.error || !d2.ok)
            ? ["Le numéro n'a pas pu être créé : " + (d2.raison || "erreur du serveur") + " Réglez la cause, puis réessayez.", "erreur"]
            : ["Numéro créé : " + tel(d2.numero) + ". Le client a reçu le courriel « Votre réceptionniste est prête ».", "succes"];
        } catch (e) {
          resultat = ["Le numéro n'a pas pu être créé. Réessayez dans un instant.", "erreur"];
        }
        await charger().catch(function () {});
        message(resultat[0], resultat[1]);
        chargerEtat();
      });
    });
    document.getElementById("a-maj").textContent = "Mis à jour le " + new Date(d.genere_le).toLocaleString("fr-CA", { dateStyle: "medium", timeStyle: "short" });
    message("");
    document.getElementById("admin").hidden = false;
  }

  // ----- État du système en direct (fonction serveur « etat-systeme », lecture seule) -----
  var ETATS = { ok: "OK", attention: "À surveiller", panne: "En panne", inconnu: "À vérifier" };
  var ORDRE = { panne: 0, attention: 1, inconnu: 2, ok: 3 };
  var enCoursEtat = false;
  var cacheEtat = [];
  var filtreEtat = "tous";
  function rendreEtatListe() {
    var liste = document.getElementById("etat-liste");
    if (!liste) return;
    var items = cacheEtat.filter(function (x) {
      if (filtreEtat === "tous") return true;
      if (filtreEtat === "attention") return x.etat === "attention" || x.etat === "inconnu";
      return x.etat === filtreEtat;
    });
    if (!items.length) {
      liste.innerHTML = '<li class="etat-ligne etat-ok"><div class="etat-texte"><strong>Aucun service dans cette catégorie</strong><span>Tout est calme pour ce filtre.</span></div></li>';
      return;
    }
    liste.innerHTML = items.map(function (x) {
      return '<li class="etat-ligne etat-' + esc(x.etat) + '">' +
        '<div class="etat-ligne-haut"><strong>' + esc(x.service) + '</strong><span class="etat-pastille">' + esc(ETATS[x.etat] || x.etat) + "</span></div>" +
        '<div class="etat-texte"><span>' + esc(x.resume) + "</span>" +
        (x.action ? "<em>À faire : " + esc(x.action) + "</em>" : "") + "</div></li>";
    }).join("");
  }
  (function () {
    var barre = document.getElementById("etat-filtres");
    if (!barre) return;
    barre.querySelectorAll(".etat-filtre-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        filtreEtat = btn.getAttribute("data-filtre") || "tous";
        barre.querySelectorAll(".etat-filtre-btn").forEach(function (b) { b.classList.toggle("actif", b === btn); });
        rendreEtatListe();
      });
    });
  })();
  async function chargerEtat() {
    if (enCoursEtat) return;
    enCoursEtat = true;
    var liste = document.getElementById("etat-liste");
    var maj = document.getElementById("etat-maj");
    maj.textContent = "Vérification en cours…";
    liste.setAttribute("aria-busy", "true");
    try {
      var r = await sb.functions.invoke("etat-systeme?forceFunctionRegion=ca-central-1", { body: {} });
      if (r.error) {
        var statut = r.error.context && r.error.context.status;
        if (statut === 401 || statut === 403) { await sb.auth.signOut(); return versConnexion(); }
        maj.textContent = "Impossible de vérifier l'état du système pour l'instant. Réessayez avec « Actualiser ».";
        return;
      }
      var v = ((r.data && r.data.verifications) || []).slice();
      v.sort(function (a, b) { return (a.etat in ORDRE ? ORDRE[a.etat] : 4) - (b.etat in ORDRE ? ORDRE[b.etat] : 4); });
      cacheEtat = v;
      var pannes = v.filter(function (x) { return x.etat === "panne"; }).length;
      var attentions = v.filter(function (x) { return x.etat === "attention" || x.etat === "inconnu"; }).length;
      var oks = v.filter(function (x) { return x.etat === "ok"; }).length;
      if (document.getElementById("sys-total")) document.getElementById("sys-total").textContent = String(v.length);
      if (document.getElementById("sys-ok")) document.getElementById("sys-ok").textContent = String(oks);
      if (document.getElementById("sys-attention")) document.getElementById("sys-attention").textContent = String(attentions);
      if (document.getElementById("sys-panne")) document.getElementById("sys-panne").textContent = String(pannes);
      rendreEtatListe();
      maj.textContent = (pannes ? pannes + " service(s) en panne · " : "Aucune panne · ") +
        "vérifié le " + new Date(r.data.genere_le).toLocaleString("fr-CA", { dateStyle: "medium", timeStyle: "short" });
    } catch (e) {
      maj.textContent = "Impossible de vérifier l'état du système pour l'instant. Réessayez avec « Actualiser ».";
    } finally {
      enCoursEtat = false;
      liste.removeAttribute("aria-busy");
    }
  }

  // ----- Tableau de bord : travaux, tâches, comptes à payer, évolution (fonction « admin-tableau ») -----
  var TB = { travaux: [], taches: [], couts: [], historique: [] };
  var MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  function jour(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? (+m[3]) + " " + MOIS[+m[2] - 1] + " " + m[1] : (iso || "");
  }
  function pastille(texte, classe) { return '<span class="etat-pastille ' + classe + '">' + esc(texte) + "</span>"; }
  function ligneVide(n, texte) { return '<tr><td colspan="' + n + '" class="vide-admin">' + esc(texte) + "</td></tr>"; }
  var COLONNES = [["Réalisé", "realise"], ["En cours", "en-cours"], ["À faire", "a-faire"], ["Non réalisé", "non-realise"]];

  function afficherTravaux() {
    var t = TB.travaux, domaine = document.getElementById("tb-domaine").value;
    var compte = function (s) { return t.filter(function (r) { return r.statut === s; }).length; };
    var total = t.length || 1, r = compte("Réalisé");
    document.getElementById("tb-avancement").textContent = Math.round(r / total * 100) + " % des travaux sont réalisés : " +
      r + " réalisés, " + compte("En cours") + " en cours, " + compte("À faire") + " à faire et " + compte("Non réalisé") + " non réalisés (refusés, abandonnés ou remplacés).";
    document.getElementById("tb-barre").innerHTML = COLONNES.map(function (c) {
      return '<span class="barre-' + c[1] + '" style="width:' + (compte(c[0]) / total * 100) + '%"></span>';
    }).join("");
    COLONNES.forEach(function (c) {
      var rows = t.filter(function (x) { return x.statut === c[0] && (!domaine || x.domaine === domaine); });
      if (c[0] === "Réalisé" || c[0] === "Non réalisé") rows.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      document.getElementById("tb-n-" + c[1]).textContent = compte(c[0]);
      document.getElementById("tb-col-" + c[1]).innerHTML = rows.length ? rows.map(function (x) {
        return '<li class="admin-carte"><strong>' + esc(x.travail) + "</strong><span>" +
          esc([x.domaine, x.date ? jour(x.date) : "", x.qui].filter(Boolean).join(" · ")) + "</span>" +
          (x.note ? "<em>" + esc(x.note) + "</em>" : "") + "</li>";
      }).join("") : '<li class="admin-carte"><span>Rien dans ce domaine.</span></li>';
    });
  }

  function afficherTaches() {
    var p = document.getElementById("tb-priorite").value, q = document.getElementById("tb-qui").value;
    var ordre = { "Urgent": 0, "Important": 1, "Plus tard": 2 };
    var classe = { "Urgent": "pastille-panne", "Important": "pastille-attention", "Plus tard": "pastille-inconnu" };
    var rows = TB.taches.filter(function (r) { return (!p || r.priorite === p) && (!q || String(r.qui).indexOf(q) !== -1); })
      .sort(function (a, b) { return (a.priorite in ordre ? ordre[a.priorite] : 3) - (b.priorite in ordre ? ordre[b.priorite] : 3); });
    document.getElementById("tb-taches").innerHTML = rows.length ? rows.map(function (r) {
      return "<tr><td>" + pastille(r.priorite, classe[r.priorite] || "pastille-inconnu") + '</td><th scope="row">' + esc(r.tache) + "</th><td>" +
        esc(r.pourquoi || "—") + "</td><td>" + esc(r.qui || "—") + "</td><td>" + esc(/^\d{4}-\d{2}-\d{2}$/.test(r.echeance || "") ? jour(r.echeance) : (r.echeance || "—")) +
        "</td><td>" + esc(r.etat || "—") + "</td></tr>";
    }).join("") : ligneVide(6, "Aucune tâche pour ce choix.");
  }

  function afficherCouts() {
    var prix = function (v) {
      if (v === null || v === undefined || v === "") return "À vérifier";
      v = +v; return v === 0 ? "0 $" : v.toLocaleString("fr-CA", { maximumFractionDigits: v < 1 ? 4 : 2, minimumFractionDigits: v < 1 ? 0 : 2 }) + " $";
    };
    var classe = function (s) { return /^Gratuit/.test(s) ? "pastille-ok" : s === "À activer" ? "pastille-attention" : "pastille-inconnu"; };
    document.getElementById("tb-couts").innerHTML = TB.couts.length ? TB.couts.map(function (r) {
      return '<tr><th scope="row">' + esc(r.service) + "</th><td>" + esc(r.poste) + "</td><td>" + esc(r.base) + '</td><td class="mono">' +
        esc(prix(r.prix_usd)) + "</td><td>" + pastille(r.statut, classe(r.statut)) + "</td><td>" + esc(r.note || "—") + "</td></tr>";
    }).join("") : ligneVide(6, "Aucune donnée.");
  }

  function afficherEvolution() {
    var h = TB.historique, parJour = {};
    h.forEach(function (r) { (parJour[r.date] = parJour[r.date] || { Site: 0, Serveur: 0 })[r.partie] = (parJour[r.date][r.partie] || 0) + 1; });
    var jours = Object.keys(parJour).sort(), max = 1;
    jours.forEach(function (d) { max = Math.max(max, parJour[d].Site + parJour[d].Serveur); });
    var g = 14, larg = 54, L = Math.max(640, jours.length * larg + g * 2), H = 236, b = 36;
    var svg = '<svg viewBox="0 0 ' + L + " " + H + '" style="width:' + L + 'px;min-width:100%;height:auto;display:block" role="img" aria-label="Changements publiés par jour, site et serveur">';
    jours.forEach(function (d, i) {
      var x = g + i * larg + 10, w = larg - 20, s = parJour[d].Site, v = parJour[d].Serveur;
      var hs = s / max * (H - b - 28), hv = v / max * (H - b - 28), y0 = H - b;
      svg += '<rect class="barre-serveur" rx="3" x="' + x + '" y="' + (y0 - hv) + '" width="' + w + '" height="' + hv + '"><title>' + esc(jour(d)) + " : " + v + " serveur</title></rect>";
      svg += '<rect class="barre-site" rx="3" x="' + x + '" y="' + (y0 - hv - hs) + '" width="' + w + '" height="' + hs + '"><title>' + esc(jour(d)) + " : " + s + " site</title></rect>";
      svg += '<text class="graphe-total" x="' + (x + w / 2) + '" y="' + (y0 - hv - hs - 7) + '">' + (s + v) + "</text>";
      svg += '<text class="graphe-axe" font-size="11" x="' + (x + w / 2) + '" y="' + (H - 12) + '">' + esc(jour(d).replace(/ \d{4}$/, "")) + "</text>";
    });
    document.getElementById("tb-graphe").innerHTML = jours.length ? '<div style="overflow-x:auto;padding-bottom:6px">' + svg + "</svg></div>" : '<p class="vide-admin">Aucune publication.</p>';
    document.getElementById("tb-historique").innerHTML = h.length ? h.map(function (r) {
      return '<tr><td class="nowrap">' + esc(jour(r.date)) + '</td><td class="nowrap">' + esc(r.heure) + "</td><td>" + esc(r.partie) + "</td><td>" + esc(r.changement) + "</td></tr>";
    }).join("") : ligneVide(4, "Aucune publication.");
  }

  var enCoursTb = false;
  async function chargerTableau() {
    if (enCoursTb) return;
    enCoursTb = true;
    var err = document.getElementById("tb-erreur");
    try {
      var r = await sb.functions.invoke("admin-tableau?forceFunctionRegion=ca-central-1", { body: {} });
      if (r.error) {
        var statut = r.error.context && r.error.context.status;
        if (statut === 401 || statut === 403) { await sb.auth.signOut(); return versConnexion(); }
        err.textContent = "Impossible de charger les travaux, tâches et comptes à payer. Réessayez avec « Actualiser »."; err.hidden = false;
        return;
      }
      err.hidden = true;
      var d = (r.data && r.data.documents) || {};
      ["travaux", "taches", "couts", "historique"].forEach(function (k) { TB[k] = (d[k] && d[k].rows) || []; });
      TB.historique.sort(function (a, b) { return (b.date + b.heure).localeCompare(a.date + a.heure); });
      var sel = document.getElementById("tb-domaine"), choix = sel.value;
      var domaines = TB.travaux.map(function (x) { return x.domaine; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).sort(function (a, b) { return a.localeCompare(b, "fr"); });
      sel.innerHTML = '<option value="">Tous</option>' + domaines.map(function (x) { return "<option>" + esc(x) + "</option>"; }).join("");
      sel.value = domaines.indexOf(choix) !== -1 ? choix : "";
      afficherTravaux(); afficherTaches(); afficherCouts(); afficherEvolution();
      var dates = Object.keys(d).map(function (k) { return d[k].maj_le; }).filter(Boolean).sort();
      document.getElementById("tb-maj").textContent = dates.length ?
        "Travaux, tâches et comptes mis à jour par Claude le " + new Date(dates[dates.length - 1]).toLocaleString("fr-CA", { dateStyle: "medium", timeStyle: "short" }) + "." : "";
    } catch (e) {
      err.textContent = "Impossible de charger les travaux, tâches et comptes à payer. Réessayez avec « Actualiser »."; err.hidden = false;
    } finally {
      enCoursTb = false;
    }
  }
  document.getElementById("tb-domaine").addEventListener("change", afficherTravaux);
  document.getElementById("tb-priorite").addEventListener("change", afficherTaches);
  document.getElementById("tb-qui").addEventListener("change", afficherTaches);

  // ----- Visiteurs du site (GoatCounter) -----
  async function chargerVisiteurs() {
    var totalEl = document.getElementById("v-total");
    var corps = document.getElementById("liste-visiteurs");
    var info = document.getElementById("v-info");
    if (!totalEl || !corps || !C.goatcounterCode || C.goatcounterCode === "A_REMPLACER") return;
    info.hidden = true;
    var base = "https://" + encodeURIComponent(C.goatcounterCode) + ".goatcounter.com/counter/";
    var pages = [
      { chemin: "/", nom: "Accueil (/)" },
      { chemin: "/index.html", nom: "Accueil (/index.html)" },
      { chemin: "/solution.html", nom: "Solution" },
      { chemin: "/forfaits.html", nom: "Forfaits" },
      { chemin: "/videos.html", nom: "Vidéos" },
      { chemin: "/faq.html", nom: "FAQ" },
      { chemin: "/contact.html", nom: "Contact" }
    ];
    async function lireCompteur(c) {
      var r = await fetch(base + encodeURIComponent(c) + ".json");
      if (!r.ok) throw new Error(String(r.status));
      var d = await r.json();
      return d && d.count ? String(d.count) : "0";
    }
    try {
      totalEl.textContent = await lireCompteur("TOTAL");
      var lignes = await Promise.all(pages.map(async function (p) {
        try { return { nom: p.nom, count: await lireCompteur(p.chemin) }; }
        catch (e) { return { nom: p.nom, count: "0" }; }
      }));
      corps.innerHTML = lignes.map(function (l) {
        return "<tr><td>" + esc(l.nom) + "</td><td><strong>" + esc(l.count) + "</strong></td></tr>";
      }).join("");
    } catch (e) {
      totalEl.textContent = "—";
      corps.innerHTML = "";
      info.textContent = "Activez « Allow adding visitor counts on your website » dans GoatCounter → Settings → Main pour afficher les chiffres ici.";
      info.hidden = false;
    }
  }

  // ----- Une page par titre : le menu montre une seule section à la fois (rien n'est supprimé) -----
  var PAGES = ["systeme", "pilote", "jumeau", "clients", "prospects", "visiteurs", "travaux", "a-realiser", "comptes", "evolution", "equipe"];
  function montrerPage(nom, garderPosition) {
    if (PAGES.indexOf(nom) === -1) nom = "systeme";
    document.querySelectorAll(".admin-page").forEach(function (el) { el.hidden = el.getAttribute("data-page") !== nom; });
    document.querySelectorAll(".admin-nav a").forEach(function (a) {
      if (a.getAttribute("data-vers") === nom) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (location.hash !== "#" + nom) history.replaceState(null, "", "#" + nom);
    if (!garderPosition) {
      var nav = document.querySelector(".admin-nav");
      if (nav && nav.getBoundingClientRect().top < 0) window.scrollTo(0, nav.getBoundingClientRect().top + window.scrollY - 90);
    }
  }
  document.querySelectorAll(".admin-nav a").forEach(function (a) {
    a.addEventListener("click", function (ev) { ev.preventDefault(); montrerPage(a.getAttribute("data-vers")); });
  });
  window.addEventListener("hashchange", function () { montrerPage(location.hash.slice(1)); });
  montrerPage(location.hash.slice(1), true);

  var PROSPECTS = [];
  var prospectionActive = true;
  function majBoutonProspectionAuto() {
    var btn = document.getElementById("pr-toggle-auto");
    if (!btn) return;
    btn.textContent = prospectionActive ? "⏸ Pause la prospection" : "▶ Reprendre la prospection";
    btn.className = "bouton " + (prospectionActive ? "bouton-contour-clair" : "bouton-jaune") + " bouton-petit";
  }
  function messageProspect(p) {
    return "Bonjour l'équipe de " + p.nom + ",\n\n"
      + "Vous manquez parfois des appels quand vous êtes occupés avec un client ? "
      + "Allo Réception répond à vos appels et SMS 24/7, prend les rendez-vous directement dans Google Agenda et envoie les confirmations par texto.\n\n"
      + "Testez notre réceptionniste en direct au +1 782 223-3839 ou commencez gratuitement (3 appels gratuits de 3 min 20 s, sans carte) sur https://alloreception.ca.\n\n"
      + "Allo Réception · Ottawa-Gatineau · contact@alloreception.ca (répondez « non » pour ne plus être contacté).";
  }
  function afficherProspects() {
    var corps = document.getElementById("tb-prospects");
    if (!corps) return;
    var elFiltre = document.getElementById("pr-statut");
    var filtre = elFiltre ? elFiltre.value : "nouveau";
    var rows = PROSPECTS.filter(function (p) { return !filtre || p.statut === filtre; });
    if (!rows.length) {
      corps.innerHTML = ligneVide(5, filtre === "nouveau"
        ? "Tous les prospects ont été contactés ! Lancez une nouvelle recherche ci-dessus."
        : "Aucun prospect dans ce statut.");
      return;
    }
    corps.innerHTML = rows.map(function (p) {
      var contact = [
        p.telephone ? esc(p.telephone) : "",
        p.courriel ? '<a href="mailto:' + esc(p.courriel) + '">' + esc(p.courriel) + "</a>" : "",
        p.site_web && /^https?:\/\//i.test(p.site_web) ? '<a href="' + esc(p.site_web) + '" target="_blank" rel="noopener">Site</a>' : ""
      ].filter(Boolean).join("<br>") || "—";
      var sel = '<select data-pr-id="' + esc(p.id) + '">'
        + [["nouveau", "Nouveau"], ["contacte", "Contacté"], ["repondu", "Répondu"], ["desabonne", "Désabonné"], ["rejete", "Rejeté"], ["ignore", "Ignoré"]].map(function (o) {
          return '<option value="' + o[0] + '"' + (p.statut === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
        }).join("") + "</select>";
      var btnEnvoi = p.courriel && p.statut !== "desabonne"
        ? '<button type="button" class="bouton ' + (p.statut === "contacte" ? "bouton-contour-clair" : "bouton-jaune") + ' bouton-petit" data-envoyer="' + esc(p.id) + '">' + (p.statut === "contacte" ? "Envoyé ✓ (Renvoyer)" : "Envoyer courriel") + "</button> "
        : "";
      return "<tr><td><strong>" + esc(p.nom) + "</strong></td><td>" + esc(p.secteur) + "<br><span class=\"note-compte\">" + esc(p.ville) + "</span></td><td>" + contact + "</td><td>" + sel + "</td><td>" + btnEnvoi + "<button type=\"button\" class=\"bouton bouton-contour-clair bouton-petit\" data-copier=\"" + esc(p.id) + "\">Copier message</button></td></tr>";
    }).join("");
  }
  async function chargerProspects(action, extra) {
    var info = document.getElementById("pr-info");
    if (info && action === "rechercher") info.textContent = "Recherche en cours sur OpenStreetMap…";
    try {
      var r = await sb.functions.invoke("prospection?forceFunctionRegion=ca-central-1", { body: Object.assign({ action: action || "lister" }, extra || {}) });
      if (r.error) {
        var msg = "Erreur lors du chargement des prospects.";
        try { var ej = await r.error.context.json(); if (ej && ej.erreur) msg = ej.erreur; } catch (_) {}
        if (info) info.textContent = msg;
        return;
      }
      PROSPECTS = (r.data && r.data.prospects) || [];
      if (r.data && typeof r.data.prospection_active === "boolean") {
        prospectionActive = r.data.prospection_active;
        majBoutonProspectionAuto();
      }
      afficherProspects();
      var nbNouveaux = PROSPECTS.filter(function (x) { return x.statut === "nouveau"; }).length;
      var nbContactes = PROSPECTS.filter(function (x) { return x.statut === "contacte"; }).length;
      if (info) info.textContent = action === "rechercher"
        ? ((r.data.ajoutes || 0) + " nouvelle(s) entreprise(s) ajoutée(s) · " + nbNouveaux + " à contacter · " + nbContactes + " déjà contacté(s) masqué(s).")
        : (nbNouveaux + " prospect(s) à contacter · " + nbContactes + " déjà contacté(s) masqué(s).");
      if (!action && !PROSPECTS.length && !chargerProspects._autoLance) {
        chargerProspects._autoLance = true;
        chargerProspects("rechercher", { ville: "", secteur: "plombier_electricien" });
      }
    } catch (_) { if (info) info.textContent = "Prospection indisponible pour l'instant."; }
  }
  var VILLES_AUTO = ["Ottawa", "Gatineau", "Montréal", "Toronto"];
  var idxAuto = 0;
  var chkAuto = document.getElementById("pr-auto");
  if (chkAuto) {
    var sauveAuto = localStorage.getItem("allo_pr_auto");
    if (sauveAuto !== null) chkAuto.checked = sauveAuto === "1";
    chkAuto.addEventListener("change", function () { localStorage.setItem("allo_pr_auto", chkAuto.checked ? "1" : "0"); });
    setInterval(function () {
      if (!chkAuto.checked || document.getElementById("admin").hidden) return;
      var ville = VILLES_AUTO[idxAuto % VILLES_AUTO.length];
      idxAuto += 1;
      chargerProspects("rechercher", { ville: ville, secteur: "plombier_electricien" });
    }, 300000);
  }
  var btnRech = document.getElementById("pr-rechercher");
  if (btnRech) btnRech.addEventListener("click", function () {
    var vSaisie = ((document.getElementById("pr-ville") || {}).value || "").trim();
    if (!vSaisie) {
      vSaisie = VILLES_AUTO[idxAuto % VILLES_AUTO.length];
      idxAuto += 1;
    }
    chargerProspects("rechercher", {
      ville: vSaisie,
      secteur: (document.getElementById("pr-secteur") || {}).value,
    });
  });
  var selStatut = document.getElementById("pr-statut");
  if (selStatut) selStatut.addEventListener("change", afficherProspects);
  var btnToggleAuto = document.getElementById("pr-toggle-auto");
  if (btnToggleAuto) btnToggleAuto.addEventListener("click", async function () {
    btnToggleAuto.disabled = true;
    try {
      var r = await sb.functions.invoke("prospection?forceFunctionRegion=ca-central-1", {
        body: { action: "config", prospection_active: !prospectionActive },
      });
      if (!r.error && r.data && typeof r.data.prospection_active === "boolean") {
        prospectionActive = r.data.prospection_active;
        majBoutonProspectionAuto();
        var info = document.getElementById("pr-info");
        if (info) info.textContent = prospectionActive ? "Prospection automatique reprise." : "Prospection automatique mise en pause.";
      }
    } finally { btnToggleAuto.disabled = false; }
  });
  var tbPr = document.getElementById("tb-prospects");
  if (tbPr) {
    tbPr.addEventListener("change", async function (ev) {
      var el = ev.target;
      var id = el && el.getAttribute && el.getAttribute("data-pr-id");
      if (!id) return;
      await sb.functions.invoke("prospection?forceFunctionRegion=ca-central-1", { body: { action: "statut", id: id, statut: el.value } });
      var p = PROSPECTS.find(function (x) { return x.id === id; });
      if (p) p.statut = el.value;
      afficherProspects();
    });
    tbPr.addEventListener("click", async function (ev) {
      var btnEnv = ev.target.closest && ev.target.closest("[data-envoyer]");
      if (btnEnv) {
        var pEnv = PROSPECTS.find(function (x) { return x.id === btnEnv.getAttribute("data-envoyer"); });
        if (!pEnv) return;
        btnEnv.disabled = true;
        btnEnv.textContent = "Envoi…";
        var res = await sb.functions.invoke("prospection?forceFunctionRegion=ca-central-1", {
          body: {
            action: "envoyer",
            id: pEnv.id,
            sujet: "Ne manquez plus aucun appel chez " + pEnv.nom,
            texte: messageProspect(pEnv),
          },
        });
        if (res.error || !res.data || !res.data.ok) {
          btnEnv.disabled = false;
          btnEnv.textContent = "Erreur";
          return;
        }
        pEnv.statut = "contacte";
        afficherProspects();
        var infoEnv = document.getElementById("pr-info");
        if (infoEnv) infoEnv.textContent = "✓ Courriel envoyé à " + (res.data.courriel || pEnv.courriel) + " (" + pEnv.nom + ") depuis contact@alloreception.ca.";
        return;
      }
      var btn = ev.target.closest && ev.target.closest("[data-copier]");
      if (!btn) return;
      var p = PROSPECTS.find(function (x) { return x.id === btn.getAttribute("data-copier"); });
      if (!p || !navigator.clipboard) return;
      navigator.clipboard.writeText(messageProspect(p));
      btn.textContent = "Copié !";
      setTimeout(function () { btn.textContent = "Copier message"; }, 1500);
    });
  }

  var dernierJumeauData = null;
  // ----- Jumeau numérique commercial (Monte Carlo + Bandit Manchot en direct) -----
  async function chargerJumeau() {
    var err = document.getElementById("jm-err");
    if (!err) return;
    err.hidden = true;
    var maj = document.getElementById("jm-maj");
    if (maj) maj.textContent = "Simulation Monte Carlo (500 tirages) en cours…";
    try {
      var body = {
        prospects_jour: Number((document.getElementById("jm-prospects") || {}).value || 6),
        suivi_pct: Number((document.getElementById("jm-suivi") || {}).value || 80),
        ciblage_femmes_pct: Number((document.getElementById("jm-femmes") || {}).value || 55),
        vues_semaine: Number((document.getElementById("jm-vues") || {}).value || 4500),
        retention_3s: Number((document.getElementById("jm-ret") || {}).value || 35),
      };
      var r = await sb.functions.invoke("jumeau-commercial?forceFunctionRegion=ca-central-1", { body: body });
      if (r.error || !r.data) throw new Error((r.error && r.error.message) || "Réponse vide");
      var d = r.data, reel = d.reel || {}, mc = d.monte_carlo || {}, sat = reel.satisfaction_vocale || {}, churn = d.anti_churn || {};
      dernierJumeauData = d;
      var revAnnuelEstime = (reel.mrr_actuel || 0) * 12;
      var pctSeuilTps = Math.min(100, Math.round((revAnnuelEstime / 30000) * 100));
      document.getElementById("jm-reel").textContent = String(reel.clients_payants || 0) + " (" + String(reel.clients_gratuits_essai || 0) + " essais)";
      document.getElementById("jm-mrr-reel").textContent = "MRR : " + (reel.mrr_actuel || 0) + " $/mois · Anti-Churn : " + (churn.clients_a_risque || 0) + " à risque · Seuil TPS 30 k$ : " + pctSeuilTps + " %";
      document.getElementById("jm-prob").textContent = String(mc.probabilite_10_clients || 0) + " %";
      document.getElementById("jm-p50").textContent = "P10 : " + mc.clients_p10 + " · Médiane : " + mc.clients_p50 + " · P90 : " + mc.clients_p90 + " clients";
      document.getElementById("jm-jours").textContent = (mc.jour_1er_client ? "J" + mc.jour_1er_client : "—") + " / " + (mc.jour_10e_client ? "J" + mc.jour_10e_client : ">60 j");
      document.getElementById("jm-mrr-proj").textContent = "MRR projeté : " + (mc.mrr_p50 || 0) + " $/mois · ROI clients 30 j : " + (reel.valeur_roi_estimee_cad || 0) + " $";
      document.getElementById("jm-appels").textContent = String(reel.appels_30j || 0) + " (" + String(sat.taux_satisfaction_pct != null ? sat.taux_satisfaction_pct : 100) + " % sat.)";
      document.getElementById("jm-chauds").textContent = String(reel.rdv_30j || 0) + " RDV · " + String(reel.urgences_30j || 0) + " urgence(s) · " + String(reel.prospects_chauds_demo || 0) + " chaud(s)";
      var ulA = document.getElementById("jm-audits");
      if (ulA) {
        ulA.innerHTML = (d.audits_plateformes || []).map(function (a) {
          var cls = a.etat === "ok" ? "pastille-ok" : a.etat === "attente" ? "pastille-attention" : "pastille-panne";
          var lien = a.lien ? ' · <a href="' + esc(a.lien) + '" target="_blank" rel="noopener">Ouvrir ↗</a>' : "";
          return '<li class="etat-item"><div><strong>' + esc(a.plateforme) + '</strong><p class="note-compte" style="margin:4px 0 0">' + esc(a.detail) + lien + '</p></div><span class="etat-pastille ' + cls + '">' + esc(a.statut) + '</span></li>';
        }).join("");
      }
      var ulF = document.getElementById("jm-failles");
      ulF.innerHTML = (d.failles || []).map(function (f) {
        var cls = f.severite === "ok" ? "pastille-ok" : f.severite === "alerte" ? "pastille-attention" : "pastille-panne";
        var lib = f.severite === "ok" ? "OK" : f.severite === "alerte" ? "Alerte" : "Critique";
        return '<li class="etat-item"><div><strong>' + esc(f.titre) + '</strong><p class="note-compte" style="margin:4px 0 0">' + esc(f.action) + '</p></div><span class="etat-pastille ' + cls + '">' + lib + '</span></li>';
      }).join("");
      var tbB = document.getElementById("jm-bandit");
      tbB.innerHTML = (d.bandit_secteurs || []).map(function (b) {
        return "<tr><td><strong>" + esc(b.secteur) + "</strong></td><td>" + esc(b.audience) + "</td><td>" + esc(String(b.score_thompson)) + " / 100</td><td>" + esc(b.mode) + "</td><td><strong>" + esc(b.poids_recommande) + "</strong></td></tr>";
      }).join("");
      var tbV = document.getElementById("jm-veille");
      if (tbV) {
        tbV.innerHTML = (d.veille_canada || []).map(function (v) {
          return "<tr><td><strong>" + esc(v.concurrent) + "</strong></td><td>" + esc(v.prix) + "</td><td>" + esc(v.bilingue) + "</td><td>" + esc(v.loi25) + "</td><td>" + esc(v.avantage) + "</td></tr>";
        }).join("");
      }
      if (maj) maj.textContent = "Calculé en direct le " + new Date(d.calcule_le).toLocaleString("fr-CA", { dateStyle: "short", timeStyle: "short" }) + " · " + (mc.iterations || 500) + " tirages";
    } catch (e) {
      err.textContent = "Impossible de calculer le jumeau numérique : " + (e && e.message ? e.message : "erreur");
      err.hidden = false;
      if (maj) maj.textContent = "Erreur de chargement";
    }
  }
  var btnJmSim = document.getElementById("jm-simuler");
  if (btnJmSim) btnJmSim.addEventListener("click", chargerJumeau);
  var btnJmAuto = document.getElementById("jm-auto");
  if (btnJmAuto) btnJmAuto.addEventListener("click", function () {
    document.getElementById("jm-prospects").value = 6;
    document.getElementById("jm-suivi").value = 85;
    document.getElementById("jm-femmes").value = 55;
    document.getElementById("jm-vues").value = 5500;
    document.getElementById("jm-ret").value = 38;
    chargerJumeau();
  });

  var btnT2125 = document.getElementById("btn-export-t2125");
  if (btnT2125) {
    btnT2125.addEventListener("click", function () {
      var reel = (dernierJumeauData && dernierJumeauData.reel) || {};
      var mrr = Number(reel.mrr_actuel || 0);
      var annuelEstime = mrr * 12;
      var pctTps = Math.min(100, Math.round((annuelEstime / 30000) * 100));
      var lignes = [
        ["Indicateur fiscal Allo Reception (BIN 1001814814)", "Valeur", "Notes T2125 / ARC"],
        ["Date d'export", new Date().toISOString().slice(0, 10), "Entreprise individuelle Ontario"],
        ["Clients payants actifs", String(reel.clients_payants || 0), "Abonnements Stripe actifs"],
        ["Revenu mensuel recurrent (MRR CAD)", mrr + " $", "A rapprocher avec releve Stripe mensuel"],
        ["Projection revenu annuel brut (CAD)", annuelEstime + " $", "Seuil petit fournisseur TPS/TVH : 30 000 $"],
        ["Progression seuil TPS/TVH (30 000 $)", pctTps + " %", pctTps >= 80 ? "Preparer inscription TPS/TVH ARC" : "Sous le seuil petit fournisseur"],
        ["Appels traites (30 derniers jours)", String(reel.appels_30j || 0), "Historique appels Supabase"],
        ["ROI estime genere pour clients (30 j)", (reel.valeur_roi_estimee_cad || 0) + " $", "Indicateur commercial"],
      ];
      var csv = "\uFEFF" + lignes.map(function (row) {
        return row.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(",");
      }).join("\r\n");
      var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "alloreception-bilan-t2125-" + new Date().toISOString().slice(0, 7) + ".csv";
      a.click();
    });
  }

  // ===== Moteur de Prospection B2B Autonome (Agences & PME · niveau Sellbird) =====
  async function appelProspection(corps) {
    var ses = await sb.auth.getSession();
    var tok = ses && ses.data && ses.data.session && ses.data.session.access_token;
    var r = await fetch(ALLO_CONFIG.supabaseUrl + "/functions/v1/prospection-agences", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tok, "apikey": ALLO_CONFIG.supabaseCleAnon },
      body: JSON.stringify(corps || {}),
    });
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(d.erreur || ("Erreur " + r.status));
    return d;
  }

  var paCfgActuelle = { pause: false, max_par_jour: 5, mode_approbation: false };

  async function chargerProspectionAuto() {
    var tb = document.getElementById("tb-prospection-auto");
    if (!tb) return;
    var msg = document.getElementById("pa-msg");
    try {
      var d = await appelProspection({ action: "etat" });
      paCfgActuelle = d.config || paCfgActuelle;
      var liste = d.prospects || [];
      var envoyes = liste.filter(function (p) { return p.statut === "envoye_j0" || p.statut === "relance_j5" || p.statut === "repondu"; }).length;
      var enFile = liste.filter(function (p) { return p.statut === "a_contacter"; }).length;
      var ouverts = liste.filter(function (p) { return !!p.ouvert_le || (p.nb_ouvertures || 0) > 0; }).length;
      var cliques = liste.filter(function (p) { return !!p.clique_le || (p.nb_clics || 0) > 0; }).length;
      var repondus = liste.filter(function (p) { return p.statut === "repondu"; }).length;

      document.getElementById("pa-envoyes").textContent = String(envoyes);
      document.getElementById("pa-file").textContent = enFile + " en file d'attente";
      document.getElementById("pa-ouverts").textContent = String(ouverts);
      document.getElementById("pa-taux-ouv").textContent = envoyes ? Math.round((ouverts / envoyes) * 100) + " % d'ouverture" : "—";
      document.getElementById("pa-cliques").textContent = String(cliques);
      document.getElementById("pa-repondus").textContent = repondus + " répondu(s)";
      document.getElementById("pa-etat").textContent = paCfgActuelle.pause ? "EN PAUSE" : "ACTIF";
      document.getElementById("pa-quota").textContent = (paCfgActuelle.max_par_jour || 5) + " / jour · " + (paCfgActuelle.mode_approbation ? "Approbation requise" : "Auto");
      document.getElementById("pa-max").value = paCfgActuelle.max_par_jour || 5;
      document.getElementById("pa-approb").checked = !!paCfgActuelle.mode_approbation;
      var btnP = document.getElementById("pa-pause");
      if (btnP) btnP.textContent = paCfgActuelle.pause ? "▶ Reprendre le moteur" : "⏸ Mettre en pause";

      tb.innerHTML = liste.map(function (p) {
        var badgeType = p.type_cible === "pme" ? '<span class="badge-mini" style="background:#38bdf8;color:#081026;padding:2px 6px;border-radius:6px;font-size:.72rem;font-weight:700">PME</span> ' : '<span class="badge-mini" style="background:#FACC15;color:#081026;padding:2px 6px;border-radius:6px;font-size:.72rem;font-weight:700">AGENCE</span> ';
        var suivi = [];
        if (p.ouvert_le) suivi.push("👁 " + (p.nb_ouvertures || 1) + "×");
        if (p.clique_le) suivi.push("🖱 " + (p.nb_clics || 1) + "×");
        if (p.rebond_le) suivi.push("⚠ Rebond");
        var actions = [];
        if (p.statut === "a_contacter" && !p.approuve) actions.push('<button type="button" class="bouton bouton-jaune bouton-petit pa-act" data-act="approuver" data-id="' + esc(p.id) + '">Approuver</button>');
        if (p.statut !== "repondu") actions.push('<button type="button" class="bouton bouton-contour-clair bouton-petit pa-act" data-act="repondu" data-id="' + esc(p.id) + '">Répondu</button>');
        if (p.statut !== "stop") actions.push('<button type="button" class="bouton bouton-contour-clair bouton-petit pa-act" data-act="stop" data-id="' + esc(p.id) + '">Stop</button>');
        return "<tr>" +
          "<td>" + badgeType + "<strong>" + esc(p.nom) + "</strong><br><small style='opacity:.75'>" + esc(p.courriel) + "</small></td>" +
          "<td>" + esc([p.ville, p.specialite].filter(Boolean).join(" · ") || "—") + (p.signal_achat ? "<br><small style='opacity:.72'>" + esc(p.signal_achat.slice(0, 75)) + "</small>" : "") + "</td>" +
          "<td><strong>" + esc(p.statut || "a_contacter") + "</strong>" + (p.approuve === false ? "<br><small style='color:#FACC15'>En attente d'approbation</small>" : "") + "</td>" +
          "<td>" + (suivi.length ? suivi.join(" · ") : "—") + "</td>" +
          "<td style='display:flex;gap:6px;flex-wrap:wrap'>" + actions.join("") + "</td>" +
        "</tr>";
      }).join("") || '<tr><td colspan="5">Aucun prospect enregistré.</td></tr>';

      tb.querySelectorAll(".pa-act").forEach(function (b) {
        b.addEventListener("click", async function () {
          var id = b.getAttribute("data-id");
          var act = b.getAttribute("data-act");
          if (act === "approuver") await appelProspection({ action: "approuver", id: id, approuve: true });
          else await appelProspection({ action: "statut", id: id, statut: act });
          chargerProspectionAuto();
        });
      });
      if (msg) msg.textContent = "Webhook Resend prêt : https://gippffybbnhbnrxqwlla.supabase.co/functions/v1/prospection-agences?webhook=resend";
    } catch (e) {
      if (msg) msg.textContent = "Prospection auto : " + (e && e.message ? e.message : "erreur");
    }
  }

  var btnPaPause = document.getElementById("pa-pause");
  if (btnPaPause) btnPaPause.addEventListener("click", async function () {
    await appelProspection({ action: "config", pause: !paCfgActuelle.pause });
    chargerProspectionAuto();
  });
  var btnPaCfg = document.getElementById("pa-sauver-cfg");
  if (btnPaCfg) btnPaCfg.addEventListener("click", async function () {
    await appelProspection({
      action: "config",
      max_par_jour: Number(document.getElementById("pa-max").value || 5),
      mode_approbation: !!document.getElementById("pa-approb").checked,
    });
    chargerProspectionAuto();
  });
  var btnPaLancer = document.getElementById("pa-lancer");
  if (btnPaLancer) btnPaLancer.addEventListener("click", async function () {
    btnPaLancer.disabled = true;
    try {
      var res = await appelProspection({ action: "lancer" });
      var msg = document.getElementById("pa-msg");
      if (msg) msg.textContent = res.en_pause ? "Le moteur est en pause." : ("Lot terminé : " + (res.envoyes || 0) + " envoyé(s), " + (res.relances || 0) + " relance(s).");
      chargerProspectionAuto();
    } finally { btnPaLancer.disabled = false; }
  });
  var formPaAjout = document.getElementById("pa-form-ajout");
  if (formPaAjout) formPaAjout.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    await appelProspection({
      action: "ajouter",
      type_cible: document.getElementById("pa-type").value,
      nom: document.getElementById("pa-nom").value,
      courriel: document.getElementById("pa-courriel").value,
      ville: document.getElementById("pa-ville").value,
      specialite: document.getElementById("pa-spec").value,
      signal_achat: document.getElementById("pa-signal").value,
    });
    formPaAjout.reset();
    chargerProspectionAuto();
  });

  // ===== Agent Pilote interne Allo Réception (onglet Agent Pilote + Voix interactive) =====
  var piloteHist = [];
  var piloteVoixActive = true;
  var piloteFil = document.getElementById("pilote-fil");
  var piloteForm = document.getElementById("pilote-form");
  var piloteInput = document.getElementById("pilote-input");
  var piloteBtn = document.getElementById("pilote-envoyer");
  var piloteMicro = document.getElementById("pilote-micro");
  var piloteVoixBtn = document.getElementById("pilote-voix");

  function parlerPilote(texte) {
    if (!piloteVoixActive || !window.speechSynthesis || !texte) return;
    try {
      window.speechSynthesis.cancel();
      var propre = String(texte).replace(/https?:\/\/\S+/g, "").replace(/[*#_`]/g, "").slice(0, 480);
      var u = new SpeechSynthesisUtterance(propre);
      u.lang = "fr-CA";
      u.rate = 1.04;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }
  if (piloteVoixBtn) {
    piloteVoixBtn.addEventListener("click", function () {
      piloteVoixActive = !piloteVoixActive;
      piloteVoixBtn.textContent = piloteVoixActive ? "🔊 Voix ON" : "🔇 Voix OFF";
      if (!piloteVoixActive && window.speechSynthesis) window.speechSynthesis.cancel();
    });
  }
  if (piloteMicro) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      piloteMicro.hidden = true;
    } else {
      var reco = new SR();
      reco.lang = "fr-CA";
      reco.interimResults = false;
      reco.onstart = function () { piloteMicro.textContent = "🔴 Écoute…"; };
      reco.onend = function () { piloteMicro.textContent = "🎙️ Parler"; };
      reco.onresult = function (ev) {
        var dit = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : "";
        if (dit) envoyerAuPilote(dit);
      };
      piloteMicro.addEventListener("click", function () { try { reco.start(); } catch (_) {} });
    }
  }

  function ajouterBullePilote(qui, texte) {
    if (!piloteFil) return;
    var div = document.createElement("div");
    div.style.padding = "10px 14px";
    div.style.borderRadius = "10px";
    div.style.whiteSpace = "pre-wrap";
    div.style.lineHeight = "1.5";
    div.style.background = qui === "user" ? "rgba(250,204,21,.14)" : "rgba(59,130,246,.14)";
    div.style.border = qui === "user" ? "1px solid rgba(250,204,21,.35)" : "1px solid rgba(96,165,250,.28)";
    div.innerHTML = "<strong>" + (qui === "user" ? "Vous : " : "Allo Pilote : ") + "</strong>" + esc(texte);
    piloteFil.appendChild(div);
    piloteFil.scrollTop = piloteFil.scrollHeight;
  }

  async function envoyerAuPilote(question) {
    var q = String(question || "").trim();
    if (!q || !piloteFil) return;
    ajouterBullePilote("user", q);
    piloteHist.push({ role: "user", texte: q });
    if (piloteBtn) { piloteBtn.disabled = true; piloteBtn.textContent = "Réflexion…"; }
    try {
      var ses = await sb.auth.getSession();
      var tok = ses && ses.data && ses.data.session && ses.data.session.access_token;
      var r = await fetch(ALLO_CONFIG.supabaseUrl + "/functions/v1/agent-pilote", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tok, "apikey": ALLO_CONFIG.supabaseCleAnon },
        body: JSON.stringify({ messages: piloteHist.slice(-10) }),
      });
      var d = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(d.erreur || ("Erreur " + r.status));
      piloteHist.push({ role: "assistant", texte: d.reponse });
      ajouterBullePilote("assistant", d.reponse);
      parlerPilote(d.reponse);
    } catch (e) {
      ajouterBullePilote("assistant", "Erreur : " + (e && e.message ? e.message : "impossible de joindre Allo Pilote."));
    } finally {
      if (piloteBtn) { piloteBtn.disabled = false; piloteBtn.textContent = "Envoyer"; }
    }
  }

  if (piloteForm && piloteInput) {
    piloteForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var val = piloteInput.value;
      piloteInput.value = "";
      envoyerAuPilote(val);
    });
  }
  document.querySelectorAll(".pilote-rapide").forEach(function (b) {
    b.addEventListener("click", function () { envoyerAuPilote(b.getAttribute("data-prompt")); });
  });
  var btnPiloteAuto = document.getElementById("pilote-autonome");
  if (btnPiloteAuto) {
    btnPiloteAuto.addEventListener("click", async function () {
      btnPiloteAuto.disabled = true;
      ajouterBullePilote("user", "⚡ Lancer l'analyse et les décisions autonomes maintenant.");
      try {
        var ses = await sb.auth.getSession();
        var tok = ses && ses.data && ses.data.session && ses.data.session.access_token;
        var r = await fetch(ALLO_CONFIG.supabaseUrl + "/functions/v1/agent-pilote", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tok, "apikey": ALLO_CONFIG.supabaseCleAnon },
          body: JSON.stringify({ mode: "autonome" }),
        });
        var d = await r.json().catch(function () { return {}; });
        if (!r.ok) throw new Error(d.erreur || ("Erreur " + r.status));
        ajouterBullePilote("assistant", d.reponse || "Décisions autonomes exécutées.");
        chargerProspectionAuto();
      } catch (e) {
        ajouterBullePilote("assistant", "Erreur mode autonome : " + (e && e.message ? e.message : "erreur"));
      } finally { btnPiloteAuto.disabled = false; }
    });
  }

  document.getElementById("bouton-actualiser").addEventListener("click", function () { charger().catch(function () {}); chargerEtat(); chargerJumeau(); chargerTableau(); chargerVisiteurs(); chargerProspects(); chargerProspectionAuto(); });
  document.getElementById("bouton-deconnexion").addEventListener("click", async function () {
    await sb.auth.signOut(); location.replace("connexion.html");
  });
  message("Chargement…", "info");
  charger().then(function () { if (!document.getElementById("admin").hidden) { chargerEtat(); chargerJumeau(); chargerTableau(); chargerVisiteurs(); chargerProspects(); chargerProspectionAuto(); } })
    .catch(function () { message("Impossible de charger les clients.", "erreur"); });
})();
