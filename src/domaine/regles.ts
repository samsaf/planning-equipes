/**
 * LES RÈGLES MÉTIER — seul endroit où elles existent.
 *
 * Module pur : il reçoit un état et répond. Aucune lecture de base, aucun accès
 * réseau, aucune horloge. Il est utilisé tel quel par l'interface, l'API,
 * le générateur et le serveur MCP.
 */
import type {
  Agent,
  Charge,
  CouverturePoste,
  Creneau,
  DemandeAffectation,
  Disponibilites,
  Etat,
  Fonction,
  Poste,
  Verdict,
  Violation,
} from "./types";

const NON_IMPLEMENTE = "non implémenté";

/** Heures de début et de fin de chaque créneau ; la nuit finit le lendemain (31 = 7 h à J+1). */
export const HORAIRES: Record<Creneau, { debut: number; fin: number }> = {
  matin: { debut: 7, fin: 14 },
  apres_midi: { debut: 14, fin: 21 },
  nuit: { debut: 21, fin: 31 },
};

export const REPOS_MINIMUM_HEURES = 11;
export const NUITS_CONSECUTIVES_MAX = 3;
export const JOURS_CONSECUTIFS_MAX = 5;

/** « Marie DUPONT » : prénom puis nom en haut de casse, comme le veut la charte. */
export function nomComplet(agent: Agent): string {
  void agent;
  throw new Error(NON_IMPLEMENTE);
}

/** « matin », « après-midi », « nuit ». */
export function libelleCreneau(creneau: Creneau): string {
  void creneau;
  throw new Error(NON_IMPLEMENTE);
}

/** « 7 h–14 h », « 21 h–7 h ». */
export function libelleHoraires(creneau: Creneau): string {
  void creneau;
  throw new Error(NON_IMPLEMENTE);
}

/** Heures entre la fin du premier poste et le début du second. */
export function heuresDeRepos(
  premier: { jour: string; creneau: Creneau },
  suivant: { jour: string; creneau: Creneau },
): number {
  void premier;
  void suivant;
  throw new Error(NON_IMPLEMENTE);
}

/** Vrai à partir de 11 h de repos, 11 h comprises. */
export function reposSuffisant(heures: number): boolean {
  void heures;
  throw new Error(NON_IMPLEMENTE);
}

/** Peut-on placer cet agent sur ce poste ? Toutes les violations sont renvoyées. */
export function verifierAffectation(etat: Etat, demande: DemandeAffectation): Verdict {
  void etat;
  void demande;
  throw new Error(NON_IMPLEMENTE);
}

/** Sous-effectifs que créerait le retrait de cette affectation. */
export function alertesApresRetrait(etat: Etat, affectationId: string): Violation[] {
  void etat;
  void affectationId;
  throw new Error(NON_IMPLEMENTE);
}

/** Couverture d'un poste : requis, présents et manque par fonction. */
export function couvertureDuPoste(etat: Etat, poste: Poste): CouverturePoste {
  void etat;
  void poste;
  throw new Error(NON_IMPLEMENTE);
}

/** Couverture des 21 postes d'une semaine, dans l'ordre chronologique. */
export function calculerCouverture(etat: Etat, serviceId: string, lundi: string): CouverturePoste[] {
  void etat;
  void serviceId;
  void lundi;
  throw new Error(NON_IMPLEMENTE);
}

/** Nombre de postes et de nuits d'un agent sur la semaine qui commence le `lundi`. */
export function chargeSemaine(etat: Etat, agentId: string, lundi: string): Charge {
  void etat;
  void agentId;
  void lundi;
  throw new Error(NON_IMPLEMENTE);
}

/** Agents du service qui peuvent tenir ce poste, et ceux qui sont écartés, avec la règle. */
export function agentsDisponibles(etat: Etat, poste: Poste, fonction?: Fonction): Disponibilites {
  void etat;
  void poste;
  void fonction;
  throw new Error(NON_IMPLEMENTE);
}
