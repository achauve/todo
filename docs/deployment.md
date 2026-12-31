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

Attendez que la connexion (#12) et la synchronisation (#11) soient dans `main`.

### 1. Créer le projet Vercel

1. Sur GitHub, dans les réglages de l'application Vercel, ajoutez le dépôt `todo` aux dépôts autorisés.
2. Dans Vercel : **Add New… → Project**, puis **Import** `todo`. Ne changez ni la commande de build ni celle d'installation : `vercel.json` les fournit.
3. Ajoutez la variable `ENABLE_EXPERIMENTAL_COREPACK` avec la valeur `1`, pour la production. Vercel utilise alors la version de pnpm du dépôt.
4. **Deploy**. Ce premier déploiement échoue, c'est voulu : le journal liste les variables qui manquent.

Vérifiez ensuite, dans **Settings → Environment Variables**, que **Enable access to System Environment Variables** est coché. Le build s'en sert pour savoir qu'il est en production.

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

Si la première ligne ne dit pas `environment: production`, les migrations ne sont pas appliquées : revoyez la case de l'étape 1.

Puis, dans l'application :

1. `https://todo.example.test` s'ouvre sans alerte de sécurité.
2. Votre adresse reçoit un code, et ce code vous connecte.
3. Un todo ajouté sur le Mac apparaît sur l'iPhone, et inversement.
4. Dans les outils de développement du navigateur, onglet **Network**, la première ligne porte `content-security-policy`, `x-robots-tag: noindex…` et `strict-transport-security`. Cette dernière vient de Vercel. `curl` peut recevoir à la place une page de contrôle de Vercel.
5. L'onglet **Console** ne montre aucune erreur « Content Security Policy ».

## Ensuite

Chaque merge dans `main` est mis en ligne, migrations comprises. Les PR et les autres branches ne sont jamais déployées. Vercel n'attend pas la CI du commit de `main` : c'est la PR qui a été vérifiée avant le merge.

Si une étape du déploiement échoue, la version en ligne reste en place.

### Quand un déploiement échoue

Le journal nomme la variable ou la migration en cause, jamais une valeur.

| Message                                                       | Que faire                                                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `The production environment is not ready`                     | Corriger les variables listées, puis **Redeploy**.                                                     |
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

Pour revenir à un état passé des données, Neon propose une restauration, limitée aux six dernières heures sur l'offre gratuite. Elle efface tout ce qui a été écrit depuis : parlez-en à l'équipe avant.

## Pour l'équipe : ce que fait le dépôt

| Fichier                              | Rôle                                                                                           |
| ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `vercel.json`                        | Commande de build, région de Francfort, `main` seule                                           |
| `scripts/vercel-build.ts`            | Contrôle des variables, build, puis migrations, en production seulement                        |
| `src/deployment/production-env.ts`   | Règles du contrôle. Une nouvelle variable obligatoire s'y ajoute, avec le tableau de l'étape 5 |
| `src/db/connection.ts`               | TLS strict pour toute connexion, adresse directe pour les migrations                           |
| `src/deployment/security-headers.ts` | En-têtes de sécurité, dont la Content-Security-Policy                                          |

La Content-Security-Policy n'autorise que notre propre origine : une ressource ou un appel vers un autre site est bloqué tant que la politique ne le permet pas. Une nouvelle page s'ajoute à la liste de `e2e/security-headers.spec.ts`. Le serveur de développement n'applique pas cette politique.
