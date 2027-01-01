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
- `pnpm build:vercel` : build de Vercel ; en production, contrôle des variables avant, migrations après ([docs/deployment.md](docs/deployment.md)).
- `pnpm lint` : ESLint ; un avertissement est un échec.
- `pnpm typecheck` : `next typegen` puis `tsc --noEmit`.
- `pnpm format` / `pnpm format:check` : Prettier (écriture / vérification).
- `pnpm test` : tests unitaires Vitest, une seule passe, sans base (`pnpm test:watch` pour le mode surveillance).
- `pnpm test:db` : tests qui ont besoin de Postgres (`*.pgtest.ts`), chacun dans un schéma temporaire ; `DATABASE_URL` requis dans l'environnement du terminal.
- `pnpm test:e2e` : build puis tests Playwright ; `DATABASE_URL` requis dans l'environnement du terminal, migrations appliquées (`pnpm exec playwright install chromium webkit` une première fois). Le port 3000 doit être libre ; sinon `PORT=3100 pnpm test:e2e`.
- `pnpm db:migrate` / `pnpm db:seed` : migrations / données de démonstration sur la base `DATABASE_URL`, lue dans le terminal, sinon dans `.env.local`.

La CI appelle ces scripts par leur nom : ne pas les renommer.

Avant d'ouvrir une PR, tout ceci doit passer, ainsi que `pnpm test:db` et `pnpm test:e2e` :

```bash
pnpm lint && pnpm typecheck && pnpm format:check && pnpm test && pnpm build
```

## Structure du projet

```text
design/              Design system et maquettes (DESIGNER)
docs/adr/            Décisions d'architecture
e2e/                 Tests de bout en bout Playwright (*.spec.ts), sur Chromium et sur WebKit au gabarit d'un iPhone
src/app/             Routes, layout racine (langue, thème, viewport), globals.css (jetons et thème Tailwind)
src/features/        Écrans, un dossier par domaine
src/features/detail/  Détail d'un todo, ouvert depuis tous les écrans
src/features/todos/  Ligne, groupes et liste de todos, communs à tous les écrans, avec leurs gestes
src/components/app-shell/  Coque : navigation, en-tête d'écran, filtres, état de la synchro, état vide
src/components/pwa/  Installation et mises à jour
src/components/ui/   Composants shadcn/ui, créés par `pnpm dlx shadcn@latest add <composant>`
src/db/              Postgres, côté serveur uniquement : connexion, migrations SQL (`migrations/`), données de démonstration, commandes (`cli/`)
src/deployment/      Contrôle des variables de production, en-têtes de sécurité
src/lib/             Utilitaires partagés (`cn` dans utils.ts, nom de l'application dans app.ts)
src/lib/auth/        Protocole de connexion partagé client/serveur, appels des routes par le navigateur
src/lib/dates/       Jours : calculs, écriture en français (`formatDay`), jour courant (`useToday`), lecture dans un titre
src/lib/local-db/    Base locale Dexie, gestes, lectures des écrans (`reads.ts`) et verrou de l'appareil, côté navigateur uniquement
src/lib/sync/        Synchronisation côté navigateur : protocole, moteur, état
src/lib/model/       Modèle partagé client/serveur : catalogue des tables, schémas Zod, identifiants, espace et projet d'un todo (`placeOf`)
src/lib/monitoring/  Sentry côté navigateur : nettoyage de ce qui part, traces, journaux, réserve hors ligne, appareil
src/lib/pwa/         Service worker côté page, plateforme, stockage persistant
src/service-worker/  Le service worker, écrit dans `public/sw.js` par `pnpm build`
src/server/          Code des routes, côté serveur uniquement : connexion et garde (`auth/`), réponses HTTP, journaux, Sentry (`observability/`)
src/test/            Initialisation de Vitest
```

`.github/` (CI) est géré par DEVOPS, `design/` par DESIGNER.

## Règles de code

