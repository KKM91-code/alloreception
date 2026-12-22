// Messagerie interne des dirigeants d'Allo Réception.
// Branche l'authentification Supabase déjà en place.
// Les collaborateurs @alloreception.ca n'entrent que s'ils sont inscrits
// comme dirigeants dans messagerie_utilisateurs (4 comptes actifs au maximum).
(function () {
  "use strict";

  const cfg = window.ALLO_CONFIG || {};
  const blocConnexion = document.getElementById("bloc-connexion");
  const blocMessagerie = document.getElementById("bloc-messagerie");
  const zoneCompte = document.getElementById("zone-compte");
  const btnDeconnexion = document.getElementById("btn-deconnexion");
  const msgConnexion = document.getElementById("message");
  const msgEtat = document.getElementById("msg-etat");
  const formConnexion = document.getElementById("form-connexion");
  const formNouvelle = document.getElementById("form-nouvelle");
  const formEnvoi = document.getElementById("form-envoi");
  const choixMembre = document.getElementById("choix-membre");
  const listeConversations = document.getElementById("liste-conversations");
  const listeMessages = document.getElementById("liste-messages");
  const titreFil = document.getElementById("titre-fil");
  const champMessage = document.getElementById("champ-message");
  const elNom = document.getElementById("msg-nom");
  const elMeta = document.getElementById("msg-meta");

  if (!cfg.supabaseUrl || !cfg.supabaseCleAnon || !window.supabase) {
    afficher(msgConnexion, "La connexion au serveur est indisponible pour le moment.", true);
    return;
  }

  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseCleAnon);

  let moi = null;
  let membres = [];
  let conversations = [];
  let conversationActive = null;
  let canal = null;
  let minuteur = null;

  function estCourrielPro(mail) {
    return /^[a-z0-9._%+-]+@alloreception\.ca$/i.test(String(mail || "").trim());
  }

  function afficher(el, texte, estErreur) {
    if (!el) return;
    el.textContent = texte || "";
    el.className = "message " + (estErreur ? "message-erreur" : "message-info");
    el.hidden = !texte;
  }

  function nomDe(userId) {
    const m = membres.find((x) => x.user_id === userId);
    return m ? m.nom_affiche : "Dirigeant";
  }

  function autreMembre(conv) {
    if (!moi || !conv) return null;
    return conv.membre_min === moi.user_id ? conv.membre_max : conv.membre_min;
  }

  function heure(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("fr-CA", { dateStyle: "short", timeStyle: "short" });
  }

  function montrerConnexion() {
    blocConnexion.hidden = false;
    blocMessagerie.hidden = true;
    btnDeconnexion.hidden = true;
    zoneCompte.classList.remove("ouverte");
    arreterEcoute();
  }

  function montrerMessagerie() {
    blocConnexion.hidden = true;
    blocMessagerie.hidden = false;
    btnDeconnexion.hidden = false;
    zoneCompte.classList.add("ouverte");
  }

  function erreurTables(err) {
    const texte = String((err && (err.message || err.code || err.hint)) || err || "");
    return /does not exist|schema cache|PGRST|404|messagerie_/i.test(texte);
  }

  async function verifierAcces(user) {
    if (!user || !estCourrielPro(user.email)) {
      throw new Error("Accès refusé : utilisez un identifiant @alloreception.ca.");
    }

    const authz = await sb.rpc("messagerie_est_autorise");
    if (authz.error) {
      if (erreurTables(authz.error)) {
        throw new Error("La messagerie n'est pas encore activée sur le serveur. Les tables doivent être créées dans la base au Canada.");
      }
      throw new Error(authz.error.message || "Impossible de vérifier l'accès.");
    }
    if (!authz.data) {
      throw new Error("Cet espace est réservé aux 4 dirigeants. Un compte collaborateur n'y a pas accès.");
    }

    const profil = await sb
      .from("messagerie_utilisateurs")
      .select("user_id, courriel, nom_affiche, actif")
      .eq("user_id", user.id)
      .maybeSingle();
    if (profil.error) throw new Error(profil.error.message);
    if (!profil.data || !profil.data.actif) {
      throw new Error("Cet espace est réservé aux 4 dirigeants.");
    }
    return profil.data;
  }

  async function chargerMembres() {
    const rep = await sb
      .from("messagerie_utilisateurs")
      .select("user_id, nom_affiche, courriel")
      .eq("actif", true)
      .order("nom_affiche");
    if (rep.error) throw new Error(rep.error.message);
    membres = rep.data || [];
    choixMembre.textContent = "";
    const vide = document.createElement("option");
    vide.value = "";
    vide.textContent = "Choisir un dirigeant";
    choixMembre.appendChild(vide);
    membres
      .filter((m) => m.user_id !== moi.user_id)
      .forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m.user_id;
        opt.textContent = m.nom_affiche;
        choixMembre.appendChild(opt);
      });
  }

  async function chargerConversations() {
    const rep = await sb
      .from("messagerie_conversations")
      .select("id, membre_min, membre_max, dernier_message_le, cree_le")
      .order("dernier_message_le", { ascending: false, nullsFirst: false });
    if (rep.error) throw new Error(rep.error.message);
    conversations = rep.data || [];
    rendreConversations();
  }

  function rendreConversations() {
    listeConversations.textContent = "";
    if (!conversations.length) {
      const p = document.createElement("p");
      p.className = "messagerie-vide";
      p.textContent = "Aucune conversation pour le moment.";
      listeConversations.appendChild(p);
      return;
    }
    conversations.forEach((conv) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "messagerie-item" + (conversationActive === conv.id ? " actif" : "");
      const nom = document.createElement("strong");
      nom.textContent = nomDe(autreMembre(conv));
      const detail = document.createElement("span");
      detail.textContent = conv.dernier_message_le ? "Dernier message : " + heure(conv.dernier_message_le) : "Conversation ouverte";
      btn.appendChild(nom);
      btn.appendChild(detail);
      btn.addEventListener("click", function () {
        ouvrirConversation(conv.id);
      });
      listeConversations.appendChild(btn);
    });
  }

  async function chargerMessages() {
    if (!conversationActive) return;
    const rep = await sb
      .from("messagerie_messages")
      .select("id, auteur_id, contenu, cree_le")
      .eq("conversation_id", conversationActive)
      .order("cree_le", { ascending: true });
    if (rep.error) throw new Error(rep.error.message);
    rendreMessages(rep.data || []);
  }

  function rendreMessages(messages) {
    listeMessages.textContent = "";
    if (!messages.length) {
      const p = document.createElement("p");
      p.className = "messagerie-vide";
      p.textContent = "Aucun message encore. Écrivez le premier.";
      listeMessages.appendChild(p);
      return;
    }
    messages.forEach((m) => {
      const bulle = document.createElement("div");
      bulle.className = "messagerie-bulle" + (m.auteur_id === moi.user_id ? " moi" : "");
      const texte = document.createElement("p");
      texte.textContent = m.contenu;
      const meta = document.createElement("small");
      meta.textContent = nomDe(m.auteur_id) + " · " + heure(m.cree_le);
      bulle.appendChild(texte);
      bulle.appendChild(meta);
      listeMessages.appendChild(bulle);
    });
    listeMessages.scrollTop = listeMessages.scrollHeight;
  }

  async function ouvrirConversation(id) {
    conversationActive = id;
    const conv = conversations.find((c) => c.id === id);
    titreFil.textContent = conv ? nomDe(autreMembre(conv)) : "Conversation";
    formEnvoi.hidden = false;
    rendreConversations();
    await chargerMessages();
    ecouterMessages();
  }

  function arreterEcoute() {
    if (canal) {
      sb.removeChannel(canal);
      canal = null;
    }
    if (minuteur) {
      clearInterval(minuteur);
      minuteur = null;
    }
  }

  function ecouterMessages() {
    arreterEcoute();
    if (!conversationActive) return;
    canal = sb
      .channel("messagerie-" + conversationActive)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messagerie_messages", filter: "conversation_id=eq." + conversationActive },
        function () {
          chargerMessages().catch(function () {});
          chargerConversations().catch(function () {});
        }
      )
      .subscribe();
    minuteur = setInterval(function () {
      chargerMessages().catch(function () {});
    }, 8000);
  }

  async function entrer(user) {
    moi = await verifierAcces(user);
    montrerMessagerie();
    elNom.textContent = "Bonjour " + moi.nom_affiche;
    elMeta.textContent = moi.courriel + " · messages internes seulement";
    afficher(msgEtat, "", false);
    await chargerMembres();
    await chargerConversations();
  }

  async function demarrer() {
    const sess = await sb.auth.getSession();
    const user = sess.data && sess.data.session && sess.data.session.user;
    if (!user) {
      montrerConnexion();
      return;
    }
    try {
      await entrer(user);
    } catch (err) {
      await sb.auth.signOut();
      montrerConnexion();
      afficher(msgConnexion, err.message, true);
    }
  }

  formConnexion.addEventListener("submit", async function (e) {
    e.preventDefault();
    afficher(msgConnexion, "", false);
    const mail = String(formConnexion.courriel.value || "").trim().toLowerCase();
    const mdp = String(formConnexion.motdepasse.value || "");
    if (!estCourrielPro(mail)) {
      afficher(msgConnexion, "Seuls les identifiants professionnels @alloreception.ca sont acceptés.", true);
      return;
    }
    const rep = await sb.auth.signInWithPassword({ email: mail, password: mdp });
    if (rep.error) {
      afficher(msgConnexion, "Identifiant @alloreception.ca ou mot de passe incorrect.", true);
      return;
    }
    try {
      await entrer(rep.data.user);
    } catch (err) {
      await sb.auth.signOut();
      montrerConnexion();
      afficher(msgConnexion, err.message, true);
    }
  });

  formNouvelle.addEventListener("submit", async function (e) {
    e.preventDefault();
    const autre = choixMembre.value;
    if (!autre) return;
    afficher(msgEtat, "", false);
    const rep = await sb.rpc("messagerie_ouvrir_duo", { p_autre: autre });
    if (rep.error) {
      afficher(msgEtat, rep.error.message || "Impossible d'ouvrir la conversation.", true);
      return;
    }
    await chargerConversations();
    await ouvrirConversation(rep.data);
  });

  formEnvoi.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!conversationActive || !moi) return;
    const contenu = String(champMessage.value || "").trim();
    if (!contenu) return;
    afficher(msgEtat, "", false);
    const rep = await sb.from("messagerie_messages").insert({
      conversation_id: conversationActive,
      auteur_id: moi.user_id,
      contenu: contenu,
    });
    if (rep.error) {
      afficher(msgEtat, rep.error.message || "Le message n'a pas pu être envoyé.", true);
      return;
    }
    champMessage.value = "";
    await chargerMessages();
    await chargerConversations();
  });

  btnDeconnexion.addEventListener("click", async function () {
    await sb.auth.signOut();
    moi = null;
    conversationActive = null;
    montrerConnexion();
    afficher(msgConnexion, "Vous êtes déconnecté.", false);
  });

  demarrer();
})();
