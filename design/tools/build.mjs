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
 * Une page par module : aujourdhui.mjs, listes.mjs, gestion.mjs, compte.mjs, fondations.mjs. Ce qu'elles
 * partagent est dans commun.mjs, la planche est ici.
 *
 * Toutes les données sont fictives. Date de référence : jeudi 14 janvier 2027.
 */
import { CAPTURE_VIEWS, TODAY_VIEWS } from "./aujourdhui.mjs";
import { write } from "./commun.mjs";
import "./fondations.mjs";
import { LIST_PAGES } from "./listes.mjs";
import { MANAGE_PAGES } from "./gestion.mjs";
import { ACCOUNT_PAGES } from "./compte.mjs";

// La planche, dans l'ordre : [titre, fichier, écrans]. `skip` : écran absent de la planche.
const SECTIONS = [
  ["Aujourd'hui", "aujourdhui.html", TODAY_VIEWS],
  ["Saisie rapide", "saisie.html", CAPTURE_VIEWS],
  ...LIST_PAGES,
  ...MANAGE_PAGES,
  ...ACCOUNT_PAGES,
].map(([title, file, views]) => [title, file, views.filter((v) => !v.skip)]);

/* ----------------------------------------------------------------- Planche */

const frame = (file, v, size, t) => {
  const src = `${file}?vue=${v.key}&theme=${t}`;
  const label = `${v.label}, ${size === "phone" ? "375" : "1280"} px, ${t === "dark" ? "sombre" : "clair"}`;
  return `<figure class="${size}"><figcaption><a href="${src}">${label}</a></figcaption><iframe src="${src}" title="${label}" loading="lazy"></iframe></figure>`;
};
const board = (file, views) => views.map((v) => `<h3 id="${file.split(".")[0]}-${v.key}">${v.label}</h3><div class="line">${v.desktopOnly ? "" : ["light", "dark"].map((t) => frame(file, v, "phone", t)).join("")}${v.mobileOnly ? "" : ["light", "dark"].map((t) => frame(file, v, "desktop", t)).join("")}</div>`).join("\n");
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
<p>Chaque écran est montré à 375 px puis à 1280 px, en clair et en sombre ; faites défiler chaque rangée vers la droite. Le lien au-dessus d'un cadre l'ouvre seul, pour cliquer dedans. Les todos sont fictifs.</p>
<nav><a href="fondations.html?theme=light">Fondations, clair</a><a href="fondations.html?theme=dark">Fondations, sombre</a><a href="grand-ecran.html">Grand écran, 1440 à 2560 px</a></nav>
${SECTIONS.map(([title, file, views]) => `<h2>${title}</h2><nav>${links(file, views)}</nav>
${board(file, views)}`).join("\n")}
</body>
</html>
`);
/* ------------------------------------------------------------ Grand écran */

// Les mêmes pages à 1440, 1920 et 2560 px, réduites à la largeur de la fenêtre.
const WIDE = [
  ["Liste longue", "aujourdhui.html?vue=longue"],
  ["Liste longue, détail ouvert", "detail.html?vue=liste-longue"],
  ["Liste courte", "aujourdhui.html?vue=courte"],
  ["Liste courte, détail ouvert", "detail.html?vue=liste-courte"],
  ["Recherche", "recherche.html?vue=resultats"],
  ["Projets", "projets.html?vue=archives"],
  ["Conflits à trier", "conflits.html?vue=liste"],
  ["Réglages", "reglages.html?vue=compte"],
  ["Écran vide", "aujourdhui.html?vue=vide"],
  ["Variante : contenu centré, 1 600 px au plus", "aujourdhui.html?vue=variante-large", [[2560, 1440]]],
];
const wideId = (src) => src.replace(".html?vue=", "-");
write("grand-ecran.html", `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Grand écran</title>
<!-- Généré par design/tools/build.mjs : ne pas modifier à la main. -->
<link rel="stylesheet" href="tokens.css">
<style>
body { margin: 0; padding: 2rem 1.5rem 4rem; background: var(--secondary); color: var(--foreground); font: 0.9375rem/1.375rem var(--typeface-sans); }
h1 { margin: 0; font-size: 1.75rem; line-height: 2.25rem; letter-spacing: -0.02em; } h2 { margin: 3rem 0 0; font-size: 1.375rem; scroll-margin-top: 1rem; }
p { max-width: 46rem; margin: 0.5rem 0; } a { color: inherit; text-underline-offset: 3px; }
nav { display: flex; flex-wrap: wrap; gap: 0.375rem 1rem; margin-top: 0.5rem; }
figure { margin: 1rem 0 0; } figcaption { margin-bottom: 0.375rem; font-size: 0.8125rem; }
.fit { overflow: hidden; border-radius: 0.5rem; box-shadow: 0 0 0 1px var(--input); background: var(--background); }
iframe { display: block; border: 0; transform-origin: 0 0; }
</style>
</head>
<body>
<h1>Grand écran</h1>
<p>Chaque écran à 1 440, 1 920 et 2 560 px de large, réduit à la largeur de cette fenêtre. Le lien au-dessus d'un cadre l'ouvre seul, à la taille de votre écran. Les todos sont fictifs.</p>
<nav><a href="?theme=light">Clair</a><a href="?theme=dark">Sombre</a></nav>
<nav>${WIDE.map(([title, src]) => `<a href="#${wideId(src)}">${title}</a>`).join("")}</nav>
${WIDE.map(([title, src, sizes = [[1440, 900], [1920, 1080], [2560, 1440]]]) => `<h2 id="${wideId(src)}">${title}</h2>
${sizes.map(([w, h]) => `<figure><figcaption><a href="${src}">${title}, ${w} px</a></figcaption><div class="fit" style="max-width:${w}px"><iframe data-src="${src}" width="${w}" height="${h}" title="${title}, ${w} px" loading="lazy"></iframe></div></figure>`).join("\n")}`).join("\n")}
<script>
var theme = new URLSearchParams(location.search).get("theme") === "dark" ? "dark" : "light";
document.documentElement.classList.toggle("dark", theme === "dark");
document.querySelectorAll("figcaption a").forEach(function (a) { a.href += "&theme=" + theme; });
var frames = document.querySelectorAll("iframe");
frames.forEach(function (f) { f.src = f.dataset.src + "&theme=" + theme; });
function fit() {
  frames.forEach(function (f) {
    var scale = Math.min(1, f.parentElement.clientWidth / f.width);
    f.style.transform = "scale(" + scale + ")";
    f.parentElement.style.height = f.height * scale + "px";
  });
}
addEventListener("resize", fit);
fit();
</script>
</body>
</html>
`);
console.log(`design/mockups : fondations, index, grand-ecran, ${SECTIONS.map(([, file]) => file).join(", ")}`);
