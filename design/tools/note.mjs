/*
 * Note d'un todo : le Markdown des exemples et sa mise en forme (ticket #77).
 *
 * `markdown` ne sert qu'à ces maquettes : il montre le même texte lu et écrit.
 * Il ne sait lire que les exemples de ce fichier, il n'est pas à reprendre dans l'application.
 */
import { icon } from "./commun.mjs";

export const SHORT = `Vérifier les chiffres de la **page 3** avant l'envoi.

Document : https://docs.example.com/comite-janvier

Karim a une question sur le total.`;

export const ALL = `# Comité de janvier
Relire **avant jeudi** la version *provisoire*, ~~12 pages~~ 14 pages.

## À vérifier
- [x] Total du budget
- [ ] Chiffres de la page 3, à comparer avec ceux envoyés par Nadia
- [ ] Liste des invités

## Ordre du jour
1. Résultats par équipe
2. Écarts
   - Formation
   - Déplacements

### Déjà décidé
> Le budget de formation est reconduit en 2027.

Fichier \`comite-janvier.xlsx\`, dans [le dossier partagé](https://docs.example.com/comite).

\`\`\`
ecart = prevu - realise
\`\`\`

---

Question de Karim : https://docs.example.com/question-12`;

export const LONG = `## Plan proposé
1. Rappel des objectifs
2. Résultats par équipe
3. Écarts et explications
4. Décisions attendues

## Avant la réunion
- [x] Demander à Léa les photos de l'atelier
- [x] Relire les chiffres avec Nadia
- [ ] Reprendre la liste des questions posées pendant la dernière réunion, tenue par Karim
- [ ] Réserver la salle
- [ ] Envoyer le support la veille

## Documents
Chiffres : https://docs.example.com/resultats/2027/premier-trimestre/version-de-travail-partagee

Modèle de l'an dernier : https://docs.example.com/modele

## Points à expliquer
- **Formation** : deux sessions reportées de mars à avril, le montant ne change pas.
- **Déplacements** : plus de trajets que prévu, à cause de l'ouverture du second site.
- **Matériel** : la commande est passée, la livraison est attendue fin février.

Garder dix minutes pour les questions, et finir par les décisions.`;

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const link = (href, text) => `<a href="${href}">${text}<span class="sr"> (nouvel onglet)</span></a>`;
const inline = (s) => escape(s).split(/(`[^`]+`)/).map((part) => (part.startsWith("`")
  ? `<code>${part.slice(1, -1)}</code>`
  : part
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)|(https?:\/\/\S+)/g, (_, text, href, url) => (url ? link(url, url.replace(/^https?:\/\//, "")) : link(href, text)))
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>").replace(/~~(.+?)~~/g, "<del>$1</del>"))).join("");

const task = (done, text) => `<li class="task"><button type="button" role="checkbox" aria-checked="${done}" aria-label="${text.replace(/[*~`]/g, "")}" data-bascule><span>${icon("check")}</span></button><span>${inline(text)}</span></li>`;

export function markdown(source) {
  const lines = source.split("\n");
  const out = [];
  const take = (test) => { const got = []; while (lines.length && test.test(lines[0])) got.push(lines.shift()); return got; };
  while (lines.length) {
    const line = lines[0];
    let m;
    if (!line) lines.shift();
    else if ((m = line.match(/^(#{1,3}) (.+)/))) { lines.shift(); out.push(`<h${m[1].length + 3}>${inline(m[2])}</h${m[1].length + 3}>`); }
    else if (line === "---") { lines.shift(); out.push("<hr>"); }
    else if (line === "```") { lines.shift(); out.push(`<pre class="scroll" tabindex="0"><code>${escape(take(/^(?!```)/).join("\n"))}</code></pre>`); lines.shift(); }
    else if (line.startsWith("> ")) out.push(`<blockquote>${take(/^> /).map((l) => inline(l.slice(2))).join("<br>")}</blockquote>`);
    else if (/^- \[[ x]\] /.test(line)) out.push(`<ul class="tasks">${take(/^- \[[ x]\] /).map((l) => task(l[3] === "x", l.slice(6))).join("")}</ul>`);
    else if (line.startsWith("- ")) out.push(`<ul>${take(/^- /).map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`);
    else if (/^\d+\. /.test(line)) {
      const items = [];
      for (const l of take(/^(\d+\. | {3}- )/)) {
        if (l.startsWith(" ")) items.at(-1).sub.push(l.slice(5));
        else items.push({ text: l.replace(/^\d+\. /, ""), sub: [] });
      }
      out.push(`<ol>${items.map((i) => `<li>${inline(i.text)}${i.sub.length ? `<ul>${i.sub.map((s) => `<li>${inline(s)}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ol>`);
    } else out.push(`<p>${take(/^(?!#{1,3} |---$|```|> |- |\d+\. )./).map(inline).join("<br>")}</p>`);
  }
  return out.join("\n");
}

// Le clavier de l'iPhone et sa barre, dessinés pour montrer la place qu'ils prennent.
const KEYS = `<div class="keys only-mobile" aria-hidden="true"><p>${icon("check")}</p>${["azertyuiop", "qsdfghjklm", "wxcvbn'"].map((r) => `<div>${[...r].map((k) => `<i>${k}</i>`).join("")}</div>`).join("")}<div><i class="sp">espace</i><i class="go">retour</i></div></div>`;

// `write` et `read` : écrans où mènent « Modifier » et « OK ».
export function noteField({ note, editing, write, read, title }) {
  const text = note ? markdown(note) : `<p class="is-empty">Ajouter une note</p>`;
  return editing
    ? `<div class="note">
      <header class="note__bar only-mobile"><div><h3>Note</h3><p>${title}</p></div><button type="button" class="btn btn--primary" data-aller="${read}">OK</button></header>
      <div class="note__head only-desktop"><h3>Note</h3><button type="button" class="btn btn--ghost" data-aller="${read}">OK<kbd>Échap</kbd></button></div>
      <textarea class="note__box is-focus" aria-label="Note" placeholder="Ajouter une note">${escape(note).replace(/\n/g, "&#10;")}</textarea>
      ${KEYS}
    </div>`
    : `<div class="note">
      <div class="note__head"><h3>Note</h3>${note ? `<button type="button" class="btn btn--ghost" aria-label="Modifier la note" data-aller="${write}">Modifier</button>` : ""}</div>
      ${note ? `<div class="note__box md" role="region" aria-label="Note" tabindex="0" data-aller="${write}">${text}</div>` : `<button type="button" class="note__box" data-aller="${write}"><span class="is-empty">Ajouter une note</span></button>`}
    </div>`;
}
