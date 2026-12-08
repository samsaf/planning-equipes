import { describe, expect, it } from "vitest";
import { ajouterJours, nomDuJour } from "../domaine/calendrier";
import { genererPlanning } from "../domaine/generateur";
import { agentsDisponibles, calculerCouverture, verifierAffectation } from "../domaine/regles";
import type { Etat } from "../domaine/types";
import {
  AGENTS_DEMO,
  EFFECTIFS_DEMO,
  SERVICES_DEMO,
  construireJeuDeDemo,
  identifiant,
  type Deplacement,
} from "./jeuDeDemo";

const SERVICES = SERVICES_DEMO.map((s) => s.id);

function couverture(etat: Etat, lundi: string) {
  return SERVICES.flatMap((id) => calculerCouverture(etat, id, lundi));
}

/** Part des places requises qui sont tenues, en pourcentage. */
function tauxDeRemplissage(etat: Etat, lundi: string): number {
  const postes = couverture(etat, lundi);
  const requis = postes.flatMap((p) => p.fonctions).reduce((n, f) => n + f.requis, 0);
  const manque = postes.reduce((n, p) => n + p.manqueTotal, 0);
  return (100 * (requis - manque)) / requis;
}

function deplacer(etat: Etat, d: Deplacement) {
  const origine = etat.affectations.find(
    (a) => a.agentId === d.agentId && a.jour === d.de.jour && a.creneau === d.de.creneau,
  );
  expect(origine, "l'affectation à déplacer existe").toBeDefined();
  return verifierAffectation(etat, { agentId: d.agentId, poste: d.vers, deplaceDepuis: origine!.id });
}

describe("les données de référence", () => {
  it("compte 3 services et 41 agents, tous distincts", () => {
    expect(SERVICES_DEMO.map((s) => s.nom)).toEqual(["Chirurgie 4e", "Médecine", "Ambulatoire"]);
    expect(AGENTS_DEMO).toHaveLength(41);
    expect(new Set(AGENTS_DEMO.map((a) => a.id)).size).toBe(41);
    expect(new Set(AGENTS_DEMO.map((a) => `${a.prenom} ${a.nom}`)).size).toBe(41);
  });

  it("répartit les équipes comme la spec : 16, 15 et 10 agents", () => {
    const equipe = (serviceId: string) =>
      (["IDE", "AS", "ASH"] as const).map(
        (f) => AGENTS_DEMO.filter((a) => a.serviceId === serviceId && a.fonction === f).length,
      );
    expect(equipe("chirurgie")).toEqual([8, 5, 3]);
    expect(equipe("medecine")).toEqual([7, 5, 3]);
    expect(equipe("ambulatoire")).toEqual([5, 3, 2]);
  });

  it("reprend l'effectif minimum de l'énoncé : chirurgie, matin, 2 IDE, 1 AS, 1 ASH", () => {
    const minimum = (serviceId: string, creneau: string) =>
      EFFECTIFS_DEMO.filter((e) => e.serviceId === serviceId && e.creneau === creneau).map(
        (e) => `${e.minimum} ${e.fonction}`,
      );
    expect(minimum("chirurgie", "matin")).toEqual(["2 IDE", "1 AS", "1 ASH"]);
    expect(minimum("chirurgie", "nuit")).toEqual(["1 IDE", "1 AS"]);
    expect(minimum("medecine", "apres_midi")).toEqual(["1 IDE", "1 AS", "1 ASH"]);
    expect(minimum("ambulatoire", "apres_midi")).toEqual(["2 IDE", "1 AS"]);
    expect(minimum("ambulatoire", "nuit")).toEqual([]);
  });

  it("fabrique des identifiants lisibles, sans accent", () => {
    expect(identifiant("Aïcha Diallo")).toBe("aicha-diallo");
    expect(identifiant("Yann Le Gall")).toBe("yann-le-gall");
  });
});

