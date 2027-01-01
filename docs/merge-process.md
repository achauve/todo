# Procédure de merge

Pour le RELEASE MANAGER, seul à merger dans `main`. Il merge et signale ; il ne corrige pas le code.

Dans les commandes, `42` est un numéro de PR, `1a2b3c4d` un SHA complet, `ma-branche` un nom de branche et `123456789` un numéro de run.

## Merger une PR

Une seule PR à la fois, dans l'ordre donné par le chef de projet.

1. **Vérifier la PR.** Elle n'est pas en brouillon, sa base est `main`, son titre est en anglais au format Conventional Commits et son corps contient `Closes #<numéro>`, ou `Part of #<numéro>` si elle ne termine pas son ticket.

   ```bash
   gh pr view 42 -R achauve/todo --json isDraft,baseRefName,title,body
   ```

   **Relire la description** : elle devient le message du commit dans `main`. Elle dit ce que fait la PR telle qu'elle est maintenant, sans donnée réelle ni adresse.

   **Aucune attribution à Claude**, ni dans la description, ni dans les commits : pas d'auteur ou de committer Claude, pas de `Co-Authored-By: Claude`, pas de « Generated with Claude Code ». La description est recopiée dans `main`, et GitHub y ajoute les coauteurs des commits. Cette commande liste tout ce qu'il faut lire :

   ```bash
   gh api repos/achauve/todo/pulls/42/commits --paginate -q '.[].commit | .author.name, .committer.name, .message'
   ```

   S'il en reste une, renvoyer la PR à son auteur, qui corrige la description ou réécrit ses commits.

2. **Vérifier la relecture.** Toute l'équipe utilise le même compte GitHub, et GitHub interdit d'approuver sa propre PR : la relecture est donc un commentaire. Il nomme le relecteur (l'autre développeur ou le chef de projet, jamais l'auteur), le commit relu et la conclusion « prête à merger ». Si l'auteur a poussé des commits depuis, autres qu'une mise à jour avec `main`, demander une nouvelle relecture.

   ```bash
   gh pr view 42 -R achauve/todo --comments
   ```

3. **Mettre la branche à jour avec `main`.** La première commande donne le nombre de commits de retard ; s'il n'est pas `0`, lancer la seconde. En cas de conflit, renvoyer la PR à son auteur.

   ```bash
   gh api "repos/achauve/todo/compare/main...ma-branche" --jq .behind_by
   ```

   ```bash
   gh pr update-branch 42 -R achauve/todo
   ```

4. **Attendre les deux checks**, puis lire le dernier commit et ses checks dans un seul appel.

   ```bash
   gh pr checks 42 -R achauve/todo --watch
   ```

   ```bash
   gh pr view 42 -R achauve/todo --json headRefOid,statusCheckRollup -q '{sha: .headRefOid, checks: [.statusCheckRollup[] | {name, conclusion}]}'
   ```

   `Quality checks` et `E2E tests` doivent être en `SUCCESS`. Regarder aussi la page du run : aucun avertissement « E2E test saved by a retry » (voir plus bas).

5. **Merger ce commit précis**, avec le SHA lu à l'étape 4.

   ```bash
   gh pr merge 42 -R achauve/todo --squash --delete-branch --match-head-commit 1a2b3c4d
   ```

   Le titre et la description de la PR deviennent ceux du commit dans `main`.

   Si la commande est refusée parce que la branche a changé, reprendre à l'étape 2.

6. **Attendre la CI de `main`** sur le commit mergé : lire son SHA, trouver son run, puis l'attendre.

   ```bash
   gh pr view 42 -R achauve/todo --json mergeCommit -q .mergeCommit.oid
   ```

   ```bash
   gh run list -R achauve/todo --workflow ci.yml --commit 1a2b3c4d
   ```

   ```bash
   gh run watch 123456789 -R achauve/todo --exit-status
   ```

   La dernière commande échoue si le run est rouge : suspendre alors les merges et prévenir le chef de projet. Pendant l'attente, la PR suivante peut déjà être mise à jour (étape 3), mais elle n'est mergée qu'une fois `main` verte.

Pour publier une version : [release.md](release.md).

## PR empilées

Une PR B est empilée sur une PR A quand sa base est la branche de A. **Ne jamais merger B dans la branche de A** : le code n'arriverait pas dans `main` et le ticket ne se fermerait pas.

1. Quand A est prête, faire passer B sur `main` **avant** de merger A, pour que B ne dépende plus d'une branche qui va être supprimée. Les changements de A apparaissent alors dans B jusqu'à la mise à jour de l'étape 3.

   ```bash
   gh pr edit 43 -R achauve/todo --base main
   ```

