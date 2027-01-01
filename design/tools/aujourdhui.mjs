/* Écran Aujourd'hui et saisie rapide (ticket #2). */
import { write, prio, priorityOptions, icon, shape, SPACES, DENTIST, TRAIN, LATE, TODAY, BUSY_TODAY, DONE, row, list, shell, emptyState, cols, FILTERS, filterKey, isShown, noneOf, maskedHint, maskedText, plural, vues, doneGroup, scrim, reportMenu, plusSheet, keyboard, calendar, projectPicker, page } from "./commun.mjs";
/* ------------------------------------------------------------------- Écran */

function screen({ key, space = "tout", priorities = [], late = LATE, today = TODAY, done = DONE, doneOpen = false, checked, swiped, menuOn, focused, empty, message = "", over = "", hidden = true, escape = "", opens = "", centered = false }) {
  const mine = isShown(space, priorities);
  const [l, d, f] = [late, today, done].map((x) => x.filter(mine));
  const count = l.length + d.length - (checked ? 1 : 0);
  const other = space === "pro" ? "perso" : "pro";
  const hiddenLate = late.length - l.length;
  const masked = hiddenLate + today.length - d.length;
  const both = space !== "tout" && priorities.length > 0;
  // Un seul filtre : la phrase nomme ce qu'il cache, quand un mot suffit.
  const hidden1 = both ? "" : priorities.length === 3 ? "sans priorité" : priorities.length || space === "tout" ? "" : other;
  if (priorities.length && !count) {
    empty = { title: `${noneOf(priorities)}${space === "tout" ? "" : ` en ${SPACES[space]}`} aujourd'hui`, text: `${plural(masked)} ${masked > 1 ? "sont " : "est "}${maskedText(masked, hiddenLate, both)}`, action: `<button type="button" class="btn btn--outline" data-aller="liste">Tout afficher</button>` };
  }
  const draw = (t, isLate) => {
    const html = row(t, { late: isLate, done: checked === t.title, menuOpen: menuOn === t.title, cls: focused === t.title ? "row--focus" : "" });
    return swiped === t.title ? `<div class="swipe"><div class="swipe__action">${icon("calendar-arrow-down")}Demain</div>${html}</div>` : html;
  };
  const body = empty ? emptyState(empty) : `
    ${cols("Projet", "Prévu", "Échéance")}
    ${l.length ? `<section class="group group--late" aria-label="En retard">
      <div class="group__head"><h2>En retard <span>${l.length}</span></h2><button type="button" class="btn btn--ghost" aria-haspopup="menu" data-aller="tout-reporter">Tout reporter</button></div>
      ${list(l.map((t) => draw(t, true)))}
    </section>` : ""}
    ${d.length ? `<section class="group" aria-label="Aujourd'hui">
      <div class="group__head"><h2>Aujourd'hui <span>${d.length - (checked ? 1 : 0)}</span></h2></div>
      ${list(d.map((t) => draw(t, false)))}
    </section>` : ""}`;
  const html = shell({
    centered, key, space, priorities, count, message, over, hidden, escape, current: "today", title: "Aujourd'hui", sub: "jeudi 14 janvier",
    body: `${body}${f.length ? doneGroup(f, doneOpen) : ""}${empty ? "" : maskedHint(masked, hidden1, "todo", hiddenLate, both)}`,
  });
  // Dans ces écrans, un todo ouvre le détail à côté de la même liste.
  return opens ? html.replaceAll("detail.html?vue=detail", `detail.html?vue=${opens}`) : html;
}

