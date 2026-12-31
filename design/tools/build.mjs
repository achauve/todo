/*
 * Générateur des pages de design/mockups/.
 *
 *   node design/tools/build.mjs
 *
 * Les pages générées sont versionnées : les ouvrir ne demande ni ce script, ni
 * build, ni réseau. Il garde les mêmes données et la même coque d'un écran à
 * l'autre. Node seul, aucune dépendance. Écrits à la main : tokens.css,
 * mockup.css, maquette.js.
 *
 * Toutes les données sont fictives. Date de référence : jeudi 14 janvier 2027.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ICONS } from "./icons.mjs";

const OUT = fileURLToPath(new URL("../mockups/", import.meta.url));
const write = (name, html) => writeFileSync(OUT + name, html.replace(/(\p{L})'(?=\p{L})/gu, "$1’").replace(/[ \t]+$/gm, "").replace(/\n{2,}/g, "\n"));
const icon = (name, cls = "") => {
  if (!ICONS[name]) throw new Error(`icône inconnue : ${name}`);
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;
};
const SPRITE = `<svg hidden>${Object.entries(ICONS).map(([n, d]) => `<symbol id="i-${n}" viewBox="0 0 24 24">${d}</symbol>`).join("")}</svg>`;
const shape = (space, on = false) => `<span class="shape shape--${space}${on ? " shape--on" : ""}" aria-hidden="true"></span>`;
const plural = (n, word = "todo") => `${n} ${word}${n > 1 ? "s" : ""}`;
const SPACES = { pro: "Pro", perso: "Perso" };

/* ------------------------------------------------------------------ Données */

const PROJECTS = [
  { name: "Budget 2027", space: "pro" },
  { name: "Refonte du site", space: "pro" },
  { name: "Recrutement", space: "pro" },
  { name: "Administratif", space: "perso" },
  { name: "Travaux cuisine", space: "perso" },
  { name: "Vacances", space: "perso" },
];
const DENTIST = "Prendre rendez-vous chez le dentiste";
const CANTEEN = "Payer la cantine";
const LATE = [
  { title: "Relancer l'imprimeur pour le devis", space: "pro", project: "Refonte du site", plan: "lun. 11", due: "ven. 15" },
  { title: DENTIST, space: "perso", plan: "mar. 12" },
  { title: "Relire le compte rendu du comité", space: "pro", project: "Budget 2027", plan: "mer. 13" },
];
const TODAY = [
  { title: "Envoyer la version 2 du budget à Nadia", space: "pro", project: "Budget 2027", due: "aujourd'hui" },
  { title: CANTEEN, space: "perso", project: "Administratif", due: "aujourd'hui" },
  { title: "Valider les maquettes de la page d'accueil", space: "pro", project: "Refonte du site", due: "lun. 18", note: true },
  { title: "Réserver les billets de train de février", space: "perso", project: "Vacances", due: "mer. 20", note: true },
  { title: "Préparer l'ordre du jour de lundi", space: "pro" },
  { title: "Rappeler le plombier", space: "perso", project: "Travaux cuisine" },
  { title: "Répondre à Karim sur les horaires du support", space: "pro" },
  { title: "Acheter une ampoule pour l'entrée", space: "perso" },
];
const DONE = [
  { title: "Confirmer la salle pour l'atelier", space: "pro", project: "Refonte du site" },
  { title: "Déposer le colis", space: "perso" },
  { title: "Publier l'annonce du poste de développeur", space: "pro", project: "Recrutement" },
];
const INBOX = { tout: 4, pro: 1, perso: 3 };
const WAITING = { tout: 2, pro: 2, perso: 0 };

/* -------------------------------------------------------------- Composants */

const check = (t, done, attrs = "") => `<button type="button" class="check check--${t.space}" role="checkbox" aria-checked="${done}" aria-label="${t.title} (${SPACES[t.space]})" ${attrs}><span>${icon("check")}</span></button>`;

