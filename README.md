# Todo

Application de todos professionnels et personnels pour une seule personne, sur iPhone et Mac. Le besoin de la V1 est décrit dans le [ticket #1](https://github.com/achauve/todo/issues/1).

Le projet en est à ses fondations : une page d'accueil vide, la connexion par code ([docs/auth.md](docs/auth.md)), le modèle de données ([ADR 0001](docs/adr/0001-data-model.md)), la synchronisation entre appareils ([ADR 0002](docs/adr/0002-sync-conflicts.md)), les outils et les tests.

## Pile technique

- [Next.js](https://nextjs.org) 16 (App Router) et React 19
- TypeScript en mode `strict`
- Tailwind CSS 4 et [shadcn/ui](https://ui.shadcn.com)
- [Dexie](https://dexie.org) pour la base locale de l'appareil, Postgres côté serveur, Zod pour la validation
- ESLint et Prettier
- Vitest et Testing Library pour les tests unitaires, Playwright pour les tests de bout en bout

## Installation

Il faut Node.js 26 (version exacte dans `.nvmrc` : `fnm use` ou `nvm use`) et pnpm 12 (version exacte dans le champ `packageManager` de `package.json`).

```bash
pnpm install
```

```bash
pnpm dev
```

La page d'accueil est alors servie sur <http://localhost:3000>.

## Scripts

| Commande            | Rôle                                                                  |
| ------------------- | --------------------------------------------------------------------- |
| `pnpm dev`          | Lance le serveur de développement.                                    |
| `pnpm build`        | Construit l'application pour la production.                           |
| `pnpm start`        | Sert l'application construite.                                        |
| `pnpm lint`         | Analyse le code avec ESLint.                                          |
| `pnpm typecheck`    | Génère les types de routes Next.js puis vérifie les types TypeScript. |
| `pnpm format`       | Formate le code avec Prettier.                                        |
| `pnpm format:check` | Vérifie le formatage sans modifier les fichiers.                      |
| `pnpm test`         | Lance les tests unitaires une fois.                                   |
| `pnpm test:watch`   | Lance les tests unitaires en mode surveillance.                       |
| `pnpm test:db`      | Lance les tests qui ont besoin de Postgres.                           |
| `pnpm test:e2e`     | Construit l'application puis lance les tests de bout en bout.         |
| `pnpm db:migrate`   | Applique les migrations en attente.                                   |
| `pnpm db:seed`      | Insère les données de démonstration (aucune pour l'instant).          |

### Tests de bout en bout

Playwright a besoin de ses navigateurs, à installer une fois :

```bash
pnpm exec playwright install chromium webkit
```

Ils ont aussi besoin de Postgres (voir plus bas), avec `DATABASE_URL` dans l'environnement du terminal et les migrations appliquées : la connexion y est jouée pour de vrai, avec une adresse factice et des e-mails écrits dans `.mail-outbox/`.

Les tests construisent l'application et la servent sur le port 3000, qui doit être libre. Pour un autre port :

```bash
PORT=3100 pnpm test:e2e
```

### Base de données

L'application, `db:migrate`, `db:seed`, `test:db` et `test:e2e` ont besoin d'un Postgres local (version 14 ou plus), avec une base réservée à cette application :

```bash
createdb todo
```

Copier [`.env.example`](.env.example) dans `.env.local` et y adapter `DATABASE_URL` : l'application, `db:migrate` et `db:seed` lisent ce fichier. **Une variable `DATABASE_URL` définie dans le terminal l'emporte sur `.env.local`** : vérifier qu'elle ne désigne pas une autre base. `db:migrate` refuse une base qui contient les migrations d'une autre application.

`test:db` lit `DATABASE_URL` dans l'environnement du terminal seulement ; il travaille dans des schémas temporaires, supprimés à la fin.

## Mise en ligne

Le guide est dans [docs/deployment.md](docs/deployment.md).

## Contribuer

Les conventions d'équipe, la structure du projet et les règles de code sont dans [CLAUDE.md](CLAUDE.md).
