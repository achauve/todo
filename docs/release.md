# Publier une version

Pour le RELEASE MANAGER, sur demande du chef de projet.

Une version est un repère pour l'utilisateur : un numéro et une liste de ce qui a changé. Elle ne met rien en ligne, puisque chaque merge dans `main` l'est déjà. L'application connaît son numéro (celui de `package.json`) et le commit construit : voir `src/lib/version.ts`.

## Choisir le numéro

`v0.x.y` jusqu'à la sortie de la V1, qui sera `v1.0.0`. Ensuite, le deuxième nombre augmente quand il y a des nouveautés, le troisième quand il n'y a que des corrections.

Le numéro est écrit dans `package.json` **avant** le tag, parce que l'application est construite au moment du merge. S'il n'y est pas déjà, une PR change la seule ligne `version`, avec pour titre `chore: release 0.2.0`. Elle suit la [procédure de merge](merge-process.md), sans ticket.

## Publier

Dans les commandes, `v0.2.0` est la version et `1a2b3c4d` le SHA complet du commit.

1. Lire le dernier commit de `main`, et vérifier que `package.json` y porte le bon numéro.

   ```bash
   git fetch origin && git rev-parse origin/main && git show origin/main:package.json | grep '"version"'
   ```

2. Vérifier que la CI de ce commit est verte.

   ```bash
   gh run list -R achauve/todo --workflow ci.yml --commit 1a2b3c4d
   ```

3. Relire les notes avant de publier. Elles viennent des titres des PR mergées, en anglais.

   ```bash
   .github/scripts/release-notes.sh v0.2.0 1a2b3c4d
   ```

4. Poser le tag, avec un message en français de quelques phrases : ce que l'utilisateur va remarquer. Ce message ouvre les notes. Il est public : ni donnée réelle, ni attribution à Claude.

   ```bash
   git tag -a v0.2.0 1a2b3c4d -m "La boîte de réception est là, et la saisie comprend « demain »."
   ```

   ```bash
   git push origin v0.2.0
   ```

5. Vérifier le résultat, puis donner le lien au chef de projet.

   ```bash
   gh run list -R achauve/todo --workflow release.yml --limit 1
   ```

   ```bash
   gh release view v0.2.0 -R achauve/todo
   ```

## Si la publication est refusée

Le run dit pourquoi, et aucune release n'est créée.

| Raison                                              | Que faire                                                                  |
| --------------------------------------------------- | -------------------------------------------------------------------------- |
| La CI du commit n'est pas encore verte              | Attendre, puis relancer le run : `gh run rerun 123456789 -R achauve/todo`. |
| La CI du commit est rouge                           | Retirer le tag et prévenir le chef de projet.                              |
| Le tag n'est pas sur `main`, ou son numéro est faux | Retirer le tag, puis reprendre à l'étape 1.                                |

Retirer un tag **qui n'a pas donné de release** :

```bash
git push origin :refs/tags/v0.2.0 && git tag -d v0.2.0
```

Une version publiée ne se déplace pas et ne se supprime pas : la correction est une nouvelle version.
