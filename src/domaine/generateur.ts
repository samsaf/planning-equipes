/**
 * Le générateur de planning : un algorithme déterministe, sans hasard ni LLM.
 * Il ne connaît aucune règle : il demande à regles.ts qui peut tenir un poste,
 * puis choisit par équité de charge.
 *
 *   1. il garde les affectations existantes ;
 *   2. il parcourt la semaine dans l'ordre du cadre : jour, créneau, fonction ;
 *   3. pour chaque place manquante, il prend l'agent éligible le moins chargé ;
 *   4. s'il n'y a personne, il dit pourquoi, règle par règle.
 */
import { formaterJour, joursDeLaSemaine, lundiDe } from "./calendrier";
import {
  CATALOGUE,
  agentsDisponibles,
  couvertureDuPoste,
  libelleCreneau,
  motifEcart,
  nomComplet,
} from "./regles";
import {
  CRENEAUX,
  type Agent,
  type Charge,
  type CodeRegle,
  type Creneau,
  type Disponibilites,
  type Etat,
  type Fonction,
  type Poste,
} from "./types";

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

/* ------------------------------------------------------------------ */
/* Le critère de choix : l'équité de charge                            */
/* ------------------------------------------------------------------ */

/**
 * Classe des candidats par équité de charge : le premier est celui que le générateur retient.
 * Créneau de jour : le moins de postes sur la semaine.
 * Créneau de nuit : le moins de nuits, puis le moins de postes.
 * À égalité : ordre alphabétique du nom, puis du prénom.
 */
export function classerCandidats(candidats: Candidat[], creneau: Creneau): Candidat[] {
  return [...candidats].sort(
    (a, b) =>
      (creneau === "nuit" ? a.charge.nuits - b.charge.nuits : 0) ||
      a.charge.postes - b.charge.postes ||
      a.agent.nom.localeCompare(b.agent.nom, "fr") ||
      a.agent.prenom.localeCompare(b.agent.prenom, "fr"),
  );
}

/* ------------------------------------------------------------------ */
/* Les explications                                                    */
/* ------------------------------------------------------------------ */

function compter(nombre: number, mot: string): string {
  return `${nombre} ${mot}${nombre > 1 ? "s" : ""}`;
}

/** Les trois suivants du classement, pour situer le choix. */
function citer(autres: Candidat[], decrire: (c: Candidat) => string): string {
  const cites = autres.slice(0, 3).map((c) => `${nomComplet(c.agent)} ${decrire(c)}`);
  return cites.join(", ") + (autres.length > 3 ? ", …" : "");
}

function expliquerChoix(classes: Candidat[], creneau: Creneau, fonction: Fonction): string {
  const [choisi, ...autres] = classes;
  const qui = nomComplet(choisi.agent);
  const postes = compter(choisi.charge.postes, "poste");

  if (autres.length === 0) return `${qui} : unique ${fonction} disponible (${postes} cette semaine).`;

  const second = autres[0];
  const parmi = `${classes.length} ${fonction} disponibles`;
  const memesPostes = second.charge.postes === choisi.charge.postes;

  if (creneau === "nuit") {
    const charge = `${compter(choisi.charge.nuits, "nuit")} et ${postes} cette semaine`;
    const memesNuits = second.charge.nuits === choisi.charge.nuits;
    if (memesNuits && memesPostes) {
      return `${qui} : ${charge}, à égalité avec ${nomComplet(second.agent)} ; l'ordre alphabétique départage les ${parmi}.`;
    }
    if (memesNuits) {
      return `${qui} : ${charge}, autant de nuits que ${nomComplet(second.agent)} mais moins de postes (${second.charge.postes}), parmi les ${parmi}.`;
    }
    return `${qui} : ${charge}, le moins de nuits des ${parmi} (${citer(autres, (c) => compter(c.charge.nuits, "nuit"))}).`;
  }

  if (memesPostes) {
    return `${qui} : ${postes} cette semaine, à égalité avec ${nomComplet(second.agent)} ; l'ordre alphabétique départage les ${parmi}.`;
  }
  return `${qui} : ${postes} cette semaine, la charge la plus faible des ${parmi} (${citer(autres, (c) => String(c.charge.postes))}).`;
}

/** Regroupe les agents écartés par règle, chacun sous sa première règle enfreinte. */
function raisonsDesEcarts(ecartes: Disponibilites["ecartes"]): RaisonEcart[] {
  return CATALOGUE.map(({ regle }) => {
    const agents = ecartes.filter((e) => e.violations[0]?.regle === regle).map((e) => nomComplet(e.agent));
    return { regle, nombre: agents.length, agents };
  }).filter((raison) => raison.nombre > 0);
}

function expliquerNonCouvert(
  etat: Etat,
  poste: Poste,
  fonction: Fonction,
  manque: number,
  raisons: RaisonEcart[],
): string {
  const service = etat.services.find((s) => s.id === poste.serviceId);
  const ou = `${service?.nom ?? poste.serviceId}, ${formaterJour(poste.jour)}, ${libelleCreneau(poste.creneau)}`;
  const quoi = `${manque} ${fonction} manquant${manque > 1 ? "s" : ""}`;
  const effectif = raisons.reduce((total, raison) => total + raison.nombre, 0);
  if (effectif === 0) return `${ou} — ${quoi}. Le service n'a aucun ${fonction}.`;

  const detail = raisons.map((raison) => {
    // On nomme les agents en absence : c'est l'information que le cadre peut vérifier.
    const noms = raison.regle === "AGENT_ABSENT" ? ` (${raison.agents.join(", ")})` : "";
    return `${raison.nombre} ${motifEcart(raison.regle)}${noms}`;
  });
  return `${ou} — ${quoi}. Sur ${effectif} ${fonction} : ${detail.join(", ")}.`;
}

/* ------------------------------------------------------------------ */
/* L'algorithme                                                        */
/* ------------------------------------------------------------------ */

/** Complète la semaine d'un service jusqu'aux effectifs minimum, sans toucher à l'existant. */
export function genererPlanning(etat: Etat, serviceId: string, semaine: string): ResultatGeneration {
  // Une copie de travail : l'état reçu n'est jamais modifié.
  const courant: Etat = { ...etat, affectations: [...etat.affectations] };
  const affectations: AffectationProposee[] = [];
  const nonCouverts: BesoinNonCouvert[] = [];

  for (const jour of joursDeLaSemaine(lundiDe(semaine))) {
    for (const creneau of CRENEAUX) {
      const poste: Poste = { serviceId, jour, creneau };

      // Un poste fermé n'a aucune fonction requise : la boucle ne fait rien.
      for (const { fonction, manque } of couvertureDuPoste(courant, poste).fonctions) {
        for (let restant = manque; restant > 0; restant--) {
          const { eligibles, ecartes } = agentsDisponibles(courant, poste, fonction);

          if (eligibles.length === 0) {
            const raisons = raisonsDesEcarts(ecartes);
            nonCouverts.push({
              poste,
              fonction,
              manque: restant,
              raisons,
              explication: expliquerNonCouvert(etat, poste, fonction, restant, raisons),
            });
            break;
          }

          const classes = classerCandidats(eligibles, creneau);
          const proposee: AffectationProposee = {
            agentId: classes[0].agent.id,
            serviceId,
            jour,
            creneau,
            explication: expliquerChoix(classes, creneau, fonction),
          };
          affectations.push(proposee);
          courant.affectations.push({ id: `generation-${affectations.length}`, ...proposee });
        }
      }
    }
  }

  return { affectations, nonCouverts };
}
