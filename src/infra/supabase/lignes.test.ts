import { describe, expect, it } from "vitest";
import { AGENTS_DEMO, SERVICES_DEMO } from "../../demo/jeuDeDemo";
import {
  depuisAgent,
  depuisService,
  enPaquets,
  versAbsence,
  versAffectation,
  versAgent,
  versEffectif,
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

  it("découpe en paquets", () => {
    expect(enPaquets([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(enPaquets([], 3)).toEqual([]);
  });
});
