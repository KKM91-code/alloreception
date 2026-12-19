// ===== Espace client Allo Réception : connexion, installation, tableau de bord =====
(function () {
  var C = window.ALLO_CONFIG || {};
  var page = document.body.dataset.page;
  var zoneMsg = document.getElementById("message");
  var zoneMsgBas = document.getElementById("message-bas");

  function message(texte, type) {
    if (zoneMsg) {
      zoneMsg.textContent = texte || "";
      zoneMsg.className = "message" + (type ? " message-" + type : "");
      zoneMsg.hidden = !texte;
    }
    if (zoneMsgBas) {
      zoneMsgBas.textContent = texte || "";
      zoneMsgBas.className = "message" + (type ? " message-" + type : "");
      zoneMsgBas.hidden = !texte;
    }
  }
  // +18195550199 → +1 819 555-0199
  function tel(n) {
    var m = String(n || "").match(/^\+1(\d{3})(\d{3})(\d{4})$/);
    return m ? "+1 " + m[1] + " " + m[2] + "-" + m[3] : (n || "");
  }
  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  if (!window.supabase || !C.supabaseUrl || C.supabaseUrl === "A_REMPLACER") {
    message("L'espace client sera disponible très bientôt. Pour toute question : contact@alloreception.ca", "info");
    return;
  }
  // Lu AVANT la création du client Supabase (qui efface l'adresse après l'avoir lue)
  var hashDepart = location.hash || "";
  var sb = window.supabase.createClient(C.supabaseUrl, C.supabaseCleAnon);

  // ---------- Liens reçus par courriel (invitation, connexion, nouveau mot de passe) ----------
  // Le lien mène à notre page avec ?token_hash=…&type=… ; le jeton n'est utilisé qu'au CLIC
  // sur le bouton : les robots qui inspectent les liens des courriels ne peuvent plus le « griller ».
  var paramsDepart = new URLSearchParams(location.search);
  var jetonLien = paramsDepart.get("token_hash");
  var typeLien = paramsDepart.get("type");
  if (!/^(invite|magiclink|recovery|email)$/.test(typeLien || "")) jetonLien = null;

  // Marque blanche dynamique (?marque=<slug>) pour les clients des agences partenaires
  (async function () {
    try {
      var slugMarque = paramsDepart.get("marque") || sessionStorage.getItem("allo-marque-slug") || "";
      if (!slugMarque) return;
      if (paramsDepart.get("marque")) sessionStorage.setItem("allo-marque-slug", slugMarque);
      var rAg = await sb.rpc("lire_marque_agence", { p_slug: slugMarque });
      var ag = Array.isArray(rAg.data) ? rAg.data[0] : rAg.data;
      if (!ag || !ag.nom_marque) return;
      document.title = ag.nom_marque + " — Espace client";
      var logoEl = document.querySelector(".entete .logo");
      if (logoEl) {
        if (ag.logo_url && /^https:\/\//i.test(ag.logo_url)) {
          logoEl.innerHTML = '<img src="' + esc(ag.logo_url) + '" alt="' + esc(ag.nom_marque) + '" style="height:28px;vertical-align:middle;margin-right:8px;border-radius:4px"><span>' + esc(ag.nom_marque) + "</span>";
        } else {
          logoEl.innerHTML = esc(ag.nom_marque);
        }
      }
      if (ag.couleur_accent && /^#[0-9a-f]{3,6}$/i.test(ag.couleur_accent)) {
        document.documentElement.style.setProperty("--jaune", ag.couleur_accent);
        document.documentElement.style.setProperty("--or", ag.couleur_accent);
      }
      if (ag.courriel_support) {
        document.querySelectorAll('a[href="mailto:contact@alloreception.ca"]').forEach(function (a) {
          a.href = "mailto:" + ag.courriel_support;
          a.textContent = ag.courriel_support;
        });
      }
    } catch (eAg) {}
  })();
  // Ancien format (jeton déjà utilisé par Supabase, résultat dans l'adresse après #)
  var hashParams = new URLSearchParams(hashDepart.replace(/^#/, ""));
  var erreurLien = hashParams.get("error_code") || hashParams.get("error");
  var typeHash = hashParams.get("type");
  var doitChoisirMdp = typeHash === "invite" || typeHash === "recovery";

  function messageLienInvalide() {
    message("Ce lien a déjà été utilisé ou a expiré. Allez sur la page Connexion et cliquez sur « Mot de passe oublié » pour en recevoir un nouveau, ou écrivez-nous : contact@alloreception.ca", "erreur");
  }

  // Affiche le bouton (ex. « Activer mon compte ») et attend le clic. Renvoie true si la session est ouverte.
  function activerLien(texteBouton) {
    return new Promise(function (resoudre) {
      var zone = document.createElement("div");
      zone.className = "activation-lien";
      var b = document.createElement("button");
      b.type = "button"; b.className = "bouton bouton-jaune"; b.textContent = texteBouton;
      zone.appendChild(b);
      zoneMsg.insertAdjacentElement("afterend", zone);
      message("Cliquez sur le bouton ci-dessous pour continuer.", "info");
      b.addEventListener("click", async function () {
        occupe(b, true, "Un instant…");
        await sb.auth.signOut({ scope: "local" });
        var r = await sb.auth.verifyOtp({ token_hash: jetonLien, type: typeLien });
        history.replaceState(null, "", location.pathname);
        zone.remove();
        if (r.error || !r.data.session) { messageLienInvalide(); return resoudre(false); }
        message("");
        doitChoisirMdp = typeLien === "invite" || typeLien === "recovery";
        resoudre(true);
      });
    });
  }

  // Traduit en français les erreurs de Supabase (aucun mot anglais ne doit s'afficher au client)
  var ERREURS = {
    same_password: "Ce mot de passe est déjà le vôtre.",
    weak_password: "Ce mot de passe est trop faible. Choisissez-en un plus long, avec des lettres et des chiffres.",
    invalid_credentials: "Courriel ou mot de passe incorrect.",
    email_not_confirmed: "Votre compte n'est pas encore activé. Cliquez sur le lien reçu par courriel.",
    otp_expired: "Ce lien a déjà été utilisé ou a expiré.",
    session_not_found: "Votre session a expiré. Reconnectez-vous.",
    session_expired: "Votre session a expiré. Reconnectez-vous.",
    refresh_token_not_found: "Votre session a expiré. Reconnectez-vous.",
    reauthentication_needed: "Pour des raisons de sécurité, reconnectez-vous avant de changer votre mot de passe.",
    over_request_rate_limit: "Trop d'essais. Attendez quelques minutes, puis réessayez.",
    over_email_send_rate_limit: "Trop de courriels envoyés. Attendez quelques minutes, puis réessayez.",
    user_not_found: "Aucun compte trouvé pour ce courriel.",
    validation_failed: "Une information est invalide. Vérifiez le formulaire.",
    "23514": "Un des champs est trop long. Raccourcissez-le, puis réessayez.",
  };
  var MESSAGES = [
    [/should be different from the old password/i, "same_password"],
    [/password should be|password is too weak|weak password/i, "weak_password"],
    [/invalid login credentials/i, "invalid_credentials"],
    [/email not confirmed/i, "email_not_confirmed"],
    [/expired|invalid or has expired/i, "otp_expired"],
    [/auth session missing|session.*not found/i, "session_not_found"],
    [/rate limit|too many requests/i, "over_request_rate_limit"],
  ];
  function codeErreur(err) {
    if (!err) return "";
    if (err.code && ERREURS[err.code]) return err.code;
    var t = String(err.message || err);
    for (var i = 0; i < MESSAGES.length; i++) if (MESSAGES[i][0].test(t)) return MESSAGES[i][1];
    return "";
  }
  function enFrancais(err) {
    if (err && err.francais) return err.message;
    var c = codeErreur(err);
    if (c) return ERREURS[c];
    if (/fetch|network|load failed/i.test(String(err && err.message))) return "Connexion Internet impossible. Vérifiez votre connexion, puis réessayez.";
    return "Une erreur est survenue. Réessayez dans un instant, ou écrivez-nous : contact@alloreception.ca";
  }

  // Appelle une fonction du serveur et renvoie un message d'erreur clair (déjà en français)
  async function fonction(nom, corps) {
    // Loi 25 : traitement forcé au Canada (région ca-central-1 de Supabase)
    var r = await sb.functions.invoke(nom + "?forceFunctionRegion=ca-central-1", { body: corps || {} });
    if (r.error) {
      var detail = null;
      try { detail = await r.error.context.json(); } catch (e) {}
      var err = new Error((detail && detail.erreur) || "Une erreur est survenue. Réessayez dans un instant.");
      err.francais = true;
      throw err;
    }
    return r.data;
  }
  function occupe(bouton, oui, texte) {
    if (!bouton) return;
    if (oui) { bouton.dataset.texte = bouton.textContent; bouton.textContent = texte || "Un instant…"; }
    else if (bouton.dataset.texte) bouton.textContent = bouton.dataset.texte;
    bouton.disabled = oui;
  }
  async function sessionOuConnexion() {
    var s = (await sb.auth.getSession()).data.session;
    if (!s) { location.replace("connexion.html?retour=" + encodeURIComponent(location.pathname.split("/").pop())); return null; }
    if (page === "espace" || (page === "installation" && !jetonLien)) {
      var aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      // 2FA demandée uniquement si le client l'a lui-même activée (optionnelle pour ne pas bloquer l'installation)
      if (aal.data && aal.data.nextLevel === "aal2" && aal.data.currentLevel !== "aal2") {
        location.replace("connexion.html?retour=" + encodeURIComponent(location.pathname.split("/").pop()));
        return null;
      }
    }
    return s;
  }
  async function monEntreprise() {
    var r = await sb.from("mon_tableau").select("*").maybeSingle();
    if (r.error) throw r.error;
    return r.data;
  }

  // ---------------- Page Connexion ----------------
  if (page === "connexion") {
    var params = new URLSearchParams(location.search);
    var retourDemande = params.get("retour");
    var retourValide = retourDemande && /^[a-z-]+\.html$/.test(retourDemande) ? retourDemande : "";
    var retour = retourValide || "espace-client.html";
    var formC = document.getElementById("form-connexion");
    var formN = document.getElementById("form-nouveau");
    var form2fa = document.getElementById("form-2fa");
    var form2faCfg = document.getElementById("form-2fa-config");
    var enrolementConnexionId = null;
    function estCourrielEquipe(mail) {
      return /^[a-z0-9._%+-]+@alloreception\.ca$/i.test(String(mail || "").trim());
    }
    async function afficherFormNouveau() {
      formC.hidden = true;
      formN.hidden = false;
      try {
        var s = (await sb.auth.getSession()).data.session;
        if (s && s.user && estCourrielEquipe(s.user.email)) {
          formN.motdepasse.minLength = 10;
          var lbl = formN.motdepasse.closest("label");
          if (lbl && lbl.firstChild && lbl.firstChild.nodeType === 3) {
            lbl.firstChild.textContent = "Nouveau mot de passe (10 caractères minimum)";
          }
        }
      } catch (e) {}
    }
    async function continuerApresMotDePasse() {
      var aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal.data && aal.data.currentLevel === "aal2") {
        location.replace(retour);
        return;
      }
      if (aal.data && aal.data.nextLevel === "aal2") {
        formC.hidden = true;
        if (form2fa) form2fa.hidden = false;
        message("Entrez le code à 6 chiffres de votre application d'authentification.", "info");
        return;
      }
      // 2FA facultative (activable dans Espace client) : accès direct sans bloquer le client
      location.replace(retour);
    }

    sb.auth.onAuthStateChange(function (evt) {
      if (evt === "PASSWORD_RECOVERY") { afficherFormNouveau(); }
    });
    if (jetonLien) {
      // Lien « mot de passe oublié » ou « lien de connexion » reçu par courriel
      formC.hidden = true;
      activerLien(typeLien === "recovery" ? "Choisir mon nouveau mot de passe" : "Me connecter").then(function (ok) {
        if (!ok) { formC.hidden = false; return; }
        if (typeLien === "recovery") { afficherFormNouveau(); } else { location.replace(retour); }
      });
    } else if (erreurLien) {
      messageLienInvalide();
    } else {
      sb.auth.getSession().then(function (r) {
        if (r.data.session && typeHash !== "recovery") continuerApresMotDePasse();
      });
    }

    formC.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var b = formC.querySelector("button[type=submit]");
      occupe(b, true, "Connexion…"); message("");
      var r = await sb.auth.signInWithPassword({ email: formC.courriel.value.trim(), password: formC.motdepasse.value });
      occupe(b, false);
      if (r.error) return message("Courriel ou mot de passe incorrect.", "erreur");
      await continuerApresMotDePasse();
    });
    if (form2fa) {
      form2fa.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var b = form2fa.querySelector("button[type=submit]");
        occupe(b, true, "Vérification…"); message("");
        var f = await sb.auth.mfa.listFactors();
        var totp = f.data && f.data.totp && f.data.totp.find(function (x) { return x.status === "verified"; });
        if (!totp) { occupe(b, false); return message("Facteur 2FA introuvable.", "erreur"); }
        var v = await sb.auth.mfa.challengeAndVerify({ factorId: totp.id, code: form2fa.code.value.trim() });
        occupe(b, false);
        if (v.error) return message("Code invalide ou expiré. Réessayez.", "erreur");
        location.replace(retour);
      });
    }
    if (form2faCfg) {
      form2faCfg.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var b = form2faCfg.querySelector("button[type=submit]");
        occupe(b, true, "Activation…"); message("");
        var v = await sb.auth.mfa.challengeAndVerify({ factorId: enrolementConnexionId, code: form2faCfg.code.value.trim() });
        occupe(b, false);
        if (v.error) return message("Code invalide. Vérifiez l'heure de votre téléphone et réessayez.", "erreur");
        location.replace(retour);
      });
    }
    document.getElementById("lien-magique").addEventListener("click", async function () {
      var courriel = formC.courriel.value.trim();
      if (!courriel) return message("Entrez d'abord votre courriel.", "erreur");
      occupe(this, true, "Envoi…");
      var r = await sb.auth.signInWithOtp({ email: courriel, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname.replace(/[^/]*$/, "") + retour } });
      occupe(this, false);
      message(r.error ? "Aucun compte trouvé pour ce courriel." : "Un lien de connexion vous a été envoyé par courriel.", r.error ? "erreur" : "succes");
    });
    document.getElementById("oubli").addEventListener("click", async function () {
      var courriel = formC.courriel.value.trim();
      if (!courriel) return message("Entrez d'abord votre courriel.", "erreur");
      occupe(this, true, "Envoi…");
      await sb.auth.resetPasswordForEmail(courriel, { redirectTo: location.origin + location.pathname });
      occupe(this, false);
      message("Si un compte existe, vous recevrez un courriel pour choisir un nouveau mot de passe.", "succes");
    });
    formN.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var sess = (await sb.auth.getSession()).data.session;
      var courrielActuel = sess && sess.user && sess.user.email ? sess.user.email : "";
      var estEquipe = estCourrielEquipe(courrielActuel);
      var minMdp = estEquipe ? 10 : 8;
      if (formN.motdepasse.value.length < minMdp) return message("Le mot de passe doit avoir au moins " + minMdp + " caractères.", "erreur");
      var b = formN.querySelector("button[type=submit]");
      if (b && b.disabled) return;
      occupe(b, true, "Enregistrement…");
      var r = await sb.auth.updateUser({ password: formN.motdepasse.value });
      // « déjà votre mot de passe » = succès
      if (r.error && codeErreur(r.error) !== "same_password") {
        occupe(b, false);
        var c = codeErreur(r.error);
        return message(c === "session_not_found" || c === "otp_expired" ? "Le lien a expiré. Recommencez « Mot de passe oublié »." : "Votre mot de passe n'a PAS été enregistré : " + enFrancais(r.error), "erreur");
      }
      var mailFinal = courrielActuel || (r.data && r.data.user && r.data.user.email) || "";
      var destination = (!retourValide && estCourrielEquipe(mailFinal)) ? "equipe.html" : retour;
      location.replace(destination);
    });
  }

  // ---------------- Page Installation ----------------
  if (page === "installation") {
    (async function () {
      if (jetonLien) {
        if (!(await activerLien(typeLien === "magiclink" ? "Ouvrir mon compte" : "Activer mon compte"))) return;
      } else if (erreurLien) {
        // Lien déjà utilisé ou expiré : on le dit clairement au lieu de renvoyer en silence à la connexion
        messageLienInvalide();
        return;
      }
      if (!(await sessionOuConnexion())) return;
      var e = await monEntreprise();
      var form = document.getElementById("form-installation");
      // Nouveau client (invitation) ou nouveau mot de passe : le mot de passe est obligatoire
      if (doitChoisirMdp) {
        form.motdepasse.required = true;
        form.motdepasse.placeholder = "8 caractères minimum";
        form.motdepasse.closest("label").firstChild.textContent = "Choisissez votre mot de passe * (pour vous reconnecter plus tard)";
      }
      if (!e) { message("Aucun abonnement n'est associé à ce compte. Écrivez-nous : contact@alloreception.ca", "erreur"); return; }
      ["nom", "secteur", "adresse", "telephone_entreprise", "heures", "services_prix", "consignes", "courriel_resumes", "telephone_transfert", "webhook_url"]
        .forEach(function (c) { if (form[c]) form[c].value = e[c] || ""; });
      var MODELES = {
        garage: {
          secteur: "Garage, mécanique générale et pneus",
          heures: "Lundi au vendredi 8 h à 17 h, samedi 9 h à 13 h, fermé le dimanche",
          services_prix: "Changement d'huile synthétique : 79 $\nPose et équilibrage de 4 pneus : 80 $\nInspection et freins : sur devis\nDiagnostic électronique : 95 $/h",
          consignes: "Ton chaleureux et professionnel. Nous ne faisons pas de carrosserie ni de peinture. Pour une crevaison ou remorquage urgent, noter le numéro et préciser qu'on rappelle rapidement."
        },
        clinique: {
          secteur: "Clinique dentaire et soins de santé",
          heures: "Lundi au jeudi 8 h à 18 h, vendredi 8 h à 15 h, fermé la fin de semaine",
          services_prix: "Examen complet et radiographies : sur rendez-vous\nNettoyage et détartrage : 140 $ à 180 $\nUrgence dentaire (douleur aiguë) : priorité le jour même",
          consignes: "Ton doux, rassurant et confidentiel. Ne jamais donner de diagnostic médical. En cas d'urgence vitale, demander de raccrocher et d'appeler le 9-1-1."
        },
        service: {
          secteur: "Plomberie, électricité et entretien résidentiel",
          heures: "Lundi au vendredi 7 h 30 à 17 h, appels d'urgence notés 24/7",
          services_prix: "Déplacement et évaluation : 95 $\nTaux horaire standard : 115 $/h\nSoumission gratuite pour travaux majeurs",
          consignes: "Demander toujours l'adresse complète et la nature du problème (fuite, panne, installation). Pour une fuite d'eau majeure ou odeur de gaz, rappeler les consignes de sécurité."
        },
        restaurant: {
          secteur: "Restaurant et restauration",
          heures: "Mardi au dimanche 11 h 30 à 22 h, fermé le lundi",
          services_prix: "Réservation de table : gratuite\nMenu du midi, souper, groupes et événements privés sur demande",
          consignes: "Pour une réservation, toujours demander la date, l'heure, le nombre de personnes et toute allergie alimentaire. Pour les commandes à emporter, préciser le délai habituel."
        },
        assurance: {
          secteur: "Agence et courtage d'assurances",
          heures: "Lundi au vendredi 8 h 30 à 17 h",
          services_prix: "Soumission auto, habitation et entreprise : gratuite\nRenouvellement ou modification de police : pris en charge par un courtier",
          consignes: "Qualifier la demande (auto, habitation, commercial ou réclamation), noter le nom complet et le meilleur moment pour rappeler. Ne jamais confirmer de couverture ni de prime exacte."
        },
        immobilier: {
          secteur: "Courtage immobilier",
          heures: "Lundi au dimanche 8 h à 20 h",
          services_prix: "Évaluation gratuite de propriété\nAchat, vente et prise de rendez-vous de visite",
          consignes: "Demander si l'appelant souhaite acheter, vendre ou visiter une propriété précise (noter l'adresse ou le quartier, le budget approximatif et ses coordonnées)."
        },
        finance: {
          secteur: "Conseil financier et gestion de patrimoine",
          heures: "Lundi au vendredi 9 h à 17 h",
          services_prix: "Première rencontre découverte (30 min) : offerte\nPlanification financière, REER, CELI, assurance vie",
          consignes: "Ton sobre, rassurant et confidentiel. Ne jamais donner de conseil financier ou fiscal au téléphone : proposer un rendez-vous avec un conseiller."
        },
        logiciel: {
          secteur: "Éditeur logiciel et services SaaS",
          heures: "Lundi au vendredi 8 h 30 à 17 h 30 (support et ventes)",
          services_prix: "Démonstration produit (15-30 min) : gratuite\nSupport technique ou facturation : ticket transmis à l'équipe",
          consignes: "Identifier s'il s'agit d'une demande de démo commerciale (nom de l'entreprise, taille d'équipe, besoin) ou d'un ticket de support technique (courriel du compte et description)."
        },
        dentiste: {
          secteur: "Clinique dentaire / MedSpa",
          heures: "Lundi au vendredi 8 h à 18 h, samedi 9 h à 14 h",
          services_prix: "Examen & nettoyage : selon tarif dentaire\nUrgence dentaire / douleur : créneau prioritaire le jour même\nSoins esthétiques / MedSpa : consultation sur rendez-vous",
          consignes: "Qualification patient : demander s'il s'agit d'un nouveau patient ou existant, le soin souhaité (nettoyage, urgence, esthétique) et ses disponibilités (matin ou après-midi). Douleur aiguë ou gonflement = urgence prioritaire."
        },
        salon: {
          secteur: "Salon de coiffure / Beauté",
          heures: "Mardi au vendredi 9 h à 19 h, samedi 9 h à 16 h",
          services_prix: "Coupe femme / homme : 45 $ à 75 $\nColoration / balayage : sur estimation\nSoins esthétiques / ongles : sur rendez-vous",
          consignes: "Qualification client : demander la prestation souhaitée, si le client a une préférence pour un(e) styliste, et ses disponibilités. Préciser qu'un avis de 24 h est apprécié en cas d'annulation."
        },
        couture: {
          secteur: "Atelier de couture & retouches",
          heures: "Mardi au samedi 9 h 30 à 17 h 30",
          services_prix: "Ourlet pantalon / robe : dès 20 $\nAjustement complet / robe de soirée : sur essayage\nConfection sur mesure : devis après prise de mesures",
          consignes: "Qualification client : demander le type de vêtement, le travail souhaité (ourlet, fermeture éclair, ajustement, sur mesure) et la date limite souhaitée (ex. mariage ou événement)."
        },
        avocat: {
          secteur: "Cabinet d'avocats / Notaire",
          heures: "Lundi au vendredi 8 h 30 à 17 h",
          services_prix: "Première consultation juridique / notariale : sur rendez-vous\nDossiers immobiliers, famille, succession, affaires",
          consignes: "Qualification confidentielle : demander le domaine du dossier (immobilier, famille, affaires, succession), le degré d'urgence (date d'audience ou signature) et le nom complet. Ne jamais donner d'avis juridique par téléphone."
        },
        chantier: {
          secteur: "Plomberie / Électricité / Métiers de chantier",
          heures: "Lundi au vendredi 7 h à 18 h · Urgences 24/7",
          services_prix: "Déplacement & diagnostic : dès 95 $\nSoumission travaux / rénovation : gratuite sur place",
          consignes: "Qualification chantier : demander l'adresse complète (secteur/ville), la nature du problème (fuite, panne, installation, soumission) et si c'est une urgence immédiate. Fuite majeure ou panne de courant = alerte SMS prioritaire."
        }
      };
      document.querySelectorAll(".modele-secteur").forEach(function (b) {
        b.addEventListener("click", function () {
          var m = MODELES[b.dataset.modele];
          if (!m) return;
          ["secteur", "heures", "services_prix", "consignes"].forEach(function (k) {
            if (form[k]) form[k].value = m[k];
          });
          message("Modèle appliqué ! Ajustez les détails selon votre entreprise puis enregistrez.", "info");
        });
      });

      // Préremplissage intelligent du formulaire d'installation (100 % modifiable par le client)
      if (!e.installation_complete) {
        var indice = String((e.nom || "") + " " + (e.secteur || "")).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        var cleAuto = null;
        if (/garage|auto|meca|pneu|carross/.test(indice)) cleAuto = "garage";
        else if (/dent|medspa|ortho/.test(indice)) cleAuto = "dentiste";
        else if (/clinique|sante|physio|chiro|osteo|medic/.test(indice)) cleAuto = "clinique";
        else if (/salon|coiff|beaut|esthet|barbier|ongle/.test(indice)) cleAuto = "salon";
        else if (/plomb|electr|chauff|climat|hvac|toit|reno|construct/.test(indice)) cleAuto = "chantier";
        else if (/avocat|notaire|jurid|droit/.test(indice)) cleAuto = "juridique";
        else if (/couture|atelier|retouche/.test(indice)) cleAuto = "couture";
        else if (/resto|restaurant|cafe|bistro|traiteur/.test(indice)) cleAuto = "restaurant";
        else if (/immo|courtier|hypothe/.test(indice)) cleAuto = "immobilier";
        else if (/vet|animal/.test(indice)) cleAuto = "veterinaire";
        var defautAuto = (cleAuto && MODELES[cleAuto]) || {
          secteur: "Services aux entreprises et particuliers (PME)",
          heures: "Lundi au vendredi 8 h 30 à 17 h 30 · Samedi sur rendez-vous",
          services_prix: "Soumission / évaluation gratuite\nService standard selon les besoins du client\nUrgence prioritaire disponible",
          consignes: "Accueillir chaleureusement le client, noter son nom complet, son numéro de rappel et la raison précise de son appel. En cas d'urgence, envoyer immédiatement le résumé par courriel/SMS."
        };
        var aPrerempli = false;
        ["secteur", "heures", "services_prix", "consignes"].forEach(function (k) {
          if (form[k] && !String(form[k].value || "").trim() && defautAuto[k]) {
            form[k].value = defautAuto[k];
            aPrerempli = true;
          }
        });
        if (form.courriel_resumes && !String(form.courriel_resumes.value || "").trim() && e.courriel) {
          form.courriel_resumes.value = e.courriel;
        }
        if (aPrerempli) {
          message("✨ Formulaire déjà prérempli pour vous faire gagner du temps — modifiez simplement ce que vous voulez à votre guise !", "info");
        }
      }
      if (form.transfert_actif) form.transfert_actif.checked = !!e.transfert_actif;
      var blocEnr = document.getElementById("bloc-enregistrement");
      if (blocEnr) blocEnr.hidden = e.forfait !== "premium";
      if (form.enregistrement_actif) form.enregistrement_actif.checked = !!e.enregistrement_actif;
      var blocAgenda = document.getElementById("bloc-agenda");
      var etatAgenda = document.getElementById("etat-agenda");
      var btnAgenda = document.getElementById("btn-agenda");
      function rafraichirAgenda() {
        if (!blocAgenda) return;
        blocAgenda.hidden = !e.rendez_vous;
        if (!e.rendez_vous) return;
        if (form.agenda_duree_minutes) form.agenda_duree_minutes.value = String(e.agenda_duree_minutes || 30);
        if (form.sms_confirmation_actif) form.sms_confirmation_actif.checked = !!e.sms_confirmation_actif;
        if (etatAgenda) etatAgenda.textContent = e.agenda_connecte ? "Connecté (" + (e.agenda_courriel || "Google Agenda") + ")" : "Non connecté";
        if (btnAgenda) btnAgenda.textContent = e.agenda_connecte ? "Déconnecter" : "Connecter mon Google Agenda";
      }
      rafraichirAgenda();
      var retourAgenda = new URLSearchParams(location.search).get("agenda");
      if (retourAgenda === "ok") message("Google Agenda connecté avec succès !", "succes");
      else if (retourAgenda === "annule") message("Connexion à Google Agenda annulée.", "info");
      else if (retourAgenda === "erreur") message("Impossible de connecter Google Agenda. Réessayez.", "erreur");
      if (btnAgenda) {
        btnAgenda.addEventListener("click", async function () {
          occupe(btnAgenda, true, e.agenda_connecte ? "Déconnexion…" : "Redirection…");
          try {
            var rep = await fonction("google-agenda", { action: e.agenda_connecte ? "deconnecter" : "connecter" });
            if (rep && rep.url) { location.href = rep.url; return; }
            e.agenda_connecte = false; e.agenda_courriel = "";
            rafraichirAgenda();
            message("Google Agenda déconnecté.", "info");
          } catch (err) {
            message(err.message || "Erreur Google Agenda.", "erreur");
          } finally {
            occupe(btnAgenda, false);
          }
        });
      }
      document.getElementById("forfait-actuel").textContent = e.forfait_nom + (e.statut === "essai" ? " · essai gratuit" : "");
      // Brouillon gardé si la session a expiré pendant le remplissage (jamais le mot de passe)
      var CHAMPS = ["nom", "secteur", "adresse", "telephone_entreprise", "heures", "services_prix", "consignes", "courriel_resumes", "telephone_transfert"];
      try {
        var brouillon = JSON.parse(sessionStorage.getItem("allo-brouillon-installation") || "null");
        if (brouillon) {
          CHAMPS.forEach(function (c) { if (form[c] && brouillon[c] != null) form[c].value = brouillon[c]; });
          if (form.transfert_actif && brouillon.transfert_actif != null) form.transfert_actif.checked = !!brouillon.transfert_actif;
          sessionStorage.removeItem("allo-brouillon-installation");
          message("Vos informations ont été gardées. Vérifiez-les, puis cliquez sur le bouton.", "info");
        }
      } catch (x) {}
      form.hidden = false;
      if (e.installation_complete) document.getElementById("titre-installation").textContent = "Mes réglages";

      // Extrait les liens spéciaux [SIGNATURE:https://...] et [PAIEMENT:https://...] des consignes vers leurs champs dédiés
      if (form.consignes) {
        var txtC = String(form.consignes.value || "");
        var mSig = txtC.match(/\[SIGNATURE:(https:\/\/[^\s\]]+)\]/i);
        if (mSig && form.lien_signature) {
          form.lien_signature.value = mSig[1];
          txtC = txtC.replace(/\s*\[SIGNATURE:[^\]]*\]\s*/gi, "\n");
        }
        var mPay = txtC.match(/\[PAIEMENT:(https:\/\/[^\s\]]+)\]/i);
        if (mPay && form.lien_paiement) {
          form.lien_paiement.value = mPay[1];
          txtC = txtC.replace(/\s*\[PAIEMENT:[^\]]*\]\s*/gi, "\n");
        }
        var mCal = txtC.match(/\[AGENDA_LIEN:(https:\/\/[^\s\]]+)\]/i);
        if (mCal && form.lien_agenda) {
          form.lien_agenda.value = mCal[1];
          txtC = txtC.replace(/\s*\[AGENDA_LIEN:[^\]]*\]\s*/gi, "\n");
        }
        var mAvis = txtC.match(/\[AVIS_GOOGLE:(https:\/\/[^\s\]]+)\]/i);
        if (mAvis && form.lien_avis_google) {
          form.lien_avis_google.value = mAvis[1];
          txtC = txtC.replace(/\s*\[AVIS_GOOGLE:[^\]]*\]\s*/gi, "\n");
        }
        var mAg = txtC.match(/\[AGENDAS:([^\]]+)\]/i);
        if (mAg && form.agendas_employes) {
          form.agendas_employes.value = mAg[1].split(";").map(function (s) { return s.trim(); }).filter(Boolean).join("\n");
          txtC = txtC.replace(/\s*\[AGENDAS:[^\]]*\]\s*/gi, "\n");
        }
        form.consignes.value = txtC.trim();
      }

      // Guide interactif étape par étape (Gratuit & Payant)
      var guideProchaine = document.getElementById("guide-prochaine-action");
      var majGuide = function (etapeActive, texteProchain) {
        if (guideProchaine && texteProchain) {
          guideProchaine.innerHTML = "<strong>Étape suivante :</strong> " + texteProchain;
        }
        [1, 2, 3, 4].forEach(function (n) {
          var el = document.getElementById("etape-g-" + n);
          if (!el) return;
          if (n < etapeActive) {
            el.style.background = "rgba(52,211,153,.14)";
            el.style.borderColor = "rgba(52,211,153,.4)";
          } else if (n === etapeActive) {
            el.style.background = "rgba(250,204,21,.12)";
            el.style.borderColor = "rgba(250,204,21,.45)";
          } else {
            el.style.background = "rgba(255,255,255,.04)";
            el.style.borderColor = "rgba(255,255,255,.12)";
          }
        });
      };
      var g3Titre = document.getElementById("etape-g-3-titre");
      var g3Desc = document.getElementById("etape-g-3-desc");
      if (g3Titre && g3Desc) {
        if (e.statut === "gratuit") {
          g3Titre.textContent = "3. Vérification SMS / appel";
          g3Desc.textContent = "Confirmez votre numéro actuel (6 chiffres).";
        } else {
          g3Titre.textContent = "3. Agenda & options";
          g3Desc.textContent = "Google Agenda, transfert ou options (facultatif).";
        }
      }
      document.querySelectorAll(".modele-secteur").forEach(function (btnM) {
        btnM.addEventListener("click", function () {
          var prochain = e.statut === "gratuit"
            ? "ajustez votre nom et vos horaires ci-dessous, puis descendez à l'étape 3 pour vérifier votre numéro par SMS ou appel."
            : "ajustez votre nom et vos horaires ci-dessous, puis descendez cliquer sur le bouton jaune « Enregistrer et activer ma réceptionniste ».";
          majGuide(2, prochain);
          message("Modèle pré-rempli ✔ Étape suivante : " + prochain, "succes");
        });
      });

      // Guides 1-clic pour connecter Plannit, Jobber, ProgressionLive, Jane App, Square sans migration
      var GUIDES_CRM = {
        plannit: "<strong>Plannit (forfait Croissance ou Zapier/Make) :</strong> 1) Créez un scénario « Webhook entrant » dans Zapier ou Make. 2) Collez son URL https:// dans le champ Webhook ci-dessus. 3) Reliez l'action « Créer un client / demande » dans Plannit : chaque appel crée automatiquement sa fiche !",
        jobber: "<strong>Jobber :</strong> 1) Dans Zapier/Make, choisissez le déclencheur « Catch Hook (Webhook) ». 2) Collez l'URL https:// ci-dessus. 3) Choisissez l'action « Jobber → Create Request / Client » : chaque appelant apparaît directement dans Jobber.",
        progressionlive: "<strong>ProgressionLive :</strong> 1) Créez un Webhook entrant dans Make ou Zapier. 2) Collez son URL https:// ci-dessus. 3) Reliez à l'API / connecteur ProgressionLive pour ouvrir automatiquement une tâche de répartition à chaque appel.",
        janeapp: "<strong>Jane App :</strong> 1) Collez votre lien de prise de rendez-vous en ligne Jane App (https://votreclinique.janeapp.com) dans le champ « Lien d'agenda externe » juste au-dessus : votre réceptionniste l'enverra automatiquement par SMS après l'appel !",
        square: "<strong>Square / Square Appointments :</strong> 1) Collez votre lien Square Appointments dans « Lien d'agenda externe » ci-dessus pour l'envoi SMS instantané, et/ou votre Webhook Zapier → Square Customers dans le champ Webhook."
      };
      var zoneCrm = document.getElementById("guide-crm-texte");
      document.querySelectorAll(".guide-crm-btn").forEach(function (bc) {
        bc.addEventListener("click", function () {
          var k = bc.dataset.crm;
          if (!zoneCrm || !GUIDES_CRM[k]) return;
          zoneCrm.innerHTML = GUIDES_CRM[k];
          zoneCrm.hidden = false;
        });
      });

      // Ajout rapide d'une règle en langage naturel dans les consignes
      var btnRegle = document.getElementById("btn-ajouter-regle");
      if (btnRegle && form.consignes) {
        btnRegle.addEventListener("click", function () {
          var inpR = document.getElementById("regle-naturelle");
          var txt = inpR ? inpR.value.trim() : "";
          if (!txt) return message("Écrivez d'abord une règle simple à ajouter.", "info");
          var cur = form.consignes.value.trim();
          form.consignes.value = (cur ? cur + "\n- " : "- ") + txt;
          inpR.value = "";
          var suite = e.statut === "gratuit" && aVerifier
            ? "vérifiez votre numéro à l'étape 3 ci-dessous, puis cliquez sur « Enregistrer et activer ma réceptionniste »."
            : "cliquez sur le bouton jaune « Enregistrer et activer ma réceptionniste » en bas de page pour obtenir votre numéro.";
          majGuide(e.statut === "gratuit" && aVerifier ? 3 : 4, suite);
          message("Règle ajoutée ✔ Étape suivante : " + suite, "succes");
        });
      }

      // Parseur de documents d'onboarding (PDF, image, TXT ou texte collé)
      var btnDoc = document.getElementById("btn-analyser-doc");
      if (btnDoc) {
        btnDoc.addEventListener("click", async function () {
          var inpF = document.getElementById("doc-fichier");
          var inpU = document.getElementById("doc-url");
          var inpT = document.getElementById("doc-texte");
          var fichier = inpF && inpF.files && inpF.files[0];
          var urlSite = inpU ? inpU.value.trim() : "";
          var texteColle = inpT ? inpT.value.trim() : "";
          if (!fichier && !urlSite && !texteColle) {
            return message("Ajoutez un fichier (PDF, image, TXT), l'adresse https:// de votre site ou collez votre texte.", "info");
          }
          if (urlSite && !/^https:\/\//i.test(urlSite)) {
            return message("L'adresse de votre site doit commencer par https://", "erreur");
          }
          if (fichier && fichier.size > 4 * 1024 * 1024) {
            return message("Le fichier dépasse 4 Mo. Compressez-le ou collez le texte directement.", "erreur");
          }
          occupe(btnDoc, true, "Analyse en cours…");
          message("");
          try {
            var payload = { texte: texteColle, url_site: urlSite || undefined };
            if (fichier) {
              var b64 = await new Promise(function (resolve, reject) {
                var reader = new FileReader();
                reader.onload = function () {
                  var res = String(reader.result || "");
                  var idx = res.indexOf(",");
                  resolve(idx >= 0 ? res.slice(idx + 1) : res);
                };
                reader.onerror = function () { reject(new Error("Lecture du fichier impossible.")); };
                reader.readAsDataURL(fichier);
              });
              payload.fichier_base64 = b64;
              payload.mime_type = fichier.type || (fichier.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "text/plain");
            }
            var rep = await fonction("extraire-document", payload);
            var d = rep && rep.donnees ? rep.donnees : {};
            var nbRemplis = 0;
            ["nom", "secteur", "adresse", "telephone_entreprise", "heures", "services_prix", "consignes"].forEach(function (k) {
              if (form[k] && d[k]) { form[k].value = d[k]; nbRemplis++; }
            });
            if (nbRemplis > 0) {
              var suiteDoc = e.statut === "gratuit" && aVerifier
                ? "vérifiez les champs pré-remplis ci-dessous, puis descendez à l'étape 3 pour vérifier votre numéro par SMS ou appel."
                : "vérifiez les champs pré-remplis ci-dessous, puis cliquez sur « Enregistrer et activer ma réceptionniste » en bas de page.";
              majGuide(2, suiteDoc);
              message("Document analysé ✔ " + nbRemplis + " champ(s) pré-rempli(s). Étape suivante : " + suiteDoc, "succes");
            } else {
              message("Aucune information exploitable trouvée dans ce document.", "info");
            }
          } catch (err) {
            message(enFrancais(err), "erreur");
          } finally {
            occupe(btnDoc, false);
          }
        });
      }

      // Forfait Gratuit : un seul compte par entreprise → numéro de l'entreprise vérifié par code (SMS ou appel)
      var aVerifier = e.statut === "gratuit" && !e.telephone_verifie_le;
      var blocVerif = document.getElementById("bloc-verif");
      if (blocVerif && e.statut === "gratuit") {
        blocVerif.hidden = false;
        var etatV = document.getElementById("verif-etat"), telV = document.getElementById("verif-tel");
        var afficherEtat = function (texte, ok) { etatV.textContent = texte; etatV.hidden = false; etatV.style.color = ok ? "#7ee2a8" : ""; };
        if (!aVerifier) {
          blocVerif.querySelector(".grille-2").hidden = true;
          afficherEtat("Numéro de l'entreprise vérifié ✔ " + (tel(e.telephone_verifie) || "") + " — Étape suivante : cliquez sur le bouton jaune « Enregistrer et activer ma réceptionniste » juste en dessous.", true);
          majGuide(4, "cliquez sur le bouton jaune « Enregistrer et activer ma réceptionniste » en bas de page pour créer votre numéro canadien.");
        } else {
          telV.value = form.telephone_entreprise.value;
          var envoyerCode = async function (bouton, canal) {
            occupe(bouton, true, "Envoi…");
            try {
              var r = await fonction("verifier-telephone", { action: "envoyer", telephone: telV.value.trim(), canal: canal });
              var zoneCode = document.getElementById("verif-zone-code");
              zoneCode.hidden = false;
              afficherEtat((r.message || "Code envoyé ✔") + " Étape suivante : entrez le code à 6 chiffres dans la case ci-dessous, puis cliquez sur « Confirmer le code ».", true);
              majGuide(3, "entrez le code à 6 chiffres reçu dans la case qui vient d'apparaître, puis cliquez sur « Confirmer le code ».");
              if (document.getElementById("verif-code")) document.getElementById("verif-code").focus();
            } catch (err) { afficherEtat(enFrancais(err), false); }
            finally { occupe(bouton, false); }
          };
          document.getElementById("verif-sms").addEventListener("click", function () { envoyerCode(this, "sms"); });
          document.getElementById("verif-appel").addEventListener("click", function () { envoyerCode(this, "appel"); });
          document.getElementById("verif-confirmer").addEventListener("click", async function () {
            occupe(this, true, "Vérification…");
            try {
              var r = await fonction("verifier-telephone", { action: "confirmer", code: document.getElementById("verif-code").value.trim() });
              aVerifier = false;
              form.telephone_entreprise.value = r.telephone_lisible || telV.value;
              blocVerif.querySelector(".grille-2").hidden = true;
              document.getElementById("verif-zone-code").hidden = true;
              afficherEtat("Numéro vérifié ✔ Dernière étape : cliquez sur le bouton jaune « Enregistrer et activer ma réceptionniste » juste en dessous pour recevoir votre numéro canadien !", true);
              majGuide(4, "cliquez sur le bouton jaune « Enregistrer et activer ma réceptionniste » juste en dessous pour obtenir votre numéro canadien.");
              var btnSub = form.querySelector("button[type=submit]");
              if (btnSub) btnSub.scrollIntoView({ behavior: "smooth", block: "center" });
            } catch (err) { afficherEtat(enFrancais(err), false); }
            finally { occupe(this, false); }
          });
        }
      }

      var envoiEnCours = false;      // empêche tout double envoi (double clic, touche Entrée…)
      var mdpEnregistre = null;      // mot de passe déjà enregistré pendant cette visite
      form.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        if (envoiEnCours) return;
        if (!form.nom.value.trim()) {
          message("Veuillez entrer le nom de votre entreprise (champ obligatoire *).", "erreur");
          form.nom.scrollIntoView({ behavior: "smooth", block: "center" });
          form.nom.focus();
          return;
        }
        if (!form.heures.value.trim()) {
          message("Veuillez entrer vos heures d'ouverture (champ obligatoire *, ou cliquez sur un modèle rapide en haut).", "erreur");
          form.heures.scrollIntoView({ behavior: "smooth", block: "center" });
          form.heures.focus();
          return;
        }
        var mdp = form.motdepasse.value;
        if (doitChoisirMdp && !mdp) {
          message("Veuillez choisir un mot de passe (au moins 8 caractères) pour pouvoir vous reconnecter plus tard.", "erreur");
          form.motdepasse.scrollIntoView({ behavior: "smooth", block: "center" });
          form.motdepasse.focus();
          return;
        }
        if (mdp && mdp.length < 8) {
          message("Le mot de passe doit avoir au moins 8 caractères.", "erreur");
          form.motdepasse.scrollIntoView({ behavior: "smooth", block: "center" });
          form.motdepasse.focus();
          return;
        }
        if (aVerifier) {
          message("Étape 3 requise : vérifiez d'abord le numéro de téléphone de votre entreprise dans l'encadré juste au-dessus (code SMS ou appel), puis cliquez de nouveau ici.", "erreur");
          if (blocVerif) blocVerif.scrollIntoView({ behavior: "smooth", block: "center" });
          if (document.getElementById("verif-tel")) document.getElementById("verif-tel").focus();
          return;
        }
        var b = form.querySelector("button[type=submit]");
        envoiEnCours = true;
        occupe(b, true, "Enregistrement…");   // bouton désactivé jusqu'à la fin, quoi qu'il arrive
        message("");
        var etapes = [];
        try {
          // 0) La session est-elle toujours valide ? (getSession la renouvelle si besoin)
          var s = (await sb.auth.getSession()).data.session;
          if (!s) {
            try {
              var d = {}; CHAMPS.forEach(function (c) { d[c] = form[c].value; });
              if (form.transfert_actif) d.transfert_actif = form.transfert_actif.checked;
              sessionStorage.setItem("allo-brouillon-installation", JSON.stringify(d));
            } catch (x) {}
            return message("Votre session a expiré : rien n'a été enregistré. Vos informations sont gardées. Reconnectez-vous sur la page Connexion (ou cliquez sur « Mot de passe oublié »), puis revenez ici.", "erreur");
          }
          // 1) Mot de passe (sauf s'il vient déjà d'être enregistré pendant cette visite)
          if (mdp && mdp !== mdpEnregistre) {
            b.textContent = "Enregistrement du mot de passe…";
            var p = await sb.auth.updateUser({ password: mdp });
            // « Ce mot de passe est déjà le vôtre » = le bon mot de passe est déjà enregistré : c'est un succès
            if (p.error && codeErreur(p.error) !== "same_password") {
              return message("Votre mot de passe n'a PAS été enregistré : " + enFrancais(p.error) + " Vos autres informations n'ont pas encore été envoyées.", "erreur");
            }
            mdpEnregistre = mdp;
            doitChoisirMdp = false;
            form.motdepasse.required = false;
            form.motdepasse.value = "";   // vidé : il ne sera pas renvoyé au prochain clic
            form.motdepasse.placeholder = "Mot de passe enregistré ✔ (laisser vide)";
          }
          if (mdpEnregistre) etapes.push("votre mot de passe");

          // 2) Informations de l'entreprise
          b.textContent = "Enregistrement de vos informations…";
          var maj = {};
          CHAMPS.forEach(function (c) { maj[c] = form[c].value.trim(); });
          var baseConsignes = (maj.consignes || "")
            .replace(/\s*\[SIGNATURE:[^\]]*\]\s*/gi, "\n")
            .replace(/\s*\[PAIEMENT:[^\]]*\]\s*/gi, "\n")
            .replace(/\s*\[AGENDA_LIEN:[^\]]*\]\s*/gi, "\n")
            .replace(/\s*\[AVIS_GOOGLE:[^\]]*\]\s*/gi, "\n")
            .replace(/\s*\[AGENDAS:[^\]]*\]\s*/gi, "\n")
            .trim();
          var tagsSpeciaux = [];
          if (form.lien_signature && /^https:\/\//i.test(form.lien_signature.value.trim())) {
            tagsSpeciaux.push("[SIGNATURE:" + form.lien_signature.value.trim() + "]");
          }
          if (form.lien_paiement && /^https:\/\//i.test(form.lien_paiement.value.trim())) {
            tagsSpeciaux.push("[PAIEMENT:" + form.lien_paiement.value.trim() + "]");
          }
          if (form.lien_agenda && /^https:\/\//i.test(form.lien_agenda.value.trim())) {
            tagsSpeciaux.push("[AGENDA_LIEN:" + form.lien_agenda.value.trim() + "]");
          }
          if (form.lien_avis_google && /^https:\/\//i.test(form.lien_avis_google.value.trim())) {
            tagsSpeciaux.push("[AVIS_GOOGLE:" + form.lien_avis_google.value.trim() + "]");
          }
          if (form.agendas_employes && form.agendas_employes.value.trim()) {
            var paires = form.agendas_employes.value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l.indexOf("=") > 0; });
            if (paires.length) tagsSpeciaux.push("[AGENDAS:" + paires.join(";") + "]");
          }
          if (tagsSpeciaux.length) {
            maj.consignes = (baseConsignes ? baseConsignes + "\n" : "") + tagsSpeciaux.join("\n");
          } else {
            maj.consignes = baseConsignes;
          }
          if (form.webhook_url) maj.webhook_url = form.webhook_url.value.trim() || null;
          if (form.transfert_actif) maj.transfert_actif = form.transfert_actif.checked;
          if (e.forfait === "premium" && form.enregistrement_actif) maj.enregistrement_actif = form.enregistrement_actif.checked;
          if (e.rendez_vous && form.agenda_duree_minutes) maj.agenda_duree_minutes = Number(form.agenda_duree_minutes.value) || 30;
          if (e.rendez_vous && form.sms_confirmation_actif) maj.sms_confirmation_actif = form.sms_confirmation_actif.checked;
          var r = await sb.from("entreprises").update(maj).eq("id", e.id).select("id");
          // Aucune ligne modifiée = refus silencieux de la base (session perdue) : c'est une erreur
          if (!r.error && (!r.data || !r.data.length)) r.error = { code: "session_not_found" };
          if (r.error) {
            return message((etapes.length ? "Votre mot de passe est enregistré ✔, mais vos informations n'ont pas pu l'être : " : "Vos informations n'ont pas pu être enregistrées : ") + enFrancais(r.error), "erreur");
          }
          etapes.push("les informations de votre entreprise");

          // 3) Numéro de téléphone de la réceptionniste
          if (!e.numero_vapi) b.textContent = "Création de votre numéro…";
          try {
            var res = await fonction("installer");
            // Numéro pas encore possible : l'installation est quand même terminée (« en préparation »)
            if (res && res.en_attente) { location.href = "espace-client.html?attente=1"; return; }
            location.href = "espace-client.html?pret=" + encodeURIComponent(res.numero || "");
          } catch (err) {
            message("C'est enregistré ✔ (" + etapes.join(" et ") + "). Mais la création du numéro de téléphone de votre réceptionniste n'a pas fonctionné (" + enFrancais(err).replace(/\.$/, "")
              + "). Inutile de retaper votre mot de passe : vous pouvez vous connecter avec. Réessayez plus tard en cliquant de nouveau sur le bouton, ou écrivez-nous : contact@alloreception.ca", "erreur");
          }
        } catch (err) {
          message(enFrancais(err), "erreur");
        } finally {
          envoiEnCours = false;
          occupe(b, false);
        }
      });
    })().catch(function (err) { message(enFrancais(err), "erreur"); });
  }

  // ---------------- Page Espace client ----------------
  if (page === "espace") {
    (async function () {
      var s = await sessionOuConnexion();
      if (!s) return;
      var e = await monEntreprise();
      if (!e) { message("Aucun abonnement n'est associé à " + s.user.email + ". Écrivez-nous : contact@alloreception.ca", "erreur"); return; }
      if (!e.installation_complete) { location.replace("installation.html"); return; }

      var STATUTS = { essai: "Essai gratuit", actif: "Actif", gratuit: "Gratuit", suspendu: "Suspendu (paiement en attente)", annule: "Annulé" };
      var gratuit = e.statut === "gratuit";
      var utilise = Number(e.minutes_utilisees), limite = Number(e.minutes_limite);
      var pct = Math.min(100, Math.round(utilise / limite * 100));
      var nom = function (id) { return document.getElementById(id); };
      nom("e-nom").textContent = e.nom;
      nom("e-forfait").textContent = e.forfait_nom;
      nom("e-statut").textContent = STATUTS[e.statut] || e.statut;
      nom("e-statut").className = "pastille-statut statut-" + e.statut;
      nom("e-numero").textContent = tel(e.numero_vapi) || (e.numero_en_attente ? "En préparation" : "—");
      if (e.numero_en_attente && !e.numero_vapi) nom("en-preparation").hidden = false;
      var blocQr = nom("bloc-qr"), imgQr = nom("img-qr"), btnQr = nom("bouton-imprimer-qr");
      if (e.numero_vapi && blocQr && imgQr && btnQr && typeof window.qrcode === "function") {
        // Code QR fabriqué dans le navigateur (qrcode.js) : le numéro n'est envoyé à aucun service extérieur.
        var qr = window.qrcode(0, "M");
        qr.addData("tel:" + e.numero_vapi);
        qr.make();
        var qrUrl = qr.createDataURL(8, 2);
        imgQr.src = qrUrl;
        blocQr.hidden = false;
        btnQr.addEventListener("click", function () {
          var w = window.open("", "_blank", "width=520,height=640");
          if (!w) return;
          w.document.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Affiche ' + esc(e.nom) + '</title>' +
            '<style>body{font-family:system-ui,sans-serif;text-align:center;padding:40px;color:#0F1733}img{width:240px;height:240px;margin:20px 0}.num{font-size:1.5rem;font-weight:800}</style></head>' +
            '<body><h1>' + esc(e.nom) + '</h1><p>Scannez pour joindre notre réceptionniste 24/7 (appels et rendez-vous)</p>' +
            '<img src="' + qrUrl + '" alt="Code QR"><p class="num">' + esc(tel(e.numero_vapi)) + '</p>' +
            '</body></html>');
          w.document.close();
          // Impression lancée d'ici : la fenêtre hérite de la CSP, qui bloque les scripts intégrés.
          w.focus();
          setTimeout(function () { w.print(); }, 300);
        });
        var btnWidget = nom("bouton-copier-widget");
        if (btnWidget && navigator.clipboard) {
          btnWidget.addEventListener("click", function () {
            var code = '<a href="tel:' + e.numero_vapi + '" style="display:inline-flex;align-items:center;gap:8px;padding:12px 20px;border-radius:999px;background:#0F1733;color:#FACC15;font-weight:700;text-decoration:none;font-family:system-ui,sans-serif">📞 Parler à notre réceptionniste 24/7 (' + tel(e.numero_vapi) + ')</a>';
            navigator.clipboard.writeText(code).then(function () {
              btnWidget.textContent = "Code copié ✔";
              setTimeout(function () { btnWidget.textContent = "Copier le bouton d'appel"; }, 2200);
            });
          });
        }
        var btnBulle = nom("bouton-copier-bulle");
        if (btnBulle && navigator.clipboard) {
          btnBulle.addEventListener("click", function () {
            var codeBulle = '<div style="position:fixed;right:18px;bottom:18px;z-index:9999;display:flex;gap:8px;font-family:system-ui,sans-serif"><a href="tel:' + e.numero_vapi + '" style="padding:11px 16px;border-radius:999px;background:#0F1733;color:#FACC15;font-weight:700;text-decoration:none;box-shadow:0 8px 24px rgba(0,0,0,.35)">📞 Appeler 24/7</a><a href="sms:' + e.numero_vapi + '" style="padding:11px 16px;border-radius:999px;background:#2563EB;color:#fff;font-weight:700;text-decoration:none;box-shadow:0 8px 24px rgba(0,0,0,.35)">💬 Texto</a></div>';
            navigator.clipboard.writeText(codeBulle).then(function () {
              btnBulle.textContent = "Bulle copiée ✔";
              setTimeout(function () { btnBulle.textContent = "Copier la bulle flottante (Appel + SMS)"; }, 2200);
            });
          });
        }
      }

      // Programme de parrainage (100 minutes offertes pour le parrain et le filleul dès le 1er mois payant)
      var blocPar = nom("bloc-parrainage");
      if (blocPar) {
        var slugPar = String(e.nom || e.id || "client").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "client";
        var urlPar = "https://alloreception.ca/forfaits.html?parrain=" + encodeURIComponent(slugPar);
        var txtPar = nom("lien-parrainage-texte");
        if (txtPar) txtPar.textContent = urlPar;
        var btnWa = nom("bouton-wa-parrain");
        if (btnWa) {
          btnWa.href = "https://wa.me/?text=" + encodeURIComponent("Je te recommande Allo Réception pour ne plus manquer un seul appel 24/7 : " + urlPar + " (100 minutes offertes dès ton inscription payante !)");
        }
        var btnCopPar = nom("bouton-copier-parrain");
        if (btnCopPar && navigator.clipboard) {
          btnCopPar.addEventListener("click", function () {
            navigator.clipboard.writeText(urlPar).then(function () {
              btnCopPar.textContent = "Lien copié ✔";
              setTimeout(function () { btnCopPar.textContent = "Copier mon lien"; }, 2200);
            });
          });
        }
        blocPar.hidden = false;
      }

      // Contrôles Pro/Premium : relance clients inactifs, liste d'attente et appels vocaux de confirmation
      var blocRel = nom("bloc-relance-auto");
      var etatRel = nom("etat-relance-auto");
      if (blocRel && e.statut === "actif" && (e.forfait === "pro" || e.forfait === "premium")) {
        blocRel.hidden = false;
        var affRel = function (t) { if (etatRel) { etatRel.textContent = t; etatRel.hidden = false; } };
        var bApIn = nom("btn-apercu-inactifs"), bEnIn = nom("btn-envoyer-inactifs");
        var bApAt = nom("btn-apercu-attente"), bEnAt = nom("btn-envoyer-attente");
        var bApCo = nom("btn-apercu-confirm"), bLaCo = nom("btn-lancer-confirm");
        if (bApIn) bApIn.addEventListener("click", async function () {
          occupe(bApIn, true, "Recherche…");
          try {
            var r = await fonction("relance-clients", { mode: "apercu", type: "inactifs", jours_inactivite: 90 });
            affRel((r.eligibles || 0) + " client(s) inactif(s) depuis plus de 90 jours (sans SMS récent).");
            if (bEnIn) bEnIn.hidden = !(r.eligibles > 0);
          } catch (err) { affRel(enFrancais(err)); } finally { occupe(bApIn, false); }
        });
        if (bEnIn) bEnIn.addEventListener("click", async function () {
          occupe(bEnIn, true, "Envoi…");
          try {
            var r = await fonction("relance-clients", { mode: "envoyer", type: "inactifs", jours_inactivite: 90 });
            affRel((r.envoyes || 0) + " SMS de relance envoyé(s) avec succès ✔");
            bEnIn.hidden = true;
          } catch (err) { affRel(enFrancais(err)); } finally { occupe(bEnIn, false); }
        });
        if (bApAt) bApAt.addEventListener("click", async function () {
          occupe(bApAt, true, "Recherche…");
          try {
            var r = await fonction("relance-clients", { mode: "apercu", type: "liste_attente" });
            affRel((r.eligibles || 0) + " client(s) détecté(s) sur votre liste d'attente.");
            if (bEnAt) bEnAt.hidden = !(r.eligibles > 0);
          } catch (err) { affRel(enFrancais(err)); } finally { occupe(bApAt, false); }
        });
        if (bEnAt) bEnAt.addEventListener("click", async function () {
          occupe(bEnAt, true, "Envoi…");
          try {
            var r = await fonction("relance-clients", { mode: "envoyer", type: "liste_attente" });
            affRel((r.envoyes || 0) + " alerte(s) liste d'attente envoyée(s) par SMS ✔");
            bEnAt.hidden = true;
          } catch (err) { affRel(enFrancais(err)); } finally { occupe(bEnAt, false); }
        });
        if (bApCo) bApCo.addEventListener("click", async function () {
          occupe(bApCo, true, "Vérification…");
          try {
            var r = await fonction("appels-confirmation", { mode: "apercu" });
            affRel((r.eligibles || 0) + " rendez-vous prévu(s) dans les prochaines 24 h.");
            if (bLaCo) bLaCo.hidden = !(r.eligibles > 0);
          } catch (err) { affRel(enFrancais(err)); } finally { occupe(bApCo, false); }
        });
        if (bLaCo) bLaCo.addEventListener("click", async function () {
          occupe(bLaCo, true, "Lancement…");
          try {
            var r = await fonction("appels-confirmation", { mode: "appeler" });
            affRel((r.lances || 0) + " appel(s) vocal(aux) de confirmation lancé(s) ✔");
            bLaCo.hidden = true;
          } catch (err) { affRel(enFrancais(err)); } finally { occupe(bLaCo, false); }
        });
      }
      nom("e-minutes").textContent = utilise.toLocaleString("fr-CA") + " / " + limite.toLocaleString("fr-CA") + " min";
      nom("e-minutes-detail").textContent = e.statut === "essai"
        ? "Minutes d'essai gratuit" + (e.essai_fin ? " · jusqu'au " + new Date(e.essai_fin).toLocaleDateString("fr-CA", { day: "numeric", month: "long" }) : "")
        : "Ce mois-ci" + (utilise > limite && e.minutes_a_l_usage ? " · " + Math.ceil(utilise - limite) + " min supplémentaires à 0,35 $" : "");
      nom("e-jauge").style.width = pct + "%";
      if (pct >= 80) nom("e-jauge").classList.add("jauge-alerte");
      if (e.minutes_pack > 0) nom("e-minutes-detail").textContent += " · Pack : " + e.minutes_pack.toLocaleString("fr-CA") + " min en réserve";

      // Forfait Gratuit : 3 appels gratuits de 3 min 20 s (10 min au total), messages gardés 30 jours, numéro libéré 15 jours après épuisement
      if (gratuit) {
        var maxMsg = Number(e.messages_gratuits_max) || 3, nbMsg = Number(e.messages_gratuits_utilises) || 0;
        var pleine = nbMsg >= maxMsg;
        if (nom("e-minutes-titre")) nom("e-minutes-titre").textContent = "Appels gratuits utilisés";
        nom("e-minutes").textContent = Math.min(nbMsg, maxMsg) + " / " + maxMsg;
        /* BONUS-30-DEC */ nom("e-minutes-detail").textContent = pleine ? "Tous vos appels gratuits sont utilisés." : "Il vous en reste " + (maxMsg - nbMsg) + " (3 min 20 s par appel" + (Date.now() <= Date.parse("2026-12-30T23:59:59-05:00") ? " de base, 2 min par appel bonus" : "") + ").";
        nom("e-jauge").style.width = Math.min(100, Math.round(nbMsg / maxMsg * 100)) + "%";
        nom("e-jauge").classList.toggle("jauge-alerte", maxMsg - nbMsg <= 1);
        nom("alerte-texte").textContent = (pleine
          ? "Vos " + maxMsg + " appels gratuits sont utilisés : votre réceptionniste ne prend plus de messages. Vos appelants entendent une courte phrase, et vous recevez leur numéro et l'heure de leur appel par courriel. Passez à un forfait payant pour qu'elle réponde de nouveau à tous vos appels. "
          : "Forfait Gratuit : 3 appels gratuits de 3 min 20 s chacun (10 minutes au total), en français, pour prendre les messages de vos clients (nom, numéro et raison de l'appel). ") +
          "Les messages sont supprimés automatiquement après 30 jours. Votre numéro est libéré 15 jours après l'utilisation de vos " + maxMsg + " appels gratuits, sauf si vous passez au payant (nous vous avertissons par courriel 3 jours avant).";
        nom("alerte-minutes").hidden = false;
        if (pleine) nom("alerte-minutes").classList.add("alerte-forte");
        nom("bouton-superieur").textContent = "Passer à un forfait payant";
        nom("bouton-superieur").hidden = false;
        if (nom("bouton-portail")) nom("bouton-portail").hidden = true;
        if (nom("titre-appels")) nom("titre-appels").textContent = "Derniers messages";
      }

      // Forfaits sans facturation à la minute (annuels) : packs de minutes et forfait supérieur
      if (e.statut === "actif" && !e.minutes_a_l_usage) {
        var epuise = utilise >= limite && e.minutes_pack < 1;
        var texte = epuise
          ? "Vos minutes du mois sont épuisées. Votre réceptionniste répond toujours, mais prend seulement les messages (nom, numéro, raison de l'appel). Ajoutez des minutes pour retrouver le service complet."
          : pct >= 80
            ? "Vous avez utilisé " + pct + " % de vos minutes ce mois-ci. Ajoutez un pack pour ne manquer aucun appel."
            : "Besoin de plus de minutes ? Ajoutez un pack de 100 minutes pour 35 $ (sans expiration) ou passez au forfait supérieur.";
        nom("alerte-texte").textContent = texte;
        nom("alerte-minutes").hidden = false;
        if (epuise || pct >= 80) nom("alerte-minutes").classList.add("alerte-forte");
        nom("bouton-pack").hidden = false;
        if (e.forfait !== "premium") nom("bouton-superieur").hidden = false;
      } else if (e.statut === "actif" && e.minutes_a_l_usage && utilise >= limite + 240 && e.minutes_pack < 1) {
        var plafondAtteint = utilise >= limite + 300;
        nom("alerte-texte").textContent = plafondAtteint
          ? "Vous avez atteint le plafond de sécurité de 300 minutes supplémentaires ce mois-ci. La réception des appels est mise en pause : ajoutez un pack prépayé de 100 minutes (35 $) ou passez au forfait supérieur pour reprendre immédiatement."
          : "Vous approchez du plafond de sécurité de 300 minutes supplémentaires ce mois-ci. Ajoutez un pack de 100 minutes (35 $) ou passez au forfait supérieur pour éviter toute pause.";
        nom("alerte-minutes").hidden = false;
        nom("alerte-minutes").classList.add("alerte-forte");
        nom("bouton-pack").hidden = false;
        if (e.forfait !== "premium") nom("bouton-superieur").hidden = false;
      }
      if (new URLSearchParams(location.search).get("pack") === "merci") {
        message("Merci ! Vos minutes seront ajoutées dans quelques secondes. Actualisez la page pour les voir.", "succes");
      }
      nom("bouton-pack").addEventListener("click", async function () {
        occupe(this, true, "Ouverture…");
        try { location.href = (await fonction("acheter-minutes")).url; }
        catch (err) { occupe(this, false); message(enFrancais(err), "erreur"); }
      });
      nom("bouton-superieur").addEventListener("click", async function () {
        // Forfait Gratuit : pas encore d'abonnement Stripe → page Forfaits, avec le même courriel
        if (gratuit) { location.href = "forfaits.html#demarrage"; return; }
        occupe(this, true, "Ouverture…");
        try { location.href = (await fonction("portail-stripe", { action: "changer-forfait" })).url; }
        catch (err) { occupe(this, false); message(enFrancais(err), "erreur"); }
      });

      var pret = new URLSearchParams(location.search).get("pret");
      if (pret) {
        nom("bienvenue").hidden = false;
        nom("numero-pret").textContent = tel(pret);
      }

      var appels = await sb.from("appels").select("id, debut, appelant, duree_secondes, resume, transcription, statut_suivi, categorie")
        .order("debut", { ascending: false }).limit(50);
      var liste = nom("liste-appels");
      var ETIQ_SUIVI = { nouveau: "Nouveau", rdv: "RDV pris", a_rappeler: "À rappeler", traite: "Traité" };
      var debutMoisIso = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
      var appelsMois = (appels.data || []).filter(function (a) { return a.debut && a.debut >= debutMoisIso; });
      var rdvMois = appelsMois.filter(function (a) { return a.statut_suivi === "rdv"; }).length;
      var valClient = Number(e.valeur_client_estimee || 150);
      var gainEstime = (rdvMois > 0 ? rdvMois : Math.ceil(appelsMois.length * 0.4)) * valClient;
      if (nom("e-roi")) nom("e-roi").textContent = gainEstime.toLocaleString("fr-CA") + " $";
      if (nom("e-roi-detail")) nom("e-roi-detail").textContent = appelsMois.length + " appel(s) ce mois-ci · " + rdvMois + " rendez-vous";

      if (!appels.data || !appels.data.length) {
        liste.innerHTML = '<p class="vide">Aucun appel pour l\'instant. Ils apparaîtront ici dès que votre réceptionniste répondra.</p>';
      } else {
        liste.innerHTML = appels.data.map(function (a) {
          var d = a.debut ? new Date(a.debut) : null;
          var quand = d ? d.toLocaleDateString("fr-CA", { day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" }) : "";
          var duree = Math.floor(a.duree_secondes / 60) + " min " + String(a.duree_secondes % 60).padStart(2, "0") + " s";
          var st = a.statut_suivi || "nouveau";
          var opts = Object.keys(ETIQ_SUIVI).map(function (k) {
            return '<option value="' + k + '"' + (k === st ? " selected" : "") + ">" + ETIQ_SUIVI[k] + "</option>";
          }).join("");
          return '<details class="appel"><summary><span class="mono">' + esc(quand) + "</span><strong>" + esc(tel(a.appelant) || "Numéro masqué") +
            '</strong><span class="duree">' + esc(a.categorie || "Appel") + ' · ' + esc(duree) + ' · ' + esc(ETIQ_SUIVI[st] || st) + "</span></summary><p>" + esc(a.resume || "Résumé non disponible.") + '</p>' +
            (a.transcription ? '<details style="margin:6px 0;font-size:.86rem;opacity:.9"><summary style="cursor:pointer">Voir la transcription</summary><pre style="white-space:pre-wrap;font-family:inherit;margin:6px 0 0">' + esc(a.transcription) + '</pre></details>' : "") +
            '<label style="display:inline-flex;align-items:center;gap:8px;margin-top:8px;font-size:.85rem">Suivi : <select class="crm-suivi" data-id="' + esc(a.id) + '">' + opts + "</select></label></details>";
        }).join("");
        var btnCsv = nom("bouton-export-csv");
        if (btnCsv) {
          btnCsv.hidden = false;
          btnCsv.addEventListener("click", function () {
            var q = function (v) { return '"' + String(v || "").replace(/"/g, '""') + '"'; };
            var lignes = ["Date,Appelant,Categorie,Duree_sec,Suivi,Resume"].concat(appels.data.map(function (a) {
              return [q(a.debut), q(tel(a.appelant) || "Masque"), q(a.categorie || "Appel"), a.duree_secondes, q(ETIQ_SUIVI[a.statut_suivi] || a.statut_suivi), q(a.resume)].join(",");
            }));
            var blob = new Blob(["\uFEFF" + lignes.join("\n")], { type: "text/csv;charset=utf-8;" });
            var u = URL.createObjectURL(blob), lien = document.createElement("a");
            lien.href = u; lien.download = "appels-alloreception.csv"; lien.click();
            setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
          });
        }
        liste.querySelectorAll(".crm-suivi").forEach(function (sel) {
          sel.addEventListener("change", async function () {
            var id = this.dataset.id, val = this.value;
            var r = await sb.from("appels").update({ statut_suivi: val }).eq("id", id);
            if (r.error) message(enFrancais(r.error), "erreur");
            else message("Suivi enregistré (" + (ETIQ_SUIVI[val] || val) + ").", "succes");
          });
        });

        // Analyse prédictive légère des pics d'appels (calculée localement, zéro charge serveur)
        var blocPrev = nom("bloc-prevision-appels");
        if (blocPrev && appels.data && appels.data.length > 0) {
          var JOURS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
          var JOURS_LONGS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
          var parJour = [0, 0, 0, 0, 0, 0, 0];
          var parHeure = {};
          appels.data.forEach(function (a) {
            if (!a.debut) return;
            var dt = new Date(a.debut);
            if (isNaN(dt.getTime())) return;
            parJour[dt.getDay()]++;
            var h = dt.getHours();
            parHeure[h] = (parHeure[h] || 0) + 1;
          });
          var maxJ = 0, idxJ = 1;
          parJour.forEach(function (n, i) { if (n > maxJ) { maxJ = n; idxJ = i; } });
          var maxH = 0, topH = 10;
          Object.keys(parHeure).forEach(function (h) { if (parHeure[h] > maxH) { maxH = parHeure[h]; topH = Number(h); } });
          var vol7 = Math.max(1, Math.round(appelsMois.length / Math.max(1, new Date().getDate()) * 7));
          if (nom("prev-jour")) nom("prev-jour").textContent = JOURS_LONGS[idxJ];
          if (nom("prev-heure")) nom("prev-heure").textContent = String(topH).padStart(2, "0") + " h – " + String((topH + 1) % 24).padStart(2, "0") + " h";
          if (nom("prev-vol")) nom("prev-vol").textContent = "~" + vol7 + " appels";
          if (nom("prev-resume-court")) nom("prev-resume-court").textContent = "Pic : " + JOURS[idxJ] + " " + topH + "h";
          var barres = nom("prev-barres");
          if (barres) {
            var picMax = Math.max(1, maxJ);
            barres.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(function (i) {
              var pctH = Math.max(10, Math.round((parJour[i] / picMax) * 100));
              var col = i === idxJ ? "#FACC15" : "rgba(96,165,250,.7)";
              return '<div style="display:flex;flex-direction:column;align-items:center;gap:4px">' +
                '<span style="font-size:.72rem;opacity:.8">' + parJour[i] + '</span>' +
                '<div style="width:100%;max-width:34px;height:' + Math.round(pctH * 0.46) + 'px;border-radius:6px 6px 2px 2px;background:' + col + '"></div>' +
                '<span class="mono" style="font-size:.74rem">' + JOURS[i] + '</span></div>';
            }).join("");
          }
          blocPrev.hidden = false;
        }
      }

      // Agenda natif Allo Réception & Carnet Clients (Mini-CRM intégré dans Supabase Montréal)
      var listeRdvNatif = nom("liste-rdv-natif"), listeCrmNatif = nom("liste-crm-natif");
      var cacheCrm = [];
      var initiales = function (s) {
        return String(s || "?").trim().split(/\s+/).slice(0, 2).map(function (w) { return (w[0] || "").toUpperCase(); }).join("") || "?";
      };
      var tabRdv = nom("tab-rdv-natif"), tabCrm = nom("tab-crm-natif");
      var panRdv = nom("panneau-rdv-natif"), panCrm = nom("panneau-crm-natif");
      if (tabRdv && tabCrm && panRdv && panCrm) {
        var activerOngletCrm = function (vue) {
          var estRdv = vue === "rdv";
          tabRdv.classList.toggle("actif", estRdv);
          tabCrm.classList.toggle("actif", !estRdv);
          tabRdv.setAttribute("aria-selected", estRdv ? "true" : "false");
          tabCrm.setAttribute("aria-selected", !estRdv ? "true" : "false");
          panRdv.hidden = !estRdv;
          panCrm.hidden = estRdv;
        };
        tabRdv.addEventListener("click", function () { activerOngletCrm("rdv"); });
        tabCrm.addEventListener("click", function () { activerOngletCrm("crm"); });
      }
      async function chargerRdvNatif() {
        if (!listeRdvNatif) return;
        var res = await sb.from("agenda_rdv").select("*").eq("entreprise_id", e.id).order("debut", { ascending: true }).limit(50);
        var rows = (res.data || []);
        var actifs = rows.filter(function (x) { return x.statut !== "annule"; }).length;
        var factures = rows.filter(function (x) { return !!x.facture_le; });
        var totalFacture = factures.reduce(function (acc, x) { return acc + (Number(x.montant) || 0); }, 0);
        if (nom("nb-rdv-natif")) nom("nb-rdv-natif").textContent = String(actifs);
        if (nom("kpi-rdv-actifs")) nom("kpi-rdv-actifs").textContent = String(actifs);
        if (nom("kpi-rdv-factures")) nom("kpi-rdv-factures").textContent = String(factures.length);
        if (nom("kpi-rdv-montant")) nom("kpi-rdv-montant").textContent = totalFacture.toLocaleString("fr-CA") + " $";
        if (!rows.length) {
          listeRdvNatif.innerHTML = '<p style="opacity:.75;margin:6px 0">Aucun rendez-vous dans votre agenda natif pour le moment.</p>';
          return;
        }
        var mLienPay = String(e.consignes || "").match(/\[PAIEMENT:(https:\/\/[^\s\]]+)\]/i);
        var lienPayEntreprise = mLienPay ? mLienPay[1] : "";
        var mLienAvis = String(e.consignes || "").match(/\[AVIS_GOOGLE:(https:\/\/[^\s\]]+)\]/i);
        var lienAvisEntreprise = mLienAvis ? mLienAvis[1] : "";
        var badgeNoShow = nom("badge-anti-noshow");
        if (badgeNoShow) {
          badgeNoShow.textContent = e.sms_confirmation_actif
            ? "🔔 Anti-no-show 24h/2h : Actif ✓"
            : "🔔 Anti-no-show : activer dans Mes réglages";
          badgeNoShow.style.color = e.sms_confirmation_actif ? "#7ee2a8" : "#FACC15";
        }
        var formAutoRdv = nom("form-auto-rdv");
        if (formAutoRdv && !formAutoRdv.dataset.init) {
          formAutoRdv.dataset.init = "1";
          if (formAutoRdv.lien_avis_google) formAutoRdv.lien_avis_google.value = lienAvisEntreprise;
          if (formAutoRdv.lien_paiement) formAutoRdv.lien_paiement.value = lienPayEntreprise;
          formAutoRdv.addEventListener("submit", async function (ev) {
            ev.preventDefault();
            var uAvis = formAutoRdv.lien_avis_google ? formAutoRdv.lien_avis_google.value.trim() : "";
            var uPay = formAutoRdv.lien_paiement ? formAutoRdv.lien_paiement.value.trim() : "";
            if ((uAvis && !/^https:\/\//i.test(uAvis)) || (uPay && !/^https:\/\//i.test(uPay))) {
              return message("Les liens Avis Google et Acompte Stripe doivent commencer par https://", "erreur");
            }
            var baseC = String(e.consignes || "")
              .replace(/\s*\[AVIS_GOOGLE:[^\]]*\]\s*/gi, "\n")
              .replace(/\s*\[PAIEMENT:[^\]]*\]\s*/gi, "\n")
              .trim();
            var ajouts = [];
            if (uPay) ajouts.push("[PAIEMENT:" + uPay + "]");
            if (uAvis) ajouts.push("[AVIS_GOOGLE:" + uAvis + "]");
            var newC = (baseC + (ajouts.length ? (baseC ? "\n" : "") + ajouts.join("\n") : "")).trim();
            var rUp = await sb.from("entreprises").update({ consignes: newC }).eq("id", e.id);
            if (rUp.error) return message(enFrancais(rUp.error), "erreur");
            e.consignes = newC;
            message("Liens automatiques (Avis Google & Acompte Stripe) enregistrés ✔", "succes");
            chargerRdvNatif();
          });
        }
        var ouvrirFactureRdv = async function (r) {
          var montant = Number(r.montant || 0);
          var dateF = new Date().toLocaleDateString("fr-CA", { dateStyle: "long" });
          var numF = "FAC-" + String(r.id || "").slice(0, 6).toUpperCase();
          var txtSms = (e.nom || "Votre prestataire") + " : merci pour votre visite ! Facture " + numF +
            (r.service ? " (" + r.service + ")" : "") + (montant > 0 ? " — Montant : " + montant.toFixed(2) + " $ CAD" : "") +
            (lienPayEntreprise ? ". Réglez en ligne ici : " + lienPayEntreprise : ".");
          await sb.from("agenda_rdv").update({ facture_le: new Date().toISOString() }).eq("id", r.id);
          var w = window.open("", "_blank", "width=620,height=740");
          if (w) {
            w.document.write('<!doctype html><html lang="fr-CA"><head><meta charset="utf-8"><title>' + numF + '</title><style>body{font-family:system-ui,sans-serif;padding:32px;color:#0F172A;max-width:560px;margin:auto}h1{margin:0 0 6px}.box{border:1px solid #CBD5E1;border-radius:12px;padding:18px;margin:18px 0}.btn{display:inline-block;padding:10px 16px;border-radius:8px;background:#0F1733;color:#FACC15;text-decoration:none;font-weight:700;margin:6px 6px 0 0;border:0;cursor:pointer}@media print{.noprint{display:none}}</style></head><body>' +
              '<h1>Facture / Reçu · ' + esc(e.nom || "Allo Réception") + '</h1><p style="color:#475569;margin:0">' + numF + ' · ' + esc(dateF) + '</p>' +
              '<div class="box"><p><strong>Client :</strong> ' + esc(r.client_nom) + (r.client_telephone ? ' (' + esc(r.client_telephone) + ')' : '') + '</p>' +
              '<p><strong>Prestation :</strong> ' + esc(r.service || "Service") + '</p>' +
              '<p><strong>Montant :</strong> ' + (montant > 0 ? montant.toFixed(2) + ' $ CAD' : 'À confirmer') + '</p>' +
              (lienPayEntreprise ? '<p><strong>Paiement sécurisé :</strong> <a href="' + esc(lienPayEntreprise) + '" target="_blank">' + esc(lienPayEntreprise) + '</a></p>' : '') +
              '</div><div class="noprint">' +
              '<button class="btn" onclick="window.print()">🖨️ Imprimer / PDF</button>' +
              (r.client_telephone ? '<a class="btn" href="sms:' + esc(r.client_telephone) + '?body=' + encodeURIComponent(txtSms) + '">💬 Envoyer par SMS</a>' : '') +
              (r.client_telephone ? '<a class="btn" target="_blank" href="https://wa.me/' + esc(r.client_telephone.replace(/\D/g, "")) + '?text=' + encodeURIComponent(txtSms) + '">📲 WhatsApp</a>' : '') +
              '</div></body></html>');
            w.document.close();
          }
          message("Facture " + numF + " générée ✔ (prête à imprimer ou envoyer par SMS / WhatsApp).", "succes");
          chargerRdvNatif();
        };
        listeRdvNatif.innerHTML = rows.map(function (r) {
          var d = r.debut ? new Date(r.debut).toLocaleString("fr-CA", { dateStyle: "medium", timeStyle: "short" }) : "";
          var mt = Number(r.montant || 0);
          var badges = "";
          if (r.confirmation_client === "confirme") badges += '<span class="crm-badge-ok">✓ Confirmé SMS</span>';
          else if (r.confirmation_client === "a_deplacer") badges += '<span class="crm-badge-ok" style="background:rgba(250,204,21,.16);color:#FACC15;border-color:rgba(250,204,21,.4)">⚠ À déplacer</span>';
          if (r.rappel_24h_envoye_le || r.rappel_2h_envoye_le) badges += '<span class="crm-badge-ok" style="background:rgba(96,165,250,.15);color:#93C5FD;border-color:rgba(96,165,250,.35)">🔔 Rappel</span>';
          if (r.acompte_demande_le) badges += '<span class="crm-badge-ok" style="background:rgba(167,139,250,.15);color:#C4B5FD;border-color:rgba(167,139,250,.35)">🔒 Acompte</span>';
          if (r.avis_google_envoye_le) badges += '<span class="crm-badge-ok" style="background:rgba(251,191,36,.15);color:#FDE047;border-color:rgba(251,191,36,.35)">⭐ Avis</span>';
          if (r.facture_le) badges += '<span class="crm-badge-ok">✓ Facturé</span>';
          return '<div class="crm-item">' +
            '<div class="crm-item-gauche"><div class="crm-avatar">' + esc(initiales(r.client_nom)) + '</div>' +
            '<div><strong>' + esc(r.client_nom) + '</strong>' + (r.service ? ' · ' + esc(r.service) : '') + (mt > 0 ? ' · <strong style="color:#FACC15">' + mt.toFixed(2) + ' $</strong>' : '') + badges +
            '<br><span style="opacity:.8;font-size:.84rem">📅 ' + esc(d) + (r.client_telephone ? ' · <a href="tel:' + esc(r.client_telephone) + '">' + esc(r.client_telephone) + '</a>' : '') + '</span></div></div>' +
            '<div class="crm-item-actions">' +
            (r.client_telephone && r.statut !== "termine" ? '<button type="button" class="bouton bouton-contour-clair bouton-petit rdv-acompte" data-id="' + esc(r.id) + '" title="Envoyer le lien d\'acompte Stripe par SMS">🔒 Acompte</button>' : '') +
            (r.client_telephone ? '<button type="button" class="bouton bouton-contour-clair bouton-petit rdv-avis" data-id="' + esc(r.id) + '" title="Demander un avis Google par SMS">⭐ Avis</button>' : '') +
            '<button type="button" class="bouton bouton-contour-clair bouton-petit rdv-facturer" data-id="' + esc(r.id) + '">💳 Facturer</button>' +
            '<select class="rdv-statut" data-id="' + esc(r.id) + '" style="width:auto;margin:0;padding:6px 10px;border-radius:8px;font-size:.82rem">' +
            '<option value="confirme"' + (r.statut === "confirme" ? " selected" : "") + '>Confirmé</option>' +
            '<option value="termine"' + (r.statut === "termine" ? " selected" : "") + '>Terminé</option>' +
            '<option value="annule"' + (r.statut === "annule" ? " selected" : "") + '>Annulé</option></select>' +
            '<button type="button" class="bouton bouton-contour-clair bouton-petit rdv-suppr" data-id="' + esc(r.id) + '">✕</button></div></div>';
        }).join("");
        listeRdvNatif.querySelectorAll(".rdv-acompte").forEach(function (bt) {
          bt.addEventListener("click", async function () {
            var r = rows.find(function (x) { return x.id === bt.dataset.id; });
            if (!r) return;
            if (!lienPayEntreprise) {
              message("Collez d'abord votre lien d'acompte Stripe (https://buy.stripe.com/...) dans la barre juste au-dessus.", "info");
              if (formAutoRdv && formAutoRdv.lien_paiement) formAutoRdv.lien_paiement.focus();
              return;
            }
            var quand = r.debut ? new Date(r.debut).toLocaleString("fr-CA", { dateStyle: "medium", timeStyle: "short" }) : "";
            var txt = "Bonjour " + (r.client_nom || "") + ", pour confirmer votre rendez-vous chez " + (e.nom || "notre équipe") +
              (quand ? " le " + quand : "") + ", vous pouvez régler votre acompte sécurisé ici : " + lienPayEntreprise + " Merci !";
            await sb.from("agenda_rdv").update({ acompte_demande_le: new Date().toISOString() }).eq("id", r.id);
            window.open("sms:" + r.client_telephone + "?body=" + encodeURIComponent(txt), "_blank");
            message("SMS d'acompte Stripe prêt ✔", "succes");
            chargerRdvNatif();
          });
        });
        listeRdvNatif.querySelectorAll(".rdv-avis").forEach(function (bt) {
          bt.addEventListener("click", async function () {
            var r = rows.find(function (x) { return x.id === bt.dataset.id; });
            if (!r) return;
            if (!lienAvisEntreprise) {
              message("Collez d'abord votre lien d'avis Google (https://g.page/r/.../review) dans la barre juste au-dessus.", "info");
              if (formAutoRdv && formAutoRdv.lien_avis_google) formAutoRdv.lien_avis_google.focus();
              return;
            }
            var txt = "Merci pour votre visite chez " + (e.nom || "notre équipe") + " ! Votre avis en 10 secondes nous aide énormément : " + lienAvisEntreprise;
            await sb.from("agenda_rdv").update({ avis_google_envoye_le: new Date().toISOString() }).eq("id", r.id);
            window.open("sms:" + r.client_telephone + "?body=" + encodeURIComponent(txt), "_blank");
            message("SMS d'avis Google prêt ✔", "succes");
            chargerRdvNatif();
          });
        });
        listeRdvNatif.querySelectorAll(".rdv-facturer").forEach(function (bt) {
          bt.addEventListener("click", function () {
            var found = rows.find(function (x) { return x.id === bt.dataset.id; });
            if (found) ouvrirFactureRdv(found);
          });
        });
        listeRdvNatif.querySelectorAll(".rdv-statut").forEach(function (sel) {
          sel.addEventListener("change", async function () {
            var val = this.value;
            await sb.from("agenda_rdv").update({ statut: val }).eq("id", this.dataset.id);
            if (val === "termine") {
              var found = rows.find(function (x) { return x.id === sel.dataset.id; });
              if (found && !found.facture_le) { ouvrirFactureRdv(found); return; }
            }
            chargerRdvNatif();
          });
        });
        listeRdvNatif.querySelectorAll(".rdv-suppr").forEach(function (bt) {
          bt.addEventListener("click", async function () {
            await sb.from("agenda_rdv").delete().eq("id", this.dataset.id);
            chargerRdvNatif();
          });
        });
      }
      function afficherCrmNatif(filtre) {
        if (!listeCrmNatif) return;
        var q = String(filtre || "").toLowerCase().trim();
        var rows = q ? cacheCrm.filter(function (c) {
          return (c.nom + " " + (c.telephone || "") + " " + (c.courriel || "") + " " + (c.notes || "")).toLowerCase().indexOf(q) >= 0;
        }) : cacheCrm;
        if (nom("nb-crm-natif")) nom("nb-crm-natif").textContent = String(cacheCrm.length);
        if (nom("kpi-crm-total")) nom("kpi-crm-total").textContent = String(cacheCrm.length);
        if (!rows.length) {
          listeCrmNatif.innerHTML = '<p style="opacity:.75;margin:6px 0">Aucun contact trouvé dans votre Carnet Clients.</p>';
          return;
        }
        listeCrmNatif.innerHTML = rows.map(function (c) {
          return '<div class="crm-item">' +
            '<div class="crm-item-gauche"><div class="crm-avatar">' + esc(initiales(c.nom)) + '</div>' +
            '<div><strong>' + esc(c.nom) + '</strong>' + (c.notes ? ' — <span style="opacity:.85">' + esc(c.notes) + '</span>' : '') +
            '<br><span style="opacity:.8;font-size:.84rem">' +
            (c.telephone ? '<a href="tel:' + esc(c.telephone) + '">📞 ' + esc(c.telephone) + '</a> · <a href="sms:' + esc(c.telephone) + '">💬 SMS</a>' : '') +
            (c.courriel ? ' · ' + esc(c.courriel) : '') + '</span></div></div>' +
            '<div class="crm-item-actions"><button type="button" class="bouton bouton-contour-clair bouton-petit crm-suppr" data-id="' + esc(c.id) + '">✕</button></div></div>';
        }).join("");
        listeCrmNatif.querySelectorAll(".crm-suppr").forEach(function (bt) {
          bt.addEventListener("click", async function () {
            await sb.from("crm_contacts").delete().eq("id", this.dataset.id);
            chargerCrmNatif();
          });
        });
      }
      async function chargerCrmNatif() {
        if (!listeCrmNatif) return;
        var res = await sb.from("crm_contacts").select("*").eq("entreprise_id", e.id).order("cree_le", { ascending: false }).limit(100);
        cacheCrm = res.data || [];
        afficherCrmNatif(nom("recherche-crm-natif") ? nom("recherche-crm-natif").value : "");
      }
      if (nom("form-rdv-natif")) {
        chargerRdvNatif();
        nom("form-rdv-natif").addEventListener("submit", async function (ev) {
          ev.preventDefault();
          var f = this;
          var debutIso = f.debut.value ? new Date(f.debut.value).toISOString() : new Date().toISOString();
          var r = await sb.from("agenda_rdv").insert({
            entreprise_id: e.id,
            client_nom: f.client_nom.value.trim(),
            client_telephone: f.client_telephone.value.trim() || null,
            service: f.service.value.trim() || null,
            montant: f.montant && f.montant.value ? Number(f.montant.value) : 0,
            debut: debutIso
          });
          if (r.error) return message(enFrancais(r.error), "erreur");
          f.reset();
          message("Rendez-vous ajouté à votre Agenda natif ✔", "succes");
          chargerRdvNatif();
        });
      }
      if (nom("form-crm-natif")) {
        chargerCrmNatif();
        nom("form-crm-natif").addEventListener("submit", async function (ev) {
          ev.preventDefault();
          var f = this;
          var r = await sb.from("crm_contacts").insert({
            entreprise_id: e.id,
            nom: f.nom.value.trim(),
            telephone: f.telephone.value.trim() || null,
            courriel: f.courriel.value.trim() || null,
            notes: f.notes.value.trim() || null
          });
          if (r.error) return message(enFrancais(r.error), "erreur");
          f.reset();
          message("Client ajouté à votre Carnet Clients ✔", "succes");
          chargerCrmNatif();
        });
        if (nom("recherche-crm-natif")) {
          nom("recherche-crm-natif").addEventListener("input", function () { afficherCrmNatif(this.value); });
        }
        if (nom("btn-importer-appelants")) {
          nom("btn-importer-appelants").addEventListener("click", async function () {
            var existants = {};
            cacheCrm.forEach(function (c) { if (c.telephone) existants[c.telephone.replace(/\D/g, "")] = true; });
            var aAjouter = [];
            (appels.data || []).forEach(function (a) {
              var num = String(a.appelant || "").trim();
              var digits = num.replace(/\D/g, "");
              if (!digits || existants[digits]) return;
              existants[digits] = true;
              aAjouter.push({
                entreprise_id: e.id,
                nom: "Client " + (tel(num) || num),
                telephone: tel(num) || num,
                notes: (a.categorie ? a.categorie + " — " : "") + String(a.resume || "").slice(0, 140)
              });
            });
            if (!aAjouter.length) return message("Tous vos appelants récents sont déjà dans votre Carnet Clients ✔", "info");
            var r = await sb.from("crm_contacts").insert(aAjouter);
            if (r.error) return message(enFrancais(r.error), "erreur");
            message(aAjouter.length + " appelant(s) importé(s) dans votre Carnet Clients ✔", "succes");
            chargerCrmNatif();
          });
        }
      }

      // Mémoire IA : suggestions d'amélioration issues des appels
      var suggs = await sb.from("suggestions_ia").select("id, question, suggestion")
        .eq("statut", "en_attente").order("cree_le", { ascending: false }).limit(5);
      var blocSug = nom("bloc-suggestions"), listeSug = nom("liste-suggestions");
      if (blocSug && listeSug && suggs.data && suggs.data.length) {
        blocSug.hidden = false;
        listeSug.innerHTML = suggs.data.map(function (sg) {
          return '<div style="padding:8px 0;border-top:1px solid rgba(255,255,255,.1)">' +
            '<p style="margin:0 0 6px"><strong>Question fréquente / correction :</strong> ' + esc(sg.question) + '<br><em>Consigne proposée :</em> ' + esc(sg.suggestion) + '</p>' +
            '<button type="button" class="bouton bouton-jaune bouton-petit sug-ok" data-id="' + esc(sg.id) + '" data-txt="' + esc(sg.suggestion) + '">Ajouter aux consignes</button> ' +
            '<button type="button" class="bouton bouton-contour-clair bouton-petit sug-no" data-id="' + esc(sg.id) + '">Ignorer</button></div>';
        }).join("");
        listeSug.querySelectorAll(".sug-ok").forEach(function (b) {
          b.addEventListener("click", async function () {
            var id = this.dataset.id, txt = this.dataset.txt;
            var nouvelles = ((e.consignes || "").trim() ? (e.consignes.trim() + "\n") : "") + "- " + txt;
            var r1 = await sb.from("entreprises").update({ consignes: nouvelles }).eq("id", e.id);
            if (r1.error) return message(enFrancais(r1.error), "erreur");
            e.consignes = nouvelles;
            await sb.from("suggestions_ia").update({ statut: "appliquee" }).eq("id", id);
            this.parentElement.remove();
            if (!listeSug.children.length) blocSug.hidden = true;
            message("Consigne ajoutée à votre réceptionniste !", "succes");
          });
        });
        listeSug.querySelectorAll(".sug-no").forEach(function (b) {
          b.addEventListener("click", async function () {
            await sb.from("suggestions_ia").update({ statut: "ignoree" }).eq("id", this.dataset.id);
            this.parentElement.remove();
            if (!listeSug.children.length) blocSug.hidden = true;
          });
        });
      }

      nom("bouton-portail").addEventListener("click", async function () {
        occupe(this, true, "Ouverture…");
        try { location.href = (await fonction("portail-stripe")).url; }
        catch (err) { occupe(this, false); message(enFrancais(err), "erreur"); }
      });
      nom("bouton-deconnexion").addEventListener("click", async function () {
        await sb.auth.signOut(); location.replace("connexion.html");
      });
      nom("bouton-suppression").addEventListener("click", function () { nom("zone-suppression").hidden = false; this.hidden = true; });
      // Double authentification (2FA)
      var facteur2fa = null, enrolementId = null;
      async function rafraichir2fa() {
        var etat = nom("etat-2fa"), btnA = nom("bouton-2fa-activer"), btnD = nom("bouton-2fa-desactiver"), fAjout = nom("form-2fa-ajout");
        if (!etat) return;
        var f = await sb.auth.mfa.listFactors();
        facteur2fa = (f.data && f.data.totp && f.data.totp.find(function (x) { return x.status === "verified"; })) || null;
        etat.textContent = facteur2fa ? "Double authentification activée ✔ (obligatoire)" : "Désactivée (obligatoire à la prochaine connexion).";
        btnA.hidden = !!facteur2fa;
        btnD.hidden = true;
        if (facteur2fa && fAjout) fAjout.hidden = true;
      }
      if (nom("zone-2fa")) {
        rafraichir2fa();
        nom("bouton-2fa-activer").addEventListener("click", async function () {
          occupe(this, true, "Préparation…");
          var r = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Allo Réception" });
          occupe(this, false);
          if (r.error) return message(enFrancais(r.error), "erreur");
          enrolementId = r.data.id;
          nom("qr-2fa").src = r.data.totp.qr_code;
          nom("secret-2fa").textContent = r.data.totp.secret;
          nom("form-2fa-ajout").hidden = false;
          this.hidden = true;
        });
        nom("form-2fa-ajout").addEventListener("submit", async function (ev) {
          ev.preventDefault();
          var b = this.querySelector("button[type=submit]");
          occupe(b, true, "Activation…");
          var v = await sb.auth.mfa.challengeAndVerify({ factorId: enrolementId, code: this.code.value.trim() });
          occupe(b, false);
          if (v.error) return message("Code invalide. Vérifiez l'heure de votre téléphone et réessayez.", "erreur");
          this.reset();
          await rafraichir2fa();
          message("Double authentification activée avec succès !", "succes");
        });
        nom("bouton-2fa-desactiver").addEventListener("click", async function () {
          if (!facteur2fa) return;
          occupe(this, true, "Désactivation…");
          var r = await sb.auth.mfa.unenroll({ factorId: facteur2fa.id });
          occupe(this, false);
          if (r.error) return message(enFrancais(r.error), "erreur");
          await rafraichir2fa();
          message("Double authentification désactivée.", "info");
        });
      }
      nom("zone-suppression").addEventListener("submit", async function (ev) {
        ev.preventDefault();
        if (this.confirmation.value.trim() !== "SUPPRIMER") return message("Tapez SUPPRIMER en majuscules pour confirmer.", "erreur");
        var b = this.querySelector("button[type=submit]");
        occupe(b, true, "Suppression…");
        try {
          await fonction("supprimer-compte", { confirmation: "SUPPRIMER" });
          await sb.auth.signOut();
          location.replace("index.html");
        } catch (err) { occupe(b, false); message(enFrancais(err), "erreur"); }
      });
      nom("tableau").hidden = false;
    })().catch(function (err) { message(enFrancais(err), "erreur"); });
  }
})();
