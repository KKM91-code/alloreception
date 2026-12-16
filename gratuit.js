// Inscription au forfait Gratuit (page Forfaits) : sans carte bancaire.
// Le serveur (fonction inscription-gratuite) envoie un lien par courriel : le client confirme son adresse,
// choisit son mot de passe, puis obtient son numéro sur la page d'installation.
// 5 nouveaux comptes Gratuit par mois : quand les places sont prises, le bouton l'indique et mène aux forfaits payants.
(function () {
  var C = window.ALLO_CONFIG || {};
  var dialog = document.getElementById("inscription-gratuite");
  var form = document.getElementById("form-gratuit");
  if (!dialog || !form) return;
  var info = document.getElementById("gratuit-message");
  var boxConf = document.getElementById("gratuit-confirmation");
  var txtCourriel = document.getElementById("gratuit-courriel-affiche");
  var btnCorriger = document.getElementById("gratuit-corriger");
  var dernierCourriel = "";
  var derniereEntreprise = "";
  var URL_FONCTION = C.supabaseUrl + "/functions/v1/inscription-gratuite?forceFunctionRegion=ca-central-1";   // Loi 25 : au Canada
  var complet = false;
  var turnstileCle = C.turnstileCleSite && C.turnstileCleSite !== "CLÉ_DU_SITE" && C.turnstileCleSite !== "A_REMPLACER" ? C.turnstileCleSite : "";
  var turnstileZone = document.getElementById("turnstile-gratuit");
  var turnstileWidgetId = null;

  function monterTurnstile() {
    if (!turnstileCle || !turnstileZone || turnstileWidgetId !== null) return;
    if (window.turnstile && typeof window.turnstile.render === "function") {
      turnstileWidgetId = window.turnstile.render(turnstileZone, {
        sitekey: turnstileCle,
        theme: "dark",
      });
    } else {
      setTimeout(monterTurnstile, 400);   // script de Cloudflare pas encore chargé
    }
  }

  function afficher(texte, type) {
    info.textContent = texte;
    info.className = "note-gratuit " + (type || "");
    info.hidden = false;
  }

  // Places gratuites complètes : le bouton devient un lien vers les forfaits payants
  function marquerComplet() {
    complet = true;
    document.querySelectorAll(".ouvrir-gratuit").forEach(function (b) {
      var lien = document.createElement("a");
      lien.href = "#demarrage";
      lien.className = b.className.replace("ouvrir-gratuit", "").trim();
      lien.textContent = "Places gratuites complètes ce mois-ci";
      b.parentNode.replaceChild(lien, b);
      var mention = lien.nextElementSibling;
      if (mention && mention.classList.contains("mention-essai")) mention.textContent = "Voir les forfaits payants, sans engagement en mensuel";
    });
    if (dialog.open) dialog.close();
  }

  fetch(URL_FONCTION, { headers: { apikey: C.supabaseCleAnon } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (d && d.complet) { marquerComplet(); return; }
      // Bouton « Commencer gratuitement » d'une autre page : la fenêtre s'ouvre directement
      if (new URLSearchParams(location.search).get("commencer") && location.hash === "#gratuit") {
        var b = document.querySelector(".ouvrir-gratuit"); if (b) b.click();
      }
    })
    .catch(function () {});

  document.querySelectorAll(".ouvrir-gratuit").forEach(function (b) {
    b.addEventListener("click", function () {
      if (complet) return;
      info.hidden = true;
      if (boxConf) boxConf.hidden = true;
      form.hidden = false;
      if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
      monterTurnstile();
    });
  });
  if (btnCorriger) {
    btnCorriger.addEventListener("click", function () {
      if (boxConf) boxConf.hidden = true;
      form.hidden = false;
      if (form.courriel && dernierCourriel) form.courriel.value = dernierCourriel;
      if (form.entreprise && derniereEntreprise) form.entreprise.value = derniereEntreprise;
      if (form.courriel) form.courriel.focus();
    });
  }
  dialog.querySelector(".paiement-fermer").addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });

  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var bouton = form.querySelector("button[type=submit]");
    bouton.disabled = true;
    var texteBouton = bouton.textContent;
    bouton.textContent = "Envoi du lien en cours…";
    info.hidden = true;
    var courrielSaisi = form.courriel.value.trim();
    var entrepriseSaisie = form.entreprise.value.trim();
    var jetonTurnstile = "";
    if (turnstileCle) {
      var captchaPret = window.turnstile && turnstileWidgetId !== null;
      jetonTurnstile = captchaPret ? window.turnstile.getResponse(turnstileWidgetId) || "" : "";
      if (!jetonTurnstile) {
        afficher(captchaPret
          ? "Veuillez compléter la vérification anti-robot avant d'envoyer."
          : "La vérification anti-robot ne s'est pas chargée. Rechargez la page, puis réessayez.", "erreur");
        bouton.disabled = false;
        bouton.textContent = texteBouton;
        return;
      }
    }
    try {
      var rep = await fetch(URL_FONCTION, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: C.supabaseCleAnon },
        body: JSON.stringify({
          courriel: courrielSaisi,
          entreprise: entrepriseSaisie,
          conditions: form.conditions.checked,
          turnstile: jetonTurnstile,
          // Lien d'agence (?marque=) : le serveur vérifie l'agence et l'enregistre
          marque: new URLSearchParams(location.search).get("marque") || sessionStorage.getItem("allo-marque-slug") || "",
        }),
      });
      var d = await rep.json().catch(function () { return {}; });
      if (d.complet) { marquerComplet(); throw new Error(d.erreur); }
      if (!rep.ok) {
        throw new Error(d.erreur || "L'inscription n'a pas pu être faite. Réessayez dans quelques minutes.");
      }
      dernierCourriel = courrielSaisi;
      derniereEntreprise = entrepriseSaisie;
      if (boxConf && txtCourriel) {
        txtCourriel.textContent = courrielSaisi;
        form.hidden = true;
        boxConf.hidden = false;
      } else {
        afficher("✓ Lien envoyé à : " + courrielSaisi + ". Vérifiez vos courriels (et vos spams).", "succes");
      }
    } catch (err) {
      afficher(err.message, "erreur");
    } finally {
      // Un jeton ne sert qu'une fois : il en faut un nouveau pour un autre essai ou pour corriger le courriel
      if (window.turnstile && turnstileWidgetId !== null) window.turnstile.reset(turnstileWidgetId);
      bouton.disabled = false;
      bouton.textContent = texteBouton;
    }
  });
})();
