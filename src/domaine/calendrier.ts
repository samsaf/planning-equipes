/**
 * Calcul de dates sur des chaînes « AAAA-MM-JJ ». Pur : aucune horloge, aucun fuseau.
 * Ce fichier ne contient aucune règle métier.
 */

const NON_IMPLEMENTE = "non implémenté";

/** Décale une date de n jours (n peut être négatif). */
export function ajouterJours(jour: string, n: number): string {
  void jour;
  void n;
  throw new Error(NON_IMPLEMENTE);
}

/** Nombre de jours de `debut` à `fin` (positif si `fin` est après). */
export function ecartEnJours(debut: string, fin: string): number {
  void debut;
  void fin;
  throw new Error(NON_IMPLEMENTE);
}

/** 1 = lundi … 7 = dimanche. */
export function jourSemaine(jour: string): number {
  void jour;
  throw new Error(NON_IMPLEMENTE);
}

/** Le lundi de la semaine qui contient `jour`. */
export function lundiDe(jour: string): string {
  void jour;
  throw new Error(NON_IMPLEMENTE);
}

/** Les sept jours de la semaine qui commence le `lundi`. */
export function joursDeLaSemaine(lundi: string): string[] {
  void lundi;
  throw new Error(NON_IMPLEMENTE);
}

/** « mardi 8 décembre », « mardi 1er décembre ». */
export function formaterJour(jour: string): string {
  void jour;
  throw new Error(NON_IMPLEMENTE);
}

/** « le mercredi 9 décembre », « du lundi 7 au jeudi 10 décembre ». */
export function formaterPeriode(du: string, au: string): string {
  void du;
  void au;
  throw new Error(NON_IMPLEMENTE);
}
