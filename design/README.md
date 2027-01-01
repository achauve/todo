# Design

Design system et maquettes : Aujourd'hui et saisie rapide (ticket #2), Boîte de réception, À venir, En attente, Terminés et recherche (ticket #3), détail, Projets, conflits, connexion, réglages et raccourcis (ticket #4), priorités (ticket #66), note en Markdown (ticket #77), filtre par priorité (ticket #88), grand écran (ticket #92). Les maquettes sont du HTML et du CSS statiques : ni build, ni réseau.

## Ouvrir les maquettes

Double-cliquez sur [`mockups/index.html`](mockups/index.html) : tous les écrans, à 375 px et 1280 px, en clair et en sombre. Les largeurs de 1440, 1920 et 2560 px sont dans [`mockups/grand-ecran.html`](mockups/grand-ecran.html).

| Fichier | Contenu |
| --- | --- |
| [`mockups/aujourdhui.html`](mockups/aujourdhui.html) | Liste, filtre, report, cocher et annuler, états vides |
| [`mockups/saisie.html`](mockups/saisie.html) | Saisie rapide : dates, priorité, projet, date reconnue dans le titre |
| [`mockups/boite.html`](mockups/boite.html) | Boîte de réception : dater, ranger dans un projet |
| [`mockups/a-venir.html`](mockups/a-venir.html) | À venir : jour par jour, changer le jour |
| [`mockups/en-attente.html`](mockups/en-attente.html) | En attente : ancienneté, reprendre |
| [`mockups/termines.html`](mockups/termines.html) | Terminés : historique, remettre à faire |
| [`mockups/recherche.html`](mockups/recherche.html) | Recherche dans les titres et les notes |
| [`mockups/detail.html`](mockups/detail.html) | Détail d'un todo : état, dates, priorité, espace, projet, note, suppression |
| [`mockups/projets.html`](mockups/projets.html) | Projets : liste, création, modification, archivage, suppression |
| [`mockups/conflits.html`](mockups/conflits.html) | Conflits de synchronisation à trier |
| [`mockups/connexion.html`](mockups/connexion.html) | Connexion par code, session expirée, appareil déconnecté |
| [`mockups/reglages.html`](mockups/reglages.html) | Réglages : compte et appareils connectés |
| [`mockups/raccourcis.html`](mockups/raccourcis.html) | Aide des raccourcis clavier (desktop) |
| [`mockups/grand-ecran.html`](mockups/grand-ecran.html) | Les écrans à 1440, 1920 et 2560 px |
| [`mockups/fondations.html`](mockups/fondations.html) | Couleurs, typographie, espacements, composants et états |
| [`mockups/tokens.css`](mockups/tokens.css) | **Source de vérité des tokens**, aux noms shadcn/ui |
| `mockups/mockup.css` | Styles des composants |
| `mockups/maquette.js` | Outil de revue, à ne pas reprendre dans l'application |
| `tools/` | Générateur des pages |

Dans une page ouverte seule, le bouton « Maquette » change l'écran, le thème et l'état de synchronisation. L'URL fait la même chose : `aujourdhui.html?vue=report&theme=dark&etat=hors-ligne`. Les principaux boutons répondent au clic ; dans les menus de report, seul « Demain » répond.

Pour modifier une page, éditez son module dans `tools/` (`aujourdhui.mjs`, `listes.mjs`, `gestion.mjs`, `compte.mjs`, `fondations.mjs`, `note.mjs` pour la note, ou `commun.mjs` pour la coque et les composants), puis lancez :

```bash
node design/tools/build.mjs
```

Les todos sont fictifs. La date de référence est le jeudi 14 janvier 2027.

## Choix visuels

1. **La forme dit l'espace.** Case carrée et bleue pour Pro, ronde et verte pour Perso. On distingue les deux sans étiquette, et sans dépendre de la couleur.
2. **Noir sur blanc.** L'action principale est à l'encre. La couleur sert seulement à dire Pro, Perso, en retard, hors ligne ou erreur.
3. **Des filets, pas de cartes.** Une ligne fait 36 px sur desktop, 44 px sur mobile, 65 px avec des dates ou un projet.
4. **La police du système.** Rien à charger, donc rien qui manque hors ligne.
5. **L'ajout est toujours visible.** Barre au-dessus des onglets sur mobile, bouton en haut de la barre latérale sur desktop.

