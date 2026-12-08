/** Le rapport de génération, mis en forme pour l'écran. Fonctions pures. */
import { formaterJour } from "../../domaine/calendrier";
import type { BesoinNonCouvert } from "../../domaine/generateur";
import { libelleCreneau } from "../../domaine/regles";

export interface RapportAffiche {
  id: string;
  serviceId: string;
  /** Le lundi de la semaine générée. */
  semaine: string;
  affectationsCreees: number;
  nonCouverts: BesoinNonCouvert[];
  creeLe: string;
}

export interface LigneDeRapport {
  cle: string;
  /** « jeudi 10 décembre, après-midi » */
  ou: string;
  /** « 1 IDE manquant » */
  quoi: string;
  /** « Sur 8 IDE : 3 déjà en poste ce jour-là, … » */
  pourquoi: string;
}

/** Le rapport le plus récent de ce service pour cette semaine. */
export function dernierRapport<R extends Pick<RapportAffiche, "serviceId" | "semaine" | "creeLe">>(
  rapports: readonly R[],
  serviceId: string,
  lundi: string,
): R | null {
  let dernier: R | null = null;
  for (const rapport of rapports) {
    if (rapport.serviceId !== serviceId || rapport.semaine !== lundi) continue;
    if (!dernier || rapport.creeLe > dernier.creeLe) dernier = rapport;
  }
  return dernier;
}

export function placesNonCouvertes(nonCouverts: readonly BesoinNonCouvert[]): number {
  return nonCouverts.reduce((total, besoin) => total + besoin.manque, 0);
}

/**
 * Une ligne par place restée vide. Le lieu et le manque viennent des données ;
 * la raison est la fin de l'explication écrite par le générateur.
 */
export function lignesDuRapport(nonCouverts: readonly BesoinNonCouvert[]): LigneDeRapport[] {
  return nonCouverts.map((besoin) => {
    const quoi = `${besoin.manque} ${besoin.fonction} manquant${besoin.manque > 1 ? "s" : ""}`;
    const apresLeManque = besoin.explication.split(`${quoi}. `)[1];
    return {
      cle: `${besoin.poste.serviceId}|${besoin.poste.jour}|${besoin.poste.creneau}|${besoin.fonction}`,
      ou: `${formaterJour(besoin.poste.jour)}, ${libelleCreneau(besoin.poste.creneau)}`,
      quoi,
      pourquoi: apresLeManque ?? besoin.explication,
    };
  });
}
