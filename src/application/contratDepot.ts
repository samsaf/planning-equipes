/**
 * Le contrat du dépôt : ce que les cas d'usage attendent du stockage, quel qu'il soit.
 * Les mêmes tests passent sur le dépôt en mémoire et sur Postgres : s'ils sont verts
 * des deux côtés, les cas d'usage testés en mémoire se comportent pareil en production.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { CLAIRE, EMMA, MARIE, PAUL, construireJeuDeDemo } from "../demo/jeuDeDemo";
import { ajouterJours, lundiDe } from "../domaine/calendrier";
import type { BesoinNonCouvert } from "../domaine/generateur";
import type { Affectation, Etat } from "../domaine/types";
import { ConflitDEcriture, type Depot, type NouvelleAffectation } from "./depot";

const AUJOURDHUI = "2026-12-08";
const DEMAIN = "2026-12-09";
const LUNDI = lundiDe(AUJOURDHUI);
const SEMAINE = { du: LUNDI, au: ajouterJours(LUNDI, 6) };

const DEMO = construireJeuDeDemo(AUJOURDHUI).etat;
/** Le référentiel seul : services, effectifs, agents. */
const REFERENTIEL: Etat = { ...DEMO, affectations: [], absences: [] };

const poste = (agentId: string, jour: string, creneau: Affectation["creneau"]): NouvelleAffectation => ({
  agentId,
  serviceId: "chirurgie",
  jour,
  creneau,
  origine: "interface",
});

/** Une affectation sans son identifiant, pour comparer deux dépôts qui numérotent différemment. */
const sansId = (a: Affectation) => `${a.jour} ${a.serviceId} ${a.creneau} ${a.agentId} ${a.origine}`;
const tri = <T>(liste: readonly T[], cle: (element: T) => string) =>
  [...liste].sort((a, b) => cle(a).localeCompare(cle(b)));

export interface OptionsDuContrat {
  /** Faux : les tests sont déclarés mais sautés (pas de base à disposition). */
  actif?: boolean;
  /** Délai accordé à chaque test. Une base distante demande une vingtaine d'allers-retours par test. */
  delaiMs?: number;
}

