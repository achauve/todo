# Déploiement : Vercel, Neon et Resend

Ce guide suppose que vous avez déjà déployé `courses` avec les mêmes services. Tout se passe dans vos comptes : personne d'autre ne crée ni ne lit quoi que ce soit.

`example.test` est un domaine fictif, à remplacer par le vôtre. Ne copiez aucune vraie valeur dans le dépôt, un ticket ou une conversation : le dépôt est public.

## Ce qui se réutilise, ce qui se crée

| Service | Réutilisé de `courses`                        | À créer pour `todo`                              |
| ------- | --------------------------------------------- | ------------------------------------------------ |
| Vercel  | Le compte                                     | Un projet                                        |
| Neon    | Le compte, relié à Vercel                     | Une base, **jamais celle de `courses`**          |
| Resend  | Le compte et le domaine d'envoi, déjà vérifié | Une clé d'API                                    |
| Domaine | Le nom de domaine                             | Un sous-domaine, par exemple `todo.example.test` |
| Secrets | Aucun                                         | `AUTH_SECRET`, différent de celui de `courses`   |

Les deux applications partagent les quotas d'envoi de votre compte Resend.

## Mise en ligne

Attendez que la connexion (#12), la synchronisation (#11) et l'écran Réglages (#13) soient dans `main`.

### 1. Créer le projet Vercel

1. Sur GitHub, dans les réglages de l'application Vercel, ajoutez le dépôt `todo` aux dépôts autorisés.
2. Dans Vercel : **Add New… → Project**, puis **Import** `todo`. Ne changez ni la commande de build ni celle d'installation : `vercel.json` les fournit.
3. Ajoutez la variable `ENABLE_EXPERIMENTAL_COREPACK` avec la valeur `1`, pour la production. Vercel utilise alors la version de pnpm du dépôt.
4. **Deploy**. Ce premier déploiement échoue, c'est voulu : le journal liste les variables qui manquent.

Vérifiez ensuite, dans **Settings → Environment Variables**, que **Enable access to System Environment Variables** est coché. Le build s'en sert pour savoir qu'il est en production, et échoue sans elles.

### 2. Créer la base Neon

Projet Vercel, **Storage → Create Database → Neon** :

- région **Frankfurt** (`aws-eu-central-1`), la même que celle de l'application ;
- **Auth** désactivé ;
- à la connexion au projet : **Production** seulement, aucune branche de base par déploiement, pas de préfixe.

Neon ajoute `DATABASE_URL` et `DATABASE_URL_UNPOOLED`. Il n'y a rien à modifier.

Si vous reliez par erreur la base de `courses`, les migrations la reconnaissent et s'arrêtent sans rien y changer.

### 3. Brancher le sous-domaine

Projet Vercel, **Domains** : ajoutez `todo.example.test`, puis créez chez votre registraire l'enregistrement que Vercel affiche.

### 4. Créer la clé Resend

Resend, **API Keys → Create API Key** : permission **Sending access**, limitée à votre domaine d'envoi. La clé ne s'affiche qu'une fois : collez-la directement dans Vercel, à l'étape suivante.

### 5. Saisir les variables

**Settings → Environment Variables**, pour l'environnement **Production** seulement :

| Variable         | Valeur                                                                                   | Exemple fictif                       |
| ---------------- | ---------------------------------------------------------------------------------------- | ------------------------------------ |
| `AUTH_EMAIL`     | Votre adresse, la seule qui peut se connecter                                            | `camille@example.test`               |
| `AUTH_SECRET`    | Le résultat de la commande ci-dessous, à garder dans votre gestionnaire de mots de passe | 44 caractères au hasard              |
| `RESEND_API_KEY` | La clé de l'étape 4                                                                      | `re_fake_key`                        |
| `AUTH_MAIL_FROM` | Un nom, puis une adresse de votre domaine d'envoi                                        | `Todo <connexion@mail.example.test>` |

```bash
openssl rand -base64 32
```

Ne définissez ni `APP_URL`, ni `AUTH_MAIL_TRANSPORT`, ni `AUTH_MAIL_OUTBOX` : elles ne servent qu'en développement.

Changer `AUTH_EMAIL` ou `AUTH_SECRET` plus tard redemande un code à chaque appareil, sans rien perdre. Une variable modifiée n'agit qu'au déploiement suivant.

### 6. Déployer et vérifier

**Deployments**, le déploiement en échec, **⋯ → Redeploy**. Le journal doit contenir, dans l'ordre :

```text
Node v26.…, pnpm 12.…, environment: production
Production environment: complete.
$ pnpm build
$ pnpm db:migrate
Applied … migration(s):
```

Puis, dans l'application :

1. `https://todo.example.test` s'ouvre sans alerte de sécurité.
2. Votre adresse reçoit un code, et ce code vous connecte.
3. Un todo ajouté sur le Mac apparaît sur l'iPhone, et inversement.
4. Dans les outils de développement du navigateur, onglet **Network**, la première ligne porte `content-security-policy`, `x-robots-tag: noindex…` et `strict-transport-security`. Cette dernière vient de Vercel. `curl` peut recevoir à la place une page de contrôle de Vercel.
5. L'onglet **Console** ne montre aucune erreur « Content Security Policy ».

### 7. Suivre l'application dans Sentry (facultatif)

Sentry reçoit les erreurs, les temps de réponse et les journaux des appareils et du serveur. Sans les variables ci-dessous, l'application fonctionne pareil et n'envoie rien.

1. Dans Sentry, créez un projet **Next.js**, par exemple `todo`, à part de celui de `courses`. Passez l'assistant d'installation : le code est déjà dans le dépôt.
2. **Settings → Projects → todo → Client Keys (DSN)** : copiez la DSN, l'adresse du projet.
3. Pour lire les erreurs dans le code source plutôt que dans le code compilé, créez un jeton : **Settings → Developer Settings → Organization Tokens**.
4. Dans Vercel, **Settings → Environment Variables**, pour **Production** seulement :

   | Variable                 | Valeur                                                    | Exemple fictif                                |
   | ------------------------ | --------------------------------------------------------- | --------------------------------------------- |
   | `NEXT_PUBLIC_SENTRY_DSN` | La DSN. Ce n'est pas un secret, les navigateurs la lisent | `https://examplekey@o0.ingest.example.test/1` |
   | `SENTRY_ORG`             | Le nom court de l'organisation                            | `example-organisation`                        |
   | `SENTRY_PROJECT`         | Le nom court du projet                                    | `todo`                                        |
   | `SENTRY_AUTH_TOKEN`      | Le jeton, en type **Sensitive**                           | `sntrys_fake_token`                           |

5. Dans Sentry, **Settings → Projects → todo → Security & Privacy** : activez **Prevent Storing of IP Addresses**.
6. **Redeploy**, puis ouvrez l'application sur chaque appareil et touchez **Mettre à jour** si elle le propose.

Les libellés de Sentry et de Vercel peuvent avoir changé.

**Ce qui part pour une erreur :** le type de l'erreur, l'endroit du code, la version, la page sans ses paramètres, les derniers gestes (quel type de bouton, jamais son texte) et un identifiant court de l'appareil. Le navigateur envoie aussi sa propre phrase d'erreur, nettoyée des adresses et des jetons, sauf sur l'écran de connexion. Le serveur n'envoie jamais la sienne.

À la réception, Sentry ajoute aux erreurs des appareils un pays, une région et une ville approximative, sans doute déduits de l'adresse IP, qui n'y apparaît pas. Pour les retirer, ajoutez dans **Security & Privacy → Advanced Data Scrubbing** la règle **Remove**, **Anything**, `$user.geo.**` (règle non essayée).

**Ce qui part le reste du temps :**

- **Traces** : chaque chargement, changement d'écran, geste qui écrit et cycle de synchro, avec sa durée. Un geste, l'appel au serveur qui suit et les requêtes à la base sont dans la même trace. Une requête y est écrite comme dans le code, avec `$1` à la place des valeurs.
- **Journaux du serveur** : une ligne par appel, réussi ou non, avec la route, le statut, la durée, l'identifiant court de l'appareil et, pour la synchro, des nombres (modifications reçues, appliquées, en conflit, refusées, lignes renvoyées). La même ligne est dans les journaux de Vercel, même sans Sentry.
- **Journaux des appareils** : les messages de la console écrits par le code, sans ce qui les accompagne, et une ligne pour chaque synchro qui a envoyé ou reçu quelque chose.

Les traces et les journaux d'un appareil ne partent que s'il est connecté, et jamais depuis l'écran de connexion. Ceux qui sont faits hors ligne sont perdus.

Tout est envoyé, et un appareil ouvert se synchronise toutes les 30 secondes : regardez la consommation dans les statistiques d'utilisation de Sentry après quelques jours, puis de temps en temps.

Avec le jeton, chaque déploiement envoie aussi le code source de l'application, déjà public, et sa version.

**Ce qui ne part jamais :** vos todos, notes, projets et recherches, votre adresse e-mail, les codes, les cookies et le contenu des requêtes.

Un même appareil porte un identifiant pour ce qu'il envoie et un autre pour ce qu'envoie le serveur : c'est la trace qui relie les deux. Ils changent à chaque connexion.

Une erreur survenue hors ligne part au retour du réseau. Se déconnecter efface celles qui attendent encore.

**Si Sentry est en panne pendant un déploiement**, celui-ci réussit quand même, mais peut durer environ 6 minutes de plus. Le journal de Vercel affiche alors « Sentry failed during the build ». Avec « HTTP 401 » ou « HTTP 403 », c'est le jeton qui est refusé : créez-en un autre.

**Pour tout arrêter**, supprimez `NEXT_PUBLIC_SENTRY_DSN`, puis **Redeploy**.

## Ensuite

Chaque merge dans `main` est mis en ligne, migrations comprises. Les PR et les autres branches ne sont jamais déployées.

Vercel construit la nouvelle version dès le merge, mais attend que la CI de ce commit de `main` soit verte pour la mettre en ligne. Si la CI est rouge, la version en ligne reste en place. Une relance réussie suffit : Vercel reprend seul. Les migrations, elles, passent pendant la construction, avant le résultat de la CI.

Si une étape du déploiement échoue, la version en ligne reste en place.

### Quand un déploiement échoue

Le journal nomme la variable ou la migration en cause, jamais une valeur.

| Message                                                       | Que faire                                                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `The production environment is not ready`                     | Corriger les variables listées, puis **Redeploy**.                                                     |
| `VERCEL_ENV is missing`                                       | Cocher la case de l'étape 1, puis **Redeploy**.                                                        |
| `The connection to the database was cut`                      | **Redeploy** : les migrations reprennent après la dernière enregistrée.                                |
| `Migration … failed`                                          | Cette migration est annulée en entier, celles d'avant restent. Transmettre le message à l'équipe.      |
| `The database has migrations that this project does not have` | Une ancienne version est reconstruite (voir ci-dessous), ou la base est celle d'une autre application. |

## Revenir en arrière

**Utilisez Instant Rollback, pas Redeploy.** Vercel, **Deployments**, la version précédente, **⋯ → Instant Rollback**.

- **Instant Rollback** remet en ligne une version déjà construite. Il ne lance aucune migration. L'offre gratuite ne permet de revenir qu'à la version juste avant.
- **Redeploy d'une ancienne version** la reconstruit. Si une migration a été appliquée depuis, le déploiement échoue à `db:migrate`, parce que cette version ne connaît pas la migration. La version en ligne ne change pas.

Après un Instant Rollback, Vercel ne met plus les merges en ligne tout seul. Une fois le correctif construit, promouvez-le avec **⋯ → Promote to Production** : la mise en ligne automatique reprend.

**La base ne revient pas en arrière.** L'ancienne version tourne avec la base déjà migrée. Pour l'équipe :

- une migration ajoute, et reste compatible avec la version précédente. Supprimer ou renommer se fait en deux versions ;
- une PR qui annule du code garde les fichiers de migration déjà appliqués, sinon le déploiement échoue.

Pour revenir à un état passé des données, voir ci-dessous.

## Restaurer la base

Neon peut ramener la base à un moment des six dernières heures (offre gratuite). C'est un dernier recours : tout ce qui a été écrit depuis disparaît de l'application.

**Pour retrouver quelques todos, ne restaurez pas.** Dans Neon, **SQL Editor**, activez **Time Travel**, choisissez le moment et lisez les todos tels qu'ils étaient, sans rien changer. Puis ressaisissez-les dans l'application :

```sql
select title, note, planned_on, due_on, status, deleted_at from todos order by updated_at desc;
```

### Avant : vider tous les appareils

Chaque appareil retient jusqu'où il a lu la base. S'il n'est pas vidé, il ne reçoit plus les nouveautés après la restauration, et affiche pourtant « À jour ». Une modification qu'il n'avait pas envoyée peut aussi disparaître sans message.

Sur **chaque** appareil, l'iPhone comme le Mac, et dans chaque navigateur où vous êtes connecté (l'application installée et Safari comptent pour deux) :