// L'icône de note reste collée au dernier mot : jamais seule sur sa ligne.
const withNote = (title) => title.replace(/\S+$/, (last) => `<span class="keep">${last}${icon("sticky-note", "icon--sm")}</span><span class="sr">, avec une note</span>`);

function row(t, { late = false, done = false, cls = "", menuOpen = false } = {}) {
  const isDueToday = t.due === "aujourd'hui";
  const meta = [
    t.plan && `<span class="m-plan is-late">${icon("sun")}<span class="sr">Prévu</span> ${t.plan}</span>`,
    t.due && `<span class="m-due${isDueToday ? " is-due" : ""}">${icon("flag")}<span class="sr">Échéance</span> ${t.due}</span>`,
    t.project && `<span class="m-project">${icon("folder")}${t.project}</span>`,
  ].filter(Boolean).join("");
  const acts = done ? "" : `<div class="row__acts">
        ${late ? `<button type="button" class="row__quick" data-aller="reporte">Demain</button>` : ""}
        <button type="button" class="iconbtn" aria-label="Reporter : ${t.title}" aria-haspopup="menu" aria-expanded="${menuOpen}" data-aller="report">${icon("calendar-arrow-down")}</button>
      </div>`;
  return `<div class="row${done ? " row--done" : ""}${menuOpen ? " row--active" : ""} ${cls}">
      ${check(t, done, `data-aller="${done ? "liste" : "coche"}"`)}
      <div class="row__open"><button type="button" class="row__title">${t.note ? withNote(t.title) : t.title}</button>${meta ? `<div class="row__meta">${meta}</div>` : ""}</div>
      ${acts}
    </div>`;
}
const list = (items) => `<ul>${items.map((r) => `<li>${r}</li>`).join("\n")}</ul>`;

const filter = (current) => `<div class="filter" role="group" aria-label="Espace affiché">
      <button type="button" aria-pressed="${current === "tout"}" data-aller="liste">Tout</button>
      <button type="button" aria-pressed="${current === "pro"}" data-aller="pro">${shape("pro", current === "pro")}Pro</button>
      <button type="button" aria-pressed="${current === "perso"}" data-aller="perso">${shape("perso", current === "perso")}Perso</button>
    </div>`;

const sidebar = (current, count) => {
  const item = (label, ic, n, on) => `<a href="#" ${on ? `aria-current="page"` : ""}>${icon(ic)}<span>${label}</span>${n ? `<b>${n}</b>` : ""}</a>`;
  const projects = PROJECTS.filter((p) => current === "tout" || p.space === current);
  return `<div class="side">
    <div class="brand"><i>${shape("pro")}${shape("perso", true)}</i>Todo</div>
    <button type="button" class="btn btn--primary" data-aller="saisie.html?vue=vide">${icon("plus", "icon--sm")}Ajouter un todo<kbd>N</kbd></button>
    ${filter(current)}
    <nav class="nav" aria-label="Écrans">
      ${item("Aujourd'hui", "sun", count, true)}
      ${item("Boîte de réception", "inbox", INBOX[current])}
      ${item("À venir", "calendar-days")}
      ${item("En attente", "hourglass", WAITING[current])}
      ${item("Terminés", "circle-check")}
    </nav>
    <nav class="nav" aria-label="Projets"><h2>Projets</h2>
      ${projects.map((p) => `<a href="#">${shape(p.space)}<span>${p.name}</span></a>`).join("\n")}
    </nav>
    <div class="side__foot">
      <p class="sync sync--ok">${icon("cloud-check")}À jour</p>
      <p class="sync sync--off">${icon("cloud-off")}Hors ligne, 2 à envoyer</p>
      <nav class="nav" aria-label="Compte">${item("Réglages", "settings")}</nav>
    </div>
  </div>`;
};

