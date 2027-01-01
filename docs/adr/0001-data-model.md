# ADR 0001 : modèle de données

Date : 31 décembre 2026. Ticket : #10. Statut : proposé, accepté au merge.

## Décision en bref

- Deux tables synchronisées, `projects` et `todos`, sur le principe de [courses](https://github.com/achauve/courses/blob/main/docs/adr/0001-offline-sync.md).
- Un todo rangé dans un projet n'enregistre pas d'espace : le sien est celui du projet. Les deux ne peuvent donc pas se contredire.
- Un jour sans heure est un texte `AAAA-MM-JJ` partout, et une colonne `date` en Postgres.

## Repris de `courses`

- **Un catalogue** (`src/lib/model/tables.ts`) décrit les tables. Le schéma Dexie en est généré ; les tests vérifient les schémas Zod et les migrations Postgres contre lui. Les mêmes exemples de lignes passent par Zod et par Postgres, qui doivent rendre le même verdict.
- **Identifiants** UUID créés sur l'appareil. **Suppressions logiques** (`deleted_at`), sans cascade.
- **Colonnes du serveur** : `created_at`, `updated_at` et `server_version`, tirée d'un compteur global à chaque écriture. Elles sont nulles sur l'appareil jusqu'à la première synchro.
- **Conflits** : rien n'est écrasé. La version arrivée en second va dans une copie marquée (`conflict_kind = 'edit'`, `conflict_of` : l'original). Une ligne modifiée d'un côté et supprimée de l'autre est conservée et marquée (`'delete'`). `conflict_at` donne l'heure du geste.

## Ce qui change

### L'espace d'un todo

Un todo a **soit** un espace, **soit** un projet, jamais les deux ni aucun des deux. Zod et une contrainte Postgres le vérifient. L'espace affiché se lit avec `placeOf` (`src/lib/model/place.ts`).

| Situation | Résultat |
| --- | --- |
| Un projet change d'espace | Ses todos le suivent, sans autre écriture. |
| Un todo entre dans un projet | Il prend l'espace du projet. |
| On change l'espace d'un todo rangé dans un projet | Il sort du projet, comme le prévoit la maquette de saisie. |
| Un projet est supprimé | Ses todos restent, sans projet, dans l'espace qu'il avait. Rien n'est réécrit. |
| Un appareil range le todo dans un projet, l'autre change son espace | `space` et `projectId` forment une seule valeur (`together`) : la synchro les tranche ensemble et ne les mélange jamais. |

Écarté : enregistrer l'espace sur le todo **et** sur le projet. Il faudrait réécrire tous les todos quand le projet change d'espace, et un todo ajouté au même moment sur l'autre appareil garderait l'ancien.

Conséquence : filtrer par espace demande de connaître les projets, supprimés compris. Avec quelques centaines de todos, cela se fait en mémoire.

### Les jours sans heure

`plannedOn` (« prévu le ») et `dueOn` (« échéance ») sont indépendants : aucun n'impose l'autre ni son ordre. Ces textes se comparent et se trient comme des jours. Par défaut, le client `pg` transforme une `date` en instant, ce qui peut la décaler d'un jour ; `src/db/connection.ts` la garde en texte.

### L'état et la date de fin

- `status` vaut `open`, `waiting` ou `done`. `statusAt` est l'heure du geste qui a donné cet état.
- La date de fin est `statusAt` quand le todo est fait. Pas de colonne de plus, donc pas de todo « fait » sans date, ni de date restée sur un todo rouvert. `statusAt` sert aussi à trier En attente du plus ancien au plus récent.
- Le catalogue marque l'état « le dernier geste gagne », sans copie, avec `statusAt` pour départager. C'est la proposition du ticket #11, qui la confirme et l'applique.

### Le reste

- **`notedAt`** : heure à laquelle le todo a été noté, sur l'appareil. `created_at` ne suffit pas pour trier : il est nul hors ligne, et identique pour tous les todos envoyés ensemble. `courses` a dû ajouter une colonne après coup pour cette raison.
- **`archived`** est un oui/non, pas une date : archiver un projet sur les deux appareils donne la même valeur, donc aucun conflit.
- **Pas de `conflict_by`** : il n'y a qu'une personne. Si l'écran de tri (#23) doit nommer l'appareil, le journal de la synchro (#11) le saura.
- **`priority`** (#66) vaut `P0`, `P1`, `P2`, ou rien pour un todo ordinaire. Elle trie chaque groupe de todos à faire ou en attente d'Aujourd'hui, d'À venir, de la boîte de réception et d'un projet (`byPriority`) ; les todos terminés restent triés par date ; à égalité, l'ordre du groupe reste. En conflit, c'est un champ comme un autre : un doublon.
- **Pas d'ordre manuel** : aucun écran de la V1 n'en demande.

## Pas dans ce ticket

La file de mutations, les fonctions d'écriture, qui doivent remplir cette file, et les routes de synchro viennent avec #11. Jusque-là, `src/lib/local-db/db.ts` n'ouvre que la base.
