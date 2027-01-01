/*
 * Commun à toutes les pages : données fictives, composants, coque et panneaux.
 * Date de référence : jeudi 14 janvier 2027.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ICONS } from "./icons.mjs";

export const OUT = fileURLToPath(new URL("../mockups/", import.meta.url));
export const write = (name, html) => writeFileSync(OUT + name, html.replace(/(\p{L})'(?=\p{L})/gu, "$1’").replace(/[ \t]+$/gm, "").replace(/\n{2,}/g, "\n"));
export const icon = (name, cls = "") => {
  if (!ICONS[name]) throw new Error(`icône inconnue : ${name}`);
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;
};
export const SPRITE = `<svg hidden>${Object.entries(ICONS).map(([n, d]) => `<symbol id="i-${n}" viewBox="0 0 24 24">${d}</symbol>`).join("")}</svg>`;
export const shape = (space, on = false) => `<span class="shape shape--${space}${on ? " shape--on" : ""}" aria-hidden="true"></span>`;
export const plural = (n, word = "todo") => `${n} ${word}${n > 1 ? "s" : ""}`;
export const SPACES = { pro: "Pro", perso: "Perso" };

/* ------------------------------------------------------------------ Données */

export const PROJECTS = [
  { name: "Budget 2027", space: "pro" },
  { name: "Refonte du site", space: "pro" },
  { name: "Recrutement", space: "pro" },
  { name: "Administratif", space: "perso" },
  { name: "Travaux cuisine", space: "perso" },
  { name: "Vacances", space: "perso" },
];
export const DENTIST = "Prendre rendez-vous chez le dentiste";
export const TRAIN = "Réserver les billets de train de février";
// Priorité par titre, pour qu'un todo ait la même sur toutes les pages. Les listes sont écrites déjà triées.
const PRIORITY = {
  "Relancer l'imprimeur pour le devis": "P1",
  "Envoyer la version 2 du budget à Nadia": "P0",
  "Réserver les billets de train de février": "P1",
  "Rappeler le plombier": "P2",
};
export const LATE = [
  { title: "Relancer l'imprimeur pour le devis", space: "pro", project: "Refonte du site", plan: "lun. 11", due: "ven. 15" },
  { title: DENTIST, space: "perso", plan: "mar. 12" },
  { title: "Relire le compte rendu du comité", space: "pro", project: "Budget 2027", plan: "mer. 13" },
];
export const TODAY = [
  { title: "Envoyer la version 2 du budget à Nadia", space: "pro", project: "Budget 2027", due: "aujourd'hui" },
  { title: TRAIN, space: "perso", project: "Vacances", due: "mer. 20", note: true },
  { title: "Rappeler le plombier", space: "perso", project: "Travaux cuisine" },
  { title: "Payer la cantine", space: "perso", project: "Administratif", due: "aujourd'hui" },
  { title: "Valider les maquettes de la page d'accueil", space: "pro", project: "Refonte du site", due: "lun. 18", note: true },
  { title: "Préparer l'ordre du jour de lundi", space: "pro" },
  { title: "Répondre à Karim sur les horaires du support", space: "pro" },
  { title: "Acheter une ampoule pour l'entrée", space: "perso" },
];
export const DONE = [
  { title: "Confirmer la salle pour l'atelier", space: "pro", project: "Refonte du site" },
  { title: "Déposer le colis", space: "perso" },
  { title: "Publier l'annonce du poste de développeur", space: "pro", project: "Recrutement" },
];
// Une vraie grosse journée, pour juger une liste longue.
const todo = (title, space, project = "", due = "") => ({ title, space, project, due });
export const BUSY_TODAY = [
  ...TODAY,
  todo("Mettre à jour le planning des congés de l'équipe", "pro", "Recrutement", "ven. 22"),
  todo("Relire l'annonce du poste de comptable", "pro", "Recrutement"),
  todo("Commander les étagères du placard", "perso", "Travaux cuisine", "sam. 23"),
  todo("Appeler la mairie pour le renouvellement du passeport", "perso", "Administratif", "jeu. 28"),
  todo("Chiffrer l'hébergement du nouveau site", "pro", "Refonte du site", "mar. 19"),
  todo("Envoyer le compte rendu de la réunion de mardi", "pro", "Budget 2027"),
  todo("Choisir une date pour l'atelier de février", "pro"),
  todo("Comparer les locations près de la mer", "perso", "Vacances", "dim. 31"),
  todo("Corriger les liens cassés de la page Services", "pro", "Refonte du site"),
  todo("Rendre les livres à la bibliothèque", "perso"),
  todo("Vérifier les factures en attente de paiement", "pro", "Budget 2027", "lun. 25"),
  todo("Prendre des nouvelles de Paul", "perso"),
  todo("Demander les accès à l'outil de statistiques", "pro", "Refonte du site"),
  todo("Inscrire Inès au cours de natation", "perso", "", "ven. 29"),
  todo("Préparer les questions de l'entretien de jeudi", "pro", "Recrutement", "jeu. 21"),
  todo("Mesurer le plan de travail", "perso", "Travaux cuisine"),
  todo("Classer les reçus de décembre", "perso", "Administratif"),
  todo("Répondre à l'enquête du service informatique", "pro"),
];
export const INBOX = { tout: 4, pro: 1, perso: 3 };
export const WAITING = { tout: 3, pro: 2, perso: 1 };

