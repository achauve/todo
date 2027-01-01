/* Détail d'un todo, projets et conflits (ticket #4). */
import { BUSY_TODAY, DONE, LATE, PROJECTS, SPACES, TODAY, build, prio, priorityOptions, cols, confirm, emptyState, FILTERS, filterKey, icon, isShown, list, maskedHint, maskedText, noneOf, plural, reportMenu, row, scrim, shape, shell, spacePicker } from "./commun.mjs";
import { ALL, LONG, SHORT, noteField } from "./note.mjs";

/* -------------------------------------------------------- Détail d'un todo */

const REPORT = "Relire le compte rendu du comité";
const LONG_TITLE = "Préparer la présentation des résultats du premier trimestre pour le comité de direction, avec les chiffres revus par Nadia";

const STATES = [["open", "À faire"], ["waiting", "En attente"], ["done", "Fait"]];
function detail({ key, hidden, title = REPORT, space = "pro", project = "Budget 2027", plan = "mer. 13 janvier", late = true, due = "", priority = "", note = SHORT, editing = false, write = "note", read = "detail", state = "open", noted = "lun. 4 janvier", over = "", message = "", undo = "detail", escape = "aujourdhui.html?vue=liste", menuOpen = "", lateItems = LATE, todayItems = TODAY, list: listKey = "" }) {
  const field = (name, ic, label, value, to, tone = "") => `<button type="button" class="prop" ${to ? `data-aller="${to}"` : ""} aria-haspopup="menu" aria-expanded="${menuOpen === name}">${icon(ic)}<span class="prop__label">${label}</span><span class="prop__value ${value ? tone : "is-empty"}">${value || "Ajouter"}</span></button>`;
  const go = { open: "detail", waiting: "attente", done: "aujourdhui.html?vue=coche" };
  const aside = `<section class="detail${editing ? " detail--writing" : ""}" aria-label="Détail du todo">
    <header class="detail__top">
      <button type="button" class="btn btn--ghost only-mobile" data-aller="aujourdhui.html?vue=liste">${icon("arrow-left")}Aujourd'hui</button>
      <button type="button" class="iconbtn only-desktop" aria-label="Fermer le détail" data-aller="aujourdhui.html?vue=liste">${icon("x")}</button>
      <button type="button" class="iconbtn" aria-label="Supprimer le todo" data-aller="supprime">${icon("trash")}</button>
    </header>
    <div class="detail__title" role="textbox" tabindex="0" aria-multiline="true" aria-label="Titre">${title}</div>
    <div class="states" role="radiogroup" aria-label="État">${STATES.map(([id, label]) => `<button type="button" role="radio" aria-checked="${state === id}" data-aller="${go[id]}">${id === "open" ? "" : icon(id === "waiting" ? "hourglass" : "check", "icon--sm")}${label}</button>`).join("")}</div>
    <div class="props">
      ${field("plan", "sun", "Prévu le", plan && late ? `${plan}, en retard` : plan, "date", late ? "is-late" : "")}
      ${field("due", "flag", "Échéance", due)}
      ${field("priority", "chevrons-up", "Priorité", prio(priority), priority ? `priorite-changer-${priority.toLowerCase()}` : "priorite")}
      <div class="prop">${icon("inbox")}<span class="prop__label">Espace</span>${spacePicker(space, space === "pro" ? { perso: "espace" } : { pro: "detail" })}</div>
      ${field("project", "folder", "Projet", project, "projet")}
    </div>
    ${noteField({ note, editing, write, read, title })}
    <p class="detail__foot">${state === "waiting" ? "En attente depuis aujourd'hui. " : ""}Noté ${noted}.</p>
  </section>`;
  const draw = (t, isLate) => row(t, { late: isLate, cls: t.title === title ? "row--active" : "" });
  // La liste se retrie dès que la priorité change : P0 en tête, P1 derrière l'autre P1, P2 avant le reste.
  const others = lateItems.filter((t) => t.title !== REPORT);
  const mine = { ...LATE.find((t) => t.title === REPORT), priority };
  const at = { P0: 0, P1: 1, P2: 1 }[priority] ?? others.length;
  const late2 = state === "waiting" || !lateItems.length ? others : [...others.slice(0, at), mine, ...others.slice(at)];
  const body = `${cols("Projet", "Prévu", "Échéance")}
    ${late2.length ? `<section class="group group--late" aria-label="En retard"><div class="group__head"><h2>En retard <span>${late2.length}</span></h2></div>${list(late2.map((t) => draw(t, true)))}</section>` : ""}
    <section class="group" aria-label="Aujourd'hui"><div class="group__head"><h2>Aujourd'hui <span>${todayItems.length}</span></h2></div>${list(todayItems.map((t) => draw(t, false)))}</section>`;
  const html = shell({ key, hidden, over, message, undo, escape, aside, body, current: "today", title: "Aujourd'hui", sub: "jeudi 14 janvier", count: late2.length + todayItems.length });
  return listKey ? html.replaceAll("aujourdhui.html?vue=liste", `aujourdhui.html?vue=${listKey}`).replaceAll("detail.html?vue=detail", key) : html;
}
const detailPriority = (current) => `${scrim(current ? `priorite-${current.toLowerCase()}` : "detail", "scrim--menu")}
  <div class="sheet sheet--menu sheet--detail" role="menu" aria-label="Priorité" style="--menu-top:16.25rem">
    <div class="sheet__head"><h2>Priorité</h2><p>Elle donne l'ordre dans chaque groupe.</p></div>
    ${priorityOptions(current, (p) => (p ? `priorite-${p.toLowerCase()}` : "detail"))}
  </div>`;
