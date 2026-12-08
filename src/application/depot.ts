/**
 * Le dépôt : tout ce que les cas d'usage demandent au stockage.
 * Deux réalisations : Postgres (src/infra/base) et la mémoire (tests).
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

/** Une ligne du journal, telle que l'écran la lit. */
export interface EvenementJournal {
  id: string;
  creeLe: string;
  origine: Origine;
  type: string;
  message: string;
  serviceId: string | null;
  jour: string | null;
  creneau: Creneau | null;
}

export interface RapportEnregistre {
  id: string;
  serviceId: string;
  semaine: string;
  affectationsCreees: number;
  nonCouverts: BesoinNonCouvert[];
  creeLe: string;
}

export const TAILLE_DU_JOURNAL = 40;
export const NOMBRE_DE_RAPPORTS = 30;

/**
 * Tout ce qu'un écran affiche, lu en une fois. `version` change à chaque écriture :
 * un écran ouvert la surveille et ne relit le reste que lorsqu'elle a bougé.
 */
export interface Instantane {
  version: number;
  etat: Etat;
  /** Les derniers événements, le plus récent d'abord. */
  journal: EvenementJournal[];
  /** Les derniers rapports de génération des semaines de la fenêtre, le plus récent d'abord. */
  rapports: RapportEnregistre[];
}

export interface Depot {
  /** Le numéro de la dernière écriture. Ne décroît jamais. */
  version(): Promise<number>;
  lireInstantane(fenetre: Fenetre): Promise<Instantane>;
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