/* -------------------------------------------------------------- Composants */

export const check = (t, done, attrs = "") => `<button type="button" class="check check--${t.space}${t.waiting && !done ? " check--waiting" : ""}" role="checkbox" aria-checked="${done}" aria-label="${plain(t.title)} (${SPACES[t.space]}${t.waiting && !done ? ", en attente" : ""})" ${attrs}><span>${icon(t.waiting && !done ? "hourglass" : "check")}</span></button>`;
// La priorité, devant le titre : du texte, sans couleur. Rien quand il n'y en a pas.
export const prio = (p) => (p ? `<span class="prio prio--${p.toLowerCase()}"><span class="sr">Priorité </span>${p}</span>` : "");
export const priorityOf = (t) => t.priority ?? PRIORITY[t.title] ?? "";
export const PRIORITIES = [["P0", "En premier"], ["P1", "Après les P0"], ["P2", "Après les P1"], ["", "Sans priorité"]];
// Une seule liste pour choisir, changer et retirer. `to` : écran de chaque choix.
export const priorityOptions = (current, to, role = "menuitemradio") => PRIORITIES.map(([p, text]) => `<button type="button" class="option${p ? "" : " option--sep"}" role="${role}" aria-checked="${p === current}" data-aller="${to(p)}">${p ? prio(p) : icon("x", "option__none")}<span>${text}</span>${p === current ? icon("check", "icon--sm") : ""}</button>`).join("\n");
export const plain = (html) => html.replace(/<[^>]+>/g, "");

// L'icône de note reste collée au dernier mot : jamais seule sur sa ligne.
export const withNote = (title) => title.replace(/\S+$/, (last) => `<span class="keep">${last}${icon("sticky-note", "icon--sm")}</span><span class="sr">, avec une note</span>`);

// Une information sous le titre sur mobile, dans sa colonne sur desktop : plan, due ou project.
export const meta = (col, ic, sr, text, tone = "") => `<span class="m-${col} ${tone}">${icon(ic)}<span class="sr">${sr}</span> ${text}</span>`;

// `extra` : informations propres à l'écran, avant celles du todo. `quick` : action directe,
// [libellé, écran] ; `always` la garde aussi sur mobile. `menu` : false retire le bouton calendrier.
export function row(t, { late = false, done = false, cls = "", menuOpen = false, extra = "", quick = late ? ["Demain", "reporte"] : null, always = false, menu = "report", checkTo = done ? "liste" : "coche", under = "" } = {}) {
  const info = [
    extra,
    t.plan && meta("plan", "sun", "Prévu", t.plan, late ? "is-late" : ""),
    t.due && meta("due", "flag", "Échéance", t.due, t.due === "aujourd'hui" ? "is-due" : ""),
    t.project && meta("project", "folder", "Projet", t.project),
  ].filter(Boolean).join("");
  const name = plain(t.title);
  const acts = !quick && (done || !menu) ? "" : `<div class="row__acts">
        ${quick ? `<button type="button" class="row__quick${always ? " row__quick--always" : ""}" aria-label="${quick[0]} : ${name}" data-aller="${quick[1]}">${quick[0]}</button>` : ""}
        ${menu && !done ? `<button type="button" class="iconbtn" aria-label="Reporter : ${name}" aria-haspopup="menu" aria-expanded="${menuOpen}" data-aller="${menu}">${icon("calendar-arrow-down")}</button>` : ""}
      </div>`;
  return `<div class="row${done ? " row--done" : ""}${menuOpen ? " row--active" : ""} ${cls}">
      ${check(t, done, `data-aller="${checkTo}"`)}
      <div class="row__open"><button type="button" class="row__title" data-aller="detail.html?vue=detail">${prio(priorityOf(t))}${t.note ? withNote(t.title) : t.title}</button>${info ? `<div class="row__meta">${info}</div>` : ""}${under}</div>
      ${acts}
    </div>`;
}
export const list = (items) => `<ul>${items.map((r) => `<li>${r}</li>`).join("\n")}</ul>`;