const detailProjects = `${scrim("detail", "scrim--menu")}
  <div class="sheet sheet--menu sheet--detail" role="menu" aria-label="Projet" style="--menu-top:21.75rem">
    <div class="sheet__head"><h2>Projet</h2><p>L'espace du projet devient celui du todo.</p></div>
    ${PROJECTS.map((p) => `<button type="button" class="option" role="menuitemradio" aria-checked="${p.name === "Budget 2027"}" data-aller="detail">${shape(p.space, p.name === "Budget 2027")}<span>${p.name}</span>${p.name === "Budget 2027" ? icon("check", "icon--sm") : ""}</button>`).join("\n")}
    <button type="button" class="option option--sep" role="menuitem" data-aller="detail">${icon("x")}<span>Sans projet</span></button>
  </div>`;
const detailPage = build("Détail d'un todo", "detail.html", [
  { key: "detail", label: "Détail" },
  { key: "liste-courte", label: "À côté d'une liste courte", list: "courte", lateItems: [], todayItems: TODAY.slice(0, 3), title: TODAY[1].title, space: "perso", project: "Vacances", plan: "jeu. 14 janvier", late: false, due: "mer. 20 janvier", priority: "P1", desktopOnly: true },
  { key: "liste-longue", label: "À côté d'une liste longue, note longue", list: "longue", todayItems: BUSY_TODAY, note: LONG, write: "note-longue-ecriture", desktopOnly: true },
  { key: "simple", label: "Titre seul, note vide", title: "Répondre à Karim sur les horaires du support", project: "", plan: "jeu. 14 janvier", late: false, note: "", noted: "hier", write: "note-vide" },
  { key: "note", label: "Note courte, en écriture", editing: true, escape: "detail" },
  { key: "note-vide", label: "Note vide, en écriture", title: "Répondre à Karim sur les horaires du support", project: "", plan: "jeu. 14 janvier", late: false, note: "", noted: "hier", editing: true, read: "simple", escape: "simple" },
  { key: "note-longue", label: "Note longue, lue", note: LONG, write: "note-longue-ecriture" },
  { key: "note-longue-ecriture", label: "Note longue, en écriture", note: LONG, editing: true, read: "note-longue", escape: "note-longue" },
  { key: "note-markdown", label: "Note avec tous les éléments mis en forme", note: ALL, write: "note-markdown-ecriture" },
  { key: "note-markdown-ecriture", label: "La même note, en écriture", note: ALL, editing: true, read: "note-markdown", escape: "note-markdown" },
  { key: "date", label: "Changer la date", menuOpen: "plan", escape: "detail", over: reportMenu("Prévu le", REPORT, "13rem", "detail").replaceAll('data-aller="liste"', 'data-aller="detail"').replace("sheet--menu", "sheet--menu sheet--detail") },
  { key: "priorite", label: "Choisir la priorité", menuOpen: "priority", escape: "detail", over: detailPriority("") },
  { key: "priorite-p0", label: "Priorité P0", priority: "P0", skip: true },
  { key: "priorite-p1", label: "Avec une priorité", priority: "P1" },
  { key: "priorite-p2", label: "Priorité P2", priority: "P2", skip: true },
  ...["P1", "P0", "P2"].map((p) => ({ key: `priorite-changer-${p.toLowerCase()}`, label: p === "P1" ? "Changer ou retirer la priorité" : `Changer la priorité ${p}`, priority: p, menuOpen: "priority", escape: `priorite-${p.toLowerCase()}`, over: detailPriority(p), skip: p !== "P1" })),
  { key: "projet", label: "Changer le projet", menuOpen: "project", escape: "detail", over: detailProjects },
  { key: "espace", label: "Espace changé", space: "perso", project: "", message: "Passé en Perso et sorti de Budget 2027" },
  { key: "attente", label: "Mis en attente", state: "waiting", late: false, message: "Mis en attente, à retrouver dans En attente" },
  { key: "long", label: "Contenu long", title: LONG_TITLE, project: "Refonte du site", plan: "lun. 18 janvier", late: false, due: "ven. 29 janvier", priority: "P0", note: LONG, noted: "le 12 décembre 2026", write: "long-ecriture" },
  { key: "long-ecriture", label: "Contenu long, note en écriture", title: LONG_TITLE, project: "Refonte du site", plan: "lun. 18 janvier", late: false, due: "ven. 29 janvier", priority: "P0", note: LONG, noted: "le 12 décembre 2026", editing: true, read: "long", escape: "long", skip: true },
  { key: "supprime", label: "Supprimé", deleted: true },
], (v) => (v.deleted
  ? shell({
    key: v.key, hidden: v.hidden, message: `Supprimé : ${REPORT}`, undo: "detail", current: "today", title: "Aujourd'hui", sub: "jeudi 14 janvier", count: 10,
    body: `${cols("Projet", "Prévu", "Échéance")}<section class="group group--late" aria-label="En retard"><div class="group__head"><h2>En retard <span>2</span></h2></div>${list(LATE.filter((t) => t.title !== REPORT).map((t) => row(t, { late: true })))}</section>
    <section class="group" aria-label="Aujourd'hui"><div class="group__head"><h2>Aujourd'hui <span>${TODAY.length}</span></h2></div>${list(TODAY.map((t) => row(t)))}</section>`,
  }).replaceAll('data-aller="liste"', 'data-aller="aujourdhui.html?vue=liste"')
  : detail(v)));

