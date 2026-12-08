/**
 * Les écritures que l'écran peut demander. Une seule réalisation en production :
 * l'API HTTP. L'écran ne décide de rien : le serveur revérifie tout avec les mêmes règles.
 */
import type { Generation } from "@/application/casDUsage";
import type { Absence, Affectation, Poste, Violation } from "@/domaine/types";

export type EchecDAction =
  | { ok: false; motif: "regle"; violations: Violation[] }
  | { ok: false; motif: "acces" | "introuvable" | "invalide" | "erreur"; message: string };

export type Reponse<T> = ({ ok: true } & T) | EchecDAction;

export interface EcritureFaite {
  message: string;
  alertes: Violation[];
}

export interface Actions {
  affecter(agentId: string, poste: Poste): Promise<Reponse<EcritureFaite & { affectation: Affectation }>>;
  deplacer(affectationId: string, poste: Poste): Promise<Reponse<EcritureFaite & { affectation: Affectation }>>;
  retirer(affectationId: string): Promise<Reponse<EcritureFaite>>;
  declarerAbsence(
    agentId: string,
    du: string,
    au: string,
    motif?: string,
  ): Promise<Reponse<EcritureFaite & { absence: Absence; postesLiberes: Poste[] }>>;
  generer(serviceId: string, semaine: string): Promise<Reponse<Generation>>;
  reinitialiser(): Promise<Reponse<{ message: string }>>;
}

const INJOIGNABLE: EchecDAction = {
  ok: false,
  motif: "erreur",
  message: "Le serveur ne répond pas. Vérifiez la connexion, puis réessayez.",
};

export async function appeler<T>(methode: string, chemin: string, corps?: unknown): Promise<Reponse<T>> {
  try {
    const reponse = await fetch(chemin, {
      method: methode,
      headers: corps === undefined ? undefined : { "content-type": "application/json" },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
    return (await reponse.json()) as Reponse<T>;
  } catch {
    return INJOIGNABLE;
  }
}

export const actionsApi: Actions = {
  affecter: (agentId, poste) => appeler("POST", "/api/affectations", { agentId, ...poste }),
  deplacer: (affectationId, poste) => appeler("PATCH", `/api/affectations/${encodeURIComponent(affectationId)}`, poste),
  retirer: (affectationId) => appeler("DELETE", `/api/affectations/${encodeURIComponent(affectationId)}`),
  declarerAbsence: (agentId, du, au, motif) => appeler("POST", "/api/absences", { agentId, du, au, motif }),
  generer: (serviceId, semaine) => appeler("POST", "/api/generation", { serviceId, semaine }),
  reinitialiser: () => appeler("POST", "/api/reinitialisation"),
};