## Règles d'interaction

### Navigation et filtre

- Mobile, jusqu'à 1023 px : cinq onglets (Aujourd'hui, Boîte, À venir, Projets, Plus). « Plus » contient En attente, Terminés et Réglages. La recherche est en haut à droite.
- Desktop, à partir de 1024 px : tout est dans la barre latérale.
- Deux filtres se combinent : l'espace, puis la priorité. Ils s'appliquent à tous les écrans de todos et aux compteurs. Ils sont mémorisés sur l'appareil.
- Espace : Tout, Pro ou Perso, un seul à la fois.
- Priorité : « Tout » au départ, ou une ou plusieurs parmi P0, P1 et P2. « Tout » comprend les todos sans priorité. Choisir une priorité quitte « Tout » ; retirer la dernière y revient.
- P0, P1 et P2 ensemble ne sont pas « Tout » : les todos sans priorité sont masqués, et la phrase du bas le dit.
- L'espace est une barre, les priorités sont des cases séparées de 4 px : on voit que plusieurs peuvent être actives. Le tableau ci-dessous donne les tailles et les états.
- Pour un lecteur d'écran, l'espace est un groupe « Espace affiché », les priorités un groupe « Priorités affichées ». Chaque bouton dit s'il est choisi (`aria-pressed`). Les deux « Tout » ont des noms différents : « Tout, Pro et Perso » et « Tout, avec ou sans priorité ».
- Le bas de la liste dit combien de todos sont masqués, et combien sont en retard parmi eux : « 10 todos masqués par les filtres, dont 3 en retard. » Avec l'espace seul, la phrase garde son nom : « 5 todos Perso masqués par le filtre, dont 1 en retard. » Avec les trois priorités : « 7 todos sans priorité masqués par le filtre ». Un écran vide à cause des filtres dit la même chose, sous un titre qui nomme les filtres : « Aucun P0 ni P1 en Perso aujourd'hui », ou « Aucun todo avec priorité » pour les trois. Sur les autres écrans : « Aucun P0 en attente en Pro », « Aucun P0 à venir en Pro », « Aucun P0 terminé en Pro », « Aucun P0 en Pro dans la boîte », « Aucun P0 en Pro pour « devis » ».
- « Tout afficher » retire les deux filtres d'un coup.
- Un geste groupé, comme « Tout reporter », ne touche que les todos affichés.
- Un todo ouvert dans le détail y reste si on change sa priorité ou son espace. S'il quitte la liste, le message le dit : « Passé en P1, masqué par le filtre », avec « Annuler ».

Place et tailles des deux filtres :

| Largeur | Place | Espace | Priorités |
| --- | --- | --- | --- |
| Moins de 375 px | Sous le titre, sur deux lignes séparées de 4 px | Toute la largeur, avec la forme de Pro et Perso, texte de 15 px | Toute la largeur, quatre cases égales de 44 px de haut, texte de 15 px |
| De 375 à 1023 px | Sous le titre, sur une seule ligne, 8 px entre les deux filtres | La place qui reste, **sans la forme** de Pro et Perso, boutons d'au moins 44 × 44 px, texte de 14 px | Quatre cases de 44 × 44 px à droite, texte de 14 px |
| À partir de 1024 px | Dans la barre latérale, sur deux lignes séparées de 6 px | Toute la largeur, avec la forme, boutons de 28 px de haut, texte de 13 px | Toute la largeur, quatre cases égales de 30 px de haut, texte de 13 px |

La forme de Pro et Perso ne disparaît que de cette ligne, entre 375 et 1023 px. Elle reste partout ailleurs. Dans un projet, les priorités sont seules et prennent toute la largeur.

| État | Espace | Priorités |
| --- | --- | --- |
| Non choisi | Texte `muted-foreground` sur la barre `secondary` | Texte `muted-foreground` sur une case `secondary`, sans la marque ni trait |
| Choisi | Fond `background`, trait `input` de 1 px, texte `foreground` en 650 | P0, P1, P2 : fond `background`, trait `foreground` de 2 px, marque habituelle. « Tout » : trait `input` de 1 px, texte en 650, car il ne filtre rien |