1. Ajoutez ou videz ce que vous étiez en train de saisir : la déconnexion l'efface.
2. Ouvrez l'application avec du réseau et attendez « À jour » (en bas de la barre latérale sur Mac, dans **Plus** sur iPhone).
3. **Réglages → Se déconnecter**, puis **Se déconnecter et effacer**.
4. Si l'application répond que des modifications n'ont pas pu être envoyées, **annulez** et recommencez avec un meilleur réseau. N'effacez pas quand même.

L'appareil est prêt quand il affiche « Vous êtes déconnecté ». **Ne restaurez pas tant qu'il en manque un.** Seule exception : un appareil perdu ou cassé, dont les modifications en attente sont déjà perdues.

### Restaurer

1. Notez ce que la restauration va effacer. Dans **SQL Editor**, sans Time Travel, avec le moment choisi à la place de l'exemple (`+01` en hiver, `+02` en été) :

   ```sql
   select title, note, planned_on, due_on, status, deleted_at, updated_at
   from todos where updated_at > '2027-01-15 14:00+01' order by updated_at;
   ```

   Faites de même pour les projets : `select name, space, deleted_at, updated_at from projects where updated_at > …`. Gardez ces résultats hors du dépôt : ils contiennent vos données.

2. **Backup & Restore → Restore from history** : la branche de production, le même moment, **Next**, puis **Restore**. L'adresse de la base ne change pas.
3. Dans **Branches**, vérifiez que Neon a gardé l'état d'avant dans une branche `…_old_…`. Ne la supprimez pas avant d'avoir tout vérifié.
4. Dans Vercel, **Redeploy** de la version en ligne : si la restauration a annulé une migration, elle est appliquée de nouveau.