2. Merger A avec la procédure normale.
3. Reprendre B depuis l'étape 1 de la procédure. La mise à jour avec `main` est obligatoire : les checks déjà verts de B portent sur l'ancienne base. Un conflit est possible si A a changé après la création de B : renvoyer B à son auteur.
4. Vérifier que B ne montre plus que ses propres changements : `gh pr diff 43 -R achauve/todo --name-only`.

## PR Dependabot

Elles n'ont ni ticket, ni `Closes`, ni relecture : le chef de projet donne son accord. La procédure est la même, sauf pour l'étape 3. Demander la mise à jour à Dependabot, qui cesse de maintenir une branche modifiée par quelqu'un d'autre :

```bash
gh pr comment 42 -R achauve/todo --body "@dependabot rebase"
```

Attendre que `behind_by` soit revenu à `0` avant de lire les checks : jusque-là, ce sont ceux de l'ancien commit.

Les mises à jour mineures arrivent groupées, une PR par semaine. Chaque mise à jour majeure de npm a sa propre PR. Si la CI est rouge, ne pas merger et le signaler au chef de projet.

Playwright arrive aussi dans sa propre PR, toujours rouge au départ : `E2E tests` échoue avec « Playwright and its image differ ». DEVOPS ajoute à cette PR la nouvelle valeur de `PLAYWRIGHT_IMAGE` dans `ci.yml`, comme le dit l'erreur. Dependabot ne met alors plus la branche à jour : utiliser la commande de l'étape 3.

## Si un check n'est pas vert

- **Rouge, en attente ou absent** : ne pas merger. Lire l'erreur avec `gh run view 123456789 -R achauve/todo --log-failed`.
- **Panne sans rapport avec le code** (réseau, runner) : relancer une seule fois avec `gh run rerun 123456789 -R achauve/todo --failed`.
- **Échec du code, ou second échec** : signaler le check et l'étape au chef de projet. L'auteur corrige.
- **« E2E test saved by a retry »** : un test a échoué puis réussi à la relance, et le job est resté vert. Ne pas merger. Signaler le nom du test au chef de projet ; la trace de l'échec est dans l'artifact `playwright-report` du run, gardé 7 jours.

## Protection de `main`

Le ruleset est décrit dans [`.github/rulesets/main.json`](../.github/rulesets/main.json). Il est actif : GitHub impose à tous, propriétaire du dépôt compris :

- de passer par une PR, sans approbation exigée ;
- `Quality checks` et `E2E tests` verts, sur une branche à jour avec `main` ;
- le squash comme seule méthode de merge ;
- ni push forcé, ni suppression de `main`.

GitHub ne vérifie ni la relecture, ni l'ordre des merges, ni les tests relancés, ni l'attribution des commits : ces points reposent sur cette procédure.

**Modifier le ruleset ou les réglages du dépôt demande l'accord du PO.** Le fichier ne se synchronise pas tout seul. Après l'avoir modifié, lire le numéro du ruleset avec `gh api repos/achauve/todo/rulesets`, puis :

```bash
gh api -X PUT repos/achauve/todo/rulesets/123456789 --input .github/rulesets/main.json
```

Renommer un job de `ci.yml` demande la même mise à jour, sinon les PR attendent un check qui n'existe plus.

GitHub a ajouté au ruleset `require_extra_approval_for_unattributed_changes`. Ce réglage demande une approbation de plus aux PR ouvertes par Copilot sans personne derrière. Il est sans effet tant qu'aucune approbation n'est exigée.

### Réglages du dépôt

Appliqués le 31 décembre 2026.

| Réglage                       | Valeur     | Pourquoi                                                                            |
| ----------------------------- | ---------- | ----------------------------------------------------------------------------------- |
| `allow_merge_commit`          | `false`    | squash seul, aussi dans l'interface                                                 |
| `allow_rebase_merge`          | `false`    | idem                                                                                |
| `squash_merge_commit_title`   | `PR_TITLE` | sinon une PR d'un seul commit prend le titre de ce commit                           |
| `squash_merge_commit_message` | `PR_BODY`  | sinon les messages de tous les commits sont repris, `Closes` d'une autre PR compris |
| `delete_branch_on_merge`      | `true`     | supprime la branche même si `--delete-branch` est oublié                            |
| Alertes Dependabot            | activées   | signale les dépendances vulnérables                                                 |
| Correctifs Dependabot         | activés    | ouvre une PR pour les corriger, sans attendre la mise à jour hebdomadaire           |
