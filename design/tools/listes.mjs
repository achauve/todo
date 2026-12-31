/* Boîte de réception, À venir, En attente, Terminés et recherche (ticket #3). */
import { DONE, INBOX, PROJECTS, WAITING, cols, emptyState, icon, keyboard, list, maskedHint, meta, page, plural, reportMenu, row, scrim, shape, shell, vues, write } from "./commun.mjs";

const visible = (space) => (t) => space === "tout" || t.space === space;
const otherOf = (space) => (space === "pro" ? "perso" : "pro");
const group = (title, rows, { count = rows.length, day = false } = {}) => `<section class="group" aria-label="${title}">
      <div class="group__head${day ? " group__head--day" : ""}"><h2>${title}${count === null ? "" : ` <span>${count}</span>`}</h2></div>
      ${list(rows)}
    </section>`;
const showAll = `<button type="button" class="btn btn--outline" data-aller="liste">Tout afficher</button>`;
const FILTERS = [
  { key: "pro", label: "Filtre Pro", space: "pro", skip: true },
  { key: "perso", label: "Filtre Perso", space: "perso", skip: true },
];
// Écrit une page et la décrit pour la planche.
const build = (title, file, views, draw) => {
  write(file, page(title, views.map((v, i) => draw({ ...v, hidden: i > 0 })).join("\n"), vues(views)));
  return [title, file, views];
};

/* ----------------------------------------------------- Boîte de réception */

const STORE = "Demander un devis pour le store";
// [groupe, noté, espace, titre, avec une note]
const inboxItem = ([when, noted, space, title, note]) => ({ when, noted, space, title, note });
const INBOX_ITEMS = [
  ["Cette semaine", "aujourd'hui", "perso", STORE],
  ["Cette semaine", "hier", "perso", "Idée de cadeau pour Inès", true],
  ["Cette semaine", "mar. 12", "pro", "Vérifier la date de fin du contrat de maintenance"],
  ["La semaine dernière", "ven. 8", "perso", "Renouveler la carte de bibliothèque"],
].map(inboxItem);
const INBOX_LONG = [
  ...INBOX_ITEMS.slice(0, 3),
  ...[
    ["Cette semaine", "mar. 12", "pro", "Proposer un nouveau format pour le point du lundi"],
    ["Cette semaine", "lun. 11", "perso", "Trier les photos de l'été"],
    ["Cette semaine", "lun. 11", "pro", "Lire l'article de Karim sur les files d'attente", true],
  ].map(inboxItem),
  INBOX_ITEMS[3],
  ...[
    ["La semaine dernière", "jeu. 7", "perso", "Comparer les offres d'électricité"],
    ["La semaine dernière", "jeu. 7", "pro", "Mettre à jour la liste des fournisseurs"],
    ["La semaine dernière", "mer. 6", "perso", "Trouver un cours de natation"],
    ["La semaine dernière", "mar. 5", "pro", "Remplacer la chaise du bureau"],
    ["La semaine dernière", "lun. 4", "perso", "Recoudre le bouton du manteau gris"],
    ["Plus ancien", "29 déc.", "perso", "Regarder les horaires de la piscine"],
    ["Plus ancien", "28 déc.", "pro", "Archiver les dossiers de l'an dernier"],
    ["Plus ancien", "22 déc.", "perso", "Rendre le livre à Sofia"],
    ["Plus ancien", "18 déc.", "pro", "Demander un accès à l'outil de statistiques"],
    ["Plus ancien", "15 déc.", "perso", "Chercher une recette de pain sans pétrissage", true],
    ["Plus ancien", "9 déc.", "pro", "Noter les idées de l'atelier d'automne"],
    ["Plus ancien", "2 déc.", "perso", "Changer la pile du thermostat"],
  ].map(inboxItem),
];

const projectMenu = `${scrim("liste", "scrim--menu")}
  <div class="sheet sheet--menu" role="menu" aria-label="Ranger dans un projet" style="--menu-top:9.75rem">
    <div class="sheet__head"><h2>Ranger dans un projet</h2><p>${STORE}</p></div>
    ${["perso", "pro"].flatMap((s) => PROJECTS.filter((p) => p.space === s)).map((p) => `<button type="button" class="option" role="menuitem" data-aller="range">${shape(p.space)}<span>${p.name}</span></button>`).join("\n")}
  </div>`;

