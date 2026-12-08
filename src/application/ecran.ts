/**
 * Ce que lit un écran ouvert. Il rappelle régulièrement avec la dernière version qu'il
 * connaît : tant que rien n'a été écrit, la réponse tient en une ligne et la base n'est
 * interrogée que sur son numéro de version.
 */
import { ecartEnJours, estUnJour } from "../domaine/calendrier";
import type { Depot, Instantane } from "./depot";

/** Le planning affiche trois semaines au plus ; au-delà, la demande ne vient pas de l'écran. */
export const FENETRE_MAXIMALE_JOURS = 62;

export interface DemandeDEcran {
  du: string;
  au: string;
  /** La version que l'écran affiche déjà, telle qu'il l'envoie. */
  versionConnue?: string | null;
}

export type Ecran =
  | { ok: true; inchange: true; version: number }
  | ({ ok: true; inchange: false } & Instantane)
  | { ok: false; motif: "invalide"; message: string };

export async function lireEcran(depot: Depot, { du, au, versionConnue }: DemandeDEcran): Promise<Ecran> {
  if (!estUnJour(du) || !estUnJour(au)) {
    return { ok: false, motif: "invalide", message: "Les dates « du » et « au » sont attendues au format AAAA-MM-JJ." };
  }
  const duree = ecartEnJours(du, au);
  if (duree < 0 || duree > FENETRE_MAXIMALE_JOURS) {
    return { ok: false, motif: "invalide", message: `La période demandée doit couvrir de 1 à ${FENETRE_MAXIMALE_JOURS + 1} jours.` };
  }

  if (versionConnue && /^\d+$/.test(versionConnue)) {
    const version = await depot.version();
    if (version === Number(versionConnue)) return { ok: true, inchange: true, version };
  }
  return { ok: true, inchange: false, ...(await depot.lireInstantane({ du, au })) };
}