function capture({ title = "", found = "", plan = "today", date = "", space = "pro", project = "", due = "", priority = "", under = "keys", add = "ajoute" }) {
  const pick = (label, on, to = "") => `<button type="button" class="pick" aria-pressed="${on}" ${to ? `data-aller="${to}"` : ""}>${label}</button>`;
  // Un projet choisi prend sa propre ligne sur mobile : son nom n'est jamais coupé.
  const projectButton = `<button type="button" class="pick${project ? " pick--project" : " pick--bare"}" aria-expanded="${under === "projects"}" data-aller="projet">${icon("folder", "icon--sm")}<span>${project || "Projet"}</span></button>`;
  const dueButton = `<button type="button" class="pick pick--due${due ? "" : " pick--bare"}" aria-pressed="${!!due}">${icon("flag", "icon--sm")}<span>${due || "Échéance"}</span></button>`;
  // Sur mobile, une case de 44 px : la marque choisie, ou un « P » en pointillé.
  const priorityButton = `<button type="button" class="pick pick--prio" aria-label="Priorité : ${priority || "aucune"}" aria-expanded="${under === "priority"}" data-aller="priorite">${prio(priority) || `<span class="prio prio--none">P</span>`}<span class="only-desktop">Priorité</span></button>`;
  return `${scrim("aujourdhui.html?vue=liste")}
  <div class="sheet capture${under === "cal" ? " capture--cal" : ""}" role="dialog" aria-modal="true" aria-label="Ajouter un todo">
    <div class="capture__line">
      <div class="capture__field" role="textbox" tabindex="0" aria-label="Titre du todo" ${title ? "" : "data-vide"}>${title || "Que faut-il faire ?"}</div>
      <button type="button" class="btn btn--primary" ${title ? `data-aller="${add}"` : "disabled"}>Ajouter</button>
    </div>
    ${found}
    <div class="picks" role="group" aria-label="Prévu le">
      ${pick("Aujourd'hui", plan === "today")}
      ${pick("Demain", plan === "tomorrow")}
      ${pick("Sem. prochaine", plan === "week")}
      <button type="button" class="pick${date ? "" : " pick--icon"}" aria-label="${date ? `Prévu le ${date}` : "Choisir une date"}" aria-pressed="${plan === "date"}" aria-expanded="${under === "cal"}" data-aller="date">${icon("calendar-days", "icon--sm")}${date}</button>
    </div>
    <div class="picks">
      <div class="spaces" role="radiogroup" aria-label="Espace">${["pro", "perso"].map((s) => `<button type="button" role="radio" aria-checked="${space === s}">${shape(s, space === s)}${SPACES[s]}</button>`).join("")}</div>
      ${project ? dueButton + priorityButton + projectButton : projectButton + dueButton + priorityButton}
    </div>
    ${{ keys: keyboard, cal: calendar, projects: projectPicker, priority: priorityPicker(priority) }[under]}
    <p class="capture__foot"><span><kbd>Entrée</kbd>Ajouter</span><span><kbd>Tab</kbd>Champ suivant</span><span><kbd>Échap</kbd>Fermer</span></p>
  </div>`;
}
const priorityPicker = (current) => `<div class="under" role="listbox" aria-label="Priorité"><h3>Priorité</h3>${priorityOptions(current, (p) => (p ? `priorite-${p.toLowerCase()}` : "titre"), "option").replaceAll("aria-checked", "aria-selected")}</div>`;
const found = (text, action = "Ignorer", to = "refusee") => `<div class="found" role="status">${icon("calendar-days", "icon--sm")}<span>${text}</span><button type="button" data-aller="${to}">${action}</button></div>`;