- TypeScript `strict` ; importer avec l'alias `@/` d'un dossier à l'autre, en relatif (`./`, `../`) dans le même module (par exemple tout `src/db/`).
- Styles avec les classes Tailwind et les jetons de `src/app/globals.css` (`bg-background`, `text-muted-foreground`…) ; composer les classes conditionnelles avec `cn`. Les jetons sont copiés de `design/mockups/tokens.css`, qui fait foi.
- Largeurs : `lg:` (1 024 px) pour l'ordinateur, puis `wide:` (1 440 px) et `huge:` (1 800 px), définis dans `globals.css`, pour les grands écrans. Rien ne change entre 1 024 et 1 280 px (`design/README.md`, « Grand écran »).
- Le thème suit celui du système : la classe `.dark` est posée sur `<html>` par le script du layout racine.
- Tests unitaires à côté du code testé (`*.test.ts`, `*.test.tsx`), avec Testing Library et des requêtes par rôle accessible.
- Les tests Postgres ouvrent leur base avec `openTestDatabase` (`src/db/testing.ts`).
- Une migration fusionnée n'est jamais modifiée : en ajouter une nouvelle dans `src/db/migrations/`, avec le numéro qui suit la dernière de `main`.
- Un écran de todos lit avec `src/lib/local-db/reads.ts` et affiche avec `TodoList`, `TodoGroup` et `TodoRow`. Les groupes de todos à faire ou en attente d'Aujourd'hui, d'À venir, de la boîte de réception et d'un projet passent par `byPriority` ; les todos terminés restent triés par date. Un geste fait sur une ligne passe par `useTodoActions`, qui affiche « Annuler » (`useUndo`).
- Le détail d'un todo est dans l'adresse de l'écran (`?todo=<id>`) : `openTodo` et `closeTodo` (`src/features/todos/open-todo.ts`), jamais un lien ni un état React. Toute la ligne l'ouvre au clic (`use-row-click.ts`), sauf ses boutons et ce qui porte `INERT` ; le titre reste le seul bouton qui l'ouvre. Ce qui disparaît de la liste quand il est ouvert sur ordinateur porte `WITHOUT_DETAIL`.
- La note d'un todo est du Markdown, lu par `parseNote` (`src/features/detail/parse-note.ts`) et affiché en éléments React : jamais de `dangerouslySetInnerHTML`, liens `http` et `https` seulement, aucune image chargée. Ce code est chargé avec le détail : hors du détail, utiliser `noteText` (`src/features/search/note-text.ts`). Une case se coche avec `setTask`, sur la note enregistrée et non sur celle affichée.
- `src/db/` et `src/server/` ne doivent pas être importés depuis le code du navigateur.
- Connexion ([docs/auth.md](docs/auth.md)) : toute route qui lit ou écrit des données commence par `requireSession` ; toute écriture locale commence par `refuseIfLocked`, dans sa transaction. Aucun e-mail réel en développement ni en test.
- Sentry ([docs/deployment.md](docs/deployment.md)) : rien n'y part sans passer par `src/lib/monitoring/scrub.ts` (erreurs) ou `scrub-telemetry.ts` (traces, journaux), qui reconstruisent chaque envoi depuis une liste fermée, avec un test par règle. Une route qui échoue appelle `reportFailure` (`src/server/log.ts`), avec une phrase fixe, jamais une valeur. Le premier argument de `console` est lui aussi une phrase fixe : il part. Aucun test ni script n'appelle Sentry.
- Une route est enveloppée par `withCallLog` (`src/server/observability/call-log.ts`), qui écrit sa ligne de journal ; elle y ajoute ses nombres avec `noteCall`. Une requête à la base passe par `inTransaction` ou `inPoolTransaction` : elle est alors dans la trace. Le SQL ne contient jamais de valeur.
- Une commande de `src/db/cli/` qui échoue passe par `formatFailure` : ni valeur, ni adresse de base dans sa sortie, lisible dans les journaux publics de la CI.
- Une version de dépendance publiée il y a moins de 3 jours est refusée à l'installation (`pnpm-workspace.yaml`).

## Modèle de données

Décrit dans `docs/adr/0001-data-model.md`.

