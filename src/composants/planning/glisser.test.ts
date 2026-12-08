import { describe, expect, it } from "vitest";
import { construireJeuDeDemo } from "../../demo/jeuDeDemo";
import { agentsDisponibles } from "../../domaine/regles";
import type { Agent } from "../../domaine/types";
import { deciderDepot, verdictsDeLaSemaine, type Saisie } from "./glisser";
import { etatDeLaSemaine, messageDEcriture, messageDeRefus } from "./messages";
import { clePoste } from "./modele";

const { etat } = construireJeuDeDemo("2026-12-08");
const DEMAIN = "2026-12-09";
const agent = (id: string): Agent => etat.agents.find((a) => a.id === id)!;
const enPoste = (id: string, jour: string): Saisie => ({
  type: "affectation",
  agent: agent(id),
  affectation: etat.affectations.find((a) => a.agentId === id && a.jour === jour)!,
});
const caseDe = (jour: string, creneau: "matin" | "apres_midi" | "nuit") =>
  ({ type: "case", poste: { serviceId: "chirurgie", jour, creneau } }) as const;

describe("déposer un agent", () => {
  it("refuse Paul GIRARD demain matin en citant la règle du repos, sans rien écrire", () => {
    const decision = deciderDepot(etat, enPoste("paul-girard", DEMAIN), caseDe(DEMAIN, "matin"));
    expect(decision.action).toBe("refus");
    if (decision.action !== "refus") return;
    expect(decision.violations.map((v) => v.regle)).toEqual(["REPOS_11H"]);

    const message = messageDeRefus(decision.violations);
    expect(message.ton).toBe("refus");
    expect(message.titre).toBe("Refusé — Repos de 11 h entre deux postes");
    expect(message.texte).toContain("Paul GIRARD termine le mardi 8 décembre à 21 h");
    expect(message.texte).toContain("Le minimum est de 11 h.");
  });

  it("déplace Marie DUPONT demain après-midi et annonce le matin sous l'effectif", () => {
    const decision = deciderDepot(etat, enPoste("marie-dupont", DEMAIN), caseDe(DEMAIN, "apres_midi"));
    expect(decision).toMatchObject({
      action: "deplacer",
      poste: { jour: DEMAIN, creneau: "apres_midi" },
      alertes: [{ regle: "EFFECTIF_MINIMUM", message: "Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis." }],
    });
  });

  it("affecte un agent pris dans l'équipe sur une place à pourvoir", () => {
    const cible = caseDe("2026-12-10", "apres_midi");
    const [disponible] = agentsDisponibles(etat, cible.poste, "IDE").eligibles;
    expect(disponible).toBeDefined();
    expect(deciderDepot(etat, { type: "agent", agent: disponible.agent }, cible)).toMatchObject({
      action: "affecter",
      agent: { id: disponible.agent.id },
      alertes: [],
    });
  });

  it("retire un agent déposé sur l'équipe, avec l'alerte que cela crée", () => {
    const decision = deciderDepot(etat, enPoste("marie-dupont", DEMAIN), { type: "equipe" });
    expect(decision).toMatchObject({ action: "retirer", alertes: [{ regle: "EFFECTIF_MINIMUM" }] });
  });

  it("ne fait rien hors cible, sur sa propre case, ou pour un agent de l'équipe relâché dans l'équipe", () => {
    const marie = enPoste("marie-dupont", DEMAIN);
    expect(deciderDepot(etat, marie, null)).toEqual({ action: "rien" });
    expect(deciderDepot(etat, marie, caseDe(DEMAIN, "matin"))).toEqual({ action: "rien" });
    expect(deciderDepot(etat, { type: "agent", agent: agent("emma-petit") }, { type: "equipe" })).toEqual({ action: "rien" });
  });
});

describe("cases interdites pendant le glisser", () => {
  it("donne un verdict pour les 21 cases de la semaine", () => {
    const verdicts = verdictsDeLaSemaine(etat, enPoste("paul-girard", DEMAIN), "chirurgie", "2026-12-07");
    expect(verdicts.size).toBe(21);
    expect(verdicts.get(clePoste({ serviceId: "chirurgie", jour: DEMAIN, creneau: "matin" }))?.autorise).toBe(false);
    // Sa propre case reste permise : il y est déjà.
    expect(verdicts.get(clePoste({ serviceId: "chirurgie", jour: DEMAIN, creneau: "apres_midi" }))?.autorise).toBe(true);
  });

  it("interdit toutes les cases d'un jour d'absence", () => {
    const romain = { type: "agent", agent: agent("romain-perrin") } as const;
    const verdicts = verdictsDeLaSemaine(etat, romain, "medecine", "2026-12-07");
    for (const creneau of ["matin", "apres_midi", "nuit"] as const) {
      const v = verdicts.get(clePoste({ serviceId: "medecine", jour: "2026-12-10", creneau }));
      expect(v?.autorise).toBe(false);
      expect(v?.violations.map((x) => x.regle)).toContain("AGENT_ABSENT");
    }
  });
});

describe("messages du bandeau", () => {
  it("résume la semaine", () => {
    expect(etatDeLaSemaine(0)).toMatchObject({ ton: "neutre" });
    expect(etatDeLaSemaine(1).titre).toBe("1 poste en sous-effectif");
    expect(etatDeLaSemaine(4).titre).toBe("4 postes en sous-effectif");
  });

  it("passe en ton d'alerte quand l'écriture laisse un sous-effectif", () => {
    const alerte = deciderDepot(etat, enPoste("marie-dupont", DEMAIN), { type: "equipe" });
    if (alerte.action !== "retirer") throw new Error("retrait attendu");
    expect(messageDEcriture("Retrait : …", alerte.alertes).ton).toBe("alerte");
    expect(messageDEcriture("Affectation : …", []).ton).toBe("info");
  });
});
