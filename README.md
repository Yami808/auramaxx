# GuessWho

Jeu multijoueur entre amis : on importe une conversation de groupe, l'app en extrait les messages, photos, vidéos, stickers et vocaux qui ont le plus fait rire, et chacun devine **qui les a envoyés**.

En ligne : https://guesswho-37v5.onrender.com — gratuit, sans compte, sans cookie ni publicité.

## Fonctionnalités

### En bref
- **Import** depuis 6 messageries : WhatsApp, Instagram, Messenger, Telegram, Snapchat et Discord, avec un tutoriel pour chacune.
- **Choix automatique** des moments qui ont fait rire ou réagir, différents d'une partie à l'autre.
- **6 types de manches** : texte, photo, vidéo ou GIF, sticker, vocal, réel Instagram.
- **Parties en direct** jusqu'à 16 joueurs, par lien ou par code : vote chronométré, révélation, points, classement.
- **Réglages de l'hôte** : nombre de manches, temps de vote, types de médias.
- **Interface** en 7 langues et 6 thèmes, aux couleurs de la messagerie importée, avec réglage du son.
- **Confidentialité** : conversation gardée dans le navigateur de l'hôte, passages joués effacés en fin de partie, salon fermé aux nouveaux venus pendant la partie.

Le détail est ci-dessous.

