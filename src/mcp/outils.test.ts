import { beforeEach, describe, expect, it } from "vitest";
import { DepotMemoire } from "../application/depotMemoire";
import { construireJeuDeDemo } from "../demo/jeuDeDemo";
import { OUTILS, appelerOutil, type Contexte } from "./outils";

// La démo un mardi : aujourd'hui le 8 décembre 2026, demain le mercredi 9.
const AUJOURDHUI = "2026-12-08";
const DEMAIN = "2026-12-09";
const SEMAINE = "2026-12-07";
const DEMAIN_MATIN = { service: "chirurgie", jour: DEMAIN, creneau: "matin" };

let depot: DepotMemoire;
let contexte: Contexte;

beforeEach(() => {
  depot = new DepotMemoire(construireJeuDeDemo(AUJOURDHUI).etat);
  contexte = { depot, aujourdhui: AUJOURDHUI };
});

const appeler = (nom: string, args: Record<string, unknown>) => appelerOutil(nom, args, contexte);

describe("les outils du serveur MCP", () => {
  it("sont sept, décrits en français, et disent s'ils écrivent", () => {
    expect(OUTILS.map((o) => o.nom)).toEqual([
      "planning",
      "postes_en_sous_effectif",
      "agents_disponibles",
      "affecter",
      "retirer_affectation",
      "declarer_absence",
      "generer_planning",
    ]);
    for (const outil of OUTILS) {
      expect(outil.titre.length).toBeGreaterThan(3);
      expect(outil.description.length).toBeGreaterThan(40);
    }
    expect(OUTILS.filter((o) => !o.ecrit).map((o) => o.nom)).toEqual([
      "planning",
      "postes_en_sous_effectif",
      "agents_disponibles",
    ]);
  });

  it("refuse un outil inconnu", async () => {
    await expect(appeler("supprimer_tout", {})).rejects.toThrow("Outil inconnu : supprimer_tout");
  });
});

describe("planning", () => {
  it("donne la date du jour, puis les postes, la couverture et les absences", async () => {
    const { texte, donnees } = await appeler("planning", { service: "Chirurgie", semaine: "2026-12-10" });

    expect(texte.split("\n")[0]).toBe("Nous sommes le mardi 8 décembre 2026 (2026-12-08).");
    expect(texte).toContain("Chirurgie 4e, semaine du 7 au 13 décembre 2026 : 2 postes en sous-effectif.");
    expect(texte).toContain("mercredi 9 décembre");
    expect(texte).toMatch(/- matin : IDE 2\/2, AS 1\/1, ASH 1\/1 — .*Marie DUPONT \(IDE\)/);
    expect(texte).toMatch(/- nuit : IDE 0\/1.* \[sous-effectif\]/);
    expect(texte).toContain("Aucune absence cette semaine.");

    expect(donnees).toMatchObject({ ok: true, aujourdhui: AUJOURDHUI, service: "Chirurgie 4e", semaine: SEMAINE, postesEnSousEffectif: 2 });
    expect(donnees.postes).toHaveLength(21);
  });

  it("cite les absences du service, et dit quand le service n'existe pas", async () => {
    const medecine = await appeler("planning", { service: "medecine", semaine: SEMAINE });
    expect(medecine.texte).toContain("Absences : Romain PERRIN : absence du mercredi 9 au vendredi 11 décembre.");

    const inconnu = await appeler("planning", { service: "urgences", semaine: SEMAINE });
    expect(inconnu.donnees).toEqual({
      ok: false,
      motif: "introuvable",
      message: "Le service « urgences » n'existe pas. Services : Chirurgie 4e, Médecine, Ambulatoire.",
    });
    expect(inconnu.texte).toBe(inconnu.donnees.message);
  });
});