export function contratDuDepot(
  nom: string,
  ouvrir: () => Promise<Depot>,
  { actif = true, delaiMs = 5_000 }: OptionsDuContrat = {},
): void {
  (actif ? describe : describe.skip)(`contrat du dépôt — ${nom}`, { timeout: delaiMs }, () => {
    let depot: Depot;

    beforeEach(async () => {
      depot = await ouvrir();
      await depot.remplacerTout(REFERENTIEL);
    });

    it("recharge un état complet : référentiel entier, affectations et absences de la fenêtre", async () => {
      await depot.remplacerTout(DEMO);
      const etat = await depot.chargerEtat(SEMAINE);

      expect(tri(etat.services, (s) => s.id)).toEqual(tri(DEMO.services, (s) => s.id));
      expect(tri(etat.agents, (a) => a.id)).toEqual(tri(DEMO.agents, (a) => a.id));
      const cleEffectif = (e: Etat["effectifs"][number]) => `${e.serviceId} ${e.creneau} ${e.fonction}`;
      expect(tri(etat.effectifs, cleEffectif)).toEqual(tri(DEMO.effectifs, cleEffectif));

      const attendues = DEMO.affectations.filter((a) => a.jour >= SEMAINE.du && a.jour <= SEMAINE.au);
      expect(attendues.length).toBeGreaterThan(20);
      expect(etat.affectations.map(sansId).sort()).toEqual(attendues.map(sansId).sort());
      for (const a of etat.affectations) expect(a.jour).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      const absences = DEMO.absences.filter((a) => a.au >= SEMAINE.du && a.du <= SEMAINE.au);
      expect(absences.length).toBeGreaterThan(0);
      expect(etat.absences.map((a) => `${a.agentId} ${a.du} ${a.au} ${a.motif}`).sort()).toEqual(
        absences.map((a) => `${a.agentId} ${a.du} ${a.au} ${a.motif}`).sort(),
      );
    });

    it("ajoute des affectations et les retrouve par leur identifiant", async () => {
      const [creee] = await depot.ajouterAffectations([
        { ...poste(MARIE, DEMAIN, "matin"), origine: "generateur", explication: "Charge la plus faible." },
      ]);
      expect(creee).toMatchObject({
        agentId: MARIE,
        serviceId: "chirurgie",
        jour: DEMAIN,
        creneau: "matin",
        origine: "generateur",
        explication: "Charge la plus faible.",
      });
      expect(await depot.trouverAffectation(creee.id)).toEqual(creee);
      expect((await depot.chargerEtat(SEMAINE)).affectations).toEqual([creee]);
    });

    it("ne trouve pas une affectation inconnue, quel que soit le format de l'identifiant", async () => {
      expect(await depot.trouverAffectation("inconnue")).toBeNull();
      expect(await depot.trouverAffectation("00000000-0000-4000-8000-000000000000")).toBeNull();
    });

    it("refuse un second poste le même jour, et n'écrit alors rien du lot", async () => {
      await depot.ajouterAffectations([poste(MARIE, DEMAIN, "matin")]);
      const avant = await depot.version();

      await expect(
        depot.ajouterAffectations([poste(EMMA, DEMAIN, "matin"), poste(MARIE, DEMAIN, "nuit")]),
      ).rejects.toBeInstanceOf(ConflitDEcriture);

      const etat = await depot.chargerEtat(SEMAINE);
      expect(etat.affectations.map((a) => a.agentId)).toEqual([MARIE]);
      expect(await depot.version()).toBe(avant);
    });

    it("déplace une affectation : nouveau poste, nouvelle origine, plus d'explication", async () => {
      const [creee] = await depot.ajouterAffectations([
        { ...poste(PAUL, DEMAIN, "apres_midi"), origine: "generateur", explication: "Proposé." },
      ]);
      const deplacee = await depot.deplacerAffectation(
        creee.id,
        { serviceId: "chirurgie", jour: AUJOURDHUI, creneau: "nuit" },
        "mcp",
      );
      expect(deplacee).toMatchObject({ id: creee.id, agentId: PAUL, jour: AUJOURDHUI, creneau: "nuit", origine: "mcp" });
      expect(deplacee.explication ?? null).toBeNull();
      expect(await depot.trouverAffectation(creee.id)).toEqual(deplacee);
    });

    it("refuse un déplacement vers un jour où l'agent a déjà un poste", async () => {
      const [, demain] = await depot.ajouterAffectations([
        poste(PAUL, AUJOURDHUI, "matin"),
        poste(PAUL, DEMAIN, "matin"),
      ]);
      await expect(
        depot.deplacerAffectation(demain.id, { serviceId: "chirurgie", jour: AUJOURDHUI, creneau: "nuit" }, "interface"),
      ).rejects.toBeInstanceOf(ConflitDEcriture);
    });

    it("supprime les affectations demandées, et seulement elles", async () => {
      const [a, b, c] = await depot.ajouterAffectations([
        poste(MARIE, DEMAIN, "matin"),
        poste(EMMA, DEMAIN, "matin"),
        poste(CLAIRE, DEMAIN, "nuit"),
      ]);
      await depot.supprimerAffectations([a.id, c.id]);
      expect((await depot.chargerEtat(SEMAINE)).affectations).toEqual([b]);
    });

    it("enregistre une absence et la rend dans toute fenêtre qu'elle recoupe", async () => {
      const absence = await depot.ajouterAbsence({ agentId: MARIE, du: DEMAIN, au: ajouterJours(DEMAIN, 2), motif: "Maladie" });
      expect(absence).toMatchObject({ agentId: MARIE, du: DEMAIN, au: ajouterJours(DEMAIN, 2), motif: "Maladie" });

      expect((await depot.chargerEtat(SEMAINE)).absences).toEqual([absence]);
      expect((await depot.chargerEtat({ du: ajouterJours(DEMAIN, 2), au: ajouterJours(DEMAIN, 9) })).absences).toEqual([absence]);
      expect((await depot.chargerEtat({ du: ajouterJours(DEMAIN, 3), au: ajouterJours(DEMAIN, 9) })).absences).toEqual([]);
    });

    it("l'instantané réunit l'état, le journal (le plus récent d'abord) et les rapports de la fenêtre", async () => {
      await depot.ajouterAffectations([poste(MARIE, DEMAIN, "matin")]);
      await depot.journaliser({ origine: "interface", type: "affectation", message: "Premier." });
      await depot.journaliser({
        origine: "mcp",
        type: "refus",
        message: "Second.",
        serviceId: "chirurgie",
        jour: DEMAIN,
        creneau: "matin",
      });
      const nonCouverts: BesoinNonCouvert[] = [
        {
          poste: { serviceId: "chirurgie", jour: DEMAIN, creneau: "nuit" },
          fonction: "ASH",
          manque: 1,
          raisons: [],
          explication: "Personne de libre.",
        },
      ];
      await depot.enregistrerRapport({ serviceId: "chirurgie", semaine: LUNDI, affectationsCreees: 12, nonCouverts });
      await depot.enregistrerRapport({ serviceId: "chirurgie", semaine: ajouterJours(LUNDI, 14), affectationsCreees: 3, nonCouverts: [] });

      const instantane = await depot.lireInstantane(SEMAINE);

      expect(instantane.version).toBe(await depot.version());
      expect(instantane.etat).toEqual(await depot.chargerEtat(SEMAINE));
      expect(instantane.journal.map((e) => e.message)).toEqual(["Second.", "Premier."]);
      expect(instantane.journal[0]).toMatchObject({
        origine: "mcp",
        type: "refus",
        serviceId: "chirurgie",
        jour: DEMAIN,
        creneau: "matin",
      });
      expect(instantane.journal[1]).toMatchObject({ origine: "interface", serviceId: null, jour: null, creneau: null });
      expect(Number.isNaN(Date.parse(instantane.journal[0].creeLe))).toBe(false);
      expect(new Set(instantane.journal.map((e) => e.id)).size).toBe(2);

      expect(instantane.rapports).toHaveLength(1);
      expect(instantane.rapports[0]).toMatchObject({ serviceId: "chirurgie", semaine: LUNDI, affectationsCreees: 12, nonCouverts });
    });

    it("la version avance à chaque écriture, et seulement à ce moment-là", async () => {
      const versions = [await depot.version()];
      const suivante = async () => {
        versions.push(await depot.version());
        expect(versions.at(-1)).toBeGreaterThan(versions.at(-2) as number);
      };

      await depot.chargerEtat(SEMAINE);
      await depot.lireInstantane(SEMAINE);
      expect(await depot.version()).toBe(versions[0]);

      const [creee] = await depot.ajouterAffectations([poste(MARIE, DEMAIN, "matin")]);
      await suivante();
      await depot.deplacerAffectation(creee.id, { serviceId: "chirurgie", jour: DEMAIN, creneau: "nuit" }, "interface");
      await suivante();
      await depot.supprimerAffectations([creee.id]);
      await suivante();
      await depot.ajouterAbsence({ agentId: MARIE, du: DEMAIN, au: DEMAIN });
      await suivante();
      await depot.journaliser({ origine: "interface", type: "absence", message: "Absence." });
      await suivante();
      await depot.enregistrerRapport({ serviceId: "chirurgie", semaine: LUNDI, affectationsCreees: 0, nonCouverts: [] });
      await suivante();
      await depot.remplacerTout(REFERENTIEL);
      await suivante();
    });

    it("une réinitialisation efface affectations, absences, journal et rapports", async () => {
      await depot.remplacerTout(DEMO);
      await depot.journaliser({ origine: "interface", type: "affectation", message: "À effacer." });
      await depot.enregistrerRapport({ serviceId: "chirurgie", semaine: LUNDI, affectationsCreees: 1, nonCouverts: [] });

      await depot.remplacerTout(REFERENTIEL);

      const instantane = await depot.lireInstantane({ du: ajouterJours(LUNDI, -60), au: ajouterJours(LUNDI, 60) });
      expect(instantane.etat.affectations).toEqual([]);
      expect(instantane.etat.absences).toEqual([]);
      expect(instantane.journal).toEqual([]);
      expect(instantane.rapports).toEqual([]);
      expect(instantane.etat.agents).toHaveLength(DEMO.agents.length);
    });
  });
}
