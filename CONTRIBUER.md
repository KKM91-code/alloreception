# Comment proposer une modification

Dépôt : https://github.com/tomtjeck-alt/alloreception
La branche `main` est le site en ligne. Tu proposes, le propriétaire approuve.

## Étape 0 : signer l'entente d'abord (obligatoire)
Signe l'entente de confidentialité sur alloreception.ca avant de commencer. Tant que le propriétaire n'a pas ajouté ton compte à la liste des signataires, le contrôle « signataire » échoue et ta pull request ne peut pas être fusionnée.

## Une seule fois
Accepte l'invitation : https://github.com/tomtjeck-alt/alloreception/invitations

    git clone https://github.com/tomtjeck-alt/alloreception.git
    cd alloreception

## Pour chaque changement : ta propre branche
Tu ne pousses jamais directement sur `main`. Chaque changement a sa branche, qui porte ton prénom.

    git switch main
    git pull
    git switch -c ton-prenom/sujet-du-changement
    git add NOM-DU-FICHIER
    git commit -m "Ce que le changement fait"
    git push -u origin ton-prenom/sujet-du-changement

Exemple de nom de branche : `dabady/corriger-titre-accueil`.

## Ouvrir une pull request vers main
Sur GitHub, clique sur **Compare & pull request** et écris :
- ton nom ;
- ce que tu as changé et pourquoi ;
- les fichiers touchés et comment tu as testé.

Le propriétaire relit, approuve et fusionne. Le contrôle « signataire » doit être vert. Il reporte ton nom et ton changement dans son journal PASSATION.md.

## Règles
- Ne mets **jamais** de clé, de jeton ou de mot de passe dans le code.
- N'ajoute aucun renseignement sur un client : ce dépôt est public.
- Ne modifie pas les releases ni les fichiers téléchargeables (APK).