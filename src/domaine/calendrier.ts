/**
 * Calcul de dates sur des chaînes « AAAA-MM-JJ ». Pur : aucune horloge, aucun fuseau.
 * Ce fichier ne contient aucune règle métier.
 */

const MS_PAR_JOUR = 86_400_000;

const NOMS_JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const NOMS_MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

function versTemps(jour: string): number {
  const [annee, mois, quantieme] = jour.split("-").map(Number);
  return Date.UTC(annee, mois - 1, quantieme);
}

function versJour(temps: number): string {
  return new Date(temps).toISOString().slice(0, 10);
}

/** Vrai pour une date réelle écrite « AAAA-MM-JJ ». */
export function estUnJour(texte: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(texte) && versJour(versTemps(texte)) === texte;
}

/** Décale une date de n jours (n peut être négatif). */
export function ajouterJours(jour: string, n: number): string {
  return versJour(versTemps(jour) + n * MS_PAR_JOUR);
}

/** Nombre de jours de `debut` à `fin` (positif si `fin` est après). */
export function ecartEnJours(debut: string, fin: string): number {
  return Math.round((versTemps(fin) - versTemps(debut)) / MS_PAR_JOUR);
}

/** 1 = lundi … 7 = dimanche. */
export function jourSemaine(jour: string): number {
  const numero = new Date(versTemps(jour)).getUTCDay();
  return numero === 0 ? 7 : numero;
}

/** Le lundi de la semaine qui contient `jour`. */
export function lundiDe(jour: string): string {
  return ajouterJours(jour, 1 - jourSemaine(jour));
}

/** Les sept jours de la semaine qui commence le `lundi`. */
export function joursDeLaSemaine(lundi: string): string[] {
  return Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
}

/** « mardi ». */
export function nomDuJour(jour: string): string {
  return NOMS_JOURS[jourSemaine(jour) - 1];
}

/** « 8 », « 1er ». */
export function quantieme(jour: string): string {
  const numero = Number(jour.slice(8, 10));
  return numero === 1 ? "1er" : String(numero);
}

/** « décembre ». */
export function nomDuMois(jour: string): string {
  return NOMS_MOIS[Number(jour.slice(5, 7)) - 1];
}

/** « mardi 8 décembre », « mardi 1er décembre ». */
export function formaterJour(jour: string): string {
  return `${nomDuJour(jour)} ${quantieme(jour)} ${nomDuMois(jour)}`;
}

/** « le mercredi 9 décembre », « du lundi 7 au jeudi 10 décembre ». */
export function formaterPeriode(du: string, au: string): string {
  if (du === au) return `le ${formaterJour(du)}`;
  const memeMois = du.slice(0, 7) === au.slice(0, 7);
  const debut = memeMois ? `${nomDuJour(du)} ${quantieme(du)}` : formaterJour(du);
  return `du ${debut} au ${formaterJour(au)}`;
}

/** « du 7 au 13 décembre 2026 », « du 30 novembre au 6 décembre 2026 », « du 28 décembre 2026 au 3 janvier 2027 ». */
export function formaterSemaine(lundi: string): string {
  const dimanche = ajouterJours(lundi, 6);
  const annee = (jour: string) => jour.slice(0, 4);
  const fin = `${quantieme(dimanche)} ${nomDuMois(dimanche)} ${annee(dimanche)}`;
  if (lundi.slice(0, 7) === dimanche.slice(0, 7)) return `du ${quantieme(lundi)} au ${fin}`;
  if (annee(lundi) === annee(dimanche)) return `du ${quantieme(lundi)} ${nomDuMois(lundi)} au ${fin}`;
  return `du ${quantieme(lundi)} ${nomDuMois(lundi)} ${annee(lundi)} au ${fin}`;
}
