/** Ce que le bandeau de l'écran peut dire. Fonctions pures. */
import { titreRegle } from "../../domaine/regles";
import type { Violation } from "../../domaine/types";

export interface Message {
  /** refus : une règle s'y oppose ; alerte : c'est fait, mais un poste passe sous l'effectif ; info : le reste. */
  ton: "refus" | "alerte" | "info" | "neutre";
  titre?: string;
  texte: string;
  /** Mention à droite : l'heure, par exemple. */
  suite?: string;
}

/** Le message par défaut : où en est la semaine. */
export function etatDeLaSemaine(sousEffectifs: number): Message {
  if (sousEffectifs === 0) {
    return { ton: "neutre", texte: "Tous les postes de la semaine atteignent leur effectif minimum." };
  }
  return {
    ton: "alerte",
    titre: sousEffectifs === 1 ? "1 poste en sous-effectif" : `${sousEffectifs} postes en sous-effectif`,
    texte: "Les cases encadrées en orange sont sous leur effectif minimum cette semaine.",
  };
}

/** Un refus cite la règle enfreinte, puis donne son message. */
export function messageDeRefus(violations: Violation[]): Message {
  const [premiere] = violations;
  if (!premiere) return { ton: "refus", titre: "Refusé", texte: "Cette modification n'est pas possible." };
  return {
    ton: "refus",
    titre: `Refusé — ${titreRegle(premiere.regle)}`,
    texte: violations.map((v) => v.message).join(" "),
  };
}

/** Une écriture faite : en ton d'alerte si elle laisse un poste sous l'effectif. */
export function messageDEcriture(texte: string, alertes: Violation[]): Message {
  return alertes.length > 0
    ? { ton: "alerte", titre: "Enregistré, avec une alerte", texte }
    : { ton: "info", titre: "Enregistré", texte };
}

export function messageDErreur(texte: string): Message {
  return { ton: "refus", titre: "Non enregistré", texte };
}
