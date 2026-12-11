# Auramaxx

Jeu multijoueur entre amis : on importe une conversation de groupe, l'app en extrait les messages et photos qui ont le plus fait rire, et chacun devine **qui les a envoyés**.

## Fonctionnalités

### Import de conversations
- **WhatsApp** : export `.txt` seul ou `.zip` « avec médias » ; Android et iPhone, français et anglais, format 12 h / 24 h, dates jour/mois ou mois/jour détectées automatiquement.
- **Instagram** et **Messenger** : export Meta au format JSON (`.zip`, plusieurs `.zip` d'un export découpé, ou dossier/fichiers `message_N.json` déposés).
- Détection automatique de la plateforme et du format ; glisser-déposer ou sélection de fichiers.
- Choix de la conversation quand l'export en contient plusieurs (triées par nombre de messages).
- Correction de l'encodage cassé des exports Meta (« Ã© » → « é »).
- Filtrage des messages système (ajouts, départs, appels, messages supprimés, sondages, réactions automatiques…).
- Message d'erreur clair si l'export est au format HTML ou non reconnu.

### Guides d'export intégrés
- Tutoriel pas à pas par application : WhatsApp (iPhone / Android, détecté automatiquement), Instagram, Messenger.

### Sélection des meilleurs moments
- **Score par réactions** : les emojis des autres participants comptent, 😂 🤣 💀 comptent double.
- **Détection des rires** dans les réponses : « mdr », « ptdr », « jpp », « lol », « haha », « je suis mort », emojis 😂 🤣 💀 😭, keysmash (« hdjskdhs », « sksksk »)… en français et anglais, avec intensité (majuscules, lettres répétées).
- **Réactions d'engouement** dans les réponses courtes : « NON », « nooon », « quoi ?! », « wsh omg », « attends quoi », 😱 🔥 😳 🤯… (comptent moins qu'un rire).
- Chaque rire est attribué au message qu'il vise : surtout le dernier message d'une autre personne, un peu ceux d'avant (la mise en place d'une blague), et en priorité celui dont il reprend les mots (« mdrrr le parking »). Une photo ou une vidéo garde sa part même suivie d'une légende ou d'un commentaire.
- Un rire rapide pèse plus lourd ; bonus si plusieurs personnes rient.
- **Engouement minimal** : un message n'est retenu que s'il a vraiment fait réagir (un gros rire immédiat, deux rires, plusieurs réactions ; un rire franc suffit à deux ou trois). Un message qui a peu fait réagir ne sert qu'à atteindre le minimum de 3 manches ; un message qui n'a fait réagir personne n'est jamais proposé.
- Manches **texte** (au moins 4 mots), **photo** et **vidéo** (MP4/MOV de 15 s et 5 Mo au plus, 5 par partie ; lue en boucle, sans son au départ).
- Choix des manches équilibré entre auteurs, sans deux manches du même échange, ordre mélangé sans le même auteur deux fois de suite.

### Salons multijoueurs
- Création d'un salon avec un **code à 5 caractères** et un **lien partageable** (`/r/CODE`).
- Jusqu'à **16 joueurs**, prénoms dédoublonnés automatiquement, prénom mémorisé.
- **Reconnexion** automatique après rechargement de la page.
- Réglages de l'hôte : **nombre de manches** (3 à 30, 10 par défaut) et **photos** / **vidéos** activées ou non.

### Déroulé d'une partie
- Chaque manche affiche le message, la photo ou la vidéo, avec **jusqu'à 4 messages d'avant** pour le contexte (sans remonter au-delà de 30 min de silence). Pendant le vote, leurs noms sont masqués : « ??? » pour l'auteur à deviner, une lettre (A, B…) par autre personne, pour qu'on ne devine ni par l'enchaînement ni par élimination.
- **20 s** pour voter parmi les participants de la conversation ; passage direct à la révélation si tout le monde a voté.
- **Révélation** : auteur, votes de chacun, vrais noms des messages d'avant, **jusqu'à 5 messages d'après** (dans les 10 min) avec les rires et réactions mis en avant (avec leur délai).
- **Points** : 100 par bonne réponse + jusqu'à 50 de bonus de rapidité.
- Classement en direct, écran de fin avec le vainqueur, bouton **Rejouer**.
- L'hôte peut passer à la manche suivante sans attendre.

### Confidentialité et sécurité
- La conversation est analysée **uniquement dans le navigateur de l'hôte**.
- Seuls les messages et photos retenus pour la partie sont envoyés au serveur, **en mémoire uniquement**, effacés en fin de partie ou à la fermeture du salon. Rien n'est écrit sur disque.
- Photos redimensionnées (1280 px max) et recompressées en JPEG, **sans métadonnées** (GPS, appareil…), servies sans cache.
- Vidéos envoyées telles quelles (pas de recompression), une par une avant le lancement, après effacement de leurs métadonnées (boîtes `udta`, `meta` et XMP : position GPS, appareil…). Le serveur vérifie la signature MP4 et la taille, et les sert sans cache avec les requêtes Range (nécessaires à Safari).
- Salon fermé si l'hôte part, après 10 min sans l'hôte ou 2 min sans joueur.
- Limites de débit, validation de tout ce qu'envoie le client, connexions limitées à la même origine, en-têtes de sécurité HTTP.

### Aperçu solo
- `/?apercu` : classement des messages et photos retenus avec leur score, pour vérifier la sélection sans lancer de partie.

## Démarrage

```powershell
npm install
```

```powershell
npm run dev
```

Interface sur http://127.0.0.1:5180 (serveur sur le port 3010).

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur + interface en développement |
| `npm run build` puis `npm start` | Production (le serveur sert l'interface) |
| `npm test` | Tests (Vitest) |
| `npm run samples` | Régénère les exports d'exemple dans `samples/` |

Variables d'environnement : `PORT` (3010 par défaut), `HOST` (`127.0.0.1` par défaut, `0.0.0.0` chez un hébergeur), `MAX_MEDIA_MB` (200 par défaut, 32 au minimum) : mémoire maximale des photos et vidéos, tous salons confondus, en Mo. Au-delà, les nouveaux lancements reçoivent « Serveur saturé ». À régler selon la RAM de l'instance, environ (RAM − 150 Mo) × 0,6 : 200 à 250 pour 512 Mo, 500 à 600 pour 1 Go, 1100 à 1200 pour 2 Go. Une valeur invalide est signalée dans le journal et remplacée par 200.

## Hébergement (Render)

Le fichier `render.yaml` est un blueprint Render : sur Render, **New → Blueprint**, choisir le dépôt, et le service web est créé avec la bonne configuration (build `npm ci && npm run build`, démarrage `npm start`, `HOST=0.0.0.0`, Node 22, offre gratuite à Francfort). Aucun secret à renseigner.

En offre gratuite, l'instance s'endort après 15 min sans visite (premier chargement lent ensuite) et les salons, gardés en mémoire, disparaissent à chaque veille ou redéploiement.
