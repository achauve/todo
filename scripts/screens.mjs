/**
 * The pages that open without network: every page of the application. The
 * service worker keeps the document that `next build` prerenders for each one.
 * scripts/screens.test.mjs compares this list with src/app/.
 */
export const SCREENS = [
  "/",
  "/a-venir",
  "/boite-de-reception",
  "/conflits",
  "/connexion",
  "/en-attente",
  "/projets",
  "/recherche",
  "/reglages",
  "/termines",
];