/* ---------------------------------------------------------------- Projets */

const SITE = "Refonte du site";
const COUNTS = { "Budget 2027": 3, [SITE]: 3, Recrutement: 1, Administratif: 2, "Travaux cuisine": 3, Vacances: 2 };
// Le nombre à faire de chaque projet, pour chaque filtre par priorité.
const PRIORITY_COUNTS = { P0: { "Budget 2027": 1 }, P1: { [SITE]: 1, Vacances: 1 }, P2: { "Travaux cuisine": 1 } };
const ARCHIVED = [{ name: "Salon de printemps", space: "pro", left: 1 }, { name: "Déménagement", space: "perso", left: 0 }];
const projectRow = (p, right, to) => `<li><button type="button" class="option option--project" data-aller="${to}">${shape(p.space)}<span>${p.name}</span><span class="option__end num">${right}</span>${icon("chevron-right", "icon--sm")}</button></li>`;
const newButton = `<button type="button" class="btn btn--outline btn--start" data-aller="nouveau">${icon("plus", "icon--sm")}Nouveau projet</button>`;
function projects({ key, hidden, over, message, escape, space = "tout", priorities = [], items = PROJECTS, archived = ARCHIVED, open = false, empty, gone, undo }) {
  const left = (name) => (priorities.length ? priorities.reduce((n, p) => n + (PRIORITY_COUNTS[p][name] ?? 0), 0) : COUNTS[name]);
  const what = { 0: "à faire", 1: `${priorities[0]} à faire`, 2: `${priorities.join(" ou ")} à faire`, 3: "avec priorité" }[priorities.length];
  const body = `<div class="settings">${empty ? emptyState(empty) : `${newButton}
    ${["pro", "perso"].filter((s) => space === "tout" || s === space).map((s) => `<section><h2>${SPACES[s]}</h2><ul>${items.filter((p) => p.space === s).map((p) => projectRow(p, left(p.name) ? `${left(p.name)} ${what}` : "", priorities.length ? `projet-${filterKey("tout", priorities)}` : "projet")).join("\n")}</ul></section>`).join("\n")}
    <section><button type="button" class="fold" aria-expanded="${open}" data-aller="${open ? "liste" : "archives"}"><h2>Archivés <span>${archived.length}</span></h2>${icon(open ? "chevron-down" : "chevron-right", "icon--sm")}</button>
      ${open ? `<ul>${archived.map((p) => `<li class="device">${shape(p.space)}<div><b>${p.name}</b><p>${p.left ? `${plural(p.left)} encore à faire` : "Rien à faire"}</p></div><button type="button" class="btn btn--outline" aria-label="Désarchiver ${p.name}" data-aller="liste">Désarchiver</button></li>`).join("\n")}</ul>` : ""}</section>`}</div>`;
  return shell({ key, hidden, over, message, escape, space, priorities, current: "projects", title: "Projets", body, gone, undo });
}
const OPEN = [
  { title: "Relancer l'imprimeur pour le devis", space: "pro", plan: "lun. 11", due: "ven. 15", late: true },
  { title: "Valider les maquettes de la page d'accueil", space: "pro", plan: "aujourd'hui", due: "lun. 18", note: true },
  { title: "Préparer la revue de projet", space: "pro", plan: "lun. 8 fév.", due: "ven. 12 fév." },
];
const WAIT = [{ title: "Retour de Nadia sur le calendrier", space: "pro", waiting: true }];
const FINISHED = [{ ...DONE[0], project: "", on: "aujourd'hui" }, { title: "Corriger la page de contact", space: "pro", on: "hier" }];
function project({ key, hidden, over, message, undo = "projet", escape = "liste", bare = false, menuOpen = false, name = SITE, priorities = [] }) {
  const [open, wait, finished] = [OPEN, WAIT, FINISHED].map((items) => items.filter(isShown("tout", priorities)));
  const masked = OPEN.length + WAIT.length + FINISHED.length - open.length - wait.length - finished.length;
  const section = (title, rows) => rows.length && `<section class="group" aria-label="${title}"><div class="group__head"><h2>${title} <span>${rows.length}</span></h2></div>${list(rows)}</section>`;
  const nothing = !open.length && !wait.length && !finished.length;
  const body = nothing
    ? emptyState({ title: `${noneOf(priorities)} dans ce projet`, text: `${plural(masked)} sont ${maskedText(masked)}`, action: `<button type="button" class="btn btn--outline" data-aller="projet">Tout afficher</button>` })
    : bare
    ? emptyState({ title: "Aucun todo dans ce projet", text: "Ajoutez-en un ici : il sera rangé dans le projet, sans date.", action: `<button type="button" class="btn btn--outline" data-aller="saisie.html?vue=projet">Ajouter un todo</button>` })
    : `${cols("", "Prévu ou fait", "Échéance")}
    ${[section("À faire", open.map((t) => row(t, { late: t.late, quick: null, menu: false, checkTo: "projet" }))),
    section("En attente", wait.map((t) => row(t, { quick: ["Reprendre", "projet"], always: true, menu: false, checkTo: "projet" }))),
    section("Terminés", finished.map((t) => row(t, { done: true, cls: "row--history", checkTo: "projet", extra: `<span class="m-plan">${icon("circle-check")}<span class="sr">Fait</span> ${t.on}</span>` })))].filter(Boolean).join("\n")}
    ${maskedHint(masked, priorities.length === 3 ? "sans priorité" : "").replace('data-aller="liste"', 'data-aller="projet"')}`;
  const header = `<header class="top top--project"><button type="button" class="iconbtn only-mobile" aria-label="Retour aux projets" data-aller="liste">${icon("arrow-left")}</button><h1>${shape("pro", true)}${name}</h1>
      <button type="button" class="iconbtn" aria-label="Actions du projet" aria-haspopup="menu" aria-expanded="${menuOpen}" data-aller="menu">${icon("ellipsis")}</button></header>`;
  return shell({ key, hidden, over, message, undo, escape, header, body, current: name, priorities, noFilter: true })
    .replace(/data-aller="([\w-]+)" data-niveau/g, (_, key) => `data-aller="${key === "liste" ? "projet" : `projet-${key}`}" data-niveau`);
}
const projectMenu = `${scrim("projet", "scrim--menu")}
  <div class="sheet sheet--menu" role="menu" aria-label="Actions du projet" style="--menu-top:3rem">
    <div class="sheet__head"><h2>${SITE}</h2><p>3 todos à faire, 1 en attente</p></div>
    <button type="button" class="option" role="menuitem" data-aller="modifier">${icon("pencil")}<span>Renommer ou changer d'espace</span></button>
    <button type="button" class="option" role="menuitem" data-aller="archiver">${icon("archive")}<span>Archiver</span></button>
    <button type="button" class="option option--sep option--danger" role="menuitem" data-aller="supprimer">${icon("trash")}<span>Supprimer</span></button>
  </div>`;
