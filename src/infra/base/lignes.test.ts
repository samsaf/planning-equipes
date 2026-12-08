import { describe, expect, it } from "vitest";
import { AGENTS_DEMO, SERVICES_DEMO } from "../../demo/jeuDeDemo";
import {
  depuisAgent,
  depuisService,
  versAbsence,
  versAffectation,
  versAgent,
  versEffectif,
  versEvenement,
  versRapport,
  versService,
} from "./lignes";

describe("lignes de la base", () => {
  it("un service et un agent font l'aller-retour sans perte", () => {
    for (const service of SERVICES_DEMO) expect(versService(depuisService(service))).toEqual(service);
    for (const agent of AGENTS_DEMO) expect(versAgent(depuisAgent(agent))).toEqual(agent);
  });

  it("remet les jours ouverts dans l'ordre", () => {
    expect(versService({ id: "a", nom: "A", ordre: 1, jours_ouverts: [5, 1, 3] }).joursOuverts).toEqual([1, 3, 5]);
  });

  it("traduit une affectation, une absence et un effectif", () => {
    expect(
      versAffectation({
        id: "x",
        agent_id: "marie-dupont",
        service_id: "chirurgie",
        jour: "2026-12-09",
        creneau: "matin",
        origine: "mcp",
        explication: null,
      }),
    ).toEqual({
      id: "x",
      agentId: "marie-dupont",
      serviceId: "chirurgie",
      jour: "2026-12-09",
      creneau: "matin",
      origine: "mcp",
      explication: null,
    });
    expect(versAbsence({ id: "y", agent_id: "marie-dupont", du: "2026-12-09", au: "2026-12-10", motif: null })).toEqual({
      id: "y",
      agentId: "marie-dupont",
      du: "2026-12-09",
      au: "2026-12-10",
      motif: null,
    });
    expect(versEffectif({ service_id: "chirurgie", creneau: "nuit", fonction: "IDE", minimum: 1 })).toEqual({
      serviceId: "chirurgie",
      creneau: "nuit",
      fonction: "IDE",
      minimum: 1,
    });
  });

  it("traduit une ligne du journal et un rapport de génération", () => {
    expect(
      versEvenement({
        id: "e1",
        cree_le: "2026-12-08T09:30:00+00:00",
        origine: "mcp",
        type: "affectation",
        message: "Emma PETIT affectée.",
        service_id: "chirurgie",
        jour: "2026-12-09",
        creneau: "matin",
      }),
    ).toEqual({
      id: "e1",
      creeLe: "2026-12-08T09:30:00+00:00",
      origine: "mcp",
      type: "affectation",
      message: "Emma PETIT affectée.",
      serviceId: "chirurgie",
      jour: "2026-12-09",
      creneau: "matin",
    });
    expect(
      versRapport({
        id: "r1",
        service_id: "chirurgie",
        semaine: "2026-12-14",
        affectations_creees: 48,
        non_couverts: null as never,
        cree_le: "2026-12-08T09:31:00+00:00",
      }),
    ).toEqual({
      id: "r1",
      serviceId: "chirurgie",
      semaine: "2026-12-14",
      affectationsCreees: 48,
      nonCouverts: [],
      creeLe: "2026-12-08T09:31:00+00:00",
    });
  });
});
