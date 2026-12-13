// Réglages du site Allo Réception.
// Toutes ces valeurs sont PUBLIQUES par conception (visibles dans le navigateur).
// Ne jamais mettre ici la clé « service_role » de Supabase ni une clé Stripe/Vapi secrète.
window.ALLO_CONFIG = {
  // --- Espace client (Supabase) ---
  supabaseUrl: "https://gippffybbnhbnrxqwlla.supabase.co",
  supabaseCleAnon: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdpcHBmZnliYm5oYm5yeHF3bGxhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1ODU3MjEsImV4cCI6MjExMDE2MTcyMX0.lyqQI2B70m6LC1c0DLShbMZCs0EP7JvrePkhGLSnmno",   // clé publique « anon » (rôle vérifié : anon)

  // --- Paiement intégré (fenêtre « style Canva », page Forfaits) ---
  // Clé PUBLIABLE Stripe (pk_live_…), jamais la clé secrète sk_live_…
  // Tant que c'est "A_REMPLACER", la fenêtre envoie vers les liens de paiement Stripe.
  stripeClePublique: "pk_live_51Ub7cyK6126Hqx8MlCnuoWoGw1QnhUCql4ySWn6f6ZC5KDR5yKUK2NsMqj1esQHVmO5oFBuhRn5c9Yc3QkFSZVq900UjjJKPvw",

  // --- Formulaire de devis (page Contact) ---
  // Clé gratuite : https://web3forms.com → entrer contact@alloreception.ca → la clé arrive par courriel.
  // Tant que c'est "A_REMPLACER", le formulaire ouvre le logiciel de courriel du visiteur à la place.
  web3formsCle: "e306002d-5dfa-4255-b98c-7fd6853e0e9b",

  // --- Bouton « Réserver un appel » (page Contact) ---
  // Lien de votre page Cal.com, ex. https://cal.com/alloreception/15min
  // Tant que c'est "A_REMPLACER", le bouton est caché.
  calLien: "A_REMPLACER",

  // --- Mesure d'audience (GoatCounter, gratuit, sans pub) ---
  // Créez un compte sur https://www.goatcounter.com, ex. code « alloreception ».
  // Lancée SEULEMENT si le visiteur accepte les témoins.
  goatcounterCode: "alloreception",

  // --- Reciblage publicitaire (facultatif, lancé SEULEMENT si le visiteur accepte les témoins) ---
  // Ex. Meta Pixel : "123456789012345" · Google Ads : "AW-123456789"
  metaPixelId: "1602079138340716",
  googleAdsId: "A_REMPLACER",

  // --- Anti-robot Cloudflare Turnstile (formulaires Gratuit et Contact, mode managed) ---
  // Clé PUBLIQUE du site (Cloudflare Dashboard → Turnstile). Remplacer "CLÉ_DU_SITE" par la vraie clé.
  turnstileCleSite: "CLÉ_DU_SITE"
};