function inbox({ key, hidden, space = "tout", items = INBOX_ITEMS, gone, menuOn, swiped, over, message, empty, escape }) {
  const shown = items.filter(visible(space)).filter((t) => t.title !== gone);
  const masked = items.length - items.filter(visible(space)).length;
  const draw = (t) => {
    const html = row(t, { extra: meta("plan", "inbox", "Noté", t.noted), quick: ["Aujourd'hui", "prevu"], menu: "dater", menuOpen: menuOn === t.title, checkTo: "fait" });
    return swiped === t.title ? `<div class="swipe"><div class="swipe__action">${icon("calendar-arrow-down")}Demain</div>${html}</div>` : html;
  };
  const groups = [...new Set(shown.map((t) => t.when))];
  const body = empty ? emptyState(empty) : `${cols("", "Noté")}${groups.map((g) => group(g, shown.filter((t) => t.when === g).map(draw))).join("\n")}${maskedHint(masked, otherOf(space))}`;
  return shell({ key, hidden, space, over, message, escape, current: "inbox", title: "Boîte de réception", count: shown.length, body });
}
const inboxPage = build("Boîte de réception", "boite.html", [
  { key: "liste", label: "Liste" },
  ...FILTERS,
  { key: "dater", label: "Dater ou ranger", menuOn: STORE, escape: "liste", over: reportMenu("Prévoir", STORE, "9.75rem", "prevu", `<button type="button" class="option option--sep" role="menuitem" data-aller="projet">${icon("folder")}<span>Ranger dans un projet</span>${icon("chevron-right", "icon--sm")}</button>`) },
  { key: "projet", label: "Choisir le projet", menuOn: STORE, escape: "liste", over: projectMenu },
  { key: "range", label: "Rangé", gone: STORE, message: "Rangé dans Travaux cuisine" },
  { key: "prevu", label: "Daté", gone: STORE, message: "Prévu demain, ven. 15", skip: true },
  { key: "fait", label: "Fait", gone: STORE, message: `Fait : ${STORE}`, skip: true },
  { key: "glisse", label: "Glisser (mobile)", swiped: STORE, mobileOnly: true },
  { key: "longue", label: "Liste longue", items: INBOX_LONG },
  { key: "vide", label: "Vide", items: [], empty: { full: true, title: "La boîte est vide", text: "Chaque todo a une date ou un projet. Un todo ajouté sans l'un ni l'autre arrive ici." } },
  { key: "vide-filtre", label: "Vide, filtre Pro", space: "pro", items: INBOX_ITEMS.filter((t) => t.space === "perso"), empty: { title: "Rien en Pro dans la boîte", text: `${plural(INBOX.perso)} en Perso sont masqués par le filtre.`, action: showAll } },
], inbox);

/* ---------------------------------------------------------------- À venir */