const dock = (current, count) => {
  const tab = (label, ic, n, on, to) => `<a href="#" ${on ? `aria-current="page"` : ""} ${to ? `data-aller="${to}"` : ""}>${icon(ic)}${label}${n ? `<b>${n}<span class="sr"> todos</span></b>` : ""}</a>`;
  return `<div class="dock only-mobile">
    <button type="button" class="addbar" data-aller="saisie.html?vue=vide">${icon("plus")}Ajouter un todo</button>
    <nav class="tabs" aria-label="Écrans">
      ${tab("Aujourd'hui", "sun", count, true)}${tab("Boîte", "inbox", INBOX[current])}${tab("À venir", "calendar-days")}${tab("Projets", "folder")}${tab("Plus", "ellipsis", 0, false, "plus")}
    </nav>
  </div>`;
};

const toast = (text) => `<div class="toast" role="status"><span>${text}</span><button type="button" data-aller="liste">Annuler</button><kbd class="only-desktop">Z</kbd></div>`;

const doneGroup = (items, open) => `<section class="group" aria-label="Faits aujourd'hui">
      <div class="group__head"><button type="button" class="fold" aria-expanded="${open}" data-aller="${open ? "liste" : "faits"}"><h2>Faits aujourd'hui <span>${items.length}</span></h2>${icon(open ? "chevron-down" : "chevron-right", "icon--sm")}</button></div>
      ${open ? list(items.map((t) => row(t, { done: true }))) : ""}
    </section>`;

/* ------------------------------------------------------------------- Écran */

// Un écran complet « Aujourd'hui ». `over` : panneau posé par-dessus, le fond devient inerte.
function screen({ key, space = "tout", late = LATE, today = TODAY, done = DONE, doneOpen = false, checked, swiped, menuOn, focused, empty, message = "", over = "", hidden = true, escape = "" }) {
  const mine = (t) => space === "tout" || t.space === space;
  const [l, d, f] = [late, today, done].map((x) => x.filter(mine));
  const count = l.length + d.length - (checked ? 1 : 0);
  const other = space === "pro" ? "perso" : "pro";
  const masked = space === "tout" ? 0 : [...late, ...today].filter((t) => !mine(t)).length;
  const draw = (t, isLate) => {
    const html = row(t, { late: isLate, done: checked === t.title, menuOpen: menuOn === t.title, cls: focused === t.title ? "row--focus" : "" });
    return swiped === t.title ? `<div class="swipe"><div class="swipe__action">${icon("calendar-arrow-down")}Demain</div>${html}</div>` : html;
  };
  const body = empty ? `<section class="empty"><div class="empty__mark">${shape("pro", empty.full)}${shape("perso", empty.full)}</div><h2>${empty.title}</h2><p>${empty.text}</p>${empty.action}</section>` : `
    <div class="cols only-desktop" aria-hidden="true"><span>Todo</span><span>Projet</span><span>Prévu</span><span>Échéance</span></div>
    ${l.length ? `<section class="group group--late" aria-label="En retard">
      <div class="group__head"><h2>En retard <span>${l.length}</span></h2><button type="button" class="btn btn--ghost" aria-haspopup="menu" data-aller="tout-reporter">Tout reporter</button></div>
      ${list(l.map((t) => draw(t, true)))}
    </section>` : ""}
    <section class="group" aria-label="Aujourd'hui">
      <div class="group__head"><h2>Aujourd'hui <span>${d.length - (checked ? 1 : 0)}</span></h2></div>
      ${list(d.map((t) => draw(t, false)))}
    </section>`;
  return `<div data-ecran="${key}" ${hidden ? "hidden" : ""} data-nouveau="saisie.html?vue=vide" ${escape ? `data-echap="${escape}"` : ""}>
  <div class="app" ${over ? "inert" : ""}>
  ${sidebar(space, count)}
  <main class="main">
    <header class="top"><h1>Aujourd'hui <span>jeudi 14 janvier</span></h1>
      <button type="button" class="iconbtn only-mobile" aria-label="Rechercher">${icon("search")}</button>
      <button type="button" class="search only-desktop">${icon("search", "icon--sm")}<span>Rechercher</span><kbd>/</kbd></button>
    </header>
    <p class="offline only-mobile">${icon("cloud-off", "icon--sm")}Hors ligne. 2 modifications à envoyer.</p>
    <div class="toolbar only-mobile">${filter(space)}</div>
    ${body}
    ${f.length ? doneGroup(f, doneOpen) : ""}
    ${masked && !empty ? `<p class="hint">${plural(masked)} ${SPACES[other]} ${masked > 1 ? "masqués" : "masqué"} par le filtre. <a href="#" class="link" data-aller="liste">Tout afficher</a></p>` : ""}
  </main>
  ${dock(space, count)}
  </div>
  ${message ? toast(message) : ""}
  ${over}
</div>`;
}