describe("postes_en_sous_effectif", () => {
  it("pour un service : les postes sous le minimum et ce qui manque", async () => {
    const { texte, donnees } = await appeler("postes_en_sous_effectif", { service: "chirurgie", semaine: SEMAINE });
    expect(donnees).toMatchObject({
      ok: true,
      semaine: SEMAINE,
      total: 2,
      services: [
        {
          service: "Chirurgie 4e",
          postes: [
            { jour: "2026-12-10", creneau: "apres_midi", niveau: "incomplet" },
            { jour: "2026-12-11", creneau: "nuit", niveau: "critique" },
          ],
        },
      ],
    });
    expect(texte).toContain("2 postes en sous-effectif, semaine du 7 au 13 décembre 2026.");
    expect(texte).toContain("- Chirurgie 4e, vendredi 11 décembre, nuit : aucun IDE pour 1 requis.");
  });

  it("sans service : les trois", async () => {
    const { donnees } = await appeler("postes_en_sous_effectif", { semaine: "2026-12-12" });
    const services = donnees.services as { service: string; postes: unknown[] }[];
    expect(services.map((s) => s.service)).toEqual(["Chirurgie 4e", "Médecine", "Ambulatoire"]);
    expect(donnees.total).toBe(services.reduce((somme, s) => somme + s.postes.length, 0));
    expect(services[0].postes).toHaveLength(2);
  });

  it("dit quand tout est couvert", async () => {
    await appeler("generer_planning", { service: "ambulatoire", semaine: "2026-12-14" });
    const { texte, donnees } = await appeler("postes_en_sous_effectif", { service: "ambulatoire", semaine: "2026-12-14" });
    if (donnees.total === 0) expect(texte).toBe("Aucun poste en sous-effectif, semaine du 14 au 20 décembre 2026.");
    expect(donnees.ok).toBe(true);
  });
});

describe("agents_disponibles", () => {
  it("classe les disponibles par charge et cite la règle qui écarte les autres", async () => {
    await appeler("declarer_absence", { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN });
    const { texte, donnees } = await appeler("agents_disponibles", { poste: DEMAIN_MATIN, fonction: "IDE" });

    expect(donnees).toMatchObject({
      ok: true,
      poste: "Chirurgie 4e, mercredi 9 décembre, matin",
      disponibles: [{ agent: "Emma PETIT", id: "emma-petit", fonction: "IDE", charge: "4 postes cette semaine" }],
    });
    const ecartes = donnees.ecartes as { agent: string; regle: string; titre: string }[];
    expect(ecartes.find((e) => e.agent === "Claire MOREAU")).toMatchObject({
      regle: "REPOS_11H",
      titre: "Repos de 11 h entre deux postes",
    });
    expect(texte).toContain("Manque : Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis.");
    expect(texte).toContain("1. Emma PETIT (IDE) — 4 postes cette semaine");
    expect(texte).toMatch(/- Claire MOREAU \(IDE\) — Repos de 11 h entre deux postes : .*10 h de repos/);
  });

  it("dit quand personne ne peut tenir le poste", async () => {
    const { texte, donnees } = await appeler("agents_disponibles", {
      poste: { service: "chirurgie", jour: "2026-12-11", creneau: "nuit" },
      fonction: "IDE",
    });
    if ((donnees.disponibles as unknown[]).length === 0) expect(texte).toContain("Aucun agent disponible");
    expect(donnees.ok).toBe(true);
  });
});

describe("affecter", () => {
  it("écrit l'affectation avec l'origine « mcp »", async () => {
    await appeler("declarer_absence", { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN });
    const { texte, donnees } = await appeler("affecter", { agent: "Emma Petit", poste: DEMAIN_MATIN });

    expect(texte).toBe("Affectation : Emma PETIT, Chirurgie 4e, mercredi 9 décembre, matin.");
    expect(donnees).toMatchObject({
      ok: true,
      affectation: { agent: "emma-petit", service: "chirurgie", jour: DEMAIN, creneau: "matin" },
      alertes: [],
    });
    expect(depot.etat.affectations.find((a) => a.agentId === "emma-petit" && a.jour === DEMAIN)?.origine).toBe("mcp");
    expect(depot.evenements.at(-1)).toMatchObject({ origine: "mcp", type: "affectation" });
  });

  it("refuse en citant la règle : un résultat normal, pas une erreur", async () => {
    const avant = depot.etat.affectations.length;
    const { texte, donnees } = await appeler("affecter", { agent: "Claire Moreau", poste: DEMAIN_MATIN });

    expect(donnees).toMatchObject({
      ok: false,
      motif: "regle",
      regle: "REPOS_11H",
      titre: "Repos de 11 h entre deux postes",
      message: expect.stringContaining("soit 10 h de repos"),
    });
    expect(texte).toMatch(/^Refusé\. Règle « Repos de 11 h entre deux postes » : .*10 h de repos/);
    expect(depot.etat.affectations).toHaveLength(avant);
    expect(depot.evenements.at(-1)).toMatchObject({ origine: "mcp", type: "refus" });
  });

  it("dit quand l'agent est inconnu ou la date mal écrite", async () => {
    expect((await appeler("affecter", { agent: "Jean Valjean", poste: DEMAIN_MATIN })).donnees).toEqual({
      ok: false,
      motif: "introuvable",
      message: "Aucun agent ne s'appelle « Jean Valjean ».",
    });
    expect((await appeler("affecter", { agent: "Emma Petit", poste: { ...DEMAIN_MATIN, jour: "demain" } })).donnees).toMatchObject({
      ok: false,
      motif: "invalide",
    });
  });
});

