import { describe, expect, it } from "vitest";
import {
  ajouterJours,
  ecartEnJours,
  formaterJour,
  formaterPeriode,
  jourSemaine,
  joursDeLaSemaine,
  lundiDe,
} from "./calendrier";

describe("calendrier", () => {
  it("décale une date, y compris d'une année à l'autre", () => {
    expect(ajouterJours("2026-12-07", 1)).toBe("2026-12-08");
    expect(ajouterJours("2026-12-31", 1)).toBe("2027-01-01");
    expect(ajouterJours("2026-12-01", -1)).toBe("2026-11-30");
  });

  it("mesure un écart en jours", () => {
    expect(ecartEnJours("2026-12-07", "2026-12-13")).toBe(6);
    expect(ecartEnJours("2026-12-08", "2026-12-07")).toBe(-1);
  });

  it("numérote les jours de 1 (lundi) à 7 (dimanche)", () => {
    expect(jourSemaine("2026-12-07")).toBe(1);
    expect(jourSemaine("2026-12-08")).toBe(2);
    expect(jourSemaine("2026-12-13")).toBe(7);
  });

  it("ramène n'importe quel jour au lundi de sa semaine", () => {
    expect(lundiDe("2026-12-07")).toBe("2026-12-07");
    expect(lundiDe("2026-12-09")).toBe("2026-12-07");
    expect(lundiDe("2026-12-13")).toBe("2026-12-07");
    expect(lundiDe("2026-12-14")).toBe("2026-12-14");
  });

  it("liste les sept jours d'une semaine", () => {
    const jours = joursDeLaSemaine("2026-12-07");
    expect(jours).toHaveLength(7);
    expect(jours[0]).toBe("2026-12-07");
    expect(jours[6]).toBe("2026-12-13");
  });

  it("écrit un jour en français", () => {
    expect(formaterJour("2026-12-08")).toBe("mardi 8 décembre");
    expect(formaterJour("2026-12-01")).toBe("mardi 1er décembre");
  });

  it("écrit une période en français", () => {
    expect(formaterPeriode("2026-12-09", "2026-12-09")).toBe("le mercredi 9 décembre");
    expect(formaterPeriode("2026-12-07", "2026-12-10")).toBe("du lundi 7 au jeudi 10 décembre");
    expect(formaterPeriode("2026-11-30", "2026-12-01")).toBe(
      "du lundi 30 novembre au mardi 1er décembre",
    );
  });
});
