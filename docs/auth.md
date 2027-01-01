# Connexion

Un code à usage unique envoyé par e-mail, un seul compte, défini par l'environnement. Repris de [courses](https://github.com/achauve/courses/blob/main/docs/auth.md), réduit à une personne.

## Règles

| Sujet | Règle | Où |
| --- | --- | --- |
| Compte | L'adresse de `AUTH_EMAIL`, seule à pouvoir se connecter. Son identifiant est un condensé de l'adresse, avec `AUTH_SECRET` pour clé | `src/server/auth/config.ts` |
| Code | Six chiffres, 10 minutes, trois essais, un seul usage. L'objet de l'e-mail ne le contient jamais | `src/lib/auth/protocol.ts`, `mail.ts` |
| Session | 90 jours après le dernier usage, six mois au plus | `cookies.ts`, `session.ts` |
| Cookie | `__Host-todo_session`, `HttpOnly`, `Secure`, `SameSite=Lax`. Sans préfixe ni `Secure` seulement en HTTP sur cette machine | `cookies.ts` |
| Rythme des demandes | Une par minute ; pour une adresse, 5 par heure et 10 par jour depuis une origine, 10 et 20 en tout ; 20 par heure pour une origine | `routes.ts` |
| Codes refusés | 30 par heure pour une origine, puis attente | `routes.ts` |
| Appels de synchro | 120 `push` et 240 `pull` par minute et par session | `session.ts` |
| Requêtes acceptées | `POST` JSON d'une page de l'application, rien d'autre | `src/server/http.ts` |
| En base | Ni adresse, ni code, ni jeton, ni adresse réseau en clair : des condensés | `0002_auth.sql` |
| Journaux | Des noms de variables, d'erreurs et des codes ; jamais une valeur | `src/server/log.ts` |

Toute adresse reçoit la même réponse, au même rythme : la page ne dit pas laquelle a un compte. L'e-mail part après la réponse. Un envoi raté n'est donc visible que dans les journaux ; « Renvoyer un code » le rattrape.

Contrepartie du plafond par adresse : quelqu'un qui la connaît peut l'épuiser, et empêcher une nouvelle connexion pendant un jour. Les appareils déjà connectés ne sont pas touchés.

Chaque nouvelle connexion est signalée par e-mail au compte.

## La garde

Toute route qui lit ou écrit des données commence par `requireSession`. En cas d'erreur, `refusedSession(error)` donne la réponse :

- `401 unauthenticated` : la session est finie, l'appareil se verrouille ; avec `wipe: true`, il se vide ;
- `429 too_many_requests` : la session tient, l'appareil attend ;
- `null` : ce n'est pas un refus (base ou configuration en panne). La route répond `503`, et aucun appareil ne se verrouille.

## Le verrou de l'appareil

L'état est dans la table locale `meta` (`src/lib/local-db/device.ts`).

| État | Quand | Données locales |
| --- | --- | --- |
| `neverSignedIn` | Avant la première connexion | Aucune |
| `open` | Connecté, même hors ligne | Visibles |
| `sessionRefused` | Le serveur a refusé la session | Gardées, invisibles jusqu'à la prochaine connexion |
| `signedOut` | Déconnexion, ici ou depuis un autre appareil | Effacées |

- Toute écriture locale appelle `refuseIfLocked` en premier, dans une transaction qui couvre `db.meta`.
- Tout appel au serveur lit `signInId` avant de partir et confie un `401` à `applyRefusal`, qui verrouille ou vide l'appareil. Une réponse en retard à la session précédente est ignorée.
- À la déconnexion, l'appareil envoie d'abord ses modifications en attente, pendant dix secondes au plus. S'il en reste, la confirmation dit combien seraient perdues. L'appareil se vide ensuite, avant de prévenir le serveur. Les erreurs que Sentry gardait hors ligne sont effacées juste après (`src/lib/monitoring/identity.ts`). Si le serveur ne confirme pas, la page de connexion redemande la fin de la session : après un échec, au bout de 2 s, puis deux fois plus tard à chaque fois, jusqu'à 5 min ; tout de suite au retour du réseau ou de la page au premier plan (`src/features/auth/use-revocation.ts`).
- Une déconnexion en retard ne ferme jamais la session suivante : plus aucune ne part dès que le champ du code s'affiche, dans aucun onglet, et le code attend la fin de celle qui serait déjà partie d'un autre onglet. Un verrou du navigateur les sépare (`src/lib/auth/session-lock.ts`).
- Le verrou ferme l'application, il ne chiffre pas la base locale.

Changer `AUTH_EMAIL` ou `AUTH_SECRET` termine toutes les sessions : chaque appareil redemande un code, sans rien perdre.

## Essayer

Aucun e-mail réel en développement ni en test : avec `AUTH_MAIL_TRANSPORT=capture`, valeur par défaut hors production, chaque message est un fichier JSON de `.mail-outbox/`. En production, `capture` est refusé, sauf si `APP_URL` désigne cette machine.

## Écarts avec `courses`

- Un compte au lieu de plusieurs membres : ni prénom, ni administrateur, ni contrôle « ce code est celui d'un autre compte ». Après un changement d'adresse, un appareil verrouillé accepte la nouvelle et garde ses données.
- Pas de lien dans l'e-mail, seulement le code : sur iPhone, un lien s'ouvre dans Safari, pas dans l'application installée.
- Pas d'identité de test acceptée par la garde : les tests des routes passent la leur en option.
- Un seul état de l'appareil dans `meta`, au lieu de quatre entrées.
- Les variables sont contrôlées au déploiement, pas au démarrage ([deployment.md](deployment.md)).
- Pas encore repris : accès de base restreint (#25).
