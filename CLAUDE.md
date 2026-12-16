# Auramaxx

Fonctionnalités, commandes et organisation du code : voir `README.md`, à tenir à jour quand une fonctionnalité change.

## Avant un push

Ne pas pousser une nouvelle fonctionnalité directement : commit en local, lancer le serveur local (`app` dans `.claude/launch.json`, après `npm run build`) et laisser l'utilisateur tester. Pousser seulement quand il a validé.

## Après un push

Un push sur `main` met le site à jour tout seul (Render). **Ne pas vérifier le déploiement après un push** : ni ouvrir le site, ni attendre ou surveiller Render. S'arrêter une fois le push réussi.