Dans la barre latérale, `sidebar-accent` remplace `secondary`. P0, P1 et P2 gardent partout le texte de la marque, 12 px en gras ; la taille du tableau est celle de « Tout », Pro et Perso.

### Grand écran

Rien ne change jusqu'à 1280 px. Au-delà, le contenu n'a plus de largeur maximale : les listes et la recherche vont jusqu'à 24 px du bord droit.

| Largeur de l'écran | Ce qui change |
| --- | --- |
| Au-delà de 1280 px | Les colonnes des listes, le détail et le champ de recherche de l'en-tête grandissent de façon continue, sans saut |
| À partir de 1440 px | Projets et Réglages sur deux colonnes, écrans vides centrés, champ de l'écran Recherche sur toute la largeur, textes limités |
| À partir de 1800 px | Liste complète à côté du détail, Projets et Réglages sur trois colonnes, conflits côte à côte |

Il n'y a pas de seuil à 1920 px : les valeurs de cette largeur, plus bas, viennent des formules.

**Colonnes d'une liste.** Elles grandissent ensemble, pour que l'œil n'ait pas un seul grand vide à traverser entre le titre et l'échéance. Les pourcentages sont ceux de la largeur de la liste, pas de l'écran. Les mêmes formules servent à côté du détail à partir de 1800 px.

| Colonne | Largeur | Écran de 1280 | 1440 | 1920 | 2560 | 1920, détail ouvert | 2560, détail ouvert |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Case | `1.75rem` | 28 | 28 | 28 | 28 | 28 | 28 |
| Titre | `minmax(0, 1fr)` | 500 | 544 | 680 | 858 | 510 | 670 |
| Projet | `max(10rem, 40% - 15rem)` | 160 | 224 | 416 | 672 | 176 | 403 |
| Prévu | `max(6rem, 16% - 4rem)` | 96 | 122 | 198 | 301 | 102 | 193 |
| Échéance | `max(6.5rem, 16% - 3.5rem)` | 104 | 130 | 206 | 309 | 110 | 201 |
| Actions | `7rem` | 112 | 112 | 112 | 112 | 112 | 112 |

**Suivre une ligne.** Un filet sous chaque ligne, fond `muted` au survol sur toute la largeur, et le même fond sur le todo ouvert dans le détail.

**Détail.** Largeur `clamp(25rem, 31.25vw, 42rem)` : 400 px à 1280, 450 à 1440, 600 à 1920, 672 au plus, atteints à 2150 px. La note y fait 90 caractères par ligne environ, au plus.

**Liste à côté du détail.** De 1024 à 1799 px, elle garde seulement le titre et l'échéance, sans la recherche ni les actions. À partir de 1800 px, elle garde toutes ses colonnes, ses actions et la recherche.

**Recherche.** Le champ de l'en-tête fait `clamp(15rem, 18.75vw, 24rem)` : 240 px à 1280, 360 à 1920, 384 au plus. Dans l'écran Recherche, le champ fait 480 px au plus ; à partir de 1440 px, il prend la place entre le titre et « Fermer ».

**Textes.** À partir de 1440 px, le titre d'un todo et l'extrait d'une note trouvée passent à la ligne après 768 px (`48rem`). Le texte d'un écran vide s'arrête à 512 px (`32rem`), à toutes les largeurs.

**Menu d'une ligne ou d'un projet.** Aligné sur le bord droit de la liste, au même endroit pour toutes les lignes : à 24 px du bord droit de l'écran quand le détail est fermé. Dans le détail, à 16 px du bord. À côté du détail, `R` ouvre le menu d'une ligne à partir de 1800 px, là où son bouton est visible.

Les écrans qui ne sont pas des listes de todos passent en colonnes :

| Écran | De 1440 à 1799 px | À partir de 1800 px |
| --- | --- | --- |
| Projets | Pro, Perso ; Archivés dessous | Pro, Perso, Archivés |
| Réglages | Compte puis Clavier à gauche, Appareils connectés à droite | Compte, Appareils connectés, Clavier |
| Conflits | Un par ligne, comme avant | `repeat(auto-fill, minmax(44rem, 1fr))` : deux par ligne à 1920 px, trois à 2560 px |
| Écran vide | Bloc de 576 px (`36rem`) centré dans la largeur, à 18 % de la hauteur de l'écran sous l'en-tête, texte aligné à gauche | Pareil |

