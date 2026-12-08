import { describe, expect, it } from "vitest";
import {
  ajouterJours,
  ecartEnJours,
  formaterJour,
  formaterPeriode,
  formaterSemaine,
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

describe("le libellé d'une semaine", () => {
  it("ne répète ni le mois ni l'année quand ils sont communs", () => {
    expect(formaterSemaine("2026-12-07")).toBe("du 7 au 13 décembre 2026");
  });

  it("nomme les deux mois quand la semaine en chevauche deux", () => {
    expect(formaterSemaine("2026-11-30")).toBe("du 30 novembre au 6 décembre 2026");
    expect(formaterSemaine("2026-05-25")).toBe("du 25 au 31 mai 2026");
    expect(formaterSemaine("2026-06-29")).toBe("du 29 juin au 5 juillet 2026");
  });

  it("donne les deux années au passage du nouvel an, et écrit « 1er »", () => {
    expect(formaterSemaine("2026-12-28")).toBe("du 28 décembre 2026 au 3 janvier 2027");
    expect(formaterSemaine("2027-01-25")).toBe("du 25 au 31 janvier 2027");
    expect(formaterSemaine("2027-02-01")).toBe("du 1er au 7 février 2027");
  });
});
