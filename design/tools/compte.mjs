/* Connexion, réglages, appareils connectés et aide des raccourcis (ticket #4). */
import { build, confirm, icon, scrim, shape, shell } from "./commun.mjs";

const EMAIL = "camille@example.com";

/* -------------------------------------------------------------- Connexion */

const alert = (text) => `<p class="field__error" role="alert">${icon("triangle-exclamation-point", "icon--sm")}${text}</p>`;
const signIn = ({ key, hidden, notice = "", value = "", error = "", step = "email", code = "", wait = 0, erase = false, busy = false, over = "", escape = "" }) => {
  const emailForm = `<h1>Connexion</h1>
      ${notice ? `<p class="signin__notice" role="status">${notice}</p>` : ""}
      <label class="field"><span>Adresse e-mail</span><input class="input" type="email" value="${value}" autocomplete="email" autocapitalize="none" spellcheck="false" ${error ? `aria-invalid="true"` : ""}></label>
      ${error ? alert(error) : ""}
      <button type="button" class="btn btn--primary" data-aller="code" ${busy ? "disabled" : ""}>Recevoir mon code</button>
      ${erase ? `<button type="button" class="btn btn--ghost" data-aller="effacer">Effacer cet appareil</button>` : ""}`;
  const codeForm = `<h1>Consultez votre messagerie</h1>
      <p role="status">Si un compte existe pour <b>${EMAIL}</b>, un code à six chiffres vient de lui être envoyé. Il est valable 10&nbsp;minutes.</p>
      <label class="field"><span>Code de connexion</span><input class="input input--code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="${code}" ${error ? `aria-invalid="true"` : ""}></label>
      ${error ? alert(error) : ""}
      <button type="button" class="btn btn--primary" data-aller="aujourdhui.html?vue=liste" ${code.length === 6 && !error ? "" : "disabled"}>Se connecter</button>
      <p class="signin__help">Rien reçu ? Vérifiez l'adresse et vos courriers indésirables.</p>
      <div class="signin__more"><button type="button" class="btn btn--outline" ${wait ? "disabled" : `data-aller="code"`}>${wait ? `Renvoyer un code (dans ${wait} s)` : "Renvoyer un code"}</button><button type="button" class="btn btn--ghost" data-aller="email">Changer d'adresse</button></div>`;
  return `<div data-ecran="${key}" ${hidden ? "hidden" : ""} ${escape ? `data-echap="${escape}"` : ""}>
  <main class="signin" ${over ? "inert" : ""}>
    <p class="signin__brand"><i>${shape("pro")}${shape("perso", true)}</i>Todo</p>
    <form>${step === "email" ? emailForm : codeForm}</form>
  </main>
  ${over}
</div>`;
};
const EXPIRED = "Votre session a expiré. Rien n'est perdu : reconnectez-vous pour retrouver vos todos.";
const ERASED = "Les todos ont été effacés de cet appareil. Ils reviendront à la prochaine connexion.";
const signInPage = build("Connexion", "connexion.html", [
  { key: "email", label: "Adresse" },
  { key: "invalide", label: "Adresse incomplète", value: "camille@", error: "Saisissez une adresse e-mail complète, par exemple prenom@exemple.fr." },
  { key: "trop", label: "Trop de demandes", value: EMAIL, error: "Trop de demandes pour le moment. Réessayez dans 3 min." },
  { key: "code", label: "Code", step: "code", wait: 42 },
  { key: "saisi", label: "Code saisi", step: "code", code: "482913", skip: true },
  { key: "incorrect", label: "Code incorrect", step: "code", code: "482913", error: "Code incorrect. Il vous reste 2 essais." },
  { key: "expire", label: "Code expiré", step: "code", code: "482913", error: "Ce code n'est plus valable. Demandez-en un nouveau." },
  { key: "session", label: "Session expirée", notice: EXPIRED, value: EMAIL, erase: true },
  { key: "effacer", label: "Effacer l'appareil", notice: EXPIRED, value: EMAIL, erase: true, escape: "session", over: confirm({ title: "Effacer les todos de cet appareil ?", text: "Les modifications pas encore synchronisées seront perdues. Le reste reviendra à la prochaine connexion.", action: "Effacer", to: "deconnecte", back: "session" }) },
  { key: "deconnecte", label: "Déconnecté", notice: `Vous êtes déconnecté. ${ERASED}` },
  { key: "a-distance", label: "Déconnecté à distance", notice: `Cet appareil a été déconnecté depuis un autre. ${ERASED}` },
], signIn);

/* --------------------------------------------------------------- Réglages */

