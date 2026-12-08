import { beforeEach, describe, expect, it } from "vitest";
import { MARIE, construireJeuDeDemo } from "../demo/jeuDeDemo";
import { DepotMemoire } from "./depotMemoire";
import { FENETRE_MAXIMALE_JOURS, lireEcran } from "./ecran";

const SEMAINE = { du: "2026-12-07", au: "2026-12-13" };

describe("lecture de l'écran", () => {
  let depot: DepotMemoire;
  beforeEach(() => {
    depot = new DepotMemoire(construireJeuDeDemo("2026-12-08").etat);
  });

  it("sans version connue, rend tout l'instantané", async () => {
    const lu = await lireEcran(depot, SEMAINE);
    expect(lu).toMatchObject({ ok: true, inchange: false, version: 0 });
    if (!lu.ok || lu.inchange) throw new Error("instantané attendu");
    expect(lu.etat.agents.length).toBeGreaterThan(10);
    expect(lu.etat.affectations.every((a) => a.jour >= SEMAINE.du && a.jour <= SEMAINE.au)).toBe(true);
    expect(lu.journal).toEqual([]);
  });

  it("si la version connue est la bonne, ne relit rien", async () => {
    const lu = await lireEcran(depot, { ...SEMAINE, versionConnue: "0" });
    expect(lu).toEqual({ ok: true, inchange: true, version: 0 });
  });

  it("dès qu'une écriture a eu lieu, rend le nouvel instantané", async () => {
    await depot.ajouterAbsence({ agentId: MARIE, du: "2026-12-09", au: "2026-12-09" });
    await depot.journaliser({ origine: "mcp", type: "absence", message: "Marie DUPONT absente." });

    const lu = await lireEcran(depot, { ...SEMAINE, versionConnue: "0" });
    expect(lu).toMatchObject({ ok: true, inchange: false, version: 2 });
    if (!lu.ok || lu.inchange) throw new Error("instantané attendu");
    expect(lu.journal[0].message).toBe("Marie DUPONT absente.");
    expect(lu.etat.absences.some((a) => a.agentId === MARIE)).toBe(true);
  });

  it("une version connue illisible vaut « rien de connu »", async () => {
    expect(await lireEcran(depot, { ...SEMAINE, versionConnue: "abc" })).toMatchObject({ ok: true, inchange: false });
  });

  it("refuse une fenêtre mal formée, à l'envers ou démesurée", async () => {
    expect(await lireEcran(depot, { du: "2026-12-07", au: "demain" })).toMatchObject({ ok: false, motif: "invalide" });
    expect(await lireEcran(depot, { du: "", au: "" })).toMatchObject({ ok: false, motif: "invalide" });
    expect(await lireEcran(depot, { du: "2026-12-13", au: "2026-12-07" })).toMatchObject({ ok: false, motif: "invalide" });
    expect(await lireEcran(depot, { du: "2026-01-01", au: "2026-12-31" })).toMatchObject({ ok: false, motif: "invalide" });
    expect(FENETRE_MAXIMALE_JOURS).toBeGreaterThanOrEqual(21);
  });
});
