/**
 * Le générateur de planning : un algorithme déterministe, sans hasard ni LLM.
 * Il ne connaît aucune règle : il demande à regles.ts qui peut tenir un poste,
 * puis choisit par équité de charge.
 */
import type { Agent, Charge, CodeRegle, Creneau, Etat, Fonction, Poste } from "./types";

const NON_IMPLEMENTE = "non implémenté";

export interface AffectationProposee {
  agentId: string;
  serviceId: string;
  jour: string;
  creneau: Creneau;
  /** Pourquoi cet agent, en une phrase. */
  explication: string;
}

export interface RaisonEcart {
  regle: CodeRegle;
  nombre: number;
  /** « Prénom NOM » des agents écartés par cette règle */
  agents: string[];
}

export interface BesoinNonCouvert {
  poste: Poste;
  fonction: Fonction;
  manque: number;
  /** Un agent écarté est compté une fois, sous sa première règle enfreinte. */
  raisons: RaisonEcart[];
  explication: string;
}

export interface ResultatGeneration {
  affectations: AffectationProposee[];
  nonCouverts: BesoinNonCouvert[];
}

export interface Candidat {
  agent: Agent;
  charge: Charge;
}

/** Classe des candidats par équité de charge : le premier est celui que le générateur retient. */
export function classerCandidats(candidats: Candidat[], creneau: Creneau): Candidat[] {
  void candidats;
  void creneau;
  throw new Error(NON_IMPLEMENTE);
}

/** Complète la semaine d'un service jusqu'aux effectifs minimum, sans toucher à l'existant. */
export function genererPlanning(etat: Etat, serviceId: string, semaine: string): ResultatGeneration {
  void etat;
  void serviceId;
  void semaine;
  throw new Error(NON_IMPLEMENTE);
}