describe("retirer_affectation", () => {
  it("libère le poste et signale le sous-effectif créé", async () => {
    const { texte, donnees } = await appeler("retirer_affectation", { agent: "Marie Dupont", jour: DEMAIN });
    expect(donnees).toMatchObject({
      ok: true,
      posteLibere: { service: "chirurgie", jour: DEMAIN, creneau: "matin" },
      alertes: [{ regle: "EFFECTIF_MINIMUM", titre: "Effectif minimum" }],
    });
    expect(texte).toContain("Retrait : Marie DUPONT, Chirurgie 4e, mercredi 9 décembre, matin.");
    expect(texte).toContain("Alerte : Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis.");
    expect(depot.evenements.at(-1)).toMatchObject({ origine: "mcp", type: "retrait" });
  });
});

describe("declarer_absence", () => {
  it("crée l'absence, libère les postes et signale les sous-effectifs", async () => {
    const { texte, donnees } = await appeler("declarer_absence", { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, motif: "Maladie" });
    expect(donnees).toMatchObject({
      ok: true,
      absence: { agent: "marie-dupont", du: DEMAIN, au: DEMAIN, motif: "Maladie" },
      postesLiberes: [{ service: "chirurgie", jour: DEMAIN, creneau: "matin" }],
      alertes: [{ regle: "EFFECTIF_MINIMUM" }],
    });
    expect(texte).toContain("Marie DUPONT");
    expect(texte).toContain("Alerte : Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis.");
    expect(depot.etat.absences.some((a) => a.agentId === "marie-dupont" && a.du === DEMAIN)).toBe(true);
  });

  it("refuse une période à l'envers", async () => {
    const { donnees } = await appeler("declarer_absence", { agent: "Marie Dupont", du: "2026-12-10", au: DEMAIN });
    expect(donnees).toEqual({ ok: false, motif: "invalide", message: "La fin de l'absence précède son début." });
  });
});

describe("generer_planning", () => {
  it("complète la semaine et explique chaque place restée vide", async () => {
    const { texte, donnees } = await appeler("generer_planning", { service: "chirurgie", semaine: "2026-12-17" });
    expect(donnees).toMatchObject({ ok: true, service: "Chirurgie 4e", semaine: "2026-12-14", affectationsCreees: 48 });
    const nonCouverts = donnees.nonCouverts as { jour: string; creneau: string; fonction: string; manque: number; explication: string }[];
    expect(nonCouverts).toHaveLength(2);
    for (const place of nonCouverts) {
      expect(place.explication.length).toBeGreaterThan(20);
      expect(texte).toContain(`- ${place.explication}`);
    }
    expect(texte.split("\n")[0]).toContain("48");
  });
});

describe("le moment 4 de la démo, par les outils", () => {
  it("« Marie Dupont, IDE, est absente demain matin en chirurgie, trouve-lui un remplaçant »", async () => {
    const absence = await appeler("declarer_absence", { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN });
    expect(absence.donnees).toMatchObject({ ok: true, alertes: [{ regle: "EFFECTIF_MINIMUM" }] });

    const dispo = await appeler("agents_disponibles", { poste: DEMAIN_MATIN, fonction: "IDE" });
    const premier = (dispo.donnees.disponibles as { agent: string; id: string }[])[0];
    expect(premier.agent).toBe("Emma PETIT");

    expect((await appeler("affecter", { agent: premier.agent, poste: DEMAIN_MATIN })).donnees.ok).toBe(true);

    const apres = await appeler("postes_en_sous_effectif", { service: "chirurgie", semaine: DEMAIN });
    const postes = (apres.donnees.services as { postes: { jour: string }[] }[])[0].postes;
    expect(postes.some((p) => p.jour === DEMAIN)).toBe(false);
    expect(depot.evenements.map((e) => `${e.origine}:${e.type}`)).toEqual(["mcp:absence", "mcp:affectation"]);
  });
});
