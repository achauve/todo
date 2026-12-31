# Todo

Application de todos professionnels et personnels pour une seule personne, sur iPhone et Mac, en français. Le besoin de la V1 est dans le [ticket #1](https://github.com/achauve/todo/issues/1). L'application sœur [courses](https://github.com/achauve/courses) a la même stack et sert de référence.

@AGENTS.md

## Conventions d'équipe

- Une branche et une PR par ticket vers `main`, corps de PR avec `Closes #<numéro>`.
- Titres de PR et commits en anglais, au format Conventional Commits.
- Code en anglais (identifiants, commentaires, noms de tests), interface en français.
- Le PO valide les maquettes avant leur développement.
- Chaque développeur relit les PR de l'autre. Seul le RELEASE MANAGER merge, CI verte, dans l'ordre donné par le chef de projet.
- Seul le chef de projet modifie le board.
- Le dépôt est public : aucune donnée réelle, adresse ou secret, y compris dans les tests, les tickets et les captures. Les variables d'environnement sont documentées dans `.env.example` avec des valeurs factices.

## Commandes

Node.js est figé dans `.nvmrc`, pnpm dans le champ `packageManager` de `package.json`.

- `pnpm dev` : serveur de développement.
- `pnpm build` / `pnpm start` : build de production / serveur du build.
- `pnpm lint` : ESLint.
- `pnpm typecheck` : `next typegen` puis `tsc --noEmit`.
- `pnpm format` / `pnpm format:check` : Prettier (écriture / vérification).
- `pnpm test` : tests unitaires Vitest, une seule passe, sans base (`pnpm test:watch` pour le mode surveillance).
- `pnpm test:db` : tests qui ont besoin de Postgres (`*.pgtest.ts`), chacun dans un schéma temporaire ; `DATABASE_URL` requis dans l'environnement du terminal.
- `pnpm test:e2e` : build puis tests Playwright (`pnpm exec playwright install chromium webkit` une première fois). Le port 3000 doit être libre ; sinon `PORT=3100 pnpm test:e2e`.
- `pnpm db:migrate` / `pnpm db:seed` : migrations / données de démonstration sur la base `DATABASE_URL` (lue aussi dans `.env.local`).

La CI appelle ces scripts par leur nom : ne pas les renommer.

Avant d'ouvrir une PR, tout ceci doit passer, ainsi que `pnpm test:db` et `pnpm test:e2e` :

```bash
pnpm lint && pnpm typecheck && pnpm format:check && pnpm test && pnpm build
```

## Structure du projet

```text
design/              Design system et maquettes (DESIGNER)
e2e/                 Tests de bout en bout Playwright (*.spec.ts), sur Chromium et sur WebKit au gabarit d'un iPhone
src/app/             Routes, layout racine (langue, thème, viewport), globals.css (jetons et thème Tailwind)
src/components/ui/   Composants shadcn/ui, créés par `pnpm dlx shadcn@latest add <composant>`
src/db/              Postgres, côté serveur uniquement : connexion, migrations SQL (`migrations/`), données de démonstration, commandes (`cli/`)
src/lib/             Utilitaires partagés (`cn` dans utils.ts, nom de l'application dans app.ts)
src/test/            Initialisation de Vitest
```

`.github/` (CI) est géré par DEVOPS, `design/` par DESIGNER.

## Règles de code

- TypeScript `strict` ; importer le code de `src/` avec l'alias `@/`.
- Styles avec les classes Tailwind et les jetons de `src/app/globals.css` (`bg-background`, `text-muted-foreground`…) ; composer les classes conditionnelles avec `cn`. Les jetons actuels sont les neutres de shadcn/ui, en attendant ceux de `design/`.
- Le thème suit celui du système : la classe `.dark` est posée sur `<html>` par le script du layout racine.
- Tests unitaires à côté du code testé (`*.test.ts`, `*.test.tsx`), avec Testing Library et des requêtes par rôle accessible.
- Les tests Postgres ouvrent leur base avec `openTestDatabase` (`src/db/testing.ts`).
- Une migration fusionnée n'est jamais modifiée : en ajouter une nouvelle dans `src/db/migrations/`.
- `src/db/` ne doit pas être importé depuis le code du navigateur.
- Une commande de `src/db/cli/` qui échoue passe par `formatFailure` : ni valeur, ni adresse de base dans sa sortie, lisible dans les journaux publics de la CI.
- Une version de dépendance publiée il y a moins de 3 jours est refusée à l'installation (`pnpm-workspace.yaml`).