const INTERVIEW = "Préparer l'entretien de Léa";
// `mark` : le todo est là pour son échéance ; il figure aussi à son jour prévu, s'il en a un.
const UPCOMING = [
  ["Demain", "vendredi 15 janvier", [
    { title: "Appeler Paul", space: "pro" },
    { title: "Relancer l'imprimeur pour le devis", space: "pro", project: "Refonte du site", plan: "lun. 11", mark: true, late: true },
  ]],
  ["Samedi 16 janvier", "", [{ title: "Choisir le carrelage", space: "perso", project: "Travaux cuisine", note: true }]],
  ["Lundi 18 janvier", "", [
    { title: INTERVIEW, space: "pro", project: "Recrutement" },
    { title: "Faire réviser le vélo", space: "perso" },
    { title: "Valider les maquettes de la page d'accueil", space: "pro", project: "Refonte du site", plan: "jeu. 14", mark: true },
  ]],
  ["Mercredi 20 janvier", "", [{ title: "Réserver les billets de train de février", space: "perso", project: "Vacances", plan: "jeu. 14", mark: true }]],
  ["Vendredi 22 janvier", "", [
    { title: "Boucler le budget du premier trimestre", space: "pro", project: "Budget 2027", due: "mar. 26" },
    { title: "Rendre les livres à la bibliothèque", space: "perso", mark: true },
  ]],
  ["Mardi 26 janvier", "", [{ title: "Boucler le budget du premier trimestre", space: "pro", project: "Budget 2027", plan: "ven. 22", mark: true }]],
  ["Février", "", [
    { title: "Envoyer les invitations d'anniversaire", space: "perso", plan: "mar. 2" },
    { title: "Préparer la revue de projet", space: "pro", project: "Refonte du site", plan: "lun. 8", due: "ven. 12" },
    { title: "Déposer la déclaration de travaux à la mairie", space: "perso", project: "Travaux cuisine", plan: "lun. 15" },
  ]],
  ["Mars", "", [{ title: "Réserver le gîte de l'été", space: "perso", project: "Vacances", plan: "lun. 1" }]],
  ["Mars 2028", "", [{ title: "Renouveler le passeport", space: "perso", project: "Administratif", plan: "dim. 12" }]],
];
function upcoming({ key, hidden, space = "tout", days = UPCOMING, moved, menuOn, over, message, empty, escape }) {
  const shown = days.map(([day, date, items]) => [day, date, [
    ...(moved && day === "Demain" ? [{ title: INTERVIEW, space: "pro", project: "Recrutement" }] : []),
    ...items.filter((t) => !(moved && t.title === INTERVIEW)),
  ].filter(visible(space))]).filter(([, , items]) => items.length);
  const all = new Set(days.flatMap(([, , items]) => items.filter((t) => !visible(space)(t)).map((t) => t.title)));
  const draw = (t) => row(t, { late: t.late, quick: null, menu: "changer", menuOpen: menuOn === t.title && !t.mark, checkTo: "liste", extra: t.mark ? `<span class="m-due is-mark">${icon("flag")}<span class="only-mobile">Échéance</span><span class="only-desktop">ce jour</span></span>` : "" });
  const body = empty ? emptyState(empty) : `${cols("Projet", "Prévu", "Échéance")}${shown.map(([day, date, items]) => group(day + (date ? `, ${date}` : ""), items.map(draw), { count: null, day: true })).join("\n")}${maskedHint(all.size, otherOf(space))}`;
  return shell({ key, hidden, space, over, message, escape, current: "upcoming", title: "À venir", body });
}
const upcomingPage = build("À venir", "a-venir.html", [
  { key: "liste", label: "Liste" },
  ...FILTERS,
  { key: "changer", label: "Changer le jour", menuOn: INTERVIEW, escape: "liste", over: reportMenu("Changer le jour", INTERVIEW, "18.75rem", "change") },
  { key: "change", label: "Jour changé", moved: true, message: "Prévu demain, ven. 15" },
  { key: "vide", label: "Vide", days: [], empty: { title: "Rien à venir", text: "Les todos prévus après aujourd'hui, et leurs échéances, s'affichent ici jour par jour." } },
  { key: "vide-filtre", label: "Vide, filtre Pro", space: "pro", days: [], empty: { title: "Rien à venir en Pro", text: "8 todos en Perso sont masqués par le filtre.", action: showAll } },
], upcoming);

/* ------------------------------------------------------------- En attente */

const LEGAL = "Accord du service juridique sur le contrat";
const waitingItem = ([since, space, title, project, due]) => ({ since, space, title, project, due, waiting: true });
const WAITING_ITEMS = [
  ["23 jours", "perso", "Devis du menuisier", "Travaux cuisine"],
  ["9 jours", "pro", LEGAL, undefined, "ven. 22"],
  ["2 jours", "pro", "Retour de Nadia sur le calendrier", "Refonte du site"],
].map(waitingItem);
const WAITING_LONG = [
  ["2 mois", "perso", "Remboursement de la caution"],
  ["6 semaines", "pro", "Réponse du fournisseur sur les délais", "Budget 2027"],
  ["5 semaines", "perso", "Rendez-vous chez l'ophtalmologue"],
  ["4 semaines", "pro", "Accès au nouvel hébergement", "Refonte du site", "aujourd'hui"],
  ["23 jours", "perso", "Devis du menuisier", "Travaux cuisine"],
  ["20 jours", "perso", "Avis de Sofia sur les dates de juillet", "Vacances"],
  ["16 jours", "pro", "Validation du budget de formation", "Budget 2027"],
  ["15 jours", "pro", "Photos de l'équipe pour la page de présentation", "Refonte du site"],
  ["9 jours", "pro", LEGAL, undefined, "ven. 22"],
  ["8 jours", "perso", "Attestation de l'assurance habitation", "Administratif", "lun. 25"],
  ["6 jours", "pro", "Disponibilités de Léa pour l'entretien", "Recrutement"],
  ["2 jours", "pro", "Retour de Nadia sur le calendrier", "Refonte du site"],
  ["1 jour", "perso", "Confirmation du plombier"],
].map(waitingItem);
function waiting({ key, hidden, space = "tout", items = WAITING_ITEMS, gone, message, empty }) {
  const shown = items.filter(visible(space)).filter((t) => t.title !== gone);
  const masked = items.length - items.filter(visible(space)).length;
  const draw = (t) => row(t, { extra: meta("plan", "hourglass", "En attente depuis", t.since), quick: ["Reprendre", "repris"], always: true, menu: false, checkTo: "fait" });
  const body = empty ? emptyState(empty) : `${cols("Projet", "Depuis", "Échéance")}${group("Du plus ancien au plus récent", shown.map(draw))}${maskedHint(masked, otherOf(space))}`;
  return shell({ key, hidden, space, message, current: "waiting", title: "En attente", count: shown.length, body });
}
const waitingPage = build("En attente", "en-attente.html", [
  { key: "liste", label: "Liste" },
  ...FILTERS,
  { key: "repris", label: "Repris", gone: LEGAL, message: "Repris, à retrouver dans À venir" },
  { key: "fait", label: "Fait", gone: LEGAL, message: `Fait : ${LEGAL}`, skip: true },
  { key: "longue", label: "Liste longue", items: WAITING_LONG },
  { key: "vide", label: "Vide", items: [], empty: { title: "Rien en attente", text: "Mettez un todo en attente depuis son détail quand il dépend de quelqu'un d'autre. Il quitte alors Aujourd'hui." } },
  { key: "vide-filtre", label: "Vide, filtre Perso", space: "perso", items: WAITING_ITEMS.filter((t) => t.space === "pro"), empty: { title: "Rien en attente en Perso", text: `${plural(WAITING.pro)} en Pro sont masqués par le filtre.`, action: showAll } },
], waiting);

