/**
 * Petit jeu de données pour les tests du domaine : la semaine du lundi 7 au
 * dimanche 13 décembre 2026, les trois services et quelques agents. Noms inventés.
 */
import type { Absence, Affectation, Agent, Creneau, EffectifMinimum, Etat, Service } from "./types";

export const DIM_PRECEDENT = "2026-12-06";
export const LUN = "2026-12-07";
export const MAR = "2026-12-08";
export const MER = "2026-12-09";
export const JEU = "2026-12-10";
export const VEN = "2026-12-11";
export const SAM = "2026-12-12";
export const DIM = "2026-12-13";

const TOUS_LES_JOURS = [1, 2, 3, 4, 5, 6, 7];

export const SERVICES: Service[] = [
  { id: "chirurgie", nom: "Chirurgie 4e", ordre: 1, joursOuverts: TOUS_LES_JOURS },
  { id: "medecine", nom: "Médecine", ordre: 2, joursOuverts: TOUS_LES_JOURS },
  { id: "ambulatoire", nom: "Ambulatoire", ordre: 3, joursOuverts: [1, 2, 3, 4, 5] },
];

function effectifs(
  serviceId: string,
  lignes: [Creneau, number, number, number][],
): EffectifMinimum[] {
  return lignes.flatMap(([creneau, ide, as, ash]) =>
    (
      [
        ["IDE", ide],
        ["AS", as],
        ["ASH", ash],
      ] as const
    )
      .filter(([, minimum]) => minimum > 0)
      .map(([fonction, minimum]) => ({ serviceId, creneau, fonction, minimum })),
  );
}

/** Les minimums de la spec, section 3. */
export const EFFECTIFS: EffectifMinimum[] = [
  ...effectifs("chirurgie", [
    ["matin", 2, 1, 1],
    ["apres_midi", 2, 1, 1],
    ["nuit", 1, 1, 0],
  ]),
  ...effectifs("medecine", [
    ["matin", 2, 1, 1],
    ["apres_midi", 1, 1, 1],
    ["nuit", 1, 1, 0],
  ]),
  ...effectifs("ambulatoire", [
    ["matin", 2, 1, 1],
    ["apres_midi", 2, 1, 0],
  ]),
];

export const AGENTS: Agent[] = [
  { id: "marie", prenom: "Marie", nom: "Dupont", fonction: "IDE", serviceId: "chirurgie" },
  { id: "claire", prenom: "Claire", nom: "Moreau", fonction: "IDE", serviceId: "chirurgie" },
  { id: "emma", prenom: "Emma", nom: "Petit", fonction: "IDE", serviceId: "chirurgie" },
  { id: "paul", prenom: "Paul", nom: "Girard", fonction: "IDE", serviceId: "chirurgie" },
  { id: "hugo", prenom: "Hugo", nom: "Lambert", fonction: "IDE", serviceId: "chirurgie" },
  { id: "sophie", prenom: "Sophie", nom: "Martinez", fonction: "AS", serviceId: "chirurgie" },
  { id: "karim", prenom: "Karim", nom: "Haddad", fonction: "ASH", serviceId: "chirurgie" },
  { id: "lucas", prenom: "Lucas", nom: "Bernard", fonction: "IDE", serviceId: "medecine" },
  { id: "nina", prenom: "Nina", nom: "Colin", fonction: "IDE", serviceId: "ambulatoire" },
];

/** Une affectation d'un agent dans son propre service. */
export function aff(agentId: string, jour: string, creneau: Creneau): Affectation {
  const agent = AGENTS.find((a) => a.id === agentId);
  if (!agent) throw new Error(`agent de test inconnu : ${agentId}`);
  return { id: `${agentId}@${jour}`, agentId, serviceId: agent.serviceId, jour, creneau };
}

export function abs(agentId: string, du: string, au: string): Absence {
  return { id: `abs-${agentId}-${du}`, agentId, du, au };
}

export function etat(affectations: Affectation[] = [], absences: Absence[] = []): Etat {
  return { services: SERVICES, effectifs: EFFECTIFS, agents: AGENTS, affectations, absences };
}
