/**
 * Glisser-déposer : ce qu'on tient, où on le lâche, et ce que cela veut dire.
 * Fonctions pures. La décision appartient au module de règles : ici on lui pose la question.
 */
import { joursDeLaSemaine } from "../../domaine/calendrier";
import { alertesApresRetrait, verifierAffectation } from "../../domaine/regles";
import { CRENEAUX, type Affectation, type Agent, type Etat, type Poste, type Verdict, type Violation } from "../../domaine/types";
import { clePoste } from "./modele";

/** Ce qu'on tient : un agent pris dans l'équipe, ou un agent déjà en poste. */
export type Saisie = { type: "agent"; agent: Agent } | { type: "affectation"; agent: Agent; affectation: Affectation };

export type Cible = { type: "case"; poste: Poste } | { type: "equipe" };

export type Decision =
  | { action: "rien" }
  | { action: "refus"; violations: Violation[] }
  | { action: "affecter"; agent: Agent; poste: Poste; alertes: Violation[] }
  | { action: "deplacer"; affectation: Affectation; poste: Poste; alertes: Violation[] }
  | { action: "retirer"; affectation: Affectation; alertes: Violation[] };

function verdict(etat: Etat, saisie: Saisie, poste: Poste): Verdict {
  return verifierAffectation(etat, {
    agentId: saisie.agent.id,
    poste,
    deplaceDepuis: saisie.type === "affectation" ? saisie.affectation.id : undefined,
  });
}

const memePoste = (a: Poste, b: Poste) => a.serviceId === b.serviceId && a.jour === b.jour && a.creneau === b.creneau;

/** Pour l'agent tenu, le verdict de chaque case de la semaine : sert à griser les cases interdites. */
export function verdictsDeLaSemaine(etat: Etat, saisie: Saisie, serviceId: string, lundi: string): Map<string, Verdict> {
  const verdicts = new Map<string, Verdict>();
  for (const jour of joursDeLaSemaine(lundi)) {
    for (const creneau of CRENEAUX) {
      const poste = { serviceId, jour, creneau };
      verdicts.set(clePoste(poste), verdict(etat, saisie, poste));
    }
  }
  return verdicts;
}

/** Que faire quand on lâche ? */
export function deciderDepot(etat: Etat, saisie: Saisie, cible: Cible | null): Decision {
  if (!cible) return { action: "rien" };

  if (cible.type === "equipe") {
    if (saisie.type === "agent") return { action: "rien" };
    return {
      action: "retirer",
      affectation: saisie.affectation,
      alertes: alertesApresRetrait(etat, saisie.affectation.id),
    };
  }

  if (saisie.type === "affectation" && memePoste(saisie.affectation, cible.poste)) return { action: "rien" };

  const reponse = verdict(etat, saisie, cible.poste);
  if (!reponse.autorise) return { action: "refus", violations: reponse.violations };
  return saisie.type === "agent"
    ? { action: "affecter", agent: saisie.agent, poste: cible.poste, alertes: reponse.alertes }
    : { action: "deplacer", affectation: saisie.affectation, poste: cible.poste, alertes: reponse.alertes };
}
