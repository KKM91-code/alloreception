// Inscription par le lien d'une agence (?marque=) : explication et case à cocher obligatoire sur les formulaires.
// Le lien n'est transmis au serveur QUE si l'agence est validée ET la case cochée (window.alloConsentement).
(function () {
  var C = window.ALLO_CONFIG || {};
  var lienValide = "";
  // Ce que le formulaire « conteneur » doit envoyer : rien tant que sa case n'est pas cochée
  window.alloConsentement = function (conteneur) {
    var c = conteneur && conteneur.querySelector(".case-agence");
    return lienValide && c && c.checked ? { marque: lienValide, consentement_agence_le: c.dataset.le } : {};
  };
  var slug = "";
  try { slug = new URLSearchParams(location.search).get("marque") || sessionStorage.getItem("allo-marque-slug") || ""; } catch (e) {}
  slug = slug.trim().toLowerCase();
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return;

  // lire_marque_agence ne répond que pour une agence validée par Allo Réception
  fetch(C.supabaseUrl + "/rest/v1/rpc/lire_marque_agence", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: C.supabaseCleAnon },
    body: JSON.stringify({ p_slug: slug }),
  }).then(function (r) { return r.ok ? r.json() : []; }).then(function (lignes) {
    var ag = lignes && lignes[0];
    var zones = document.querySelectorAll(".avis-agence");
    if (!ag || !ag.nom_marque || !zones.length) return;
    zones.forEach(function (z) {
      var nom = function () { var n = document.createElement("strong"); n.textContent = ag.nom_marque; return n; };
      var texte = document.createElement("p");
      texte.className = "note";
      var etiquette = document.createElement("label");
      etiquette.className = "accepte-conditions";
      var boite = document.createElement("input");
      boite.type = "checkbox";
      boite.required = true;
      boite.className = "case-agence";
      // La preuve gardée est l'heure de CE clic
      boite.addEventListener("change", function () { boite.dataset.le = boite.checked ? new Date().toISOString() : ""; });
      var phrase = document.createElement("span");
      phrase.append("J'accepte que l'agence ", nom(), " voie ces informations.");
      etiquette.append(boite, phrase);
      var courriel = document.createElement("a");
      courriel.href = "mailto:contact@alloreception.ca";
      courriel.textContent = "contact@alloreception.ca";
      texte.append("L'agence ", nom(), " pourra voir les informations de votre compte (nom de l'entreprise, courriel, forfait, état du compte, numéro de la réceptionniste, minutes utilisées, date d'inscription), afin de vous accompagner et de calculer sa commission. Elle n'a pas accès à vos appels, à leurs transcriptions ni à vos données de paiement. Vous pouvez y mettre fin à tout moment en écrivant à ",
        courriel, ".");
      z.textContent = "";
      z.append(texte, etiquette);
      z.hidden = false;
    });
    try { sessionStorage.setItem("allo-marque-slug", slug); } catch (e) {}
    lienValide = slug;
    document.dispatchEvent(new CustomEvent("allo-avis-agence"));
  }).catch(function () {});
})();