const projectForm = ({ title, name = "", action, back, to, help, error = "" }) => `${scrim(back)}
  <div class="sheet dialog" role="dialog" aria-modal="true" aria-label="${title}">
    <h2>${title}</h2>
    <label class="field"><span>Nom</span><input class="input" value="${name}" ${error ? `aria-invalid="true"` : ""}></label>
    ${error ? `<p class="field__error" role="alert">${icon("triangle-exclamation-point", "icon--sm")}${error}</p>` : ""}
    <div class="field"><span>Espace</span>${spacePicker("pro")}</div>
    <p>${help}</p>
    <div class="dialog__acts"><button type="button" class="btn btn--outline" data-aller="${back}">Annuler</button><button type="button" class="btn btn--primary" ${name && !error ? `data-aller="${to}"` : "disabled"}>${action}</button></div>
  </div>`;
const CREATE_HELP = "Les todos rangés dans un projet prennent son espace.";
const without = PROJECTS.filter((p) => p.name !== SITE);
const projectsPage = build("Projets", "projets.html", [
  { key: "liste", label: "Liste" },
  { key: "pro", label: "Filtre Pro", space: "pro", skip: true },
  { key: "perso", label: "Filtre Perso", space: "perso", skip: true },
  ...["tout", "pro", "perso"].flatMap((space) => FILTERS.map((priorities) => ({ key: filterKey(space, priorities), label: `Filtre ${filterKey(space, priorities)}`, space, priorities, skip: true }))).map((v) => (v.key === "p0-p1" ? { ...v, label: "Filtre P0 et P1", skip: false } : v)),
  { key: "nouveau", label: "Nouveau projet", escape: "liste", over: projectForm({ title: "Nouveau projet", action: "Créer", back: "liste", to: "neuf", help: CREATE_HELP }) },
  { key: "existe", label: "Nom déjà pris", escape: "liste", over: projectForm({ title: "Nouveau projet", name: "Recrutement", action: "Créer", back: "liste", to: "neuf", help: CREATE_HELP, error: "Un projet Pro porte déjà ce nom." }) },
  { key: "projet", label: "Un projet", one: true },
  ...FILTERS.map((priorities) => ({ key: `projet-${filterKey("tout", priorities)}`, one: true, priorities })).map((v) => ({ ...v, label: v.key === "projet-p0-p1" ? "Un projet, filtre P0 et P1" : v.key, skip: v.key !== "projet-p0-p1" })),
  { key: "neuf", label: "Projet sans todo", one: true, bare: true, name: "Recrutement" },
  { key: "menu", label: "Actions du projet", one: true, menuOpen: true, escape: "projet", over: projectMenu },
  { key: "modifier", label: "Renommer, changer d'espace", one: true, escape: "projet", over: projectForm({ title: "Modifier le projet", name: SITE, action: "Enregistrer", back: "projet", to: "projet", help: "Si vous changez l'espace, ses todos suivent." }) },
  { key: "archiver", label: "Archiver", one: true, escape: "projet", over: confirm({ title: "Archiver Refonte du site ?", text: "Il lui reste 3 todos à faire et 1 en attente. Ils resteront visibles dans Aujourd'hui, À venir, En attente et la recherche.", action: "Archiver", danger: false, to: "archive", back: "projet" }) },
  { key: "archive", label: "Archivé", gone: SITE, undo: "projet", items: without, archived: [{ name: SITE, space: "pro", left: 3 }, ...ARCHIVED], message: `${SITE} est archivé` },
  { key: "archives", label: "Projets archivés", open: true },
  { key: "supprimer", label: "Supprimer", one: true, escape: "projet", over: confirm({ title: "Supprimer Refonte du site ?", text: "Ses 6 todos ne sont pas supprimés. Ils restent en Pro, sans projet.", action: "Supprimer le projet", to: "supprime", back: "projet" }) },
  { key: "supprime", label: "Supprimé", gone: SITE, undo: "projet", items: without, message: `${SITE} est supprimé` },
  { key: "vide", label: "Vide", empty: { title: "Aucun projet", text: "Un projet regroupe des todos Pro ou Perso. Il est facultatif : un todo peut vivre sans.", action: `<button type="button" class="btn btn--primary" data-aller="nouveau">${icon("plus", "icon--sm")}Nouveau projet</button>` } },
], (v) => (v.one ? project(v) : projects(v)));