// Les deux filtres : l'espace, un seul à la fois, puis les priorités, une ou plusieurs.
// `priorities` : liste triée, vide pour « Tout ». `only` : la priorité seule, dans un projet, où l'espace est déjà connu.
const LEVELS = ["P0", "P1", "P2"];
export const FILTERS = [["P0"], ["P1"], ["P2"], ["P0", "P1"], ["P0", "P2"], ["P1", "P2"], LEVELS];
export const filterKey = (space, priorities = []) => [space === "tout" ? "" : space, ...priorities].filter(Boolean).join("-").toLowerCase() || "liste";
const toggled = (priorities, p) => LEVELS.filter((x) => (x === p) !== priorities.includes(x));
export const filter = (space, priorities = [], only = false) => `<div class="filters${only ? " filters--only" : ""}">${only ? "" : `<div class="filter" role="group" aria-label="Espace affiché">
      ${["tout", "pro", "perso"].map((s) => `<button type="button" aria-pressed="${space === s}" ${s === "tout" ? `aria-label="Tout, Pro et Perso"` : ""} data-aller="${filterKey(s, priorities)}">${s === "tout" ? "Tout" : shape(s, space === s) + SPACES[s]}</button>`).join("\n")}
    </div>`}
    <div class="levels" role="group" aria-label="Priorités affichées">
      <button type="button" aria-pressed="${!priorities.length}" aria-label="Tout, avec ou sans priorité" data-aller="${filterKey(space)}" data-niveau>Tout</button>
      ${LEVELS.map((p) => `<button type="button" aria-pressed="${priorities.includes(p)}" data-aller="${filterKey(space, toggled(priorities, p))}" data-niveau>${prio(p)}</button>`).join("\n")}
    </div></div>`;
// Ce que les filtres laissent voir.
export const isShown = (space, priorities = []) => (t) => (space === "tout" || t.space === space) && (!priorities.length || priorities.includes(priorityOf(t)));
// « P0 ni P1 », « P0 et P1 ». Les trois ensemble : « todo avec priorité », à ne pas confondre avec « Tout ».
export const noneOf = (priorities) => (priorities.length === 3 ? "Aucun todo avec priorité" : `Aucun ${priorities.join(" ni ")}`);

const SCREENS = {
  today: { label: "Aujourd'hui", short: "Aujourd'hui", ic: "sun", to: "aujourdhui.html?vue=liste", count: () => 11 },
  inbox: { label: "Boîte de réception", short: "Boîte", ic: "inbox", to: "boite.html?vue=liste", count: (space) => INBOX[space] },
  upcoming: { label: "À venir", short: "À venir", ic: "calendar-days", to: "a-venir.html?vue=liste" },
  waiting: { label: "En attente", ic: "hourglass", to: "en-attente.html?vue=liste", count: (space) => WAITING[space] },
  done: { label: "Terminés", ic: "circle-check", to: "termines.html?vue=liste" },
};
// Aucun todo fictif de la boîte ni d'En attente n'a de priorité : leurs compteurs disparaissent avec le filtre.
const countOf = (id, space, current, count, priorities = []) => (id === current && count !== undefined ? count : id === "today" ? [...LATE, ...TODAY].filter(isShown(space, priorities)).length : priorities.length ? 0 : SCREENS[id].count?.(space));

