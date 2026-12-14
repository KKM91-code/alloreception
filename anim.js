// ===== Animations du site =====
(function () {
  var calme = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.documentElement.classList.add("js-anim");

  // 1. Apparition des éléments quand on fait défiler la page
  var cibles = document.querySelectorAll(
    ".section h2, .surtitre, .carte, .fonctions li, .etapes li, .apercu, .forfait, .calculateur, " +
    ".tableau-conteneur, details, .contact-carte, .grille-videos video, .chiffres > div, .cta-final .boutons-centre, .panneau-comparaison"
  );
  // Décalage pour que les éléments d'une même grille arrivent l'un après l'autre
  cibles.forEach(function (el) {
    var freres = el.parentElement ? [].filter.call(el.parentElement.children, function (x) { return x.tagName === el.tagName; }) : [];
    var rang = Math.max(0, freres.indexOf(el));
    el.style.setProperty("--delai", Math.min(rang, 6) * 90 + "ms");
    el.classList.add("revele");
  });
  if (calme || !("IntersectionObserver" in window)) {
    cibles.forEach(function (el) { el.classList.add("visible"); });
  } else {
    // threshold 0 : dès qu'un bout est visible. Avec un pourcentage, un tableau très long (plus haut que
    // plusieurs écrans) ne l'atteint jamais et reste invisible.
    var obs = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("visible"); obs.unobserve(e.target); }
      });
    }, { threshold: 0, rootMargin: "0px 0px -40px 0px" });
    cibles.forEach(function (el) { obs.observe(el); });
  }

  // 2. Compteurs qui défilent jusqu'à leur valeur
  function compter(el) {
    var fin = +el.dataset.fin, debut = null, duree = 1200;
    if (calme) { el.textContent = fin; return; }
    function pas(t) {
      if (!debut) debut = t;
      var p = Math.min((t - debut) / duree, 1);
      el.textContent = Math.round(fin * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(pas);
    }
    requestAnimationFrame(pas);
  }
  var compteurs = document.querySelectorAll(".compteur");
  if ("IntersectionObserver" in window) {
    var obsC = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) { if (e.isIntersecting) { compter(e.target); obsC.unobserve(e.target); } });
    }, { threshold: 0.5 });
    compteurs.forEach(function (el) { obsC.observe(el); });
  } else {
    compteurs.forEach(function (el) { el.textContent = el.dataset.fin; });
  }

  // 3. Mot qui s'écrit et s'efface comme à la machine à écrire (style Ainora)
  var rotatif = document.querySelector(".mot-rotatif");
  if (rotatif && !calme) {
    var mots = rotatif.dataset.mots.split("|"), i = 0, n = mots[0].length, efface = true;
    rotatif.classList.add("machine");
    (function taper() {
      var mot = mots[i];
      if (efface) {
        n--;
        rotatif.textContent = mot.slice(0, n);
        if (n <= 0) { efface = false; i = (i + 1) % mots.length; return setTimeout(taper, 250); }
        return setTimeout(taper, 35);
      }
      mot = mots[i];
      n++;
      rotatif.textContent = mot.slice(0, n);
      if (n >= mot.length) { efface = true; return setTimeout(taper, 2200); }
      setTimeout(taper, 70);
    })();
  }

  // 3b. Chronomètre « En direct » qui avance (style Ainora « LIVE 00:42 »)
  var chrono = document.querySelector(".chrono");
  if (chrono) {
    var sec = 0;
    setInterval(function () {
      sec = (sec + 1) % 600;
      chrono.textContent = String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");
    }, 1000);
  }

  // 3c. Transition sobre (sans inclinaison 3D ni projecteur gadgets)
  // Les états de survol sont gérés de façon cohérente en CSS Material 3.

  // 3e. Démonstration à onglets qui défilent seuls (style Ainora)
  var demo = document.querySelector(".section-demo");
  if (demo) {
    var SCENES = [
      { lignes: [["00:02", "Client", "Bonjour, je voudrais un changement d'huile cette semaine."],
                 ["00:05", "Allo", "Bien sûr ! Quel jour et quelle heure vous conviendraient ?"],
                 ["00:09", "Client", "Jeudi 9 h 30."],
                 ["00:11", "Allo", "C'est noté pour jeudi 9 h 30. Le garage vous confirme rapidement."]],
        cartes: [["Demande de RDV", "Jeudi 9 h 30 · Changement d'huile"], ["Résumé envoyé par courriel", "Nouveau client · à confirmer"]],
        resume: "Demande de rendez-vous notée sans que personne ne décroche." },
      { lignes: [["00:02", "Client", "Vous fermez à quelle heure le samedi ? Et c'est combien, une pose de pneus ?"],
                 ["00:06", "Allo", "Le samedi, nous fermons à 15 h. La pose de 4 pneus est à partir de 80 $."],
                 ["00:10", "Client", "Parfait, merci !"]],
        cartes: [["Information donnée", "Heures du samedi · prix de la pose"], ["Résumé envoyé", "Question sur les pneus"]],
        resume: "Le client a eu sa réponse tout de suite, sans vous déranger." },
      { lignes: [["00:02", "Caller", "Hi, do you do brake inspections?"],
                 ["00:04", "Allo", "Yes, we do! When would you like to come in?"],
                 ["00:08", "Caller", "Tomorrow at 10 works."],
                 ["00:10", "Allo", "Noted for tomorrow at 10. The garage will confirm shortly."]],
        cartes: [["Demande de RDV", "Demain 10 h · Inspection des freins"], ["Résumé envoyé par courriel", "Client anglophone · à confirmer"]],
        resume: "Un client anglophone servi dans sa langue. Vous recevez le résumé par courriel." },
      { lignes: [["21:47", "Client", "Bonsoir, ma voiture fait un bruit bizarre. Vous pouvez la voir demain ?"],
                 ["21:47", "Allo", "Bonsoir ! Je note votre demande pour demain à 8 h. Quel est votre modèle ?"],
                 ["21:48", "Client", "Une Toyota RAV4. 8 h, c'est parfait."]],
        cartes: [["Demande de RDV", "Demain 8 h · Diagnostic bruit · RAV4"], ["Résumé envoyé par courriel", "Appel reçu à 21 h 47"]],
        resume: "Un client gagné à 21 h 47, au lieu d'une boîte vocale." }
    ];
    var boutonsO = demo.querySelectorAll("[data-onglet]");
    var zoneL = demo.querySelector(".demo-lignes"), zoneC = demo.querySelector(".demo-cartes"), zoneR = demo.querySelector(".demo-resume");
    var courant = 0, minuteur = null, attentes = [];
    var DUREE = 7000;
    function esc(t) { return t.replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
    function montrer(k, auto) {
      courant = k;
      attentes.forEach(clearTimeout); attentes = [];
      boutonsO.forEach(function (b, j) {
        b.setAttribute("aria-selected", j === k);
        b.classList.remove("progresse");
        if (j === k && auto && !calme) { void b.offsetWidth; b.classList.add("progresse"); }
      });
      var sc = SCENES[k];
      zoneL.innerHTML = sc.lignes.map(function (l) {
        return '<p class="demo-ligne' + (l[1] === "Allo" ? " ia" : "") + '"><span class="mono">' + l[0] + "</span><strong>" + esc(l[1]) + "</strong>" + esc(l[2]) + "</p>";
      }).join("");
      zoneC.innerHTML = sc.cartes.map(function (c) {
        return '<div class="demo-carte"><p class="mono">' + esc(c[0]) + "</p><p>" + esc(c[1]) + '</p><span class="coche">✓</span></div>';
      }).join("");
      zoneR.textContent = sc.resume;
      var elems = zoneL.querySelectorAll(".demo-ligne").length ? [].slice.call(zoneL.children).concat([].slice.call(zoneC.children)) : [];
      elems.forEach(function (el, n) {
        if (calme) { el.classList.add("montre"); return; }
        attentes.push(setTimeout(function () { el.classList.add("montre"); }, 150 + n * 550));
      });
    }
    function suivant() { montrer((courant + 1) % SCENES.length, true); }
    function lancer() { clearInterval(minuteur); if (!calme) minuteur = setInterval(suivant, DUREE); }
    boutonsO.forEach(function (b, j) {
      b.addEventListener("click", function () { montrer(j, false); clearInterval(minuteur); });
    });
    montrer(0, true);
    lancer();
  }

  // 4. La conversation de l'accueil s'écrit message par message, en boucle
  var maquette = document.querySelector(".maquette-animee");
  if (maquette && !calme) {
    var etapes = maquette.querySelectorAll(".bulle, .maquette-resume");
    function jouer() {
      etapes.forEach(function (el) { el.classList.remove("montre"); });
      etapes.forEach(function (el, n) {
        setTimeout(function () { el.classList.add("montre"); }, 500 + n * 1100);
      });
      setTimeout(jouer, 500 + etapes.length * 1100 + 4500);
    }
    maquette.classList.add("en-lecture");
    jouer();
  }

  // 5. Le montant du calculateur glisse vers sa nouvelle valeur
  var perdu = document.getElementById("calc-perdu");
  if (perdu && !calme && "MutationObserver" in window) {
    var actuel = 0, anime = false;
    var lire = function (t) { return +t.replace(/[^\d]/g, "") || 0; };
    actuel = lire(perdu.textContent);
    new MutationObserver(function () {
      if (anime) return;
      var cible = lire(perdu.textContent), depart = actuel, t0 = null;
      if (cible === depart) return;
      function pas(t) {
        if (!t0) t0 = t;
        var p = Math.min((t - t0) / 400, 1);
        actuel = Math.round(depart + (cible - depart) * p);
        anime = true;
        perdu.textContent = actuel.toLocaleString("fr-CA") + " $";
        anime = false;
        if (p < 1) requestAnimationFrame(pas);
      }
      requestAnimationFrame(pas);
    }).observe(perdu, { childList: true, characterData: true, subtree: true });
  }

  // 6. Effet parallaxe fluide sur toutes les photos et illustrations du site
  var zonesParallaxe = document.querySelectorAll(".parallaxe-zone, .illustration-scene");
  if (zonesParallaxe.length && !calme) {
    var enAttente = false;
    function majParallaxe() {
      enAttente = false;
      var vh = window.innerHeight || 800;
      zonesParallaxe.forEach(function (zone) {
        var estPhoto = zone.classList.contains("parallaxe-zone");
        var cible = estPhoto ? zone.querySelector(".parallaxe-img") : zone.querySelector("svg, img");
        if (!cible) return;
        var r = zone.getBoundingClientRect();
        if (r.bottom < -140 || r.top > vh + 140) return;
        var progression = (vh - r.top) / (vh + r.height);
        var amplitude = estPhoto
          ? Math.min(120, Math.max(60, r.height * 0.2))
          : 16;
        var decalage = (progression - 0.5) * 2 * amplitude;
        cible.style.setProperty("--parallaxe-y", decalage.toFixed(1) + "px");
      });
    }
    function demanderMaj() {
      if (!enAttente) { enAttente = true; requestAnimationFrame(majParallaxe); }
    }
    majParallaxe();
    window.addEventListener("scroll", demanderMaj, { passive: true });
    window.addEventListener("resize", demanderMaj, { passive: true });
  }
  // Mot du fondateur : les lettres apparaissent au fur et à mesure, quand le bloc arrive à l'écran.
  // Le texte complet reste dans la page (lecteurs d'écran, Google) ; seule son opacité change.
  // Seule l'opacité change (aucun mouvement) : l'effet reste actif même si les animations sont réduites.
  // Page en anglais : texte affiché d'un coup.
  var paragraphesMot = document.querySelectorAll(".mot-fondateur > p");
  function ecrireLettres(paragraphes) {
    var lettres = [];
    paragraphes.forEach(function (p) {
      var texte = p.textContent;
      p.dataset.texteOriginal = texte;
      p.textContent = "";
      for (var i = 0; i < texte.length; i++) {
        var s = document.createElement("span");
        s.className = "lettre-cachee";
        s.textContent = texte[i];
        p.appendChild(s);
        lettres.push(s);
      }
    });
    var i = 0;
    var minuterie = setInterval(function () {
      for (var k = 0; k < 2 && i < lettres.length; k++, i++) lettres[i].className = "";
      if (i >= lettres.length) {
        clearInterval(minuterie);
        // Texte remis d'un seul bloc à la fin (la traduction anglaise peut ensuite le trouver)
        paragraphes.forEach(function (p) { p.textContent = p.dataset.texteOriginal; });
      }
    }, 28);
  }
  if (paragraphesMot.length && "IntersectionObserver" in window && !/^en/.test(document.documentElement.lang)) {
    var blocMot = document.querySelector(".mot-fondateur");
    paragraphesMot.forEach(function (p) { p.classList.add("texte-attente"); });
    var obsMot = new IntersectionObserver(function (entrees) {
      if (!entrees[0].isIntersecting) return;
      obsMot.disconnect();
      paragraphesMot.forEach(function (p) { p.classList.remove("texte-attente"); });
      if (/^en/.test(document.documentElement.lang)) return;
      ecrireLettres(paragraphesMot);
    }, { threshold: 0.35 });
    obsMot.observe(blocMot);
  }

  // 5. Calendrier annuel automatique de décorations & thèmes saisonniers sur tout le site public
  // Noël (1–26 déc), Nouvel An (27 déc–7 janv), Saint-Valentin (7–15 fév), Saint-Patrick (14–18 mars),
  // Pâques / Printemps (25 mars–15 avr), Saint-Jean & Fête du Canada (22 juin–3 juill),
  // Action de grâce / Thanksgiving (5–15 oct), Halloween (24–31 oct). Testable via ?saison=<cle>.
  (function () {
    var pagePriv = (document.body && document.body.dataset && document.body.dataset.page) || "";
    if (pagePriv === "admin") return;
    var p = (new URLSearchParams(window.location.search).get("saison") || "").toLowerCase();
    if (p === "normal") return;
    var now = new Date();
    var m = now.getMonth() + 1, j = now.getDate();

    var SAISONS = {
      "noel":          { fr: "🎄 Temps des Fêtes · Réponse 24/7", en: "🎄 Holiday Season · Answering 24/7" },
      "nouvel-an":     { fr: "✨ Bonne année · Réponse 24/7", en: "✨ Happy New Year · Answering 24/7" },
      "st-valentin":   { fr: "❤️ Joyeuse Saint-Valentin · Accueil 24/7", en: "❤️ Happy Valentine's Day · Answering 24/7" },
      "saint-patrick": { fr: "☘️ Joyeuse Saint-Patrick · Réponse 24/7", en: "☘️ Happy St. Patrick's Day · Answering 24/7" },
      "paques":        { fr: "🌷 Joyeuses Pâques · Réponse 24/7", en: "🌷 Happy Easter · Answering 24/7" },
      "ete":           { fr: "🍁 Fête du Canada & Saint-Jean · 24/7", en: "🍁 Canada Day & Summer · Answering 24/7" },
      "thanksgiving":  { fr: "🍂 Joyeuse Action de grâce · 24/7", en: "🍂 Happy Thanksgiving · Answering 24/7" },
      "halloween":     { fr: "🎃 Joyeux Halloween · Aucun appel manqué", en: "🎃 Happy Halloween · Zero Missed Calls" },
    };

    var cle = SAISONS[p] ? p : (
      (m === 12 && j <= 26) ? "noel" :
      ((m === 12 && j >= 27) || (m === 1 && j <= 7)) ? "nouvel-an" :
      (m === 2 && j >= 7 && j <= 15) ? "st-valentin" :
      (m === 3 && j >= 14 && j <= 18) ? "saint-patrick" :
      ((m === 3 && j >= 25) || (m === 4 && j <= 15)) ? "paques" :
      ((m === 6 && j >= 22) || (m === 7 && j <= 3)) ? "ete" :
      (m === 10 && j >= 5 && j <= 15) ? "thanksgiving" :
      (m === 10 && j >= 24) ? "halloween" : ""
    );
    if (!cle) return;

    document.documentElement.classList.add("saison-" + cle);
    var estEn = /^en/i.test(document.documentElement.lang || "");

    // Petit ruban de la fête active juste au-dessus du titre principal (hero)
    var h1Hero = document.querySelector(".hero h1");
    if (h1Hero && h1Hero.parentNode && !pagePriv && !document.querySelector(".noel-ruban-hero")) {
      var ruban = document.createElement("div");
      ruban.className = "noel-ruban-hero saison-ruban-" + cle;
      ruban.textContent = estEn ? SAISONS[cle].en : SAISONS[cle].fr;
      h1Hero.parentNode.insertBefore(ruban, h1Hero);
    }

    if (cle !== "noel") return;

    // Guirlande de sapin, lumières chaudes et boules rouge & or sous l'en-tête (Noël)
    var entete = document.querySelector(".entete");
    if (entete && !document.querySelector(".noel-guirlande-entete")) {
      var g = document.createElement("div");
      g.className = "noel-guirlande-entete";
      g.setAttribute("aria-hidden", "true");
      g.innerHTML =
        '<svg viewBox="0 0 1200 26" preserveAspectRatio="none" style="width:100%;height:100%;display:block">' +
          '<path d="M0,2 Q150,20 300,3 Q450,20 600,3 Q750,20 900,3 Q1050,20 1200,2" fill="none" stroke="#FACC15" stroke-width="1.6" opacity="0.75"/>' +
          '<circle class="noel-ampoule" cx="95" cy="10" r="4" fill="#EF4444"/>' +
          '<circle class="noel-ampoule" cx="215" cy="11" r="4" fill="#FDE047"/>' +
          '<circle class="noel-ampoule" cx="385" cy="11" r="4" fill="#34D399"/>' +
          '<circle class="noel-ampoule" cx="515" cy="11" r="4" fill="#EF4444"/>' +
          '<polygon class="noel-ampoule" points="600,2 603,9 610,9 604,13 606,20 600,16 594,20 596,13 590,9 597,9" fill="#FDE047"/>' +
          '<circle class="noel-ampoule" cx="685" cy="11" r="4" fill="#FDE047"/>' +
          '<circle class="noel-ampoule" cx="815" cy="11" r="4" fill="#34D399"/>' +
          '<circle class="noel-ampoule" cx="985" cy="11" r="4" fill="#EF4444"/>' +
          '<circle class="noel-ampoule" cx="1105" cy="10" r="4" fill="#FDE047"/>' +
        '</svg>';
      entete.appendChild(g);
    }

    // Sapins enneigés et manteau de neige juste au-dessus du pied de page
    var pied = document.querySelector(".pied");
    if (pied && !document.querySelector(".noel-pied-sapins")) {
      var sapins = document.createElement("div");
      sapins.className = "noel-pied-sapins";
      sapins.setAttribute("aria-hidden", "true");
      sapins.innerHTML =
        '<svg viewBox="0 0 1200 84" preserveAspectRatio="none" style="width:100%;height:100%;display:block">' +
          '<polygon points="70,12 36,48 104,48" fill="#0F3D29"/>' +
          '<polygon points="70,30 24,74 116,74" fill="#145337"/>' +
          '<circle cx="70" cy="10" r="3.5" fill="#FDE047"/>' +
          '<circle cx="58" cy="44" r="2.5" fill="#EF4444"/>' +
          '<circle cx="82" cy="58" r="2.5" fill="#FACC15"/>' +
          '<polygon points="155,32 132,62 178,62" fill="#145337" opacity="0.85"/>' +
          '<polygon points="155,46 125,76 185,76" fill="#0F3D29" opacity="0.85"/>' +
          '<polygon points="1130,14 1096,50 1164,50" fill="#0F3D29"/>' +
          '<polygon points="1130,32 1084,74 1176,74" fill="#145337"/>' +
          '<circle cx="1130" cy="12" r="3.5" fill="#FDE047"/>' +
          '<circle cx="1118" cy="46" r="2.5" fill="#FACC15"/>' +
          '<circle cx="1142" cy="58" r="2.5" fill="#EF4444"/>' +
          '<polygon points="1045,34 1022,64 1068,64" fill="#145337" opacity="0.85"/>' +
          '<polygon points="1045,48 1015,76 1075,76" fill="#0F3D29" opacity="0.85"/>' +
          '<path d="M0,72 Q300,56 600,71 Q900,82 1200,66 L1200,84 L0,84 Z" fill="rgba(248,250,252,0.16)"/>' +
        '</svg>';
      pied.parentNode.insertBefore(sapins, pied);
    }

    // Flocons de neige légers et fluides sur l'écran (désactivés si animations réduites)
    if (!calme && !document.querySelector(".noel-neige-ecran")) {
      var couche = document.createElement("div");
      couche.className = "noel-neige-ecran";
      couche.setAttribute("aria-hidden", "true");
      for (var k = 0; k < 32; k++) {
        var fl = document.createElement("span");
        fl.className = "noel-flocon";
        var taille = (3 + (k % 4) * 1.8).toFixed(1);
        var gauche = ((k * 37) % 100).toFixed(1);
        var dureeFl = (9 + (k % 7) * 2.1).toFixed(1);
        var delaiFl = (-((k * 1.7) % 14)).toFixed(1);
        fl.style.cssText = "width:" + taille + "px;height:" + taille + "px;left:" + gauche + "%;animation-duration:" + dureeFl + "s;animation-delay:" + delaiFl + "s;opacity:" + (0.28 + (k % 5) * 0.11).toFixed(2);
        couche.appendChild(fl);
      }
      document.body.appendChild(couche);
    }

    // Bonnet de Noël sur chaque mention écrite « Allo Réception » / « Alloreception.ca » dans la page
    try {
      var reMarque = /\b(Allo\s*R[ée]ception(?:\.ca)?|Alloreception\.ca)\b/gi;
      var ignorer = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, OPTION: 1, TITLE: 1, CODE: 1, NOSCRIPT: 1 };
      var noeuds = [];
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      var n;
      while ((n = w.nextNode())) {
        var p = n.parentElement;
        if (!p || ignorer[p.tagName] || p.closest(".logo, .noel-marque, svg")) continue;
        if (reMarque.test(n.nodeValue || "")) noeuds.push(n);
        reMarque.lastIndex = 0;
      }
      noeuds.forEach(function (txt) {
        var val = txt.nodeValue || "";
        var frag = document.createDocumentFragment();
        var last = 0, m;
        reMarque.lastIndex = 0;
        while ((m = reMarque.exec(val)) !== null) {
          if (m.index > last) frag.appendChild(document.createTextNode(val.slice(last, m.index)));
          var sp = document.createElement("span");
          sp.className = "noel-marque";
          sp.textContent = m[0];
          frag.appendChild(sp);
          last = m.index + m[0].length;
        }
        if (last < val.length) frag.appendChild(document.createTextNode(val.slice(last)));
        if (txt.parentNode) txt.parentNode.replaceChild(frag, txt);
      });
    } catch (e) {}
  })();
})();


// ===== Micro-interactions premium : barre de progression de lecture + halo magnétique au survol =====
(function () {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!document.querySelector(".barre-lecture")) {
    var barre = document.createElement("div");
    barre.className = "barre-lecture";
    barre.setAttribute("aria-hidden", "true");
    document.body.appendChild(barre);
    var majBarre = function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0;
      barre.style.width = p.toFixed(1) + "%";
    };
    window.addEventListener("scroll", majBarre, { passive: true });
    majBarre();
  }
  document.addEventListener("mousemove", function (ev) {
    var carte = ev.target && ev.target.closest ? ev.target.closest(".carte, .forfait, .bento-carte") : null;
    if (!carte) return;
    var r = carte.getBoundingClientRect();
    carte.style.setProperty("--mx", (ev.clientX - r.left) + "px");
    carte.style.setProperty("--my", (ev.clientY - r.top) + "px");
  }, { passive: true });
})();


// ===== En-tête adaptatif en verre dépoli au défilement =====
(function () {
  var entete = document.querySelector(".entete");
  if (!entete) return;
  var majEntete = function () { entete.classList.toggle("entete-verre", window.scrollY > 24); };
  window.addEventListener("scroll", majEntete, { passive: true });
  majEntete();
})();