- Projets et Réglages : colonnes de même largeur, 768 px (`48rem`) au plus. « Nouveau projet » reste seul sur sa ligne, au-dessus.
- Projets, avec le filtre Pro ou Perso : Archivés prend la colonne libre, à côté du seul espace affiché.
- Réglages : « Installer l'application », quand elle est proposée, reste au-dessus de Compte. Le numéro de version reste en dernier dans la première colonne.
- 40 px (`2.5rem`) entre deux colonnes. Les deux versions d'un conflit font 832 px (`52rem`) au plus ensemble, à toutes les largeurs.
- L'ordre du code et du clavier ne change pas : Compte, Appareils connectés, Clavier.
- La connexion, la saisie rapide et les boîtes de dialogue gardent leur largeur et restent centrées.

### Aujourd'hui

- L'écran montre les todos prévus aujourd'hui ou avant, et ceux dont l'échéance est aujourd'hui ou dépassée. Les todos en attente n'y sont pas.
- « En retard » regroupe les todos prévus avant aujourd'hui, par priorité, puis du plus ancien au plus récent. Une échéance dépassée y place aussi le todo.
- Le groupe du jour est trié par priorité, puis par échéance la plus proche, puis par ordre d'ajout.
- Sur mobile, le soleil indique « prévu le » et le drapeau l'échéance. Les lecteurs d'écran lisent les mots.

### Priorité

- P0, P1 ou P2. Aucune par défaut, et rien ne s'affiche dans ce cas.
- La marque est devant le titre, sur toutes les listes : P0 pleine, P1 au trait noir, P2 au trait gris. Le texte suffit à la lire. Elle n'a pas de couleur, pour ne pas se confondre avec le retard ni avec Pro et Perso.
- Dans chaque groupe, P0 passe avant P1, puis P2, puis le reste. À priorité égale, l'ordre décrit pour chaque écran s'applique. Les groupes ne changent pas.
- Une même liste sert à choisir, changer et retirer : P0, P1, P2, « Sans priorité ».
- Un todo fait garde sa marque, en gris.
- Dans la saisie sur mobile, c'est une case de 44 px à la suite de « Échéance ». Pour lui faire de la place, « Projet » et « Échéance » perdent leur icône tant que rien n'est choisi.
- Le mot `p0`, `p1` ou `p2`, en majuscule ou en minuscule, est reconnu dans le titre comme une date. « Ignorer » garde dans le titre tous les mots reconnus.
- Dans le détail, la liste se retrie dès le choix, et le todo ouvert reste sélectionné.

### Boîte de réception

- Elle contient les todos à faire sans date ni projet, du plus récent au plus ancien, groupés par semaine.
- Chaque ligne dit quand le todo a été noté.
- Le bouton calendrier propose les dates, puis « Ranger dans un projet ». Sur desktop, « Aujourd'hui » est direct. Le glissement fait la même chose que partout : demain.
- Donner une date ou un projet suffit pour sortir le todo de la boîte.

### À venir

- Un groupe par jour qui contient quelque chose pendant 14 jours, puis un groupe par mois. L'année s'affiche quand ce n'est pas l'année en cours.
- Un todo est à son jour prévu. Il est aussi rappelé le jour de son échéance, avec la mention « Échéance » en gras. C'est le même todo : le cocher à un endroit le coche aux deux.
- Un todo sans date prévue n'apparaît qu'à son échéance.
- Le titre du jour reste en haut pendant le défilement.
- Changer le jour modifie « prévu le », y compris depuis un rappel d'échéance.
- Les todos en attente n'y sont pas, comme dans Aujourd'hui.

### En attente

- La case contient un sablier, partout où le todo apparaît. Le cocher le termine.
- Les plus anciens sont en premier. L'ancienneté s'écrit en jours, puis en semaines à partir de 4 semaines, puis en mois.
- « Reprendre » remet à faire en un geste. Le message dit où retrouver le todo.
- Une échéance du jour ou dépassée est en orange : un todo en attente ne remonte pas dans Aujourd'hui.

### Terminés

- Un groupe par jour sur les 7 derniers jours, puis par mois. Les titres ne sont pas barrés : tout l'écran est terminé.
- Décocher remet à faire, avec « Annuler ».
- Les plus anciens s'affichent à la demande.

### Recherche

