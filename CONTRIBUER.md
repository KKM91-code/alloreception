# Comment proposer une modification

Dépôt : https://github.com/tomtjeck-alt/alloreception

Tu ne modifies jamais le dépôt principal directement. Tu proposes, et le propriétaire valide.

## 1. Faire un fork (ta copie, une seule fois)
Ouvre le lien ci-dessus, connecte-toi à GitHub, puis clique sur **Fork**.

## 2. Copier ton fork sur ton ordinateur
    git clone https://github.com/TON-IDENTIFIANT/alloreception.git
    cd alloreception

## 3. Créer une branche (une par changement)
Avant, clique sur **Sync fork** sur la page de ton fork, puis :

    git switch main
    git pull
    git switch -c corriger-titre-accueil

## 4. Enregistrer et envoyer
    git add NOM-DU-FICHIER
    git commit -m "Corrige le titre de l'accueil"
    git push -u origin corriger-titre-accueil

## 5. Ouvrir une pull request
Sur GitHub, clique sur **Compare & pull request**. Explique ce que tu as changé et pourquoi.
Attends l'approbation du propriétaire.

## Règles
- Ne mets **jamais** de clé, de jeton ou de mot de passe dans le code.
- N'ajoute aucun renseignement sur un client : ce dépôt est public.
- Décris chaque changement dans la pull request. Le propriétaire le note dans le journal PASSATION.md.