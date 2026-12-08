/** Ce que toutes les routes d'écriture ont en commun : accès, lecture du corps, réponse. */
import "server-only";
import { cookies } from "next/headers";
import type { Echec } from "../application/casDUsage";
import type { Depot } from "../application/depot";
import { NOM_DU_COOKIE, accesValide } from "./acces";
import { statutHttp } from "./statut";
import { depotServeur } from "./supabase/serveur";

export type Corps = Record<string, unknown>;

/** Le visiteur a-t-il saisi le code de démonstration ? */
export async function aLAcces(): Promise<boolean> {
  const cookie = (await cookies()).get(NOM_DU_COOKIE)?.value;
  return accesValide(cookie, process.env.COOKIE_SECRET, new Date());
}

export async function lireCorps(requete: Request): Promise<Corps> {
  try {
    const corps: unknown = await requete.json();
    return corps && typeof corps === "object" && !Array.isArray(corps) ? (corps as Corps) : {};
  } catch {
    return {};
  }
}

/** Un champ texte du corps ; chaîne vide s'il manque ou n'est pas du texte. */
export function texte(corps: Corps, champ: string): string {
  const valeur = corps[champ];
  return typeof valeur === "string" ? valeur : "";
}

export function refus(statut: number, motif: string, message: string): Response {
  return Response.json({ ok: false, motif, message }, { status: statut });
}

/**
 * Une écriture : accès vérifié, cas d'usage exécuté, résultat traduit en HTTP.
 * 200 fait · 422 règle enfreinte · 404 introuvable · 400 demande invalide · 401 sans accès.
 */
export async function ecriture(
  requete: Request,
  action: (depot: Depot, corps: Corps) => Promise<{ ok: true } | Echec>,
): Promise<Response> {
  if (!(await aLAcces())) {
    return refus(401, "acces", "Saisissez le code de démonstration pour modifier le planning.");
  }
  try {
    const resultat = await action(depotServeur(), await lireCorps(requete));
    return Response.json(resultat, { status: statutHttp(resultat) });
  } catch (erreur) {
    console.error("[api]", erreur);
    return refus(500, "erreur", "Le serveur n'a pas pu enregistrer la modification. Réessayez.");
  }
}