- Elle porte sur les titres et les notes, terminés compris, sans tenir compte des accents ni des majuscules. Elle répond à chaque lettre, hors ligne aussi.
- Les todos à faire et en attente passent avant les terminés. Si le mot est dans la note, l'extrait s'affiche, sans les signes du Markdown.
- Le filtre s'applique, et le bas de la liste dit combien de résultats il masque.
- Sans résultat, un bouton ajoute le texte cherché comme todo.
- « Fermer » ou Échap revient à l'écran précédent.

### Détail d'un todo

- Toucher la ligne d'un todo, n'importe où sauf sur ses boutons, ouvre son détail : plein écran sur mobile, à droite de la liste sur desktop. Le retour garde la position dans la liste.
- Tout s'enregistre au fur et à mesure, sans bouton. Un titre vidé reprend sa valeur précédente.
- « En attente » se choisit ici, ou avec `W` sur desktop. « Fait » coche le todo et ferme le détail.
- Changer l'espace d'un todo rangé dans un projet le sort du projet. Le message le dit et propose « Annuler ».
- Supprimer est immédiat, sans confirmation, avec « Annuler » pendant 6 secondes.

### Note

Place :

- Le détail fait la hauteur de l'écran. La note prend tout ce qui reste sous les champs, lue, en écriture ou vide.
- Une note plus longue défile dans son cadre : les champs du haut ne bougent pas. Le cadre ne fait jamais moins de 14 rem (224 px) ; s'il reste moins de place, c'est tout le détail qui défile.

Passer de la lecture à l'écriture :

- Toucher la note, ou « Modifier », l'ouvre en écriture. Une note vide s'ouvre en touchant son cadre. Sélectionner du texte ne l'ouvre pas.
- Le curseur se place à la fin de la ligne touchée, ou à la fin de la note avec « Modifier ».
- Sur mobile, la note en écriture prend tout l'écran jusqu'au clavier, avec le titre du todo en rappel. « OK », ou fermer le clavier, revient à la lecture et rend les champs. Le retour enregistre aussi.
- Sur desktop, le cadre garde sa place et sa taille. « OK », Échap ou un clic ailleurs revient à la lecture. Un second Échap ferme le détail.
- Le texte s'enregistre au fur et à mesure. « OK » ne fait que revenir à la lecture : il n'y a rien à annuler.

Mise en forme, en lecture seulement :

- Titres, gras, italique, barré, listes, cases à cocher, citation, code, lien et séparateur. Le détail complet est dans `detail.html?vue=note-markdown` et en bas des fondations.
- Les titres d'une note restent plus petits que celui du todo. À partir du niveau 3, ils ont tous le même aspect.
- Une case se coche en lecture, sans ouvrir la note. Le geste remplace `[ ]` par `[x]` dans le texte, et inversement. Retoucher la case l'annule : pas de message. Toucher le texte de la ligne ouvre la note.
- La case d'une note est petite et à l'encre, jamais bleue ni verte : elle ne se confond pas avec celle d'un todo.
- Toucher un lien l'ouvre dans un nouvel onglet. Seules les adresses `http` et `https` deviennent des liens. Une image s'affiche comme un lien, sans être chargée. Le HTML s'affiche comme du texte.
- Un simple retour à la ligne reste un retour à la ligne. Des espaces en début de ligne ne font pas un bloc de code, et `---` est toujours un séparateur, jamais un titre : les notes déjà écrites ne changent pas d'aspect par surprise.
- Un bloc de code trop large défile seul, de gauche à droite.

### Projets

- L'espace filtre la liste des projets, la priorité non : elle ne change que les compteurs, qui le disent : « 1 P1 à faire », « 2 P0 ou P1 à faire », « 3 avec priorité » pour les trois. Un projet sans todo de cette priorité reste là, sans compteur. Un projet archivé dit « 2 P0 encore à faire » ou « Aucun P0 à faire ».
- Dans un projet, la priorité filtre les todos, l'espace jamais, même réglé sur l'autre espace. Sur mobile, son filtre n'y apparaît que s'il est actif, seul sur sa ligne : les P0 y sont déjà en premier, et la liste ne descend pas pour rien.
- Un projet a un nom et un espace. Deux projets d'un même espace ne peuvent pas porter le même nom.
- Changer l'espace d'un projet emmène ses todos.
- Archiver un projet qui a encore des todos à faire ou en attente dit combien et demande confirmation. Ces todos restent visibles partout. Sinon, l'archivage est immédiat.
- Un projet archivé quitte la barre latérale et les choix de projet. Il se désarchive depuis le bas de l'écran Projets.
- Supprimer un projet demande confirmation. Ses todos restent, sans projet, dans le même espace.