export const sidebar = (space, current, count, conflicts = 0, gone = "", priorities = []) => {
  const item = (id) => `<a href="#" ${id === current ? `aria-current="page"` : ""} data-aller="${SCREENS[id].to}">${icon(SCREENS[id].ic)}<span>${SCREENS[id].label}</span>${countOf(id, space, current, count, priorities) ? `<b>${countOf(id, space, current, count, priorities)}</b>` : ""}</a>`;
  const projects = PROJECTS.filter((p) => p.name !== gone && (space === "tout" || p.space === space));
  return `<div class="side">
    <div class="brand"><i>${shape("pro")}${shape("perso", true)}</i>Todo</div>
    <button type="button" class="btn btn--primary" data-aller="saisie.html?vue=vide">${icon("plus", "icon--sm")}Ajouter un todo<kbd>N</kbd></button>
    ${filter(space, priorities)}
    <nav class="nav" aria-label="Écrans">
      ${Object.keys(SCREENS).map(item).join("\n")}
      ${conflicts ? `<a href="#" class="nav__conflict" ${current === "conflicts" ? `aria-current="page"` : ""} data-aller="conflits.html?vue=liste">${icon("copy")}<span>Conflits à trier</span><b>${conflicts}</b></a>` : ""}
    </nav>
    <nav class="nav" aria-label="Projets"><a href="#" ${current === "projects" ? `aria-current="page"` : ""} data-aller="projets.html?vue=liste">${icon("folder")}<span>Projets</span></a>
      ${projects.map((p) => `<a href="#" class="nav__project" ${current === p.name ? `aria-current="page"` : ""} data-aller="projets.html?vue=projet">${shape(p.space)}<span>${p.name}</span></a>`).join("\n")}
    </nav>
    <div class="side__foot">
      <p class="sync sync--ok">${icon("cloud-check")}À jour</p>
      <p class="sync sync--off">${icon("cloud-off")}Hors ligne, 2 à envoyer</p>
      <nav class="nav" aria-label="Compte"><a href="#" ${current === "settings" ? `aria-current="page"` : ""} data-aller="reglages.html?vue=compte">${icon("settings")}<span>Réglages</span></a></nav>
    </div>
  </div>`;
};

// En attente et Terminés sont derrière l'onglet « Plus », qui devient alors l'onglet courant.
export const dock = (space, current, count, priorities = []) => {
  const tab = (label, ic, n, on, to) => `<a href="#" ${on ? `aria-current="page"` : ""} ${to ? `data-aller="${to}"` : ""}>${icon(ic)}${label}${n ? `<b>${n}<span class="sr"> todos</span></b>` : ""}</a>`;
  const screenTab = (id) => tab(SCREENS[id].short, SCREENS[id].ic, countOf(id, space, current, count, priorities), id === current, SCREENS[id].to);
  return `<div class="dock only-mobile">
    <button type="button" class="addbar" data-aller="saisie.html?vue=vide">${icon("plus")}Ajouter un todo</button>
    <nav class="tabs" aria-label="Écrans">
      ${["today", "inbox", "upcoming"].map(screenTab).join("")}${tab("Projets", "folder", 0, current === "projects" || PROJECTS.some((p) => p.name === current), "projets.html?vue=liste")}${tab("Plus", "ellipsis", 0, ["waiting", "done", "settings", "conflicts"].includes(current), "aujourdhui.html?vue=plus")}
    </nav>
  </div>`;
};

// La coque d'un écran. `over` : panneau posé par-dessus, le fond devient inerte. `aside` : détail,
// à côté de la liste sur desktop, à sa place sur mobile. `conflicts` : nombre de conflits à trier. `gone` : projet retiré de la barre latérale.
export function shell({ key, current, space = "tout", title, sub = "", count, body, message = "", over = "", hidden = true, escape = "", header = "", noDock = false, aside = "", undo, conflicts = 0, noFilter = false, gone = "", priorities = [], centered = false }) {
  return `<div data-ecran="${key}" ${hidden ? "hidden" : ""} data-nouveau="saisie.html?vue=vide" ${escape ? `data-echap="${escape}"` : ""}>
  <div class="app${aside ? " app--split" : ""}${centered ? " app--centered" : ""}" ${over ? "inert" : ""}>
  ${sidebar(space, current, count, conflicts, gone, priorities)}
  <main class="main">
    ${header || `<header class="top"><h1>${title}${sub ? ` <span>${sub}</span>` : ""}</h1>
      <button type="button" class="iconbtn only-mobile" aria-label="Rechercher" data-aller="recherche.html?vue=ouverte">${icon("search")}</button>
      <button type="button" class="search only-desktop" data-aller="recherche.html?vue=ouverte">${icon("search", "icon--sm")}<span>Rechercher</span><kbd>/</kbd></button>
    </header>`}
    <p class="offline only-mobile">${icon("cloud-off", "icon--sm")}Hors ligne. 2 modifications à envoyer.</p>
    ${conflicts && current !== "conflicts" ? `<a href="#" class="notice only-mobile" data-aller="conflits.html?vue=liste">${icon("copy", "icon--sm")}<span>${plural(conflicts, "conflit")} à trier</span>${icon("chevron-right", "icon--sm")}</a>` : ""}
    ${noFilter && !priorities.length ? "" : `<div class="toolbar only-mobile">${filter(space, priorities, noFilter)}</div>`}
    ${body}
  </main>
  ${aside}
  ${noDock || aside ? "" : dock(space, current, count, priorities)}
  </div>
  ${message ? toast(message, undo) : ""}
  ${over}
</div>`;
}