/* --------------------------------------------------------------- Conflits */

const version = (title, when, lines, action, to = "resolu") => `<div class="version"><h3>${title}</h3><p class="version__when">${when}</p>
      <dl>${lines.map(([label, value, differs]) => `<div${differs ? ` class="is-different"` : ""}><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
      <button type="button" class="btn btn--outline" data-aller="${to}">${action}</button></div>`;
const CONFLICTS = [
  {
    kind: "Todo modifié deux fois", space: "perso", title: "Choisir le carrelage",
    versions: [
      version("Version en place", "Modifiée hier à 19:42", [["Titre", "Choisir le carrelage"], ["Note", "Magasin ouvert jusqu'à 19 h.", true], ["Prévu le", "sam. 16 janvier", true]], "Garder celle-ci"),
      version("Version mise de côté", "Modifiée hier à 18:05", [["Titre", "Choisir le carrelage"], ["Note", "Demander un échantillon du gris clair.", true], ["Prévu le", "sam. 23 janvier", true]], "Garder celle-ci"),
    ],
    both: "Garder les deux todos",
  },
  {
    kind: "Todo supprimé d'un côté, modifié de l'autre", space: "pro", title: "Commander les badges",
    versions: [version("Version conservée", "Modifiée mardi 12 à 11:20", [["Titre", "Commander les badges"], ["Note", "Il en faut 12, pas 10.", true], ["Projet", "Recrutement"]], "Garder le todo")],
    remove: "Supprimer le todo",
  },
  {
    kind: "Projet renommé deux fois", space: "perso", title: "Vacances",
    versions: [
      version("Version en place", "Modifiée lundi 11 à 21:10", [["Nom", "Vacances", true]], "Garder ce nom"),
      version("Version mise de côté", "Modifiée lundi 11 à 20:48", [["Nom", "Vacances d'été", true]], "Garder ce nom"),
    ],
    both: "Garder les deux projets",
    help: "Les todos sont dans le projet en place et y restent.",
  },
];
function conflicts({ key, hidden, items = CONFLICTS, message, empty }) {
  const body = empty ? emptyState(empty) : `<p class="hint">Deux appareils ont modifié la même chose sans se voir. Rien n'a été écrasé : choisissez quoi garder, quand vous voulez.</p>
    <div class="conflicts">${items.map((c) => `<section class="conflict" aria-label="${c.kind} : ${c.title}"><h2>${shape(c.space, true)}${c.title}</h2><p class="conflict__kind">${c.kind}${c.help ? `. ${c.help}` : ""}</p>
      <div class="versions">${c.versions.join("")}</div>
      <button type="button" class="btn btn--ghost btn--start" data-aller="resolu">${c.both || c.remove}</button></section>`).join("\n")}</div>`;
  return shell({ key, hidden, message, current: "conflicts", title: "Conflits à trier", body, conflicts: empty ? 0 : items.length, noFilter: true });
}
const conflictsPage = build("Conflits", "conflits.html", [
  { key: "liste", label: "Liste" },
  { key: "resolu", label: "Trié", items: CONFLICTS.slice(1), message: "Version gardée : Choisir le carrelage" },
  { key: "vide", label: "Rien à trier", items: [], empty: { full: true, title: "Rien à trier", text: "Si deux appareils modifient la même chose sans se voir, les deux versions s'affichent ici." } },
  { key: "entree", label: "Compteur sur les autres écrans", entry: true },
], (v) => (v.entry
  ? shell({ key: v.key, hidden: v.hidden, conflicts: 3, current: "today", title: "Aujourd'hui", sub: "jeudi 14 janvier", body: `${cols("Projet", "Prévu", "Échéance")}<section class="group group--late" aria-label="En retard"><div class="group__head"><h2>En retard <span>3</span></h2></div>${list(LATE.map((t) => row(t, { late: true })))}</section><section class="group" aria-label="Aujourd'hui"><div class="group__head"><h2>Aujourd'hui <span>${TODAY.length}</span></h2></div>${list(TODAY.map((t) => row(t)))}</section>` })
  : conflicts(v)));

export const MANAGE_PAGES = [detailPage, projectsPage, conflictsPage];