### Conflits

- Le compteur s'affiche quand il y a un conflit : bandeau en haut des écrans sur mobile, entrée dans la barre latérale sur desktop. Il n'empêche rien.
- Chaque conflit montre les deux versions, avec leurs différences sur fond gris. On garde l'une, l'autre ou les deux.
- La version mise de côté n'est que dans cet écran : ni dans les listes, ni dans les autres compteurs.
- Garder les deux todos fait de la version mise de côté un todo ordinaire.
- Un todo supprimé d'un côté et modifié de l'autre est conservé : on le garde ou on le supprime.
- L'état d'un todo n'est jamais en conflit : le dernier geste gagne.
- Chaque choix s'annule pendant 6 secondes.

### Connexion et réglages

- Les textes sont ceux de `docs/auth.md` et de l'écran minimal. La page ne dit jamais si une adresse a un compte.
- Le code part tout seul au sixième chiffre. Après une erreur, le champ garde le code, sélectionné.
- Session expirée : l'adresse est déjà remplie, et les données restent sur l'appareil.
- Se déconnecter dit que les todos sont effacés de l'appareil. S'il reste des modifications à envoyer, le titre de la confirmation en donne le nombre.
- La liste des appareils vient du serveur : hors ligne, elle est indisponible.
- Le thème suit celui du système. Il n'y a pas de réglage.

### Raccourcis clavier

- `F` change l'espace. `P` puis `0`, `1` ou `2` ajoute ou retire cette priorité du filtre ; `P` puis `T` revient à « Tout ». C'est le même principe que `G` : on tape le nom de la priorité. Lire la touche du chiffre par sa position (`event.code`), car un clavier français demande Maj pour les chiffres.
- `G` puis `P` ouvre toujours les projets.
- `?` ouvre l'aide sur desktop. La liste est dans [`mockups/raccourcis.html`](mockups/raccourcis.html).
- Ce sont des lettres seules, sans Cmd ni Ctrl, pour ne pas remplacer ceux du navigateur. Elles sont inactives pendant la saisie.
- Pas de chiffre seul : les chiffres ne servent qu'après `P`.

### Reporter

- En un geste : glisser la ligne vers la gauche la passe à demain. Sur desktop, un bouton « Demain » est présent sur chaque ligne en retard.
- Le bouton calendrier de chaque ligne ouvre les autres dates. Il fait la même chose que le glissement, pour qui ne peut pas glisser.
- « Tout reporter » applique une date à tout le groupe visible, donc filtré.
- « Semaine prochaine » veut dire lundi prochain.
- Reporter change « prévu le », jamais l'échéance.

### Cocher et annuler

- Un todo coché reste à sa place, barré, tant que le message « Annuler » est affiché (6 secondes). Il passe ensuite dans « Faits aujourd'hui ». La liste ne bouge donc pas sous le doigt.
- Le délai s'arrête quand le message a le focus ou la souris. `Z` annule sur desktop.
- Décocher un todo dans « Faits aujourd'hui » le remet dans la liste.

### Saisie rapide