export const emptyState = ({ title, text, action = "", full = false }) => `<section class="empty"><div class="empty__mark">${shape("pro", full)}${shape("perso", full)}</div><h2>${title}</h2><p>${text}</p>${action}</section>`;
export const cols = (...names) => `<div class="cols only-desktop" aria-hidden="true"><span>Todo</span>${names.map((n) => `<span>${n}</span>`).join("")}</div>`;
// La même phrase sous la liste et dans l'écran vide : combien, dont en retard, et par combien de filtres.
export const maskedText = (n, late, both) => `${n > 1 ? "masqués" : "masqué"} par ${both ? "les filtres" : "le filtre"}${late ? `, dont ${late} en retard` : ""}.`;
export const maskedHint = (n, other, word = "todo", late = 0, both = false) => (n ? `<p class="hint">${plural(n, word)}${other ? ` ${SPACES[other] ?? other}` : ""} ${maskedText(n, late, both)} <a href="#" class="link" data-aller="liste">Tout afficher</a></p>` : "");
export const vues = (views) => views.map((v) => `${v.key}:${v.label}`).join("|");

// `undo` : écran où mène « Annuler » ; null quand le geste ne s'annule pas.
export const toast = (text, undo = "liste") => `<div class="toast" role="status"><span>${text}</span>${undo ? `<button type="button" data-aller="${undo}">Annuler</button><kbd class="only-desktop">Z</kbd>` : ""}</div>`;

export const doneGroup = (items, open) => `<section class="group" aria-label="Faits aujourd'hui">
      <div class="group__head"><button type="button" class="fold" aria-expanded="${open}" data-aller="${open ? "liste" : "faits"}"><h2>Faits aujourd'hui <span>${items.length}</span></h2>${icon(open ? "chevron-down" : "chevron-right", "icon--sm")}</button></div>
      ${open ? list(items.map((t) => row(t, { done: true }))) : ""}
    </section>`;

/* ------------------------------------------------------------------ Panneaux */

export const scrim = (to, cls = "") => `<button type="button" class="scrim ${cls}" aria-label="Fermer" data-aller="${to}"></button>`;

// Dans la maquette, seul « Demain » répond : il mène à l'écran `result`.
export const reportMenu = (title, sub, top, result, last = `<button type="button" class="option option--sep" role="menuitem">${icon("calendar-x-2")}<span>Retirer la date</span></button>`) => `${scrim("liste", "scrim--menu")}
  <div class="sheet sheet--menu" role="menu" aria-label="${title}" style="--menu-top:${top}">
    <div class="sheet__head"><h2>${title}</h2><p>${sub}</p></div>
    ${[
      ["sun", "Aujourd'hui", "jeu. 14"],
      ["calendar-arrow-down", "Demain", "ven. 15"],
      ["calendar-days", "Semaine prochaine", "lun. 18"],
      ["calendar-plus", "Choisir une date", ""],
    ].map(([ic, label, end]) => `<button type="button" class="option" role="menuitem" ${label === "Demain" ? `data-aller="${result}"` : ""}>${icon(ic)}<span>${label}</span><span class="option__end num">${end}</span></button>`).join("\n")}
    ${last}
  </div>`;

