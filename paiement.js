// ===== Fenêtre de paiement « style Canva » (page Forfaits) =====
// Le client choisit Mensuel/Annuel, voit ce qui se passe après son paiement,
// puis entre sa carte. Paiement dès aujourd'hui, sans engagement, annulable en un clic.
//
// Deux modes :
//  - Paiement intégré (Stripe Embedded Checkout) : si config.js contient
//    stripeClePublique ; la fonction Supabase « creer-paiement » prépare la session.
//  - Secours : sinon (ou en cas d'erreur), bouton vers le lien de paiement Stripe.
(function () {
  var dialog = document.getElementById("paiement");
  if (!dialog || typeof dialog.showModal !== "function") return; // vieux navigateur : les liens de secours restent

  var FORFAITS = {
    demarrage: { nom: "Solo", mensuel: 33,  annuel: 330 },
    essentiel: { nom: "Essentiel", mensuel: 89,  annuel: 890 },
    pro:       { nom: "Pro",       mensuel: 199, annuel: 1990 },
    premium:   { nom: "Premium",   mensuel: 399, annuel: 3990 }
  };
  // Version des conditions et de la politique : la même que dans la fonction creer-paiement
  var VERSION_CONDITIONS = "2026-12-16";

  var C = window.ALLO_CONFIG || {};
  var cleStripe = C.stripeClePublique && C.stripeClePublique !== "A_REMPLACER" ? C.stripeClePublique : "";

  var etat = { forfait: "pro", periode: "annuel", bouton: null };
  var checkoutActif = null;   // instance Stripe en cours (à détruire avant d'en créer une autre)
  var demande = 0;            // ignore les réponses d'une ancienne demande

  function $(id) { return document.getElementById(id); }
  function argent(n) { return n.toLocaleString("fr-CA") + " $"; }
  function dans(jours) {
    var d = new Date(); d.setDate(d.getDate() + jours);
    return d.toLocaleDateString("fr-CA", { day: "numeric", month: "long" });
  }

  function afficher() {
    var f = FORFAITS[etat.forfait];
    $("p-nom").textContent = f.nom;
    $("p-prix-annuel").textContent = argent(f.annuel) + " par an · " + argent(Math.round(f.annuel / 12)) + "/mois";
    $("p-prix-mensuel").textContent = argent(f.mensuel) + " par mois";
    dialog.querySelector('input[value="' + etat.periode + '"]').checked = true;
    $("p-montant").textContent = etat.periode === "annuel"
      ? argent(f.annuel) + " pour l'année"
      : argent(f.mensuel) + " par mois";
    // Lien de secours : le lien de paiement Stripe correspondant
    if (etat.bouton) $("p-lien-stripe").href = etat.bouton.dataset[etat.periode + "Href"];
    preparerPaiement();
  }

  // ---------- Case « J'accepte les conditions » ----------
  // Le paiement (intégré ou lien de secours) n'apparaît qu'une fois la case cochée.
  // Lien d'agence : sa case (ajoutée par marque-avis.js) doit aussi être cochée
  function accepte() {
    var agence = dialog.querySelector(".case-agence");
    return $("p-accepte").checked && (!agence || agence.checked);
  }
  function majAcceptation() {
    dialog.classList.toggle("non-accepte", !accepte());
    $("p-lien-stripe").setAttribute("aria-disabled", accepte() ? "false" : "true");
  }

  // ---------- Paiement intégré Stripe ----------
  var stripePromesse = null;
  function chargerStripe() {
    if (!stripePromesse) {
      stripePromesse = new Promise(function (ok, echec) {
        var s = document.createElement("script");
        s.src = "https://js.stripe.com/v3/";
        s.onload = function () { ok(window.Stripe(cleStripe, { locale: "fr-CA" })); };
        s.onerror = echec;
        document.head.appendChild(s);
      });
    }
    return stripePromesse;
  }

  function modeSecours() {
    dialog.classList.remove("integre");
  }

  function preparerPaiement() {
    if (checkoutActif) { checkoutActif.destroy(); checkoutActif = null; }
    majAcceptation();
    if (!cleStripe) return modeSecours();
    if (!accepte()) { demande++; $("checkout").innerHTML = ""; dialog.classList.add("integre"); return; }
    dialog.classList.add("integre");
    $("checkout").innerHTML = '<p class="checkout-chargement">Chargement du paiement sécurisé…</p>';
    var numero = ++demande;
    var choix = { forfait: etat.forfait, periode: etat.periode, conditions: VERSION_CONDITIONS };
    Object.assign(choix, window.alloConsentement ? window.alloConsentement(dialog) : {});

    chargerStripe().then(function (stripe) {
      return stripe.initEmbeddedCheckout({
        fetchClientSecret: function () {
          return fetch(C.supabaseUrl + "/functions/v1/creer-paiement?forceFunctionRegion=ca-central-1", {   // Loi 25 : au Canada
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: C.supabaseCleAnon },
            body: JSON.stringify(choix)
          }).then(function (r) {
            if (!r.ok) throw new Error("creer-paiement " + r.status);
            return r.json();
          }).then(function (d) { return d.clientSecret; });
        }
      });
    }).then(function (checkout) {
      if (numero !== demande || !dialog.open) { checkout.destroy(); return; }
      $("checkout").innerHTML = "";
      checkout.mount("#checkout");
      checkoutActif = checkout;
    }).catch(function () {
      if (numero === demande) modeSecours();
    });
  }

  // ---------- Ouverture / fermeture ----------
  document.querySelectorAll(".ouvrir-paiement").forEach(function (b) {
    b.addEventListener("click", function () {
      etat.forfait = b.dataset.forfait;
      etat.periode = window.periodeChoisie || "annuel";
      etat.bouton = b;
      if (typeof window.fbq === "function") {
        window.fbq("track", "InitiateCheckout", {
          value: FORFAITS[etat.forfait][etat.periode],
          currency: "CAD",
          content_name: etat.forfait
        });
      }
      dialog.showModal();
      afficher();
    });
  });

  $("p-accepte").addEventListener("change", preparerPaiement);
  dialog.addEventListener("change", function (e) { if (e.target.classList.contains("case-agence")) preparerPaiement(); });
  // La case d'agence arrive après la réponse du serveur : si la fenêtre est déjà ouverte, on revérifie
  document.addEventListener("allo-avis-agence", function () { if (dialog.open) preparerPaiement(); });
  $("p-lien-stripe").addEventListener("click", function (e) { if (!accepte()) e.preventDefault(); });

  dialog.querySelectorAll('input[name="p-periode"]').forEach(function (r) {
    r.addEventListener("change", function () { etat.periode = r.value; afficher(); });
  });

  function fermer() { dialog.close(); }
  dialog.querySelector(".paiement-fermer").addEventListener("click", fermer);
  dialog.addEventListener("click", function (e) { if (e.target === dialog) fermer(); }); // clic sur le fond
  dialog.addEventListener("close", function () {
    demande++;
    if (checkoutActif) { checkoutActif.destroy(); checkoutActif = null; }
  });
})();