- `src/lib/model/tables.ts` est le catalogue des tables synchronisées. Changer une table se fait dans le catalogue, dans les schémas Zod (`schema.ts`) et dans une migration ; les tests vérifient les trois. Un nouveau cas valide ou refusé s'ajoute à `samples.ts` : il passe par Zod et par Postgres.
- L'espace et le projet d'un todo se lisent avec `placeOf`, jamais dans `todo.space` ni dans `todo.projectId` seuls : dans un projet, l'espace est celui du projet, et un todo dont le projet est supprimé garde son `projectId` mais n'a plus de projet. Filtrer sur `projectId === null` le ferait disparaître de la boîte de réception.
- Une colonne ajoutée à une table l'est aussi aux lignes et aux créations en file des appareils, par une nouvelle version de la base locale (`src/lib/local-db/db.ts`) : le serveur refuse pour de bon une création incomplète.
- Un jour sans heure est un `CivilDate` (`AAAA-MM-JJ`), jamais un `Date`.
- Identifiants créés sur l'appareil (`newId`). Suppressions logiques uniquement (`deletedAt`). `createdAt`, `updatedAt` et `serverVersion` ne sont écrits que par le serveur.
- Les écrans lisent et écrivent dans la base locale, jamais dans Postgres.

## Synchronisation

Décrite dans `docs/adr/0002-sync-conflicts.md`.

- Un écran écrit avec les gestes de `src/lib/local-db/gestures.ts`, ou avec `write` (`write.ts`) pour un geste qui n'y est pas ; jamais avec `db.todos.put` ou équivalent, qui ne serait pas envoyé.
- L'état de la synchro se lit avec `useSyncState` (`src/lib/sync/hooks.tsx`).
- Une version mise de côté par un conflit n'est que dans l'écran « Conflits à trier » : une lecture qui ne passe pas par `readPlaced` ou `listProjects` filtre avec `isListed`.
- Une règle de conflit a son test dans `src/server/sync/conflicts.pgtest.ts`.
- Toute évolution des lignes ou du protocole relève `SYNC_SCHEMA_VERSION` ; si l'ancien code ne sait pas la lire, `MIN_CLIENT_SCHEMA_VERSION` aussi.

## Écrans et mode hors ligne

- Un écran est une page statique de `src/app/(app)/`, qui commence par `PageHeader`. Ajouter son chemin à `scripts/screens.mjs`, sinon il ne s'ouvre pas hors ligne ; un test compare la liste aux pages. Une adresse avec paramètre (`/projets/[id]`) n'est pas prérendue : passer l'identifiant dans `?id=` (`projectHref` pour un projet), lu sous un `Suspense`.
- Le menu est dans `src/components/app-shell/navigation.ts`.
- Les deux filtres, espace et priorités, sont dans `src/lib/filters.ts` (`useFilters`), mémorisés sur l'appareil. `hidingFilters` décide seul si un todo passe (`isTodoShown`), avec l'espace donné par `placeOf` : ne jamais comparer `todo.priority` ou l'espace dans un écran. Un écran de todos filtre avec `useFiltered` et dit ce qui est masqué avec `MaskedHint` ou `MaskedEmptyState` ; dans un projet, seule la priorité filtre (`isInProject`). Les conflits à trier ne sont jamais filtrés.
- Un geste qui peut sortir un todo de la liste le dit avec `hidingOnScreen` et `hiddenText` (`src/features/todos/screen-filters.ts`).
- Une lecture de la base locale passe par `useLiveQuery` (`src/lib/local-db/use-live-query.ts`), avec une fonction stable d'un rendu à l'autre.
- Le service worker n'existe que dans un build de production : `pnpm build && pnpm start`. Aucune réponse d'API n'est gardée par lui. Une nouvelle version attend « Mettre à jour » : la page ne se recharge jamais seule.
- Raccourcis clavier : une touche se lit avec `shortcutKey` (`src/lib/shortcuts.ts`), inactif pendant la saisie et sous un panneau, et s'écrit dans l'aide (`src/features/shortcuts/shortcuts-help.tsx`).
- Saisie rapide (`src/features/capture/`) : le brouillon et les todos pas encore écrits passent d'abord par `localStorage` (`src/lib/local-db/capture-store.ts`), car IndexedDB écrit trop tard pour une page fermée juste après Entrée. Vider l'appareil les efface aussi.
- Icônes : `node scripts/generate-icons.mjs`, à relancer seulement si la marque change.
