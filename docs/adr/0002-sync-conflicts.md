# ADR 0002 : synchronisation et conflits

Date : 31 décembre 2026. Ticket : #11. Statut : proposé, accepté au merge.

## Décision en bref

- Chaque appareil écrit d'abord chez lui, puis envoie ses gestes au serveur et lit ce qui a changé. Repris de [courses](https://github.com/achauve/courses/blob/main/docs/sync.md), réduit à deux tables et une personne.
- **Rien n'est écrasé** : quand deux appareils changent la même chose sans le savoir, la version arrivée en second devient un doublon marqué « conflit ».
- **Exception : l'état d'un todo.** Le dernier geste gagne, départagé par `statusAt`.

## Les cas de conflit

Un geste est concurrent d'un autre quand son appareil n'avait pas reçu cet autre. Un appareil n'est jamais en conflit avec lui-même. Chaque ligne a son test dans `src/server/sync/conflicts.pgtest.ts`.

| Appareil A | Appareil B, sans le savoir | Résultat |
| --- | --- | --- |
| Change un champ | Change le même champ, autre valeur | La ligne garde la première version arrivée. L'autre va dans une copie (`conflictKind: "edit"`, `conflictOf` : l'original) |
| Change un champ | Change le même champ, même valeur | Pas de conflit |
| Change un champ | Change un autre champ | Les deux sont gardés, sans conflit |
| Range le todo dans un projet | Change son espace | Copie : l'espace et le projet sont une seule valeur |
| Supprime | Modifie | Le todo reste, avec la modification, marqué `conflictKind: "delete"`, quel que soit l'ordre d'arrivée |
| Supprime, puis annule | Modifie | Le todo reste, avec la modification, sans conflit |
| Supprime | Supprime | Supprimé |
| Change l'état | Change l'état | Le geste le plus récent gagne, sans copie |
| Change l'état | Change le titre | Les deux sont gardés, sans conflit |
| Supprime un projet | Y range un todo | Pas de conflit : le todo reste, sans projet, dans l'espace du projet (ADR 0001) |

Précisions :

- **Une session hors ligne donne une copie.** Ce que l'appareil fait ensuite sur sa version mise de côté, avant de savoir qu'elle l'a été, continue la copie. Si la copie a été triée entre-temps, elle revient plutôt que de perdre un texte.
- **L'état est celui du todo, pas d'une de ses versions.** « Fait » sur un appareil qui ne connaît pas encore la copie vaut aussi pour la copie. Une fois les deux versions reçues, chacune a son état.
- **Un geste fait en connaissance de cause gagne toujours**, même si l'horloge de l'appareil retarde. Une heure en avance est ramenée à celle du serveur : elle ne gagne pas indéfiniment.
- **Modifié puis supprimé sur le même appareil** : si l'autre a aussi modifié le même champ, les deux versions restent, marquées « conflit » : la sienne sur la ligne, le texte supprimé dans la copie. Un doublon de trop se supprime, un texte perdu ne se retrouve pas.

## Comment

- **La file.** `write` (`src/lib/local-db/write.ts`) change les lignes et ajoute leurs mutations dans la même transaction. Une mutation porte la version de la ligne que l'appareil connaissait (`baseVersion`) et la plus haute version qu'il avait reçue (`knownVersion`). Elle ne quitte la file qu'une fois traitée par le serveur : aucun échec ne vide la file.
- **Le texte en cours de frappe.** Un titre ou une note reste dans `localStorage` tant que la base locale ne l'a pas écrit (`src/lib/local-db/typed-texts.ts`), et chaque onglet a les siens. Ce qu'un onglet fermé a laissé est repris par un autre, ou à l'ouverture suivante. Tout texte part avec la version que la personne avait sous les yeux en commençant à taper, jusqu'à ce qu'elle quitte le champ : modifié entre-temps sur un autre appareil, il devient une copie « conflit », une seule pour toute la saisie. Modifié entre-temps sur le même appareil, le dernier geste gagne. Un todo que l'appareil sait supprimé reste supprimé.
- **`push`** applique les mutations dans l'ordre, dans une transaction. Le journal (`sync_mutations`, `sync_writes`) évite d'appliquer deux fois une mutation dont la réponse s'est perdue, et dit quel appareil a écrit quel champ à quelle version. Une mutation invalide est refusée seule, et notée dans la console de l'appareil.
- **`pull`** rend les lignes dont `server_version` dépasse le curseur, par pages de 500.
- **Un todo n'arrive jamais sans son projet.** `pull` et `push` joignent les projets cités que l'appareil n'a pas à jour : sans son projet, un todo n'aurait pas d'espace et échapperait aux filtres.
- **Quand.** Au lancement, au retour du réseau, au retour au premier plan, après chaque écriture, et toutes les 30 secondes quand l'écran est visible.