/* --------------------------------------------------------------- Terminés */

const PARCEL = "Déposer le colis";
const doneItem = ([space, title, project, on]) => ({ space, title, project, on });
const FINISHED = [
  ["Aujourd'hui", DONE],
  ["Hier, mercredi 13 janvier", [
    ["pro", "Envoyer les factures de décembre", "Budget 2027"],
    ["perso", "Appeler le syndic"],
    ["pro", "Corriger la page de contact", "Refonte du site"],
  ].map(doneItem)],
  ["Mardi 12 janvier", [
    ["pro", "Rédiger le compte rendu de la réunion budget", "Budget 2027"],
    ["perso", "Acheter les joints du robinet", "Travaux cuisine"],
  ].map(doneItem)],
  ["Lundi 11 janvier", [
    ["perso", "Inscrire Tom au judo"],
    ["pro", "Relire les candidatures reçues", "Recrutement"],
    ["pro", "Planifier les congés de février"],
  ].map(doneItem)],
  ["Plus tôt en janvier", [
    ["perso", "Envoyer les vœux", undefined, "ven. 8"],
    ["pro", "Mettre à jour le modèle de devis", undefined, "jeu. 7"],
    ["perso", "Mesurer le plan de travail", "Travaux cuisine", "mar. 5"],
    ["pro", "Ouvrir les comptes des nouveaux arrivants", "Recrutement", "lun. 4"],
  ].map(doneItem)],
  ["Décembre 2026", [
    ["pro", "Clôturer le budget 2026", undefined, "jeu. 24"],
    ["perso", "Réserver le restaurant du 24", undefined, "ven. 18"],
    ["perso", "Faire ramoner la cheminée", undefined, "mar. 15"],
    ["pro", "Choisir la date de la réunion annuelle", undefined, "jeu. 10"],
  ].map(doneItem)],
];
function finished({ key, hidden, space = "tout", days = FINISHED, gone, message, empty }) {
  const shown = days.map(([day, items]) => [day, items.filter(visible(space)).filter((t) => t.title !== gone)]).filter(([, items]) => items.length);
  const masked = days.flatMap(([, items]) => items).filter((t) => !visible(space)(t)).length;
  const draw = (t) => row(t, { done: true, cls: "row--history", checkTo: "remis", extra: t.on ? meta("plan", "circle-check", "Fait", t.on) : "" });
  const body = empty ? emptyState(empty) : `${cols("Projet", "Fait")}${shown.map(([day, items]) => group(day, items.map(draw), { day: true })).join("\n")}<div class="more"><button type="button" class="btn btn--outline">Afficher les plus anciens</button></div>${maskedHint(masked, otherOf(space))}`;
  return shell({ key, hidden, space, message, current: "done", title: "Terminés", body });
}
const finishedPage = build("Terminés", "termines.html", [
  { key: "liste", label: "Liste longue" },
  ...FILTERS,
  { key: "remis", label: "Remis à faire", gone: PARCEL, message: "Remis à faire, dans Boîte de réception" },
  { key: "vide", label: "Vide", days: [], empty: { title: "Rien de terminé", text: "Les todos cochés se retrouvent ici, du plus récent au plus ancien." } },
  { key: "vide-filtre", label: "Vide, filtre Perso", space: "perso", days: [], empty: { title: "Rien de terminé en Perso", text: "11 todos en Pro sont masqués par le filtre.", action: showAll } },
], finished);

