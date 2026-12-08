/**
 * Mises à jour de l'état affiché : l'affichage immédiat d'une action de l'écran, puis la
 * comparaison de deux lectures du serveur. Fonctions pures, sans règle métier.
 */
import type { Absence, Affectation, Etat } from "../../domaine/types";

/**
 * Ajoute ou remplace une affectation. Un agent n'a qu'un poste par jour : toute autre
 * affectation du même agent ce jour-là est une version périmée de celle-ci (par exemple
 * l'affichage immédiat d'un glisser-déposer, avant la confirmation du serveur).
 */
export function avecAffectation(etat: Etat, affectation: Affectation): Etat {
  const autres = etat.affectations.filter(
    (a) => a.id !== affectation.id && !(a.agentId === affectation.agentId && a.jour === affectation.jour),
  );
  return { ...etat, affectations: [...autres, affectation] };
}

export function sansAffectation(etat: Etat, id: string): Etat {
  if (!etat.affectations.some((a) => a.id === id)) return etat;
  return { ...etat, affectations: etat.affectations.filter((a) => a.id !== id) };
}

export function avecAbsence(etat: Etat, absence: Absence): Etat {
  return { ...etat, absences: [...etat.absences.filter((a) => a.id !== absence.id), absence] };
}

export function sansAbsence(etat: Etat, id: string): Etat {
  if (!etat.absences.some((a) => a.id === id)) return etat;
  return { ...etat, absences: etat.absences.filter((a) => a.id !== id) };
}

/** Ajoute en tête, sans doublon, en gardant au plus `maximum` éléments. */
export function enTete<T extends { id: string }>(liste: readonly T[], element: T, maximum: number): T[] {
  return [element, ...liste.filter((e) => e.id !== element.id)].slice(0, maximum);
}

/** La clé d'une case de la grille : « service|jour|créneau ». */
export const cleDeCase = (poste: { serviceId: string; jour: string; creneau: string }): string =>
  `${poste.serviceId}|${poste.jour}|${poste.creneau}`;

/**
 * Les cases dont l'équipe a changé entre deux lectures : c'est elles que l'écran met en
 * évidence. On compare qui est en poste, pas les identifiants des lignes.
 */
export function casesChangees(avant: Etat, apres: Etat): string[] {
  const equipes = (etat: Etat) => {
    const parCase = new Map<string, string[]>();
    for (const a of etat.affectations) {
      const cle = cleDeCase(a);
      parCase.set(cle, [...(parCase.get(cle) ?? []), a.agentId]);
    }
    return new Map([...parCase].map(([cle, agents]) => [cle, agents.sort().join(",")]));
  };
  const hier = equipes(avant);
  const maintenant = equipes(apres);
  return [...new Set([...hier.keys(), ...maintenant.keys()])].filter((cle) => hier.get(cle) !== maintenant.get(cle));
}