const scrim = (to, cls = "") => `<button type="button" class="scrim ${cls}" aria-label="Fermer" data-aller="${to}"></button>`;

// Dans la maquette, seul « Demain » répond : il mène à l'écran `result`.
const reportMenu = (title, sub, top, result) => `${scrim("liste", "scrim--menu")}
  <div class="sheet sheet--menu" role="menu" aria-label="Reporter" style="--menu-top:${top}">
    <div class="sheet__head"><h2>${title}</h2><p>${sub}</p></div>
    ${[
      ["sun", "Aujourd'hui", "jeu. 14"],
      ["calendar-arrow-down", "Demain", "ven. 15"],
      ["calendar-days", "Semaine prochaine", "lun. 18"],
      ["calendar-plus", "Choisir une date", ""],
    ].map(([ic, label, end]) => `<button type="button" class="option" role="menuitem" ${label === "Demain" ? `data-aller="${result}"` : ""}>${icon(ic)}<span>${label}</span><span class="option__end num">${end}</span></button>`).join("\n")}
    <button type="button" class="option option--sep" role="menuitem">${icon("calendar-x-2")}<span>Retirer la date</span></button>
  </div>`;

const plusSheet = `${scrim("liste")}
  <nav class="sheet only-mobile" aria-label="Plus d'écrans">
    ${[["hourglass", "En attente", WAITING.tout], ["circle-check", "Terminés", ""], ["settings", "Réglages", ""]].map(([ic, label, n]) => `<a href="#" class="option">${icon(ic)}<span>${label}</span><span class="option__end num">${n}</span></a>`).join("\n")}
    <p class="option option--sep">${icon("cloud-check")}<span>À jour</span></p>
  </nav>`;

/* ------------------------------------------------------------------ Saisie */

const keyboard = `<div class="under keys" aria-hidden="true">${["azertyuiop", "qsdfghjklm", "wxcvbn'"].map((r) => `<div>${[...r].map((k) => `<i>${k}</i>`).join("")}</div>`).join("")}<div><i class="sp">espace</i><i class="go">envoyer</i></div></div>`;

const calendar = `<div class="under"><div class="cal">
    <div class="cal__head"><button type="button" class="iconbtn" aria-label="Mois précédent">${icon("chevron-right")}</button>Janvier 2027<button type="button" class="iconbtn" aria-label="Mois suivant">${icon("chevron-right")}</button></div>
    <div class="cal__grid">${["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map((d) => `<abbr>${d}</abbr>`).join("")}${"<span></span>".repeat(4)}${Array.from({ length: 31 }, (_, i) => i + 1).map((d) => `<button type="button" class="num${d === 14 ? " is-today" : ""}" aria-pressed="${d === 21}" ${d < 14 ? "disabled" : ""}>${d}</button>`).join("")}</div>
  </div></div>`;

const projectPicker = `<div class="under" role="listbox" aria-label="Projet">
    <button type="button" class="option" role="option" aria-checked="false" data-aller="titre">${icon("x")}<span>Sans projet</span></button>
    ${["pro", "perso"].map((s) => `<h3>${SPACES[s]}</h3>${PROJECTS.filter((p) => p.space === s).map((p) => `<button type="button" class="option" role="option" aria-checked="${p.name === "Budget 2027"}" data-aller="complet">${shape(s, p.name === "Budget 2027")}<span>${p.name}</span>${p.name === "Budget 2027" ? icon("check", "icon--sm") : ""}</button>`).join("")}`).join("")}
  </div>`;

