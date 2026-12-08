/**
 * Types du domaine. Aucun accès à la base ni au réseau dans src/domaine/.
 * Les dates sont des chaînes « AAAA-MM-JJ », en heure locale Europe/Paris.
 */

export type Creneau = "matin" | "apres_midi" | "nuit";
export type Fonction = "IDE" | "AS" | "ASH";
export type Origine = "interface" | "generateur" | "mcp";

export const CRENEAUX: readonly Creneau[] = ["matin", "apres_midi", "nuit"];
export const FONCTIONS: readonly Fonction[] = ["IDE", "AS", "ASH"];

export interface Service {
  id: string;
  nom: string;
  ordre: number;
  /** 1 = lundi … 7 = dimanche */
  joursOuverts: number[];
}

export interface EffectifMinimum {
  serviceId: string;
  creneau: Creneau;
  fonction: Fonction;
  minimum: number;
}

export interface Agent {
  id: string;
  prenom: string;
  nom: string;
  fonction: Fonction;
  serviceId: string;
}

export interface Affectation {
  id: string;
  agentId: string;
  serviceId: string;
  jour: string;
  creneau: Creneau;
  origine?: Origine;
  explication?: string | null;
}

export interface Absence {
  id: string;
  agentId: string;
  du: string;
  au: string;
  motif?: string | null;
}

/** Un créneau d'un service un jour donné. */
export interface Poste {
  serviceId: string;
  jour: string;
  creneau: Creneau;
}

/** Tout ce dont les règles ont besoin pour répondre. */
export interface Etat {
  services: Service[];
  effectifs: EffectifMinimum[];
  agents: Agent[];
  affectations: Affectation[];
  absences: Absence[];
}

export type CodeRegle =
  | "UN_POSTE_PAR_JOUR"
  | "REPOS_11H"
  | "NUITS_CONSECUTIVES"
  | "JOURS_CONSECUTIFS"
  | "AGENT_ABSENT"
  | "AUTRE_SERVICE"
  | "POSTE_FERME"
  | "EFFECTIF_MINIMUM";

export interface Violation {
  regle: CodeRegle;
  message: string;
}

export interface Verdict {
  /** false dès qu'une règle bloquante est enfreinte */
  autorise: boolean;
  /** règles bloquantes enfreintes, toutes listées, dans l'ordre du catalogue */
  violations: Violation[];
  /** sous-effectifs créés par l'opération : elle reste autorisée */
  alertes: Violation[];
}

export interface DemandeAffectation {
  agentId: string;
  poste: Poste;
  /** identifiant de l'affectation déplacée : son poste d'origine est libéré */
  deplaceDepuis?: string;
}

export type NiveauCouverture = "ferme" | "complet" | "incomplet" | "critique";

export interface CouvertureFonction {
  fonction: Fonction;
  requis: number;
  presents: number;
  manque: number;
}

export interface CouverturePoste {
  poste: Poste;
  niveau: NiveauCouverture;
  /** une ligne par fonction requise, dans l'ordre IDE, AS, ASH */
  fonctions: CouvertureFonction[];
  manqueTotal: number;
}

export interface Charge {
  postes: number;
  nuits: number;
}

export interface Disponibilites {
  eligibles: { agent: Agent; charge: Charge }[];
  ecartes: { agent: Agent; charge: Charge; violations: Violation[] }[];
}
