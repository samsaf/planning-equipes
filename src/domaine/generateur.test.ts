/**
 * Les scénarios de la spec, section 5.
 */
import { describe, expect, it } from "vitest";
import {
  AGENTS,
  DIM,
  DIM_PRECEDENT,
  EFFECTIFS,
  JEU,
  LUN,
  MAR,
  MER,
  SAM,
  SERVICES,
  VEN,
  abs,
  aff,
  etat,
} from "./fabrique";
import { classerCandidats, genererPlanning } from "./generateur";
import { calculerCouverture, verifierAffectation } from "./regles";
import {
  CRENEAUX,
  FONCTIONS,
  type Absence,
  type Affectation,
  type Creneau,
  type Etat,
  type Fonction,
} from "./types";

/**
 * Un état réduit à un seul besoin : la chirurgie n'ouvre que le jeudi, pour un
 * créneau et une fonction. Les choix du générateur ne dépendent alors que du scénario.
 */
function unSeulBesoin(options: {
  creneau: Creneau;
  fonction?: Fonction;
  minimum?: number;
  jourOuvert?: number;
  agents: string[];
  affectations?: Affectation[];
  absences?: Absence[];
}): Etat {
  return {
    services: [{ id: "chirurgie", nom: "Chirurgie 4e", ordre: 1, joursOuverts: [options.jourOuvert ?? 4] }],
    effectifs: [
      {
        serviceId: "chirurgie",
        creneau: options.creneau,
        fonction: options.fonction ?? "IDE",
        minimum: options.minimum ?? 1,
      },
    ],
    agents: AGENTS.filter((a) => options.agents.includes(a.id)),
    affectations: options.affectations ?? [],
    absences: options.absences ?? [],
  };
}