function capture({ title = "", found = "", plan = "today", date = "", space = "pro", project = "", due = "", under = "keys" }) {
  const pick = (label, on, to = "") => `<button type="button" class="pick" aria-pressed="${on}" ${to ? `data-aller="${to}"` : ""}>${label}</button>`;
  return `${scrim("aujourdhui.html?vue=liste")}
  <div class="sheet capture${under === "cal" ? " capture--cal" : ""}" role="dialog" aria-modal="true" aria-label="Ajouter un todo">
    <div class="capture__line">
      <div class="capture__field" role="textbox" tabindex="0" aria-label="Titre du todo" ${title ? "" : "data-vide"}>${title || "Que faut-il faire ?"}</div>
      <button type="button" class="btn btn--primary" ${title ? `data-aller="ajoute"` : "disabled"}>Ajouter</button>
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
      <button type="button" class="pick" aria-expanded="${under === "projects"}" data-aller="projet">${project ? "" : icon("folder", "icon--sm")}<span>${project || "Projet"}</span></button>
      <button type="button" class="pick pick--due" aria-pressed="${!!due}">${icon("flag", "icon--sm")}<span>${due || "Échéance"}</span></button>
    </div>
    ${{ keys: keyboard, cal: calendar, projects: projectPicker }[under]}
    <p class="capture__foot"><span><kbd>Entrée</kbd>Ajouter</span><span><kbd>Tab</kbd>Champ suivant</span><span><kbd>Échap</kbd>Fermer</span></p>
  </div>`;
}
const found = (text, action = "Ignorer", to = "refusee") => `<div class="found" role="status">${icon("calendar-days", "icon--sm")}<span>${text}</span><button type="button" data-aller="${to}">${action}</button></div>`;

/* ------------------------------------------------------------------- Pages */