### Après : reconnecter et vérifier

1. Reconnectez un premier appareil. Dans **Réglages → Appareils connectés**, déconnectez **tous les autres**. Ce sont d'anciennes connexions revenues avec la base, y compris celles que vous aviez coupées depuis.
2. Reconnectez les autres appareils. Si l'un d'eux affiche « Votre session a expiré », il n'a pas été vidé : choisissez **Effacer cet appareil** avant de le reconnecter.
3. La liste **Appareils connectés** ne montre que vos appareils, une fois chacun.
4. Ajoutez un todo sur l'iPhone : il apparaît sur le Mac. Faites de même dans l'autre sens.
5. Ressaisissez ce que vous voulez garder des listes notées avant la restauration.

Pour annuler la restauration, refaites toute cette marche à suivre, avec **From another branch** et la branche `…_old_…` à l'étape de restauration.

## Pour l'équipe : ce que fait le dépôt

| Fichier                              | Rôle                                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `vercel.json`                        | Commande de build, région de Francfort, `main` seule                                                                            |
| `scripts/vercel-build.ts`            | Contrôle des variables, build, puis migrations, en production seulement                                                         |
| `src/deployment/production-env.ts`   | Règles du contrôle, dont celles de `readAuthConfig`. Une nouvelle variable obligatoire s'y ajoute, avec le tableau de l'étape 5 |
| `src/db/connection.ts`               | TLS strict pour toute connexion, adresse directe pour les migrations                                                            |
| `src/deployment/security-headers.ts` | En-têtes de sécurité, dont la Content-Security-Policy                                                                           |
| `src/deployment/sentry.ts`           | Sentry dans le build : version, cartes de sources de Next.js envoyées puis retirées du site                                     |

La Content-Security-Policy n'autorise que notre propre origine, et celle du projet Sentry pour les envois s'il est configuré : une ressource ou un appel vers un autre site est bloqué tant que la politique ne le permet pas. `e2e/security-headers.spec.ts` le vérifie sur chaque page de `scripts/screens.mjs`. Le serveur de développement n'applique pas cette politique.

Le jeton de Sentry n'est lu que par le build, et un envoi raté n'y est qu'un avertissement. L'historique Git n'est pas envoyé : il contient des adresses e-mail.
