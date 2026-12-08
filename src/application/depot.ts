/**
 * Le dépôt : tout ce que les cas d'usage demandent au stockage.
 * Deux réalisations : Supabase (src/infra) et la mémoire (tests).
 */
import type { BesoinNonCouvert } from "../domaine/generateur";
import type { Absence, Affectation, Creneau, Etat, Origine, Poste } from "../domaine/types";

export interface Fenetre {
  du: string;
  au: string;
}

export interface NouvelleAffectation extends Poste {
  agentId: string;
  origine: Origine;
  explication?: string | null;
}

export interface NouvelleAbsence {
  agentId: string;
  du: string;
  au: string;
  motif?: string | null;
}

export type TypeEvenement =
  | "affectation"
  | "deplacement"
  | "retrait"
  | "absence"
  | "generation"
  | "reinitialisation"
  | "refus";

/** Une ligne du journal affiché à l'écran. `origine` dit qui a agi : l'interface ou Claude (MCP). */
export interface NouvelEvenement {
  origine: Origine;
  type: TypeEvenement;
  message: string;
  serviceId?: string | null;
  jour?: string | null;
  creneau?: Creneau | null;
}

export interface RapportGeneration {
  serviceId: string;
  semaine: string;
  affectationsCreees: number;
  nonCouverts: BesoinNonCouvert[];
}

export interface Depot {
  /** Services, effectifs et agents en entier ; affectations et absences de la fenêtre. */
  chargerEtat(fenetre: Fenetre): Promise<Etat>;
  trouverAffectation(id: string): Promise<Affectation | null>;
  /** Lève `ConflitDEcriture` si un agent a déjà un poste ce jour-là (écriture simultanée). */
  ajouterAffectations(lignes: NouvelleAffectation[]): Promise<Affectation[]>;
  deplacerAffectation(id: string, poste: Poste, origine: Origine): Promise<Affectation>;
  supprimerAffectations(ids: string[]): Promise<void>;
  ajouterAbsence(absence: NouvelleAbsence): Promise<Absence>;
  enregistrerRapport(rapport: RapportGeneration): Promise<void>;
  journaliser(evenement: NouvelEvenement): Promise<void>;
  /** Réinitialisation : vide tout, recharge l'état donné. */
  remplacerTout(etat: Etat): Promise<void>;
}

/** Deux écritures simultanées sur le même agent et le même jour. */
export class ConflitDEcriture extends Error {
  constructor() {
    super("Le planning a changé entre-temps.");
    this.name = "ConflitDEcriture";
  }
}