export const plusSheet = `${scrim("liste")}
  <nav class="sheet only-mobile" aria-label="Plus d'écrans">
    ${[["hourglass", "En attente", WAITING.tout, "en-attente.html?vue=liste"], ["circle-check", "Terminés", "", "termines.html?vue=liste"], ["settings", "Réglages", "", "reglages.html?vue=compte"]].map(([ic, label, n, to]) => `<a href="#" class="option" ${to ? `data-aller="${to}"` : ""}>${icon(ic)}<span>${label}</span><span class="option__end num">${n}</span></a>`).join("\n")}
    <p class="option option--sep">${icon("cloud-check")}<span>À jour</span></p>
  </nav>`;

export const keyboard = `<div class="under keys" aria-hidden="true">${["azertyuiop", "qsdfghjklm", "wxcvbn'"].map((r) => `<div>${[...r].map((k) => `<i>${k}</i>`).join("")}</div>`).join("")}<div><i class="sp">espace</i><i class="go">envoyer</i></div></div>`;

export const calendar = `<div class="under"><div class="cal">
    <div class="cal__head"><button type="button" class="iconbtn" aria-label="Mois précédent">${icon("chevron-right")}</button>Janvier 2027<button type="button" class="iconbtn" aria-label="Mois suivant">${icon("chevron-right")}</button></div>
    <div class="cal__grid">${["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map((d) => `<abbr>${d}</abbr>`).join("")}${"<span></span>".repeat(4)}${Array.from({ length: 31 }, (_, i) => i + 1).map((d) => `<button type="button" class="num${d === 14 ? " is-today" : ""}" aria-pressed="${d === 21}" ${d < 14 ? "disabled" : ""}>${d}</button>`).join("")}</div>
  </div></div>`;

export const projectPicker = `<div class="under" role="listbox" aria-label="Projet">
    <button type="button" class="option" role="option" aria-checked="false" data-aller="titre">${icon("x")}<span>Sans projet</span></button>
    ${["pro", "perso"].map((s) => `<h3>${SPACES[s]}</h3>${PROJECTS.filter((p) => p.space === s).map((p) => `<button type="button" class="option" role="option" aria-checked="${p.name === "Budget 2027"}" data-aller="complet">${shape(s, p.name === "Budget 2027")}<span>${p.name}</span>${p.name === "Budget 2027" ? icon("check", "icon--sm") : ""}</button>`).join("")}`).join("")}
  </div>`;

// Confirmation : `text` dit ce que le geste entraîne. L'action est à droite, l'annulation à gauche.
export const confirm = ({ title, text, action, to, back, danger = true }) => `${scrim(back)}
  <div class="sheet dialog" role="alertdialog" aria-modal="true" aria-label="${title}">
    <h2>${title}</h2><p>${text}</p>
    <div class="dialog__acts"><button type="button" class="btn btn--outline" data-aller="${back}">Annuler</button><button type="button" class="btn ${danger ? "btn--danger" : "btn--primary"}" data-aller="${to}">${action}</button></div>
  </div>`;
export const spacePicker = (space, to = {}) => `<div class="spaces" role="radiogroup" aria-label="Espace">${["pro", "perso"].map((s) => `<button type="button" role="radio" aria-checked="${space === s}" ${to[s] ? `data-aller="${to[s]}"` : ""}>${shape(s, space === s)}${SPACES[s]}</button>`).join("")}</div>`;

/* ------------------------------------------------------------------- Pages */

// Écrit une page et la décrit pour la planche : [titre, fichier, écrans].
export const build = (title, file, views, draw) => {
  const keys = views.map((v) => v.key);
  // Un geste de la liste du jour, montrée sur une autre page, mène à l'écran Aujourd'hui.
  const body = views.map((v, i) => draw({ ...v, hidden: i > 0 })).join("\n")
    .replace(/data-aller="([\w-]+)"/g, (link, key) => (keys.includes(key) ? link : `data-aller="aujourdhui.html?vue=${key}"`));
  write(file, page(title, body, vues(views)));
  return [title, file, views];
};


export const page = (title, body, vues = "") => `<!doctype html>
<html lang="fr"${vues ? ` data-etat="a-jour" data-vues="${vues}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<!-- Généré par design/tools/build.mjs : ne pas modifier à la main. -->
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="mockup.css">
<script src="maquette.js"></script>
</head>
<body>
${SPRITE}
${body}
</body>
</html>
`;