const DEVICES = [
  { name: "Application sur iPhone", ic: "smartphone", since: "4 janvier", current: true },
  { name: "Safari sur Mac", ic: "laptop", since: "5 janvier", seen: "aujourd'hui à 9:12" },
  { name: "Chrome sur Windows", ic: "laptop", since: "2 novembre 2026", seen: "le 18 décembre à 17:40" },
];
const device = (d) => `<li class="device">${icon(d.ic)}<div><b>${d.name}</b><p>${d.current ? `Cet appareil. Connecté le ${d.since}` : `Utilisé ${d.seen}. Connecté le ${d.since}`}</p></div>${d.current ? "" : `<button type="button" class="btn btn--outline" aria-label="Déconnecter ${d.name}" data-aller="appareil">Déconnecter</button>`}</li>`;
const DEVICE_LIST = `<ul>${DEVICES.map(device).join("\n")}</ul><button type="button" class="btn btn--ghost btn--start" data-aller="tous">Déconnecter tous les autres appareils</button>`;
function settings({ key, hidden, devices = DEVICE_LIST, over, message, escape }) {
  const body = `<div class="settings settings--account">
    <section><h2>Compte</h2>
      <div class="setting"><div><b>${EMAIL}</b><p>Connecté sur cet appareil</p></div><button type="button" class="btn btn--outline" data-aller="deconnexion">Se déconnecter</button></div>
    </section>
    <section><h2>Appareils connectés</h2>${devices}</section>
    <section class="only-desktop"><h2>Clavier</h2>
      <div class="setting"><div><b>Raccourcis</b><p>La touche <kbd>?</kbd> les affiche depuis n'importe quel écran.</p></div><button type="button" class="btn btn--outline" data-aller="raccourcis.html?vue=aide">Voir les raccourcis</button></div>
    </section>
  </div>`;
  return shell({ key, hidden, over, message, escape, undo: null, current: "settings", title: "Réglages", body, noFilter: true });
}
const settingsPage = build("Réglages et appareils", "reglages.html", [
  { key: "compte", label: "Réglages" },
  { key: "deconnexion", label: "Se déconnecter", escape: "compte", over: confirm({ title: "Se déconnecter ?", text: "Les todos seront effacés de cet appareil. Ils restent sur le serveur et reviendront à la prochaine connexion.", action: "Se déconnecter", to: "connexion.html?vue=deconnecte", back: "compte" }) },
  { key: "deconnexion-perte", label: "Se déconnecter, 2 modifications à envoyer", escape: "compte", over: confirm({ title: "Se déconnecter et perdre 2 modifications ?", text: "Elles n'ont pas encore été envoyées, car cet appareil est hors ligne. Pour les garder, attendez le retour du réseau.", action: "Se déconnecter", to: "connexion.html?vue=deconnecte", back: "compte" }) },
  { key: "appareil", label: "Déconnecter un appareil", escape: "compte", over: confirm({ title: "Déconnecter Chrome sur Windows ?", text: "Ses todos seront effacés à sa prochaine ouverture en ligne, avec ses modifications pas encore synchronisées.", action: "Déconnecter", to: "fait", back: "compte" }) },
  { key: "tous", label: "Déconnecter tous les autres", escape: "compte", over: confirm({ title: "Déconnecter les 2 autres appareils ?", text: "Leurs todos seront effacés à leur prochaine ouverture en ligne, avec leurs modifications pas encore synchronisées.", action: "Tout déconnecter", to: "seul", back: "compte" }) },
  { key: "fait", label: "Appareil déconnecté", devices: `<ul>${DEVICES.slice(0, 2).map(device).join("\n")}</ul>`, message: "Chrome sur Windows est déconnecté" },
  { key: "seul", label: "Un seul appareil", devices: `<ul>${device(DEVICES[0])}</ul><p class="settings__note">Aucun autre appareil n'est connecté.</p>`, message: "Les autres appareils sont déconnectés" },
  { key: "chargement", label: "Chargement", devices: `<p class="settings__note" role="status">Chargement de vos appareils…</p>` },
  { key: "indisponible", label: "Liste indisponible", devices: `<p class="settings__note" role="alert">Liste indisponible pour le moment. Vérifiez votre connexion, puis réessayez.</p><button type="button" class="btn btn--outline btn--start" data-aller="compte">Réessayer</button>` },
], settings);

/* ------------------------------------------------------------- Raccourcis */

const KEYS = [
  ["Partout", [["N", "Ajouter un todo"], ["/", "Rechercher"], ["F", "Changer de filtre : Tout, Pro, Perso"], ["P 0", "Ajouter ou retirer P0 du filtre (puis 1, 2)"], ["P T", "Afficher toutes les priorités"], ["Z", "Annuler le dernier geste"], ["Échap", "Fermer"], ["?", "Afficher cette aide"]]],
  ["Dans une liste", [["↑ ↓", "Passer d'un todo à l'autre"], ["Entrée", "Ouvrir"], ["C", "Cocher ou décocher"], ["D", "Reporter à demain"], ["S", "Reporter à la semaine prochaine"], ["R", "Choisir une autre date"], ["W", "Mettre en attente ou reprendre"]]],
  ["Changer d'écran", [["G A", "Aujourd'hui"], ["G B", "Boîte de réception"], ["G V", "À venir"], ["G W", "En attente"], ["G T", "Terminés"], ["G P", "Projets"]]],
];
const helpDialog = `${scrim("aujourdhui.html?vue=liste")}
  <div class="sheet dialog dialog--wide" role="dialog" aria-modal="true" aria-label="Raccourcis clavier">
    <div class="dialog__head"><h2>Raccourcis clavier</h2><button type="button" class="iconbtn" aria-label="Fermer" data-aller="aujourdhui.html?vue=liste">${icon("x")}</button></div>
    <div class="keymap">${KEYS.map(([title, keys]) => `<section><h3>${title}</h3><dl>${keys.map(([k, what]) => `<div><dt>${k.split(" ").map((x) => `<kbd>${x}</kbd>`).join(/^[GP] /.test(k) ? " puis " : " ")}</dt><dd>${what}</dd></div>`).join("")}</dl></section>`).join("")}</div>
    <p class="settings__note">Les raccourcis sont inactifs pendant la saisie d'un texte.</p>
  </div>`;
const helpPage = build("Raccourcis clavier", "raccourcis.html", [{ key: "aide", label: "Aide", desktopOnly: true }], ({ key, hidden }) =>
  shell({ key, hidden, current: "settings", title: "Réglages", body: "", over: helpDialog, escape: "aujourdhui.html?vue=liste", noFilter: true }));

export const ACCOUNT_PAGES = [signInPage, settingsPage, helpPage];