const page = (title, body, vues = "") => `<!doctype html>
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

const TODAY_VIEWS = [
  { key: "liste", label: "Tout" },
  { key: "pro", label: "Filtre Pro", space: "pro" },
  { key: "perso", label: "Filtre Perso", space: "perso" },
  { key: "report", label: "Reporter un todo", menuOn: DENTIST, over: reportMenu("Reporter", DENTIST, "12rem", "reporte"), escape: "liste" },
  { key: "tout-reporter", label: "Tout reporter", over: reportMenu("Reporter les 3 todos en retard", "Leur échéance ne change pas.", "7.5rem", "tout-reporte"), escape: "liste" },
  { key: "reporte", label: "Reporté", late: LATE.filter((t) => t.title !== DENTIST), message: "Reporté à demain, ven. 15" },
  { key: "tout-reporte", label: "Tous reportés", late: [], message: "3 todos reportés à demain, ven. 15" },
  { key: "glisse", label: "Glisser (mobile)", swiped: DENTIST, mobileOnly: true },
  { key: "coche", label: "Coché", checked: CANTEEN, message: `Fait : ${CANTEEN}` },
  { key: "faits", label: "Faits dépliés", doneOpen: true },
  { key: "vide", label: "Vide, rien de prévu", late: [], today: [], done: [], empty: { title: "Rien de prévu aujourd'hui", text: "Prochain todo : lundi 18 janvier, « Préparer l'entretien de Léa ».", action: `<button type="button" class="btn btn--outline">Voir À venir</button>` } },
  { key: "fini", label: "Vide, tout est fait", late: [], today: [], empty: { full: true, title: "Tout est fait", text: "3 todos terminés aujourd'hui.", action: "" } },
  { key: "vide-filtre", label: "Vide, filtre Perso", space: "perso", late: LATE.filter((t) => t.space === "pro"), today: TODAY.filter((t) => t.space === "pro"), done: [], empty: { title: "Rien en Perso aujourd'hui", text: "6 todos en Pro sont masqués par le filtre.", action: `<button type="button" class="btn btn--outline" data-aller="liste">Tout afficher</button>` } },
  { key: "plus", label: "Menu Plus (mobile)", over: plusSheet, escape: "liste", mobileOnly: true },
];
const CAPTURE_VIEWS = [
  { key: "vide", label: "Ouverture", c: {} },
  { key: "titre", label: "Titre saisi", c: { title: "Appeler Paul" } },
  { key: "reconnue", label: "Date reconnue", c: { title: "Appeler Paul <mark>demain</mark>", plan: "tomorrow", found: found("Prévu demain, ven. 15 janvier") } },
  { key: "refusee", label: "Date ignorée", c: { title: "Appeler Paul demain" } },
  { key: "echeance", label: "Échéance reconnue", c: { title: "Envoyer le devis <mark>avant vendredi</mark>", due: "ven. 15", found: found("Échéance vendredi 15 janvier") } },
  { key: "projet", label: "Choix du projet", c: { title: "Appeler Paul", project: "Budget 2027", under: "projects" } },
  { key: "date", label: "Choix d'une date", c: { title: "Appeler Paul", plan: "date", date: "jeu. 21", under: "cal" } },
  { key: "complet", label: "Tout rempli", c: { title: "Appeler Paul", plan: "week", project: "Budget 2027", due: "ven. 22" } },
  { key: "ajoute", label: "Ajouté, saisie suivante", c: { found: found("Ajouté pour demain : Appeler Paul", "Annuler", "reconnue").replace('class="found"', 'class="found found--added"').replace("#i-calendar-days", "#i-check") } },
];
const vues = (views) => views.map((v) => `${v.key}:${v.label}`).join("|");

write("aujourdhui.html", page("Aujourd'hui", TODAY_VIEWS.map((v, i) => screen({ ...v, hidden: i > 0 })).join("\n"), vues(TODAY_VIEWS)));
write("saisie.html", page("Saisie rapide", CAPTURE_VIEWS.map((v, i) => screen({ key: v.key, over: capture(v.c), hidden: i > 0, escape: "aujourdhui.html?vue=liste" })).join("\n"), vues(CAPTURE_VIEWS)));

/* ------------------------------------------------------------- Fondations */

const COLORS = [
  ["background", "Fond"], ["foreground", "Texte"], ["muted", "Survol de ligne"], ["muted-foreground", "Texte secondaire"],
  ["accent", "Élément courant"], ["border", "Filet"], ["input", "Contour cliquable"], ["ring", "Focus"],
  ["primary", "Action principale"], ["pro", "Espace Pro"], ["perso", "Espace Perso"], ["late", "En retard, échéance du jour"],
  ["warning", "Hors ligne"], ["destructive", "Suppression, erreur"],
];
const theme = (name, label) => `<div class="${name} theme"><h3>${label}</h3><ul class="swatches">${COLORS.map(([t, use]) => `<li><i style="background:var(--${t})"></i><b>--${t}</b><small>${use}</small></li>`).join("")}</ul></div>`;
const T = { title: "Payer la cantine", space: "perso", project: "Administratif", due: "aujourd'hui" };
const demo = (label, html) => `<div class="demo"><p>${label}</p>${html}</div>`;
const chk = (space, done, cls = "") => check({ title: "Exemple", space }, done).replace('class="check', `class="${cls} check`);
write("fondations.html", page("Fondations", `<style>
.doc { max-width: 76rem; margin: 0 auto; padding: 2rem 1rem 4rem; font-size: 0.9375rem; line-height: 1.375rem; }
.doc h1 { font-size: 1.75rem; line-height: 2.25rem; letter-spacing: -0.02em; }
.doc > h2 { margin: 2.5rem 0 0.75rem; padding-bottom: 0.375rem; border-bottom: 2px solid var(--foreground); font-size: 1.125rem; }
.doc > p { max-width: 42rem; color: var(--muted-foreground); }
.themes { display: grid; gap: 1rem; } .theme { padding: 1rem; border: 1px solid var(--border); background: var(--background); color: var(--foreground); }
.swatches { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: 1rem; margin-top: 0.75rem; }
.swatches i { display: block; height: 2.5rem; border: 1px solid var(--border); border-radius: var(--radius); } .swatches b, .swatches small { display: block; font-size: 0.8125rem; line-height: 1.125rem; } .swatches small { color: var(--muted-foreground); }
.doc table { width: 100%; border-collapse: collapse; } .doc td, .doc th { padding: 0.5rem 0.75rem 0.5rem 0; border-bottom: 1px solid var(--border); text-align: left; } .doc .scroll { overflow-x: auto; }
.demos { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr)); gap: 1.5rem; } .demo > p { margin-bottom: 0.5rem; color: var(--muted-foreground); font-size: 0.8125rem; } .demo > div { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.demo--wide { grid-column: 1 / -1; } .demo .row { display: grid; flex: 1; }
.demo .row:not(.x) { flex: 1 0 100%; } .space i { display: block; height: 0.75rem; background: var(--foreground); }
@media (min-width: 64rem) { .themes { grid-template-columns: 1fr 1fr; } }
@media (max-width: 63.99rem) { .demo .row { display: flex; } }
</style>
<main class="doc">
<h1>Fondations</h1>
<p>Noir sur blanc, des filets, pas de cartes. La couleur sert à dire Pro, Perso ou en retard, et rien d'autre.</p>
<h2>Couleurs</h2>
<div class="themes">${theme("light", "Clair")}${theme("dark", "Sombre")}</div>
<h2>Forme de l'espace</h2>
<div class="demos">
${demo("Pro : case carrée, bleue", `<div>${chk("pro", false)}${chk("pro", false, "is-hover")}${chk("pro", true)}<span>à faire, survol, fait</span></div>`)}
${demo("Perso : case ronde, verte", `<div>${chk("perso", false)}${chk("perso", false, "is-hover")}${chk("perso", true)}<span>à faire, survol, fait</span></div>`)}
${demo("Filtre", filter("pro"))}
</div>
<h2>Typographie</h2>
<div class="scroll"><table><tr><th>Rôle</th><th>Mobile</th><th>Desktop</th><th>Graisse</th></tr>
<tr><td style="font-size:1.5rem;font-weight:700;letter-spacing:-.02em">Titre d'écran</td><td>24 / 32</td><td>20 / 28</td><td>700</td></tr>
<tr><td style="font-size:1rem">Titre d'un todo</td><td>16 / 22</td><td>14 / 20</td><td>400</td></tr>
<tr><td style="font-size:.875rem;font-weight:650">Titre de groupe</td><td>14 / 20</td><td>14 / 20</td><td>650</td></tr>
<tr><td style="font-size:.8125rem;color:var(--muted-foreground)">Dates, projet, aide</td><td>13 / 18</td><td>13 / 20</td><td>400, 600 si en retard</td></tr>
<tr><td style="font-size:.6875rem;font-weight:500">Onglet</td><td>11 / 14</td><td></td><td>500, 700 si actif</td></tr></table></div>
<h2>Espacements et rayons</h2>
<div class="scroll"><table class="space"><tr><th>Valeur</th><th></th><th>Usage</th></tr>
${[[4, "Icône et texte"], [8, "Entre deux contrôles"], [12, "Bords des panneaux"], [16, "Marge d'écran mobile"], [24, "Marge d'écran desktop"], [44, "Ligne et cible tactile sur mobile"], [36, "Ligne sur desktop"]].map(([n, u]) => `<tr><td>${n} px</td><td><i style="width:${n}px"></i></td><td>${u}</td></tr>`).join("")}</table></div>
<p style="margin-top:.75rem">Rayon : 6 px pour les contrôles, 12 px en haut des panneaux mobiles, 4 px pour la case Pro.</p>
<h2>Composants et états</h2>
<div class="demos">
${demo("Bouton principal : repos, survol, focus, désactivé", `<div><button class="btn btn--primary">Ajouter</button><button class="btn btn--primary is-hover">Ajouter</button><button class="btn btn--primary is-focus">Ajouter</button><button class="btn btn--primary" disabled>Ajouter</button></div>`)}
${demo("Boutons secondaire et discret : repos, survol", `<div><button class="btn btn--outline">Voir À venir</button><button class="btn btn--outline is-hover">Voir À venir</button><button class="btn btn--ghost">Tout reporter</button><button class="btn btn--ghost is-hover">Tout reporter</button></div>`)}
${demo("Choix de date : libre, choisi", `<div><button class="pick" aria-pressed="false">Demain</button><button class="pick" aria-pressed="true">Demain</button></div>`)}
<div class="demo demo--wide"><p>Ligne : à faire, échéance du jour, en retard, focus clavier, faite</p><div>
${row({ title: "Acheter une ampoule pour l'entrée", space: "perso" })}${row(T)}${row(LATE[0], { late: true })}${row(TODAY[4], { cls: "row--focus" })}${row(DONE[0], { done: true })}</div></div>
</div>
</main>`));

