/* Page des fondations : couleurs, typographie, composants et états. */
import { ALL, markdown } from "./note.mjs";
import { write, prio, LATE, TODAY, DONE, check, row, filter, page } from "./commun.mjs";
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
${demo("Filtres : espace, puis priorité", filter("pro"))}
${demo("Filtres actifs : Pro, P0 et P1", filter("pro", ["P0", "P1"]))}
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
${demo("Priorité : P0 pleine, P1 au trait noir, P2 au trait gris, rien sinon", `<div>${prio("P0")}${prio("P1")}${prio("P2")}</div>`)}
<div class="demo demo--wide"><p>Ligne : à faire, échéance du jour, en retard, focus clavier, faite</p><div>
${row({ title: "Acheter une ampoule pour l'entrée", space: "perso" })}${row(T)}${row(LATE[0], { late: true })}${row(TODAY[4], { cls: "row--focus" })}${row(DONE[0], { done: true })}</div></div>
</div>
<h2>Note mise en forme</h2>
<div class="themes">${["light", "dark"].map((t) => `<div class="${t} theme md">${markdown(ALL)}</div>`).join("")}</div>
</main>`));