describe("générateur", () => {
  it("est déterministe : deux exécutions donnent le même planning", () => {
    const depart = etat([aff("marie", MAR, "matin")], [abs("claire", MER, JEU)]);
    expect(genererPlanning(depart, "chirurgie", LUN)).toEqual(genererPlanning(depart, "chirurgie", LUN));
  });

  it("ne modifie pas l'état qu'on lui donne", () => {
    const depart = etat([aff("marie", MAR, "matin")], [abs("claire", MER, JEU)]);
    const copie = structuredClone(depart);
    genererPlanning(depart, "chirurgie", LUN);
    expect(depart).toEqual(copie);
  });

  it("ne propose aucune affectation qui enfreint une règle", () => {
    const courant = etat([aff("marie", MAR, "matin"), aff("paul", DIM_PRECEDENT, "nuit")], [abs("claire", MER, JEU)]);
    const { affectations } = genererPlanning(courant, "chirurgie", LUN);
    expect(affectations.length).toBeGreaterThan(20);

    affectations.forEach((proposee, i) => {
      const verdict = verifierAffectation(courant, { agentId: proposee.agentId, poste: proposee });
      expect(verdict.violations, `${proposee.agentId} le ${proposee.jour} (${proposee.creneau})`).toEqual([]);
      courant.affectations.push({ id: `g${i}`, ...proposee });
    });
  });

  it("choisit l'agent qui a le moins de postes sur la semaine", () => {
    // Jeudi matin, 1 IDE à trouver. Claire a 4 postes, Emma 2, Marie est absente.
    const depart = unSeulBesoin({
      creneau: "matin",
      agents: ["marie", "claire", "emma"],
      affectations: [
        aff("claire", LUN, "matin"),
        aff("claire", MAR, "matin"),
        aff("claire", MER, "matin"),
        aff("claire", SAM, "matin"),
        aff("emma", LUN, "matin"),
        aff("emma", MAR, "matin"),
      ],
      absences: [abs("marie", JEU, JEU)],
    });
    const { affectations, nonCouverts } = genererPlanning(depart, "chirurgie", LUN);
    expect(nonCouverts).toEqual([]);
    expect(affectations).toEqual([
      {
        agentId: "emma",
        serviceId: "chirurgie",
        jour: JEU,
        creneau: "matin",
        explication:
          "Emma PETIT : 2 postes cette semaine, la charge la plus faible des 2 IDE disponibles (Claire MOREAU 4).",
      },
    ]);
  });

  it("à charge égale, suit l'ordre alphabétique du nom", () => {
    const depart = unSeulBesoin({
      creneau: "matin",
      agents: ["emma", "claire"],
      affectations: [
        aff("claire", LUN, "matin"),
        aff("claire", MAR, "matin"),
        aff("emma", LUN, "matin"),
        aff("emma", MAR, "matin"),
      ],
    });
    const { affectations } = genererPlanning(depart, "chirurgie", LUN);
    expect(affectations).toHaveLength(1);
    expect(affectations[0].agentId).toBe("claire");
    expect(affectations[0].explication).toBe(
      "Claire MOREAU : 2 postes cette semaine, à égalité avec Emma PETIT ; l'ordre alphabétique départage les 2 IDE disponibles.",
    );
  });

  it("pour une nuit, choisit d'abord celui qui a le moins de nuits", () => {
    // Paul : 1 nuit, 2 postes. Hugo : 0 nuit, 4 postes. La nuit va à Hugo.
    const depart = unSeulBesoin({
      creneau: "nuit",
      agents: ["paul", "hugo"],
      affectations: [
        aff("paul", LUN, "nuit"),
        aff("paul", MER, "matin"),
        aff("hugo", LUN, "matin"),
        aff("hugo", MAR, "matin"),
        aff("hugo", SAM, "matin"),
        aff("hugo", DIM, "matin"),
      ],
    });
    const { affectations } = genererPlanning(depart, "chirurgie", LUN);
    expect(affectations).toHaveLength(1);
    expect(affectations[0].agentId).toBe("hugo");
    expect(affectations[0].explication).toBe(
      "Hugo LAMBERT : 0 nuit et 4 postes cette semaine, le moins de nuits des 2 IDE disponibles (Paul GIRARD 1 nuit).",
    );
  });

  it("dit quand il n'avait qu'un seul candidat", () => {
    const depart = unSeulBesoin({ creneau: "matin", agents: ["emma"], affectations: [aff("emma", LUN, "matin")] });
    const { affectations } = genererPlanning(depart, "chirurgie", LUN);
    expect(affectations[0].explication).toBe("Emma PETIT : unique IDE disponible (1 poste cette semaine).");
  });

  it("classe les candidats par équité", () => {
    const [marie, claire, emma] = ["marie", "claire", "emma"].map((id) => AGENTS.find((a) => a.id === id)!);
    const candidats = [
      { agent: marie, charge: { postes: 3, nuits: 0 } },
      { agent: emma, charge: { postes: 2, nuits: 2 } },
      { agent: claire, charge: { postes: 3, nuits: 1 } },
    ];
    expect(classerCandidats(candidats, "matin").map((c) => c.agent.id)).toEqual(["emma", "marie", "claire"]);
    expect(classerCandidats(candidats, "nuit").map((c) => c.agent.id)).toEqual(["marie", "claire", "emma"]);
  });

  it("conserve l'existant et ne complète que ce qui manque", () => {
    // Mardi matin est déjà au minimum : 2 IDE, 1 AS, 1 ASH.
    const existant = [
      aff("marie", MAR, "matin"),
      aff("claire", MAR, "matin"),
      aff("sophie", MAR, "matin"),
      aff("karim", MAR, "matin"),
    ];
    const depart = etat(existant);
    const { affectations } = genererPlanning(depart, "chirurgie", LUN);

    expect(depart.affectations).toEqual(existant);
    expect(affectations.filter((a) => a.jour === MAR && a.creneau === "matin")).toEqual([]);
    for (const deja of existant) {
      expect(affectations.some((a) => a.agentId === deja.agentId && a.jour === deja.jour)).toBe(false);
    }
  });

  it("s'arrête au minimum : jamais un agent de plus que requis", () => {
    const depart = etat([aff("marie", MAR, "matin")]);
    const { affectations } = genererPlanning(depart, "chirurgie", LUN);
    const fonctions = new Map(AGENTS.map((a) => [a.id, a.fonction]));
    const apres = etat([...depart.affectations, ...affectations.map((a, i) => ({ id: `g${i}`, ...a }))]);

    for (const poste of calculerCouverture(apres, "chirurgie", LUN)) {
      for (const ligne of poste.fonctions) {
        expect(ligne.presents, `${poste.poste.jour} ${poste.poste.creneau} ${ligne.fonction}`).toBeLessThanOrEqual(
          ligne.requis,
        );
      }
    }
    // Mardi matin : Marie y était déjà, il ne fallait qu'un IDE de plus.
    const ideMardiMatin = affectations.filter(
      (a) => a.jour === MAR && a.creneau === "matin" && fonctions.get(a.agentId) === "IDE",
    );
    expect(ideMardiMatin).toHaveLength(1);
  });

  it("remplit dans l'ordre du cadre : jour, puis créneau, puis fonction", () => {
    const { affectations } = genererPlanning(etat(), "chirurgie", LUN);
    const fonctions = new Map(AGENTS.map((a) => [a.id, a.fonction]));
    const rang = (a: (typeof affectations)[number]) =>
      `${a.jour}-${CRENEAUX.indexOf(a.creneau)}-${FONCTIONS.indexOf(fonctions.get(a.agentId)!)}`;
    const rangs = affectations.map(rang);
    expect(rangs).toEqual([...rangs].sort());
  });

  it("ne place personne sur un poste fermé", () => {
    const { affectations, nonCouverts } = genererPlanning(etat(), "ambulatoire", LUN);
    expect(affectations.length).toBeGreaterThan(0);
    for (const element of [...affectations, ...nonCouverts.map((n) => n.poste)]) {
      expect([SAM, DIM]).not.toContain(element.jour);
      expect(element.creneau).not.toBe("nuit");
    }
  });

  it("accepte n'importe quel jour de la semaine pour la désigner", () => {
    expect(genererPlanning(etat(), "chirurgie", JEU)).toEqual(genererPlanning(etat(), "chirurgie", LUN));
  });

  it("explique une place non couverte, règle par règle", () => {
    // Nuit du jeudi, 1 IDE à trouver, et aucun des cinq IDE ne peut la tenir.
    const depart = unSeulBesoin({
      creneau: "nuit",
      agents: ["marie", "claire", "emma", "paul", "hugo"],
      affectations: [
        // Claire est déjà en poste ce jour-là (hors du besoin à couvrir : autre créneau).
        aff("claire", JEU, "matin"),
        // Emma sort de trois nuits.
        aff("emma", LUN, "nuit"),
        aff("emma", MAR, "nuit"),
        aff("emma", MER, "nuit"),
        // Paul reprend vendredi matin : 0 h de repos après la nuit.
        aff("paul", VEN, "matin"),
        // Hugo a travaillé cinq jours d'affilée, du samedi au mercredi.
        aff("hugo", "2026-12-05", "matin"),
        aff("hugo", DIM_PRECEDENT, "matin"),
        aff("hugo", LUN, "matin"),
        aff("hugo", MAR, "matin"),
        aff("hugo", MER, "matin"),
      ],
      absences: [abs("marie", JEU, VEN)],
    });
    const { affectations, nonCouverts } = genererPlanning(depart, "chirurgie", LUN);

    expect(affectations).toEqual([]);
    expect(nonCouverts).toHaveLength(1);
    const [besoin] = nonCouverts;
    expect(besoin.poste).toEqual({ serviceId: "chirurgie", jour: JEU, creneau: "nuit" });
    expect(besoin.fonction).toBe("IDE");
    expect(besoin.manque).toBe(1);
    expect(besoin.raisons).toEqual([
      { regle: "UN_POSTE_PAR_JOUR", nombre: 1, agents: ["Claire MOREAU"] },
      { regle: "REPOS_11H", nombre: 1, agents: ["Paul GIRARD"] },
      { regle: "NUITS_CONSECUTIVES", nombre: 1, agents: ["Emma PETIT"] },
      { regle: "JOURS_CONSECUTIFS", nombre: 1, agents: ["Hugo LAMBERT"] },
      { regle: "AGENT_ABSENT", nombre: 1, agents: ["Marie DUPONT"] },
    ]);
    // Chaque IDE du service est compté une fois, et une seule.
    expect(besoin.raisons.reduce((total, r) => total + r.nombre, 0)).toBe(5);
    expect(besoin.explication).toBe(
      "Chirurgie 4e, jeudi 10 décembre, nuit — 1 IDE manquant. Sur 5 IDE : 1 déjà en poste ce jour-là, 1 en repos insuffisant, 1 au maximum de nuits consécutives, 1 au maximum de jours d'affilée, 1 en absence (Marie DUPONT).",
    );
  });

  it("regroupe deux places manquantes du même poste en un seul besoin", () => {
    const depart = unSeulBesoin({ creneau: "matin", minimum: 2, agents: ["marie"], absences: [abs("marie", JEU, JEU)] });
    const { nonCouverts } = genererPlanning(depart, "chirurgie", LUN);
    expect(nonCouverts).toHaveLength(1);
    expect(nonCouverts[0].manque).toBe(2);
    expect(nonCouverts[0].explication).toBe(
      "Chirurgie 4e, jeudi 10 décembre, matin — 2 IDE manquants. Sur 1 IDE : 1 en absence (Marie DUPONT).",
    );
  });

  it("tient compte de la semaine précédente", () => {
    // Emma a travaillé du mercredi 2 au dimanche 6 : lundi serait son 6e jour.
    const depart = unSeulBesoin({
      creneau: "matin",
      jourOuvert: 1,
      agents: ["emma"],
      affectations: ["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", DIM_PRECEDENT].map((jour) =>
        aff("emma", jour, "matin"),
      ),
    });
    const { affectations, nonCouverts } = genererPlanning(depart, "chirurgie", LUN);
    expect(affectations).toEqual([]);
    expect(nonCouverts[0].raisons).toEqual([{ regle: "JOURS_CONSECUTIFS", nombre: 1, agents: ["Emma PETIT"] }]);
  });

  it("couvre entièrement une semaine quand l'équipe est assez nombreuse", () => {
    // La médecine de la fabrique n'a qu'un agent : on vérifie plutôt sur un service à la bonne taille.
    const equipe = Array.from({ length: 8 }, (_, i) => ({
      id: `ide${i}`,
      prenom: `Agent${i}`,
      nom: `Nom${String.fromCharCode(65 + i)}`,
      fonction: "IDE" as const,
      serviceId: "chirurgie",
    }));
    const depart: Etat = {
      services: SERVICES,
      effectifs: EFFECTIFS.filter((e) => e.fonction === "IDE"),
      agents: equipe,
      affectations: [],
      absences: [],
    };
    const { affectations, nonCouverts } = genererPlanning(depart, "chirurgie", LUN);
    // 2 + 2 + 1 IDE par jour, sept jours.
    expect(nonCouverts).toEqual([]);
    expect(affectations).toHaveLength(35);
    const postesParAgent = equipe.map((a) => affectations.filter((x) => x.agentId === a.id).length);
    expect(Math.max(...postesParAgent) - Math.min(...postesParAgent)).toBeLessThanOrEqual(1);
  });
});
