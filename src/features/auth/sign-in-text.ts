/** Texts of the sign-in page. None says whether an address has an account. */

export const INVALID_EMAIL =
  "Saisissez une adresse e-mail complète, par exemple prenom@exemple.fr.";
export const REQUEST_UNAVAILABLE =
  "Envoi impossible pour le moment. Vérifiez votre connexion, puis réessayez.";
export const VERIFY_UNAVAILABLE =
  "Vérification impossible pour le moment. Vérifiez votre connexion, puis réessayez.";
export const CODE_EXPIRED =
  "Ce code n'est plus valable. Demandez-en un nouveau.";
export const DEVICE_UNAVAILABLE =
  "Cet appareil n'a pas pu enregistrer la connexion. Rechargez l'application, puis demandez un nouveau code.";

export function invalidCode(attemptsLeft: number): string {
  if (attemptsLeft === 0) return CODE_EXPIRED;
  const left = attemptsLeft === 1 ? "1 essai" : `${attemptsLeft} essais`;
  return `Code incorrect. Il vous reste ${left}.`;
}

/** « Trop de demandes. Réessayez dans 3 min. » */
export function tooManyRequests(retryAfter: number): string {
  const wait =
    retryAfter < 60
      ? `${Math.max(1, Math.ceil(retryAfter))} s`
      : `${Math.ceil(retryAfter / 60)} min`;
  return `Trop de demandes pour le moment. Réessayez dans ${wait}.`;
}
