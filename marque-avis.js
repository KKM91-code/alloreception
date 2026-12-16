// Inscription par le lien d'une agence (?marque=) : avis affiché sur les formulaires.
// Le lien n'est transmis au serveur (window.alloMarque) QUE si l'agence est validée ET l'avis affiché.
(function () {
  var C = window.ALLO_CONFIG || {};
  window.alloMarque = "";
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
      var nom = document.createElement("strong");
      nom.textContent = ag.nom_marque;
      var courriel = document.createElement("a");
      courriel.href = "mailto:contact@alloreception.ca";
      courriel.textContent = "contact@alloreception.ca";
      z.textContent = "";
      z.append("En vous inscrivant, vous acceptez que l'agence ", nom,
        " voie les informations de votre compte (nom de l'entreprise, courriel, forfait, minutes utilisées). Vous pouvez y mettre fin à tout moment en écrivant à ",
        courriel, ".");
      z.hidden = false;
    });
    try { sessionStorage.setItem("allo-marque-slug", slug); } catch (e) {}
    window.alloMarque = slug;
  }).catch(function () {});
})();
