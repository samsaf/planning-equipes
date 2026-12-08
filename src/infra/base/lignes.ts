/**
 * Passage entre les lignes de la base (snake_case) et les types du domaine.
 * Fonctions pures.
 */
import type { EvenementJournal, RapportEnregistre } from "../../application/depot";
import type { BesoinNonCouvert } from "../../domaine/generateur";
import type {
  Absence,
  Affectation,
  Agent,
  Creneau,
  EffectifMinimum,
  Fonction,
  Origine,
  Service,
} from "../../domaine/types";

export interface LigneService {
  id: string;
  nom: string;
  ordre: number;
  jours_ouverts: number[];
}

export interface LigneEffectif {
  service_id: string;
  creneau: Creneau;
  fonction: Fonction;
  minimum: number;
}

export interface LigneAgent {
  id: string;
  prenom: string;
  nom: string;
  fonction: Fonction;
  service_id: string;
}

export interface LigneAffectation {
  id: string;
  agent_id: string;
  service_id: string;
  jour: string;
  creneau: Creneau;
  origine: Origine;
  explication: string | null;
}

export interface LigneAbsence {
  id: string;
  agent_id: string;
  du: string;
  au: string;
  motif: string | null;
}

export interface LigneRapport {
  id: string;
  service_id: string;
  semaine: string;
  affectations_creees: number;
  non_couverts: BesoinNonCouvert[];
  cree_le: string;
}

export interface LigneEvenement {
  id: string;
  cree_le: string;
  origine: Origine;
  type: string;
  message: string;
  service_id: string | null;
  jour: string | null;
  creneau: Creneau | null;
}

export const versService = (l: LigneService): Service => ({
  id: l.id,
  nom: l.nom,
  ordre: l.ordre,
  joursOuverts: [...l.jours_ouverts].sort((a, b) => a - b),
});

export const versEffectif = (l: LigneEffectif): EffectifMinimum => ({
  serviceId: l.service_id,
  creneau: l.creneau,
  fonction: l.fonction,
  minimum: l.minimum,
});

export const versAgent = (l: LigneAgent): Agent => ({
  id: l.id,
  prenom: l.prenom,
  nom: l.nom,
  fonction: l.fonction,
  serviceId: l.service_id,
});

export const versAffectation = (l: LigneAffectation): Affectation => ({
  id: l.id,
  agentId: l.agent_id,
  serviceId: l.service_id,
  jour: l.jour,
  creneau: l.creneau,
  origine: l.origine,
  explication: l.explication,
});

export const versAbsence = (l: LigneAbsence): Absence => ({
  id: l.id,
  agentId: l.agent_id,
  du: l.du,
  au: l.au,
  motif: l.motif,
});

export const versEvenement = (l: LigneEvenement): EvenementJournal => ({
  id: l.id,
  creeLe: l.cree_le,
  origine: l.origine,
  type: l.type,
  message: l.message,
  serviceId: l.service_id,
  jour: l.jour,
  creneau: l.creneau,
});

export const versRapport = (l: LigneRapport): RapportEnregistre => ({
  id: l.id,
  serviceId: l.service_id,
  semaine: l.semaine,
  affectationsCreees: l.affectations_creees,
  nonCouverts: l.non_couverts ?? [],
  creeLe: l.cree_le,
});

export const depuisService = (s: Service): LigneService => ({
  id: s.id,
  nom: s.nom,
  ordre: s.ordre,
  jours_ouverts: s.joursOuverts,
});

export const depuisEffectif = (e: EffectifMinimum): LigneEffectif => ({
  service_id: e.serviceId,
  creneau: e.creneau,
  fonction: e.fonction,
  minimum: e.minimum,
});

export const depuisAgent = (a: Agent): LigneAgent => ({
  id: a.id,
  prenom: a.prenom,
  nom: a.nom,
  fonction: a.fonction,
  service_id: a.serviceId,
});
