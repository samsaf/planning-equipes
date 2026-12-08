import { describe, expect, it } from "vitest";
import type { Affectation, Etat } from "../../domaine/types";
import { avecAbsence, avecAffectation, enTete, sansAbsence, sansAffectation } from "./etatLocal";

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
});