### Import de conversations
- **WhatsApp** : export `.txt` seul ou `.zip` « avec médias » ; Android et iPhone, français et anglais, format 12 h / 24 h, dates jour/mois ou mois/jour détectées automatiquement.
- Pièces jointes WhatsApp reliées aux fichiers du zip dans tous les formats d'export : Android (`IMG-….jpg (fichier joint)`), iPhone (`<attached: …>`, `< pièce jointe : … >` des versions récentes), avec la légende avant ou après le fichier. Les documents sont ignorés.
- **Instagram** et **Messenger** : export Meta au format JSON (`.zip`, plusieurs `.zip` d'un export découpé, ou dossier/fichiers `message_N.json` déposés).
- **Telegram** : export JSON de Telegram Desktop, dossier `ChatExport_…` choisi ou déposé tel quel, ou en `.zip` ; export du compte entier accepté (groupes et discussions privées, sans les bots ni les canaux).
  - Photos, vidéos, messages vidéo ronds, GIF, vocaux et stickers sont repris. Les stickers animés (`.tgs`, `.webm`) sont montrés par leur aperçu fixe.
  - Réactions : Telegram ne nomme que les dernières personnes ; les autres comptent sans nom.
  - Deux personnes du même nom sont distinguées (« Hugo », « Hugo (2) ») ; les messages des comptes supprimés sont ignorés.
- **Snapchat** : export « Mes données » au format JSON (un ou plusieurs `.zip`, dossier, ou `chat_history.json` seul).
  - Snapchat n'exporte que les **messages enregistrés dans le chat**. Chacun d'au moins 4 mots, et chaque photo ou vidéo, peut donc servir de manche, sans avoir à faire réagir, et s'affiche seul, sans messages d'avant ni d'après. Un rire enregistré juste après augmente ses chances.
  - Les noms des amis remplacent les pseudos si « Données utilisateur » est coché (`friends.json`, `account.json`).
  - Non repris : stickers, notes vocales, réactions (absentes de l'export) et textes posés sur les snaps.
- **Discord** : sans fichier. L'hôte ajoute le bot à son serveur (droit « Gérer le serveur »), ou se connecte si le bot y est déjà, puis choisit un salon. Proposé seulement si les clés du bot sont renseignées (voir « Discord » plus bas).
  - Les 10 000 derniers messages du salon sont lus, sans les bots ; dans un grand salon, seuls les 30 auteurs les plus bavards sont gardés.
  - Photos, vidéos, vocaux et stickers sont repris, sauf les stickers animés Lottie ; les liens de GIF (Tenor, Giphy, Klipy) sont affichés « GIF ».
  - Réactions : Discord donne leur nombre, pas les noms. Un émoji de serveur dont le nom évoque un rire (`:kekw:`) compte comme un 😂.
  - Les salons que l'hôte lit mais pas le bot sont nommés, avec la façon de lui en donner l'accès et un bouton pour actualiser la liste.
  - Pour retirer le bot : Paramètres du serveur › Intégrations › GuessWho, ou clic droit sur le bot › Expulser.
  - Ni fils, ni forums, ni salons vocaux ou à limite d'âge, ni groupes privés hors serveur.
- Dans un dossier comme dans un `.zip`, les médias ne sont lus qu'au lancement d'une partie, pour ne pas charger des gigaoctets en mémoire. Un `.zip` de plus de 2 Go est donc accepté.
- Détection automatique de la plateforme et du format ; glisser-déposer ou sélection de fichiers.
- Choix de la conversation quand l'export en contient plusieurs : triées par nombre de messages, avec une **barre de recherche** (sans tenir compte des majuscules, des accents ni des polices fantaisie).
- Après une partie (bouton « Quitter », en salon ou en jeu), l'hôte revient au choix de la conversation du même export (ou du salon, sur Discord) au lieu de devoir réimporter ; « Changer de conversation » fait de même avant de créer le salon, « Changer de fichier » repart de zéro.
- **Résumé de la conversation** après l'import : participants, messages, et photos, vidéos, réels et vocaux retenus.
- Correction de l'encodage cassé des exports Meta (« Ã© » → « é »).
- Filtrage des messages système (ajouts, départs, appels, messages supprimés, sondages, réactions automatiques…).
- Message d'erreur clair si l'export est au format HTML, non reconnu, illisible (téléchargement incomplet, fichier déplacé), ou si les `.zip` Meta n'ont que les médias sans les `message_N.json`.
- Une conversation sans aucun message qui a fait réagir est signalée dès qu'on la choisit (« rien à jouer »), au lieu d'ouvrir un salon impossible à lancer.

### Guides d'export intégrés
- Tutoriel pas à pas par application : WhatsApp (iPhone / Mac, Android, PC), Instagram et Messenger (téléphone, PC), Telegram (Telegram Desktop, seule app à proposer l'export), Snapchat (accounts.snapchat.com). L'appareil est détecté automatiquement.
- Sur PC (Windows ou WhatsApp Web), WhatsApp exporte sans les médias : le tutoriel le signale.
- Instagram et Messenger : si Meta découpe l'export en plusieurs fichiers, le tutoriel conseille de ne télécharger que le plus gros, qui contient les messages (les autres n'ont que des médias), et prévient qu'une partie des photos, vidéos et vocaux manquera.

### Sélection des meilleurs moments
- **Score par réactions** : les emojis des autres participants comptent, 😂 🤣 💀 comptent double.
- **Détection des rires** dans les réponses : « mdr », « ptdr », « jpp », « lol », « haha », « je suis mort », emojis 😂 🤣 💀 😭, keysmash (« hdjskdhs », « sksksk »)… avec intensité (majuscules, lettres répétées). Aussi dans les autres langues : « jajaja », « me muero » (espagnol), « kkkk », « rsrs », « morri » (portugais), « sto morendo » (italien), « ich lach mich tot » (allemand), « xD » (polonais), « koptum » (turc), « хахаха », « ору » (russe), « χαχα » (grec), « ههههه » (arabe), « hhhh » (Maghreb), « חחח » (hébreu), « wkwk » (indonésien), « =)) » (vietnamien), « 555 » (thaï), « www », « 草 », « 笑 » (japonais), « 哈哈 », « 笑死 », « 2333 » (chinois), « ㅋㅋㅋ » (coréen). Le chinois, le japonais et le thaï, écrits sans espaces, sont coupés en mots par le navigateur (`Intl.Segmenter`).
- **Réactions d'engouement** dans les réponses courtes : « NON », « nooon », « quoi ?! », « wsh omg », « attends quoi », 😱 🔥 😳 🤯… (comptent moins qu'un rire). Aussi « no way », « WOW », « joder!! », « caralho! », « krass! », « pazzesco! », « kurwa! », « блин! », « 대박! », « 卧槽 », « マジでヤバい »…
- Chaque rire est attribué au message qu'il vise : surtout le dernier message d'une autre personne, un peu ceux d'avant (la mise en place d'une blague), et en priorité celui dont il reprend les mots (« mdrrr le parking »). Une photo ou une vidéo garde sa part même suivie d'une légende ou d'un commentaire.
- Un rire rapide pèse plus lourd ; bonus si plusieurs personnes rient.
- **Engouement minimal** : un message n'est retenu que s'il a vraiment fait réagir (un gros rire immédiat, deux rires, plusieurs réactions ; un rire franc suffit à deux ou trois). Une **photo ou une vidéo** se suffit souvent à elle-même : un seul rire franc ou une seule réaction suffit à la retenir. Un message qui a peu fait réagir ne sert qu'à atteindre le minimum de 3 manches ; un message qui n'a fait réagir personne n'est jamais proposé.
- **Sticker envoyé en réponse** : compte comme une petite réaction, et les rires qui suivent vont surtout au message auquel il répond.
- **Blagues de l'auteur** : un message qui finit par le rire de son propre auteur (« j'ai mis le chat au four 😂😂 ») est retenu si quelqu'un d'autre réagit franchement ; un seul petit « mdr » ne suffit pas.
- Types de manches, avec un maximum par partie :

  | Manche | Maximum | Conditions |
  | --- | --- | --- |
  | Texte | – | au moins 4 mots, rires non compris |
  | Photo | 15 | JPG, PNG, GIF (image fixe) ; WebP venant d'Instagram, Messenger ou Telegram |
  | Vidéo, GIF WhatsApp ou Telegram | 5 | MP4/MOV, 15 s et 5 Mo au plus ; en boucle |
  | Sticker | 5 | WebP (animé ou non) ou PNG ; doit avoir autant fait réagir qu'un texte |
  | Vocal | 3 | Ogg/Opus (format de WhatsApp et Telegram), 20 s et 300 Ko au plus |
  | Réel Instagram | 5 | partagé sur Instagram ou Messenger, public et encore en ligne pour être lu |

