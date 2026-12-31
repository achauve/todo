/* Écran Aujourd'hui et saisie rapide (ticket #2). */
import { write, icon, shape, SPACES, DENTIST, CANTEEN, LATE, TODAY, DONE, row, list, shell, emptyState, cols, maskedHint, vues, doneGroup, scrim, reportMenu, plusSheet, keyboard, calendar, projectPicker, page } from "./commun.mjs";
/* ------------------------------------------------------------------- Écran */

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
  const body = empty ? emptyState(empty) : `
    ${cols("Projet", "Prévu", "Échéance")}
    ${l.length ? `<section class="group group--late" aria-label="En retard">
      <div class="group__head"><h2>En retard <span>${l.length}</span></h2><button type="button" class="btn btn--ghost" aria-haspopup="menu" data-aller="tout-reporter">Tout reporter</button></div>
      ${list(l.map((t) => draw(t, true)))}
    </section>` : ""}
    <section class="group" aria-label="Aujourd'hui">
      <div class="group__head"><h2>Aujourd'hui <span>${d.length - (checked ? 1 : 0)}</span></h2></div>
      ${list(d.map((t) => draw(t, false)))}
    </section>`;
  return shell({
    key, space, count, message, over, hidden, escape, current: "today", title: "Aujourd'hui", sub: "jeudi 14 janvier",
    body: `${body}${f.length ? doneGroup(f, doneOpen) : ""}${empty ? "" : maskedHint(masked, other)}`,
  });
}

function capture({ title = "", found = "", plan = "today", date = "", space = "pro", project = "", due = "", under = "keys" }) {
  const pick = (label, on, to = "") => `<button type="button" class="pick" aria-pressed="${on}" ${to ? `data-aller="${to}"` : ""}>${label}</button>`;
  // Un projet choisi prend sa propre ligne sur mobile : son nom n'est jamais coupé.
  const projectButton = `<button type="button" class="pick${project ? " pick--project" : ""}" aria-expanded="${under === "projects"}" data-aller="projet">${icon("folder", "icon--sm")}<span>${project || "Projet"}</span></button>`;
  const dueButton = `<button type="button" class="pick pick--due" aria-pressed="${!!due}">${icon("flag", "icon--sm")}<span>${due || "Échéance"}</span></button>`;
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
      ${project ? dueButton + projectButton : projectButton + dueButton}
    </div>
    ${{ keys: keyboard, cal: calendar, projects: projectPicker }[under]}
    <p class="capture__foot"><span><kbd>Entrée</kbd>Ajouter</span><span><kbd>Tab</kbd>Champ suivant</span><span><kbd>Échap</kbd>Fermer</span></p>
  </div>`;
}
const found = (text, action = "Ignorer", to = "refusee") => `<div class="found" role="status">${icon("calendar-days", "icon--sm")}<span>${text}</span><button type="button" data-aller="${to}">${action}</button></div>`;

export const TODAY_VIEWS = [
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
  { key: "projet", label: "Choix du projet", c: { title: "Appeler Paul", project: "Budget 2027", under: "projects" } },
  { key: "date", label: "Choix d'une date", c: { title: "Appeler Paul", plan: "date", date: "jeu. 21", under: "cal" } },
  { key: "complet", label: "Tout rempli", c: { title: "Appeler Paul", plan: "week", project: "Budget 2027", due: "ven. 22" } },
  { key: "projet-long", label: "Projet au nom long", c: { title: "Appeler Paul", project: "Rénovation de la maison de campagne", space: "perso", due: "ven. 22" } },
  { key: "ajoute", label: "Ajouté, saisie suivante", c: { found: found("Ajouté pour demain : Appeler Paul", "Annuler", "reconnue").replace('class="found"', 'class="found found--added"').replace("#i-calendar-days", "#i-check") } },
];
write("aujourdhui.html", page("Aujourd'hui", TODAY_VIEWS.map((v, i) => screen({ ...v, hidden: i > 0 })).join("\n"), vues(TODAY_VIEWS)));
write("saisie.html", page("Saisie rapide", CAPTURE_VIEWS.map((v, i) => screen({ key: v.key, over: capture(v.c), hidden: i > 0, escape: "aujourdhui.html?vue=liste" })).join("\n"), vues(CAPTURE_VIEWS)));