/* -------------------------------------------------------------- Recherche */

const m = (text) => text.replace(/r[ée]unions?/gi, "<mark>$&</mark>");
const FOUND = [
  { title: m("Réserver la salle de réunion"), space: "pro", plan: "lun. 18" },
  { title: m("Réunion de copropriété : envoyer le pouvoir"), space: "perso", project: "Administratif", due: "mer. 27" },
  { title: "Préparer l'ordre du jour de lundi", space: "pro", plan: "aujourd'hui", excerpt: m("Reprendre les points laissés ouverts à la dernière réunion d'équipe.") },
  { title: "Retour de Nadia sur le calendrier", space: "pro", project: "Refonte du site", waiting: true, excerpt: m("Dates proposées pendant la réunion du 12.") },
];
const FOUND_DONE = [
  { title: m("Rédiger le compte rendu de la réunion budget"), space: "pro", project: "Budget 2027", on: "mar. 12" },
  { title: m("Choisir la date de la réunion annuelle"), space: "pro", on: "10 déc. 2026" },
];
function search({ key, hidden, space = "tout", query = "", items = FOUND, done = FOUND_DONE, empty, typing = false }) {
  const [open, over] = [items, done].map((x) => x.filter(visible(space)));
  const masked = [...items, ...done].filter((t) => !visible(space)(t)).length;
  const under = (t) => (t.excerpt ? `<p class="row__excerpt">${t.excerpt}</p>` : "");
  const header = `<header class="find"><h1 class="only-desktop">Recherche</h1>
      <div class="find__field" role="searchbox" tabindex="0" aria-label="Rechercher dans les titres et les notes" ${query ? "" : "data-vide"}>${icon("search", "icon--sm")}<span>${query || "Titre ou note"}</span>${query ? `<button type="button" class="iconbtn" aria-label="Effacer la recherche" data-aller="ouverte">${icon("x")}</button>` : ""}</div>
      <button type="button" class="btn btn--ghost" data-aller="aujourdhui.html?vue=liste">Fermer</button>
    </header>`;
  const results = `${cols("Projet", "Prévu ou fait", "Échéance")}
    ${open.length ? group("À faire et en attente", open.map((t) => row(t, { under: under(t), quick: null, menu: false, checkTo: "resultats" }))) : ""}
    ${over.length ? group("Terminés", over.map((t) => row(t, { done: true, cls: "row--history", checkTo: "resultats", extra: meta("plan", "circle-check", "Fait", t.on) }))) : ""}
    ${maskedHint(masked, otherOf(space), "résultat").replace('data-aller="liste"', 'data-aller="resultats"')}`;
  const body = empty ? emptyState(empty) : typing ? `<p class="hint">Cherche dans les titres et les notes, terminés compris. Les accents et les majuscules ne comptent pas.</p>` : results;
  return shell({ key, hidden, space, header, current: "search", body, noDock: typing, escape: "aujourdhui.html?vue=liste" }).replace("</main>", `</main>${typing ? keyboard.replace("under keys", "keys keys--fixed only-mobile") : ""}`)
    .replaceAll('data-aller="liste"', 'data-aller="resultats"');
}
const searchPage = build("Recherche", "recherche.html", [
  { key: "ouverte", label: "Ouverture", typing: true },
  { key: "resultats", label: "Résultats", query: "reunion" },
  { key: "perso", label: "Résultats, filtre Perso", query: "reunion", space: "perso" },
  { key: "pro", label: "Résultats, filtre Pro", query: "reunion", space: "pro", skip: true },
  { key: "aucun", label: "Aucun résultat", query: "parasol", empty: { title: "Aucun résultat pour « parasol »", text: "Essayez un mot plus court, ou ajoutez-le à vos todos.", action: `<button type="button" class="btn btn--outline" data-aller="saisie.html?vue=titre">Ajouter « parasol »</button>` } },
], search);

export const LIST_PAGES = [inboxPage, upcomingPage, waitingPage, finishedPage, searchPage];