- **Tirage au sort pondéré** : chaque partie pioche une nouvelle sélection parmi tous les messages retenus ; plus un message a fait réagir, plus il a de chances de sortir. Même chose pour les photos, vidéos, stickers et vocaux proposés à chaque partie, tirés parmi tous ceux retenus.
- **Mémoire des 5 dernières parties** par conversation, dans le navigateur de l'hôte (`localStorage`, rien n'est envoyé au serveur) : les messages déjà joués passent derrière les autres, et ne reviennent que quand il n'en reste plus de nouveaux.
- **Part réservée aux médias** : ils marquent moins de points que les textes ; ils reçoivent une part des manches proportionnelle à leur place parmi les moments retenus (40 % au plus).
- Choix des manches équilibré entre auteurs, sans deux manches du même échange, ordre mélangé sans le même auteur deux fois de suite.

### Salons multijoueurs
- Création d'un salon avec un **code à 5 caractères** et un **lien partageable** (`/r/CODE`).
- Jusqu'à **16 joueurs**, prénoms dédoublonnés automatiquement, prénom mémorisé.
- **Reconnexion** automatique après rechargement de la page ; message clair si la connexion tombe pendant une action. Si l'hôte recharge la page, il doit réimporter la conversation pour lancer une nouvelle partie.
- Réglages de l'hôte : **nombre de manches** (3 à 30, 10 par défaut), **temps pour voter** (5 à 60 s, 10 s par défaut) et **photos** (avec les stickers) / **vidéos** / **réels** (Instagram et Messenger) / **vocaux** activés ou non, quand la conversation en contient.

