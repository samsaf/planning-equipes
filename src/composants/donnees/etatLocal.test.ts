import { describe, expect, it } from "vitest";
import type { Affectation, Etat } from "../../domaine/types";
import { avecAbsence, avecAffectation, casesChangees, enTete, sansAbsence, sansAffectation } from "./etatLocal";

const vide: Etat = { services: [], effectifs: [], agents: [], affectations: [], absences: [] };
const poste = (id: string, agentId: string, jour: string, creneau: Affectation["creneau"] = "matin"): Affectation => ({
  id,
  agentId,
  serviceId: "chirurgie",
  jour,
  creneau,
});

describe("état affiché", () => {
  it("ajoute une affectation, puis la remplace quand elle change", () => {
    const un = avecAffectation(vide, poste("a", "emma-petit", "2026-12-09"));
    const deux = avecAffectation(un, poste("a", "emma-petit", "2026-12-09", "nuit"));
    expect(deux.affectations).toEqual([poste("a", "emma-petit", "2026-12-09", "nuit")]);
    expect(un.affectations).toHaveLength(1);
  });

  it("la version du serveur remplace l'affichage immédiat du même agent ce jour-là", () => {
    const provisoire = avecAffectation(vide, poste("provisoire-1", "emma-petit", "2026-12-09"));
    const autreJour = avecAffectation(provisoire, poste("b", "emma-petit", "2026-12-10"));
    const confirme = avecAffectation(autreJour, poste("uuid-reel", "emma-petit", "2026-12-09"));
    expect(confirme.affectations.map((a) => a.id).sort()).toEqual(["b", "uuid-reel"]);
  });

  it("retire une affectation ou une absence, et ne change rien si elle n'y est pas", () => {
    const un = avecAffectation(vide, poste("a", "emma-petit", "2026-12-09"));
    expect(sansAffectation(un, "a").affectations).toEqual([]);
    expect(sansAffectation(un, "inconnue")).toBe(un);

    const absence = { id: "x", agentId: "marie-dupont", du: "2026-12-09", au: "2026-12-09" };
    const avec = avecAbsence(avecAbsence(vide, absence), { ...absence, au: "2026-12-10" });
    expect(avec.absences).toEqual([{ ...absence, au: "2026-12-10" }]);
    expect(sansAbsence(avec, "x").absences).toEqual([]);
    expect(sansAbsence(avec, "y")).toBe(avec);
  });

  it("garde le journal borné, le plus récent en tête, sans doublon", () => {
    const journal = [{ id: "2" }, { id: "1" }];
    expect(enTete(journal, { id: "3" }, 2)).toEqual([{ id: "3" }, { id: "2" }]);
    expect(enTete(journal, { id: "1" }, 5)).toEqual([{ id: "1" }, { id: "2" }]);
  });

  describe("cases changées entre deux lectures", () => {
    const etat = (affectations: Etat["affectations"]): Etat => ({
      services: [],
      effectifs: [],
      agents: [],
      affectations,
      absences: [],
    });
    const poste = (id: string, agentId: string, jour: string, creneau: "matin" | "apres_midi" | "nuit", serviceId = "chirurgie") => ({
      id,
      agentId,
      serviceId,
      jour,
      creneau,
    });

    it("rien n'a changé : aucune case", () => {
      const avant = etat([poste("1", "marie", "2026-12-09", "matin"), poste("2", "paul", "2026-12-09", "nuit")]);
      const apres = etat([poste("2", "paul", "2026-12-09", "nuit"), poste("1", "marie", "2026-12-09", "matin")]);
      expect(casesChangees(avant, apres)).toEqual([]);
    });

    it("une arrivée ou un départ désigne la case concernée", () => {
      const avant = etat([poste("1", "marie", "2026-12-09", "matin")]);
      const apres = etat([poste("1", "marie", "2026-12-09", "matin"), poste("2", "emma", "2026-12-09", "matin")]);
      expect(casesChangees(avant, apres)).toEqual(["chirurgie|2026-12-09|matin"]);
      expect(casesChangees(apres, avant)).toEqual(["chirurgie|2026-12-09|matin"]);
    });

    it("un déplacement désigne la case quittée et la case rejointe", () => {
      const avant = etat([poste("1", "paul", "2026-12-09", "apres_midi")]);
      const apres = etat([poste("1", "paul", "2026-12-09", "matin")]);
      expect(casesChangees(avant, apres).sort()).toEqual(["chirurgie|2026-12-09|apres_midi", "chirurgie|2026-12-09|matin"]);
    });

    it("un remplacement dans la même case la désigne, même si l'effectif ne change pas", () => {
      const avant = etat([poste("1", "marie", "2026-12-09", "matin")]);
      const apres = etat([poste("9", "emma", "2026-12-09", "matin")]);
      expect(casesChangees(avant, apres)).toEqual(["chirurgie|2026-12-09|matin"]);
    });

    it("le même agent réécrit sous un autre identifiant ne compte pas comme un changement", () => {
      const avant = etat([poste("local-1", "marie", "2026-12-09", "matin")]);
      const apres = etat([poste("6f1c", "marie", "2026-12-09", "matin")]);
      expect(casesChangees(avant, apres)).toEqual([]);
    });
  });
});
