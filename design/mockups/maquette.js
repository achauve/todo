/*
 * Outil de maquette : ne fait PAS partie de l'interface à développer.
 *
 * Choisit l'écran, le thème et l'état de synchronisation, par l'URL
 * (?vue=…&theme=light|dark&etat=a-jour|hors-ligne) ou avec le bouton « Maquette ».
 * Le bouton est masqué dans la planche et avec ?outils=0. Sans JavaScript,
 * la page affiche son premier écran en thème clair.
 *
 *   data-ecran="cle"          un écran complet, un seul visible à la fois
 *   data-bascule              au clic, coche ou décoche une case de la note
 *   data-aller="cle"          au clic, ouvre cet écran (ou « page.html?vue=cle »)
 */
(function () {
  var root = document.documentElement;
  var params = new URLSearchParams(location.search);
  var groups = [
    { key: "theme", label: "Thème", options: [["light", "Clair"], ["dark", "Sombre"]] },
  ];
  var state = { theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light" };
  if (root.dataset.vues) {
    groups.push({ key: "etat", label: "Synchronisation", options: [["a-jour", "À jour"], ["hors-ligne", "Hors ligne"]] });
    groups.push({ key: "vue", label: "Écran", options: root.dataset.vues.split("|").map(function (v) { return v.split(":"); }) });
    state.etat = "a-jour";
    state.vue = groups[2].options[0][0];
  }
  groups.forEach(function (g) {
    var v = params.get(g.key);
    if (g.options.some(function (o) { return o[0] === v; })) state[g.key] = v;
  });

  var each = function (selector, fn) { Array.prototype.forEach.call(document.querySelectorAll(selector), fn); };

  function apply() {
    root.classList.toggle("dark", state.theme === "dark");
    if (state.etat) root.dataset.etat = state.etat;
    each("[data-ecran]", function (el) { el.hidden = el.dataset.ecran !== state.vue; });
    each(".mk [data-key]", function (b) { b.setAttribute("aria-pressed", String(state[b.dataset.key] === b.dataset.value)); });
  }
  apply(); // thème posé avant le premier affichage

  function go(target) {
    if (target.indexOf(".html") !== -1) {
      location.href = target + "&theme=" + state.theme + "&etat=" + state.etat + (params.get("outils") === "0" ? "&outils=0" : "");
      return;
    }
    state.vue = target;
    params.set("vue", target);
    try { history.replaceState(null, "", "?" + params); } catch { /* refusé en file:// par certains navigateurs */ }
    apply();
    each("[data-ecran]:not([hidden]) textarea", function (el) { el.focus(); }); // prêt à écrire
  }

  document.addEventListener("click", function (e) {
    var box = e.target.closest("[data-bascule]");
    if (box) return box.setAttribute("aria-checked", String(box.getAttribute("aria-checked") !== "true"));
    var el = e.target.closest("[data-aller]");
    var link = e.target.closest(".md a");
    if (link) return e.preventDefault(); // adresses fictives
    if (!el || (el.matches(".md") && String(getSelection()))) return;
    e.preventDefault();
    go(el.dataset.aller);
  });
  // Échap ferme le panneau ouvert, N ouvre la saisie : les deux raccourcis de ces maquettes.
  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.key !== "Escape" && e.target.matches("textarea"))) return;
    var open = document.querySelector("[data-ecran]:not([hidden])");
    var target = open && (e.key === "Escape" ? open.dataset.echap : e.key === "n" ? open.dataset.nouveau : null);
    if (target) go(target);
  });

  var framed = window.self !== window.top;
  document.addEventListener("DOMContentLoaded", function () {
    if (framed) {
      var s = document.createElement("style");
      s.textContent = "html{scrollbar-width:none}html::-webkit-scrollbar{display:none}";
      document.head.appendChild(s);
    } else if (params.get("outils") !== "0") {
      var box = document.createElement("details");
      box.className = "mk";
      box.innerHTML = "<summary>Maquette</summary><div class='mk__panel'>" + groups.map(function (g) {
        return "<div><p>" + g.label + "</p>" + g.options.map(function (o) {
          return "<button type='button' data-key='" + g.key + "' data-value='" + o[0] + "'>" + o[1] + "</button>";
        }).join("") + "</div>";
      }).join("") + "</div>";
      box.addEventListener("click", function (e) {
        var b = e.target.closest("[data-key]");
        if (!b) return;
        if (b.dataset.key === "vue") return go(b.dataset.value);
        state[b.dataset.key] = b.dataset.value;
        apply();
      });
      document.body.appendChild(box);
    }
    apply();
  });
})();
