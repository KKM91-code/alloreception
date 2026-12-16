(function () {
  var el = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  };
  var msg = function (texte, type) {
    var box = el("agence-msg");
    if (!box) return;
    if (!texte) { box.hidden = true; return; }
    box.textContent = texte;
    box.className = "message " + (type || "info");
    box.hidden = false;
  };

  // Simulateur de revenus Agence (public)
  var simNb = el("sim-nb"), simPrix = el("sim-prix");
  var majSim = function () {
    if (!simNb || !simPrix) return;
    var nb = Number(simNb.value || 10), prix = Number(simPrix.value || 249);
    var brut = nb * prix;
    var coutEstime = nb * 89;
    var profit = Math.max(0, brut - coutEstime);
    if (el("sim-nb-txt")) el("sim-nb-txt").textContent = String(nb);
    if (el("sim-prix-txt")) el("sim-prix-txt").textContent = prix + " $";
    if (el("sim-brut")) el("sim-brut").textContent = brut.toLocaleString("fr-CA") + " $";
    if (el("sim-profit")) el("sim-profit").textContent = profit.toLocaleString("fr-CA") + " $";
  };
  if (simNb) simNb.addEventListener("input", majSim);
  if (simPrix) simPrix.addEventListener("input", majSim);
  majSim();

  if (typeof supabase === "undefined" || typeof ALLO_CONFIG === "undefined") return;
  var sb = supabase.createClient(ALLO_CONFIG.supabaseUrl, ALLO_CONFIG.supabaseCleAnon);

  (async function () {
    var sess = (await sb.auth.getSession()).data.session;
    if (!sess || !sess.user) {
      if (el("agence-invite")) el("agence-invite").hidden = false;
      return;
    }
    var user = sess.user;
    if (el("agence-dashboard")) el("agence-dashboard").hidden = false;

    var form = el("form-agence");
    var codeParrain = "";
    var entRes = await sb.from("mon_tableau").select("nom, code_parrainage").maybeSingle();
    if (entRes.data && entRes.data.code_parrainage) codeParrain = entRes.data.code_parrainage;

    var afficherLiens = function (ag) {
      if (!ag || !ag.slug) return;
      var base = location.origin && location.origin.startsWith("http") ? location.origin : "https://alloreception.ca";
      var urlPortail = base + "/espace-client.html?marque=" + encodeURIComponent(ag.slug);
      var urlInvite = base + "/forfaits.html?marque=" + encodeURIComponent(ag.slug) + (codeParrain ? "&parrain=" + encodeURIComponent(codeParrain) : "");
      if (el("url-portail-marque")) el("url-portail-marque").textContent = urlPortail;
      if (el("url-invite-marque")) el("url-invite-marque").textContent = urlInvite;
      if (el("bloc-liens-agence")) el("bloc-liens-agence").hidden = false;
      if (el("btn-apercu-marque")) {
        el("btn-apercu-marque").href = urlPortail;
        el("btn-apercu-marque").hidden = false;
      }
      if (el("btn-wa-invite")) {
        var txtWa = "Bonjour ! Activez votre réceptionniste virtuelle 24/7 avec " + ag.nom_marque + " (3 appels gratuits de 3 min 20 s, sans carte) : " + urlInvite;
        el("btn-wa-invite").href = "https://wa.me/?text=" + encodeURIComponent(txtWa);
      }
      var copier = function (btnId, val, labelOrig) {
        var b = el(btnId);
        if (!b || b.dataset.bound) return;
        b.dataset.bound = "1";
        b.addEventListener("click", function () {
          if (navigator.clipboard) {
            navigator.clipboard.writeText(val).then(function () {
              b.textContent = "Copié ✔";
              setTimeout(function () { b.textContent = labelOrig; }, 2000);
            });
          }
        });
      };
      copier("btn-copier-portail", urlPortail, "Copier le lien portail");
      copier("btn-copier-invite", urlInvite, "Copier le lien d'inscription client");
    };

    var chargerAgence = async function () {
      var res = await sb.from("agences_portail").select("*").eq("user_id", user.id).maybeSingle();
      var ag = res.data;
      if (ag && form) {
        form.nom_marque.value = ag.nom_marque || "";
        form.slug.value = ag.slug || "";
        form.logo_url.value = ag.logo_url || "";
        form.courriel_support.value = ag.courriel_support || "";
        form.couleur_accent.value = ag.couleur_accent || "#FACC15";
        form.prix_revente_defaut.value = ag.prix_revente_defaut || 249;
        afficherLiens(ag);
      } else if (form && entRes.data && entRes.data.nom) {
        form.nom_marque.value = entRes.data.nom;
        form.slug.value = String(entRes.data.nom).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32);
        form.courriel_support.value = user.email || "";
      }

      var clientsRes = await sb.rpc("lister_clients_agence");
      var clients = clientsRes.data || [];
      var actifs = clients.filter(function (c) { return c.statut === "actif" || c.statut === "essai"; });
      var prixDef = Number((ag && ag.prix_revente_defaut) || 249);
      var totalMin = clients.reduce(function (acc, c) { return acc + Number(c.minutes_utilisees || 0); }, 0);
      if (el("ag-kpi-clients")) el("ag-kpi-clients").textContent = String(clients.length);
      if (el("ag-kpi-actifs")) el("ag-kpi-actifs").textContent = String(actifs.length);
      if (el("ag-kpi-revenu")) el("ag-kpi-revenu").textContent = (actifs.length * prixDef).toLocaleString("fr-CA") + " $";
      if (el("ag-kpi-min")) el("ag-kpi-min").textContent = Math.round(totalMin) + " min";

      var liste = el("liste-clients-agence");
      if (!liste) return;
      if (!clients.length) {
        liste.innerHTML = '<p style="opacity:.8;margin:6px 0">Aucun sous-compte client rattaché pour le moment. Partagez votre lien d\'inscription marque blanche ci-dessus pour ajouter votre premier client.</p>';
        return;
      }
      liste.innerHTML = clients.map(function (c) {
        return '<div class="crm-item">' +
          '<div class="crm-item-gauche"><div class="crm-avatar">' + esc(String(c.nom || "?").slice(0, 2).toUpperCase()) + '</div>' +
          '<div><strong>' + esc(c.nom || "Client") + '</strong> · <span style="opacity:.85">' + esc(c.forfait || "gratuit") + '</span>' +
          '<span class="crm-badge-ok">' + esc(c.statut || "actif") + '</span>' +
          '<br><span style="opacity:.8;font-size:.84rem">' + esc(c.courriel || "") + (c.numero_vapi ? ' · 📞 ' + esc(c.numero_vapi) : '') + ' · ' + Math.round(Number(c.minutes_utilisees || 0)) + ' min</span></div></div></div>';
      }).join("");
    };

    if (form) {
      form.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var slug = form.slug.value.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
        if (!slug) return msg("Veuillez choisir un identifiant URL (lettres minuscules et tirets).", "erreur");
        var logo = form.logo_url.value.trim();
        if (logo && !/^https:\/\//i.test(logo)) return msg("L'URL du logo doit commencer par https://", "erreur");
        var payload = {
          user_id: user.id,
          nom_marque: form.nom_marque.value.trim(),
          slug: slug,
          logo_url: logo || null,
          courriel_support: form.courriel_support.value.trim() || null,
          couleur_accent: form.couleur_accent.value || "#FACC15",
          prix_revente_defaut: Number(form.prix_revente_defaut.value || 249)
        };
        var r = await sb.from("agences_portail").upsert(payload, { onConflict: "user_id" }).select().single();
        if (r.error && r.error.code === "42501") return msg("Votre agence doit d'abord être validée par Allo Réception. Écrivez-nous à contact@alloreception.ca.", "erreur");
        if (r.error) return msg("Impossible d'enregistrer : " + (r.error.message || "vérifiez que cet identifiant URL n'est pas déjà pris."), "erreur");
        msg("Marque blanche enregistrée ✔ Votre lien personnalisé est actif !", "succes");
        afficherLiens(r.data);
      });
    }

    chargerAgence();
  })();
})();