- Elle s'ouvre par-dessus l'écran en cours, le curseur dans le titre. Seul le titre est obligatoire.
- La date de départ dépend de l'écran : aujourd'hui depuis Aujourd'hui, aucune depuis la Boîte de réception. Toucher une date choisie la retire.
- L'espace de départ est celui du filtre. Avec « Tout », c'est le dernier utilisé.
- La priorité de départ est celle du filtre, la moins urgente s'il y en a plusieurs : P1 avec P0 et P1. Avec « Tout », aucune. Elle se voit sur son bouton et se retire comme d'habitude. « p1 » écrit dans le titre l'emporte ; « Ignorer » remet celle du filtre.
- Un todo ajouté que les filtres cachent est annoncé : « Ajouté en P1, masqué par le filtre : Appeler Paul », avec « Annuler ». Masqué par l'espace : « Ajouté en Perso, masqué par le filtre : … ». Par les deux : « Ajouté en Perso et en P1, masqué par les filtres : … ».
- Choisir un projet règle l'espace. Changer d'espace retire un projet qui n'y appartient pas.
- Une date reconnue est surlignée dans le titre et répétée en toutes lettres. Elle remplace la date de départ. À l'ajout, ses mots sont retirés du titre.
- « Ignorer » garde les mots dans le titre et remet la date de départ. La même expression n'est plus proposée pour ce todo.
- L'année s'affiche quand ce n'est pas l'année en cours : « Prévu dimanche 12 mars 2028 ».
- Sur mobile, un projet choisi et une date longue prennent leur propre ligne : rien n'est coupé.
- « avant vendredi » ou « pour vendredi » règle l'échéance.
- Après l'ajout, le panneau reste ouvert et vide pour enchaîner. Le dernier ajout peut être annulé. Échap ou un appui à côté ferme le panneau.
- Fermer avec un titre non ajouté garde le brouillon pour la prochaine ouverture.
- Le clavier dessiné est celui du système : il montre seulement la place qu'il prend.

### Accessibilité

- Cibles d'au moins 44 px sur mobile, champs à 16 px ou plus pour éviter le zoom d'iOS.
- Rien n'est réservé au survol. Le focus clavier est toujours visible.
- Un panneau ouvert rend le fond inerte. À la fermeture, le focus revient au bouton d'origine.
- Les messages temporaires sont annoncés (`role="status"`).
- Les animations sont coupées avec `prefers-reduced-motion`.

## Tokens dans l'application

Copiez `tokens.css` dans `app/globals.css`, puis ajoutez :

```css
@custom-variant dark (&:is(.dark *));

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);
  --color-pro: var(--pro);
  --color-pro-foreground: var(--pro-foreground);
  --color-pro-soft: var(--pro-soft);
  --color-perso: var(--perso);
  --color-perso-foreground: var(--perso-foreground);
  --color-perso-soft: var(--perso-soft);
  --color-late: var(--late);
  --color-late-foreground: var(--late-foreground);
  --color-late-soft: var(--late-soft);
  --color-warning: var(--warning);
  --color-warning-foreground: var(--warning-foreground);
  --color-warning-soft: var(--warning-soft);
  --color-overlay: var(--overlay);
  --font-sans: var(--typeface-sans);
  --radius-sm: calc(var(--radius) - 2px);
  --radius-md: var(--radius);
  --radius-lg: calc(var(--radius) + 2px);
  --radius-xl: calc(var(--radius) * 2);
}
```

Les icônes viennent de Lucide, sous les mêmes noms que dans `tools/icons.mjs`.

## Contrastes

Seuils WCAG AA : 4,5 pour le texte, 3 pour les contours et les icônes. Le plus faible contraste de texte mesuré dans les pages est de 5,0.

| Couple | Clair | Sombre |
| --- | --- | --- |
| `foreground` / `background` | 17,8 | 16,0 |
| `muted-foreground` / `background` | 6,3 | 7,8 |
| `muted-foreground` / `muted` | 5,8 | 7,0 |
| `muted-foreground` / `accent` | 5,5 | 5,8 |
| `muted-foreground` / `sidebar-accent` | 5,0 | 5,8 |
| `primary-foreground` / `primary` | 17,8 | 16,0 |
| `late` / `background` | 6,2 | 9,1 |
| `late` / `muted` | 5,6 | 8,1 |
| `pro` / `background` | 7,5 | 8,6 |
| `perso` / `background` | 5,8 | 9,8 |
| `pro-foreground` / `pro` | 7,5 | 8,3 |
| `perso-foreground` / `perso` | 5,8 | 8,6 |
| `destructive` / `background` | 6,7 | 8,5 |
| `destructive-foreground` / `destructive` | 6,7 | 8,4 |
| `foreground` / `warning-soft` | 15,6 | 12,0 |
| `warning` / `warning-soft` | 5,8 | 7,9 |
| `input` / `background` | 4,2 | 4,4 |
| `input` / `secondary` | 3,6 | 3,2 |
| `input` / `sidebar-accent` | 3,3 | 3,2 |
| `input` / `popover` | 4,2 | 3,9 |

`--border` est décoratif : il ne porte aucune information et n'atteint pas 3.