### Déroulé d'une partie
- La conversation s'affiche **aux couleurs de la messagerie d'origine** (WhatsApp, Instagram, Messenger, Telegram, Snapchat, Discord).
- Le **nom du groupe** s'affiche en en-tête de la conversation pendant la partie, pour tous les joueurs (envoyé au serveur avec la partie).
- Chaque manche affiche le message ou le média à deviner, avec **jusqu'à 4 messages d'avant** pour le contexte (sans remonter au-delà de 30 min de silence). Pendant le vote, leurs noms sont masqués : « ??? » pour l'auteur à deviner, une lettre (A, B…) par autre personne, pour qu'on ne devine ni par l'enchaînement ni par élimination. Le nom de l'auteur à deviner est aussi caché dans le texte (« @Hugo », « hugo », « Chloe » pour Chloé, mention par numéro) : mot entier, sans tenir compte des majuscules ni des accents, jusqu'à la révélation.
- Les **médias des messages autour** s'affichent aussi (photos, stickers, vocaux, GIF et vidéos courtes), en version allégée et dans la limite de 20 photos, 20 stickers, 10 vocaux et 4 GIF ou vidéos par partie ; au-delà, un libellé « Photo », « Vocal »… les remplace.
- Les **réels Instagram partagés** (Instagram et Messenger) s'affichent avec seulement le nom du compte (lien vers le réel) et la vidéo, car l'export ne contient que le lien. Le lecteur d'Instagram est rogné à la vidéo : son en-tête, ses boutons, mentions J'aime et commentaires restent hors du cadre. Le lecteur d'Instagram est chargé d'office pour le réel à deviner, et au clic sur **« Lire le réel »** pour ceux des messages autour ; cela ne marche que pour les réels publics encore en ligne. Instagram interdit la lecture automatique : chaque joueur appuie sur la flèche. 5 manches réel au plus par partie, réglées par l'option **réels**, indépendante de celle des vidéos.
- Les **vidéos et vocaux** à deviner sont lus d'office avec le son ; si le navigateur le bloque, la vidéo démarre en muet et le son arrive au premier clic. **Bouton de son et volume** en haut à droite, choix mémorisé (sans effet sur le lecteur d'Instagram).
- Une manche réel, vidéo ou vocal dure au moins **le temps du média + 5 s**. La durée d'un réel est lue par le serveur dans la page du lecteur d'Instagram (3 min retenues au plus ; 30 s supposées si Instagram ne répond pas ; temps habituel si le réel n'est plus lisible).
- **10 s** par défaut (réglable dans le salon) pour voter parmi les participants de la conversation. On peut **changer de vote** tant qu'il reste du temps : seul le dernier compte, bonus de rapidité compris. Le chrono montre combien de joueurs ont voté (« 1 / 2 ») ; quand tout le monde a voté, il passe à **3 s**, le temps de changer d'avis.
- **Révélation** : auteur, votes de chacun, vrais noms des messages d'avant, **jusqu'à 5 messages d'après** (dans les 10 min) avec les rires et réactions mis en avant (avec leur délai).
- **Points** : 100 par bonne réponse + jusqu'à 50 de bonus de rapidité.
- Classement en direct, écran de fin avec le vainqueur, bouton **Rejouer**.
- L'hôte peut passer à la manche suivante sans attendre (sinon, 12 s de révélation).

### Interface
- **7 langues** : français, anglais, allemand, espagnol, italien, portugais, russe. Langue du navigateur par défaut, choix mémorisé.
- **6 thèmes**, dont 2 clairs, choix mémorisé.
- La **détection des rires** marche dans une vingtaine de langues (la plus fine en français et en anglais), quelle que soit la langue de l'interface. Les **exports** lus sont ceux en français et en anglais.

### Confidentialité et sécurité
- La conversation est analysée **uniquement dans le navigateur de l'hôte**.
- **Exception, Discord** : les messages du salon passent par le serveur jusqu'au navigateur de l'hôte, sans y être gardés. Le bot ne peut que lire. Les droits de l'hôte dans le salon sont revérifiés à chaque page (une minute de cache) : il ne voit que ce qu'il peut lire sur Discord. Sa session est un jeton signé de 12 h, gardé dans l'onglet ; son accès Discord ne sert qu'à la connexion, puis est oublié. Le relais de fichiers n'accepte que les adresses de Discord, 10 Mo au plus.
- Seuls les messages et médias retenus pour la partie, avec leur contexte et les noms des participants, sont envoyés au serveur, **en mémoire uniquement**, effacés en fin de partie ou à la fermeture du salon. Rien n'est écrit sur disque.
- Photos redimensionnées (1280 px max) et recompressées en JPEG, **sans métadonnées** (GPS, appareil…), servies sans cache. Stickers débarrassés de leurs blocs EXIF et XMP. Vocaux envoyés tels quels : leur en-tête ne contient que le nom de l'encodeur.
- Vidéos envoyées telles quelles (pas de recompression), une par une avant le lancement, après effacement de leurs métadonnées (boîtes `udta`, `meta` et XMP, données ajoutées en fin de fichier : position GPS, appareil…). Le serveur vérifie la signature MP4 et la taille, et les sert sans cache avec les requêtes Range (nécessaires à Safari).
- **Partie en cours = salon verrouillé** : aucun nouveau joueur, même avec le lien ; seuls ceux déjà entrés retrouvent leur place, grâce au jeton de leur onglet. On peut de nouveau rejoindre à la fin.
- Salon fermé si l'hôte part, après 10 min sans l'hôte ou 2 min sans joueur.
- Pendant le vote, rien dans DevTools ne donne la réponse : l'auteur, les vrais noms du contexte, les réactions et les messages d'après n'arrivent qu'à la révélation, et les manches suivantes (textes et médias) restent inaccessibles jusqu'à leur tour. Seul l'hôte, qui a importé la conversation, a tout dans son navigateur.
- Limites par adresse : 5 salons créés et 15 codes faux par minute ; au-delà, même un bon code est refusé, pour qu'on ne puisse pas deviner les codes en les essayant tous. Sur Render, l'adresse vient de `CF-Connecting-IP`, que le visiteur ne peut pas falsifier.
- Une connexion n'occupe qu'une place dans un salon : pas de joueur fantôme qui empêcherait le salon de s'effacer.
- 30 messages par connexion toutes les 5 s, 30 Mo et 500 pièces jointes au plus par message, validation de tout ce qu'envoie le client, connexions limitées à la même origine, en-têtes de sécurité HTTP (CSP sans ressource externe, sauf le lecteur d'Instagram, chargé seulement quand une manche montre un réel ; HSTS, anti-iframe).