describe("le jeu de démonstration", () => {
  it("est déterministe : même date, mêmes données", () => {
    expect(construireJeuDeDemo("2026-12-08")).toEqual(construireJeuDeDemo("2026-12-08"));
  });

  // Le scénario doit tomber juste quel que soit le jour de la formation,
  // y compris à cheval sur un mois et sur une année.
  const jours = [0, 1, 2, 3, 4, 5, 6].flatMap((i) => [ajouterJours("2026-12-07", i), ajouterJours("2026-12-28", i)]);

  describe.each(jours)("calé sur le %s", (aujourdhui) => {
    const { etat, scenario } = construireJeuDeDemo(aujourdhui);
    const marieDemain = etat.affectations.find(
      (a) => a.agentId === "marie-dupont" && a.jour === scenario.demain,
    );

    it(`(${nomDuJour(aujourdhui)}) ne contient aucune affectation contraire aux règles`, () => {
      const fautives = etat.affectations.filter((a) => {
        const sansElle = { ...etat, affectations: etat.affectations.filter((b) => b.id !== a.id) };
        return !verifierAffectation(sansElle, { agentId: a.agentId, poste: a }).autorise;
      });
      expect(fautives).toEqual([]);
    });

    it("remplit presque toute la semaine en cours et laisse la suivante à construire", () => {
      expect(tauxDeRemplissage(etat, scenario.semaineCourante)).toBeGreaterThanOrEqual(95);
      const suivante = tauxDeRemplissage(etat, scenario.semaineSuivante);
      expect(suivante).toBeGreaterThanOrEqual(25);
      expect(suivante).toBeLessThanOrEqual(35);
    });

    it("montre 4 postes en sous-effectif cette semaine, dont 2 critiques, aucun aujourd'hui ni demain", () => {
      const sous = couverture(etat, scenario.semaineCourante).filter((p) => p.manqueTotal > 0);
      expect(sous).toHaveLength(4);
      expect(sous.filter((p) => p.niveau === "critique")).toHaveLength(2);
      expect(new Set(sous.map((p) => p.poste.serviceId)).size).toBe(3);
      for (const p of sous) {
        expect([scenario.aujourdhui, scenario.demain]).not.toContain(p.poste.jour);
      }
    });

    it("compte une absence cette semaine et une absence longue la semaine suivante", () => {
      expect(etat.absences.map((a) => [a.agentId, a.du >= scenario.semaineSuivante])).toEqual([
        ["romain-perrin", false],
        ["sylvie-mercier", true],
      ]);
    });

    it("place Marie DUPONT en chirurgie demain matin", () => {
      expect(marieDemain).toMatchObject({ serviceId: "chirurgie", creneau: "matin" });
      expect(scenario.posteDeMarie).toEqual({ serviceId: "chirurgie", jour: scenario.demain, creneau: "matin" });
    });

    it("si Marie est absente demain : une seule remplaçante, et deux IDE écartées pour repos", () => {
      const sansMarie: Etat = {
        ...etat,
        affectations: etat.affectations.filter((a) => a.id !== marieDemain!.id),
        absences: [...etat.absences, { id: "essai", agentId: "marie-dupont", du: scenario.demain, au: scenario.demain }],
      };
      const { eligibles, ecartes } = agentsDisponibles(sansMarie, scenario.posteDeMarie, "IDE");
      expect(eligibles.map((e) => e.agent.id)).toEqual([scenario.remplacanteAttendue]);

      const motif = (agentId: string) => ecartes.find((e) => e.agent.id === agentId)?.violations.map((v) => v.regle);
      expect(motif(scenario.ecarteePourRepos)).toEqual(["REPOS_11H"]);
      expect(motif("marie-dupont")).toEqual(["AGENT_ABSENT"]);
      expect(ecartes.find((e) => e.agent.id === scenario.ecarteePourRepos)?.violations[0].message).toContain(
        "soit 10 h de repos. Le minimum est de 11 h.",
      );
    });

    it("refuse de passer Paul GIRARD du matin demain : 10 h de repos seulement", () => {
      const verdict = deplacer(etat, scenario.deplacementRefuse);
      expect(verdict.autorise).toBe(false);
      expect(verdict.violations.map((v) => v.regle)).toEqual(["REPOS_11H"]);
      expect(verdict.violations[0].message).toContain("Paul GIRARD");
    });

    it("accepte de passer Marie DUPONT d'après-midi demain, en signalant le matin sous l'effectif", () => {
      const verdict = deplacer(etat, scenario.deplacementAvecAlerte);
      expect(verdict.autorise).toBe(true);
      expect(verdict.alertes.map((a) => a.regle)).toEqual(["EFFECTIF_MINIMUM"]);
      expect(verdict.alertes[0].message).toContain("matin : 1 IDE pour 2 requis.");
    });

    it("laisse 2 places non couvertes, expliquées, à la génération de la semaine suivante en chirurgie", () => {
      const resultat = genererPlanning(etat, "chirurgie", scenario.semaineSuivante);
      expect(resultat.affectations.length).toBeGreaterThan(40);
      expect(resultat.nonCouverts.map((n) => [n.fonction, n.manque])).toEqual([
        ["ASH", 1],
        ["ASH", 1],
      ]);
      for (const besoin of resultat.nonCouverts) {
        expect(besoin.explication).toContain("Sur 3 ASH :");
        expect(besoin.explication).toContain("1 en absence (Sylvie MERCIER)");
      }
    });

    it("couvre entièrement médecine et ambulatoire à la génération de la semaine suivante", () => {
      expect(genererPlanning(etat, "medecine", scenario.semaineSuivante).nonCouverts).toEqual([]);
      expect(genererPlanning(etat, "ambulatoire", scenario.semaineSuivante).nonCouverts).toEqual([]);
    });
  });
});