### Un `pull` ne peut pas manquer de ligne

`server_version` vient d'une séquence, qui donne ses numéros avant la validation des transactions. Sans précaution, une écriture nº 10 encore en cours serait invisible à un appareil qui lit la nº 11 ; son curseur passerait à 11 et il ne verrait jamais la nº 10.

Le déclencheur qui donne le numéro prend donc d'abord un verrou, gardé jusqu'à la fin de la transaction : les versions deviennent visibles dans l'ordre de leurs numéros. Il est dans le déclencheur, et pas seulement dans `push`, pour qu'aucune écriture ne l'oublie. Coût : les écritures passent une par une, ce qui ne se voit pas avec une personne.

### Trier un conflit

L'écran « Conflits à trier » (#23, `src/lib/local-db/conflicts.ts`) lit les lignes marquées. Chaque choix est un geste ordinaire, que la synchronisation porte aux autres appareils.

- **Garder la version en place** : la copie est supprimée.
- **Garder la version mise de côté** : ses valeurs passent sur la ligne d'origine, puis la copie est supprimée. La ligne garde son identifiant, donc un projet garde ses todos. L'état ne change pas.
- **Garder les deux** : la marque de la copie est effacée, elle devient une ligne ordinaire.
- **Annuler** remet les valeurs d'avant, marque comprise. C'est le seul cas où un appareil écrit une marque (`SYNC_SCHEMA_VERSION` 2) ; seul le serveur crée un conflit.
- Tant qu'elle n'est pas triée, une copie n'est que dans cet écran : `isListed` (`reads.ts`) l'écarte des listes et des compteurs.

## Écarté

- **Le dernier geste gagne partout** : un texte tapé hors ligne disparaîtrait sans prévenir.
- **Fusionner les textes** : le résultat peut n'avoir été écrit par personne.
- **Un doublon pour l'état aussi** : cocher un todo sur les deux appareils créerait un conflit à trier pour rien.

## Limites

- Deux gestes concurrents sur l'état se départagent avec les horloges des appareils : une horloge qui retarde peut faire perdre le geste le plus récent.
- Un appareil dont la version du protocole est trop ancienne reçoit `426` et garde sa file jusqu'à sa mise à jour. Toute évolution que l'ancien code ne saurait pas lire doit relever `MIN_CLIENT_SCHEMA_VERSION` (`src/lib/sync/protocol.ts`).
- Un appareil plus récent que le serveur, après un retour en arrière du déploiement, reçoit `503` et garde aussi sa file. Relever `SYNC_SCHEMA_VERSION` à chaque évolution est ce qui le permet.
- « Fait » peut ne pas atteindre une copie que l'appareil n'a pas encore : la réponse à un `push` avance `knownVersion`, et si le `pull` qui suit échoue, l'appareil passe pour connaître les copies faites entre-temps. La copie reste ouverte, rien n'est perdu.
- Un geste refusé pour de bon n'est noté que dans la console de l'appareil. Les cas connus sont fermés ; son texte n'est pas gardé.
- Sur iPhone, une application web ne synchronise pas en arrière-plan.