### Confidentialité & mentions légales
- Page `/legal` (lien en bas de l'accueil), dans les 7 langues de l'interface : ce qui est traité et combien de temps, stockage local, règles d'utilisation, éditeur et hébergeur. Aucun cookie, donc pas de bandeau.
- Adresse de contact de l'éditeur : variable `VITE_CONTACT`, lue au build (à saisir dans le tableau de bord Render) ; la ligne est masquée si elle est vide.

### Référencement
- Titre, description et texte d'accueil dans les 7 langues : `src/seo.js`.
- `/` suit la langue du navigateur ; `/fr`, `/en`, `/de`… donnent une langue fixe, pour que Google trouve chaque version (`hreflang`). Les salons (`/r/…`) et `/legal` sont en `noindex`.
- `/robots.txt` et `/sitemap.xml` sont produits par le serveur. Images des aperçus de lien : `public/og/`, régénérées par `npm run og` (Chrome requis).

### Aperçu solo
- `/?apercu` : classement des messages et photos retenus avec leur score, pour vérifier la sélection sans lancer de partie.

### Pas encore branché
- `src/lib/debates.js` repère les débats et guerres d'ego entre deux personnes. Testé, mais pas utilisé dans les parties.

## Démarrage

```powershell
npm install
```

```powershell
npm run dev
```

Interface sur http://127.0.0.1:5180 (serveur sur le port 3010). Node 20.11 ou plus ; Render utilise Node 22.

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur + interface en développement |
| `npm run build` puis `npm start` | Production (le serveur sert l'interface) |
| `npm test` | Tests (Vitest) |
| `npm run cf:dev` | Build et essai de la version Cloudflare en local, sur http://localhost:8787 |
| `npm run cf:deploy` | Build et mise en ligne sur Cloudflare (après `npx wrangler login`) |
| `npm run samples` | Régénère les exports d'exemple (inventés) dans `samples/` |
| `npm run og` | Régénère les images des aperçus de lien (Chrome requis) |
| `npm audit` | Cherche les failles connues des dépendances |
| `node scripts/diagnose-media.js export.zip` | Explique pourquoi des photos ou vidéos manquent (local, rien n'est envoyé) |

Variables d'environnement : `SITE_URL` (adresse publique, à renseigner seulement avec un nom de domaine à soi ; sinon Render la fournit), `PORT` (3010 par défaut), `HOST` (`127.0.0.1` par défaut, `0.0.0.0` chez un hébergeur), `MAX_MEDIA_MB` (200 par défaut, 52 au minimum) : mémoire maximale des photos et vidéos, tous salons confondus, en Mo. Au-delà, les nouveaux lancements reçoivent « Serveur saturé ». À régler selon la RAM de l'instance, environ (RAM − 150 Mo) × 0,6 : 200 à 250 pour 512 Mo, 500 à 600 pour 1 Go, 1100 à 1200 pour 2 Go. Une valeur invalide est signalée dans le journal et remplacée par 200. `TRUST_PROXY=1` : derrière un proxy autre que Render (détecté tout seul), lire l'adresse du client dans `X-Forwarded-For` (la dernière, ajoutée par ce proxy). `VITE_CONTACT` : adresse de contact des mentions légales, lue au build. `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN` : import depuis Discord ; s'il en manque une, la tuile Discord est cachée. En local, elles se mettent dans un fichier `.env` (modèle : `.env.example`).

## Organisation du code

| Dossier | Contenu |
| --- | --- |
| `src/lib/` | Import, analyse, score et choix des manches, dans le navigateur |
| `src/lib/parsers/` | Lecture des exports WhatsApp, Meta, Telegram et Snapchat, et des messages Discord |
| `src/screens/` | Écrans : accueil, tutoriels, salon, partie, aperçu, mentions légales |
| `server/` | Serveur Express et Socket.IO : salons, médias en mémoire, relais Discord, pages et référencement. `app.js` est commun ; `index.js` démarre sous Node (local, Render), `worker.js` sur Cloudflare |
| `tests/` | Tests Vitest |
| `samples/` | Exports d'exemple inventés, aucune vraie conversation |

Le dépôt est public : `.gitignore` écarte `conversations/`, `apercu/`, les fichiers `.env` et tout export déposé ailleurs que dans `samples/`.

## Discord

Mise en place, une seule fois, sur https://discord.com/developers/applications :

1. **New Application**, nom « GuessWho ».
2. **OAuth2** : copier le **Client ID** et le **Client Secret** (Reset Secret), puis ajouter deux **Redirects** : `https://guesswho-37v5.onrender.com/discord` et `http://127.0.0.1:5180/discord` (développement).
3. **Bot** : copier le **Token** (Reset Token), laisser **Public Bot** activé, activer **Message Content Intent** (sans lui, tous les messages arrivent vides).
4. Sur Render, service `guesswho` › **Environment** : `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`.

Le secret et le token ne vont jamais dans le dépôt. Avec un autre nom de domaine, ajouter son adresse `/discord` aux Redirects. Discord demande une vérification à partir de 100 serveurs, et une validation de l'accès aux messages à partir de 10 000 utilisateurs (règles lues en décembre 2026).

## Hébergement (Render)

Le fichier `render.yaml` est un blueprint Render : sur Render, **New → Blueprint**, choisir le dépôt, et le service web est créé avec la bonne configuration (build `npm ci && npm run build`, démarrage `npm start`, `HOST=0.0.0.0`, Node 22, offre gratuite à Francfort). `VITE_CONTACT` et les trois clés Discord sont facultatifs. Un push sur `main` met le site à jour.

En offre gratuite, l'instance s'endort après 15 min sans visite (premier chargement lent ensuite) et les salons, gardés en mémoire, disparaissent à chaque veille ou redéploiement.

## Hébergement (Cloudflare)

Réglages dans `wrangler.jsonc`. Cloudflare sert les fichiers du build ; tout le reste va à un seul **Durable Object**, qui garde les salons en mémoire, dans l'Union européenne. Rien n'est écrit dans son stockage.

```powershell
npx wrangler login
```

```powershell
npm run cf:deploy
```

- Un push sur `main` ne met **pas** cette version à jour : relancer `npm run cf:deploy`, qui coupe les parties en cours.
- Offre gratuite : 100 000 requêtes et 13 000 Go-s par jour. Un seul objet actif 24 h sur 24 en consomme environ 10 800. Au-delà, le site répond par une erreur jusqu'à minuit UTC.
- 128 Mo de mémoire en tout, d'où `MAX_MEDIA_MB` à 52 : une partie pleine de médias à la fois, ou plusieurs plus légères ; au-delà, « Serveur saturé ».
- WebSocket obligatoire : pas de repli HTTP, contrairement à Render.
- Adresse publique : celle que le visiteur utilise, ou la variable `SITE_URL` avec un nom de domaine à soi.
- `VITE_CONTACT` (adresse des mentions légales) : à mettre dans `.env` avant le build.
- Discord (facultatif) : `npx wrangler secret put` suivi de `DISCORD_CLIENT_ID`, puis de même pour `DISCORD_CLIENT_SECRET` et `DISCORD_BOT_TOKEN` ; ajouter l'adresse `/discord` du site aux Redirects du portail Discord.