const LONG_LATE = [
  { title: "Envoyer au comité de direction la présentation des résultats du premier trimestre, avec les chiffres revus par Nadia", space: "pro", project: "Refonte du site", plan: "mar. 12", due: "aujourd'hui", priority: "P0", note: true },
  { title: "Demander les trois devis pour la cuisine et les comparer avant le rendez-vous avec l'artisan", space: "perso", project: "Travaux cuisine", plan: "lun. 11", due: "ven. 15", priority: "P1" },
  { title: "Trier les photos de l'atelier et envoyer la sélection à toutes les personnes présentes", space: "pro", project: "Recrutement", plan: "ven. 8", due: "lun. 18", priority: "P2" },
  { title: "Relire le compte rendu du comité et noter les points à reprendre à la prochaine réunion", space: "pro", project: "Budget 2027", plan: "jeu. 7", due: "ven. 15" },
];
export const TODAY_VIEWS = [
  { key: "liste", label: "Tout" },
  { key: "courte", label: "Liste courte", late: [], today: TODAY.slice(0, 3), done: [], opens: "liste-courte", desktopOnly: true },
  { key: "longue", label: "Liste longue", today: BUSY_TODAY, opens: "liste-longue", desktopOnly: true },
  { key: "variante-large", label: "Variante : contenu centré, 1 600 px au plus", today: BUSY_TODAY, opens: "liste-longue", centered: true, skip: true },
  { key: "pro", label: "Filtre Pro", space: "pro" },
  { key: "perso", label: "Filtre Perso", space: "perso" },
  ...["tout", "pro", "perso"].flatMap((space) => FILTERS.map((priorities) => {
    const key = filterKey(space, priorities);
    const label = { p0: "Filtre P0", "pro-p0": "Filtres Pro et P0", "p0-p1": "Filtre P0 et P1", "pro-p0-p1": "Filtres Pro, P0 et P1", "p0-p1-p2": "Filtre P0, P1 et P2 : tout sauf les todos sans priorité", "perso-p0": "Vide, filtres Perso et P0" }[key];
    return { key, label: label ?? `Filtre ${key}`, space, priorities, skip: !label };
  })),
  { key: "vide-p0-p1", label: "Vide, filtres Perso, P0 et P1", space: "perso", priorities: ["P0", "P1"], today: TODAY.filter((t) => t.title !== TRAIN) },
  { key: "report", label: "Reporter un todo", menuOn: DENTIST, over: reportMenu("Reporter", DENTIST, "12rem", "reporte"), escape: "liste" },
  { key: "tout-reporter", label: "Tout reporter", over: reportMenu("Reporter les 3 todos en retard", "Leur échéance ne change pas.", "7.5rem", "tout-reporte"), escape: "liste" },
  { key: "reporte", label: "Reporté", late: LATE.filter((t) => t.title !== DENTIST), message: "Reporté à demain, ven. 15" },
  { key: "tout-reporte", label: "Tous reportés", late: [], message: "3 todos reportés à demain, ven. 15" },
  { key: "glisse", label: "Glisser (mobile)", swiped: DENTIST, mobileOnly: true },
  { key: "coche", label: "Coché", checked: TRAIN, message: `Fait : ${TRAIN}` },
  { key: "long", label: "Titre long, avec priorité, retard, échéance et projet", late: LONG_LATE, today: TODAY.slice(0, 4) },
  { key: "faits", label: "Faits dépliés", doneOpen: true },
  { key: "vide", label: "Vide, rien de prévu", late: [], today: [], done: [], empty: { title: "Rien de prévu aujourd'hui", text: "Prochain todo : lundi 18 janvier, « Préparer l'entretien de Léa ».", action: `<button type="button" class="btn btn--outline" data-aller="a-venir.html?vue=liste">Voir À venir</button>` } },
  { key: "fini", label: "Vide, tout est fait", late: [], today: [], empty: { full: true, title: "Tout est fait", text: "3 todos terminés aujourd'hui.", action: "" } },
  { key: "vide-filtre", label: "Vide, filtre Perso", space: "perso", late: LATE.filter((t) => t.space === "pro"), today: TODAY.filter((t) => t.space === "pro"), done: [], empty: { title: "Rien en Perso aujourd'hui", text: "6 todos en Pro sont masqués par le filtre.", action: `<button type="button" class="btn btn--outline" data-aller="liste">Tout afficher</button>` } },
  { key: "plus", label: "Menu Plus (mobile)", over: plusSheet, escape: "liste", mobileOnly: true },
];
export const CAPTURE_VIEWS = [
  { key: "vide", label: "Ouverture", c: {} },
  { key: "titre", label: "Titre saisi", c: { title: "Appeler Paul" } },
  { key: "reconnue", label: "Date reconnue", c: { title: "Appeler Paul <mark>demain</mark>", plan: "tomorrow", found: found("Prévu demain, ven. 15 janvier") } },
  { key: "annee", label: "Date d'une autre année", c: { title: "Renouveler le passeport <mark>12 mars 2028</mark>", plan: "date", date: "12 mars 2028", space: "perso", found: found("Prévu dimanche 12 mars 2028") } },
  { key: "refusee", label: "Date ignorée", c: { title: "Appeler Paul demain" } },
  { key: "echeance", label: "Échéance reconnue", c: { title: "Envoyer le devis <mark>avant vendredi</mark>", due: "ven. 15", found: found("Échéance vendredi 15 janvier") } },
  { key: "priorite", label: "Choix de la priorité", c: { title: "Appeler Paul", under: "priority" } },
  { key: "priorite-p0", label: "Priorité P0", c: { title: "Appeler Paul", priority: "P0" }, skip: true },
  { key: "priorite-p1", label: "Priorité choisie", c: { title: "Appeler Paul", priority: "P1" } },
  { key: "priorite-p2", label: "Priorité P2", c: { title: "Appeler Paul", priority: "P2" }, skip: true },
  { key: "priorite-reconnue", label: "Priorité et date reconnues", c: { title: "Appeler Paul <mark>demain</mark> <mark>p1</mark>", plan: "tomorrow", priority: "P1", found: found("Prévu demain, ven. 15 janvier. Priorité P1", "Ignorer", "priorite-ignoree") } },
  { key: "priorite-ignoree", label: "Priorité et date ignorées", c: { title: "Appeler Paul demain p1" }, skip: true },
  { key: "projet", label: "Choix du projet", c: { title: "Appeler Paul", project: "Budget 2027", under: "projects" } },
  { key: "date", label: "Choix d'une date", c: { title: "Appeler Paul", plan: "date", date: "jeu. 21", under: "cal" } },
  { key: "complet", label: "Tout rempli", c: { title: "Appeler Paul", plan: "week", project: "Budget 2027", due: "ven. 22", priority: "P1" } },
  { key: "projet-long", label: "Projet au nom long", c: { title: "Appeler Paul", project: "Rénovation de la maison de campagne", space: "perso", due: "ven. 22" } },
  { key: "filtre", label: "Ouverture, filtres Pro et P0 actifs", filter: { space: "pro", priorities: ["P0"] }, c: { priority: "P0" } },
  { key: "filtre-deux", label: "Ouverture, filtres Pro, P0 et P1 actifs", filter: { space: "pro", priorities: ["P0", "P1"] }, c: { priority: "P1" } },
  { key: "filtre-p1", label: "Filtre P0 actif, « p1 » dans le titre", filter: { space: "pro", priorities: ["P0"] }, c: { title: "Appeler Paul <mark>p1</mark>", priority: "P1", found: found("Priorité P1", "Ignorer", "filtre-ignore"), add: "filtre-masque" } },
  { key: "filtre-ignore", label: "Filtre P0 actif, « p1 » ignoré", filter: { space: "pro", priorities: ["P0"] }, c: { title: "Appeler Paul p1", priority: "P0" }, skip: true },
  { key: "filtre-masque", label: "Ajouté, masqué par le filtre", filter: { space: "pro", priorities: ["P0"] }, c: { priority: "P0", found: found("Ajouté en P1, masqué par le filtre : Appeler Paul", "Annuler", "filtre-p1").replace('class="found"', 'class="found found--added"').replace("#i-calendar-days", "#i-check") } },
  { key: "ajoute", label: "Ajouté, saisie suivante", c: { found: found("Ajouté pour demain : Appeler Paul", "Annuler", "reconnue").replace('class="found"', 'class="found found--added"').replace("#i-calendar-days", "#i-check") } },
];
write("aujourdhui.html", page("Aujourd'hui", TODAY_VIEWS.map((v, i) => screen({ ...v, hidden: i > 0 })).join("\n"), vues(TODAY_VIEWS)));
write("saisie.html", page("Saisie rapide", CAPTURE_VIEWS.map((v, i) => screen({ key: v.key, ...v.filter, over: capture(v.c), hidden: i > 0, escape: "aujourdhui.html?vue=liste" })).join("\n"), vues(CAPTURE_VIEWS)));