/* ----------------------------------------------------------------- Planche */

const frame = (file, v, size, t) => {
  const src = `${file}?vue=${v.key}&theme=${t}`;
  const label = `${v.label}, ${size === "phone" ? "375" : "1280"} px, ${t === "dark" ? "sombre" : "clair"}`;
  return `<figure class="${size}"><figcaption><a href="${src}">${label}</a></figcaption><iframe src="${src}" title="${label}" loading="lazy"></iframe></figure>`;
};
const board = (file, views) => views.map((v) => `<h3 id="${file.split(".")[0]}-${v.key}">${v.label}</h3><div class="line">${["light", "dark"].map((t) => frame(file, v, "phone", t)).join("")}${v.mobileOnly ? "" : ["light", "dark"].map((t) => frame(file, v, "desktop", t)).join("")}</div>`).join("\n");
const links = (file, views) => views.map((v) => `<a href="#${file.split(".")[0]}-${v.key}">${v.label}</a>`).join("");
write("index.html", `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Planche des maquettes</title>
<!-- Généré par design/tools/build.mjs : ne pas modifier à la main. -->
<link rel="stylesheet" href="tokens.css">
<style>
body { margin: 0; padding: 2rem 1.5rem 4rem; background: var(--secondary); color: var(--foreground); font: 0.9375rem/1.375rem var(--typeface-sans); }
h1 { margin: 0; font-size: 1.75rem; line-height: 2.25rem; letter-spacing: -0.02em; } h2 { margin: 3rem 0 0; font-size: 1.375rem; } h3 { margin: 2rem 0 0.5rem; font-size: 1rem; scroll-margin-top: 1rem; }
p { max-width: 46rem; margin: 0.5rem 0; } a { color: inherit; text-underline-offset: 3px; }
nav { display: flex; flex-wrap: wrap; gap: 0.375rem 1rem; margin-top: 0.5rem; }
.line { display: flex; gap: 1.5rem; padding: 2px 2px 1rem; overflow-x: auto; } figure { flex: none; margin: 0; } figcaption { margin-bottom: 0.375rem; font-size: 0.8125rem; }
iframe { display: block; border: 0; border-radius: 0.5rem; box-shadow: 0 0 0 1px var(--input); background: var(--background); }
.phone iframe { width: 375px; height: 812px; } .desktop iframe { width: 1280px; height: 812px; }
</style>
</head>
<body>
<h1>Planche des maquettes</h1>
<p>Design system, écran Aujourd'hui et saisie rapide. Chaque écran est montré à 375 px puis à 1280 px, en clair et en sombre ; faites défiler chaque rangée vers la droite. Le lien au-dessus d'un cadre l'ouvre seul, pour cliquer dedans. Les todos sont fictifs.</p>
<nav><a href="fondations.html?theme=light">Fondations, clair</a><a href="fondations.html?theme=dark">Fondations, sombre</a></nav>
<h2>Aujourd'hui</h2><nav>${links("aujourdhui.html", TODAY_VIEWS)}</nav>
${board("aujourdhui.html", TODAY_VIEWS)}
<h2>Saisie rapide</h2><nav>${links("saisie.html", CAPTURE_VIEWS)}</nav>
${board("saisie.html", CAPTURE_VIEWS)}
</body>
</html>
`);
console.log("design/mockups : aujourdhui, saisie, fondations, index");
