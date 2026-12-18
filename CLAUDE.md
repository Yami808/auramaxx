# GuessWho

Fonctionnalités, commandes et organisation du code : voir `README.md`, à tenir à jour quand une fonctionnalité change.

## Avant un push

Ce que l'utilisateur voit ou utilise (changement visuel, nouvelle fonctionnalité, comportement du jeu qui change) : ne pas pousser directement. Commit en local, lancer le serveur local (`app` dans `.claude/launch.json`, après `npm run build`) et laisser l'utilisateur tester. Pousser seulement quand il a validé.

Ce qu'il ne voit pas (optimisation, nettoyage du code, tests, documentation) : pas besoin de le faire tester. Les tests passent, puis commit et push directement.

## Après un push

Un push sur `main` met à jour tout seul le site hébergé sur Render, mais pas la version Cloudflare. **À chaque push, redéployer aussi sur Cloudflare** : `npm run cf:deploy` (build compris ; coupe les parties en cours).

**Ne pas vérifier le déploiement ensuite** : ni ouvrir le site, ni attendre ou surveiller Render. S'arrêter une fois le push et `cf:deploy` réussis.
