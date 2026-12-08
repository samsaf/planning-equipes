import { describe, expect, it } from "vitest";
import { construireJeuDeDemo } from "../../demo/jeuDeDemo";
import { ajouterJours, lundiDe } from "../../domaine/calendrier";
import { genererPlanning } from "../../domaine/generateur";
import { dernierRapport, lignesDuRapport, placesNonCouvertes } from "./modeleRapport";

const AUJOURDHUI = "2026-12-08";

describe("le rapport de génération à l'écran", () => {
  const { etat } = construireJeuDeDemo(AUJOURDHUI);
  const semaineSuivante = ajouterJours(lundiDe(AUJOURDHUI), 7);
  const { nonCouverts } = genererPlanning(etat, "chirurgie", semaineSuivante);

  it("la démonstration laisse des places non couvertes à expliquer", () => {
    expect(nonCouverts.length).toBeGreaterThan(0);
  });

  it("chaque place dit où, combien et pourquoi, sans répéter le lieu", () => {
    const lignes = lignesDuRapport(nonCouverts);
    expect(lignes).toHaveLength(nonCouverts.length);
    for (const ligne of lignes) {
      expect(ligne.ou).toMatch(/^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) \d+/);
      expect(ligne.quoi).toMatch(/^\d+ (IDE|AS|ASH) manquants?$/);
      expect(ligne.pourquoi).toMatch(/^(Sur \d+|Le service)/);
      expect(ligne.pourquoi).not.toContain("—");
    }
    expect(new Set(lignes.map((l) => l.cle)).size).toBe(lignes.length);
  });

  it("une explication d'une autre forme est gardée entière", () => {
    const [ligne] = lignesDuRapport([{ ...nonCouverts[0], explication: "Personne n'est disponible." }]);
    expect(ligne.pourquoi).toBe("Personne n'est disponible.");
  });

  it("compte les places, pas les lignes", () => {
    expect(placesNonCouvertes([{ ...nonCouverts[0], manque: 2 }, { ...nonCouverts[0], manque: 1 }])).toBe(3);
  });

  it("retient le rapport le plus récent du service et de la semaine", () => {
    const rapports = [
      { id: "a", serviceId: "chirurgie", semaine: "2026-12-14", creeLe: "2026-12-08T10:00:00Z" },
      { id: "b", serviceId: "chirurgie", semaine: "2026-12-14", creeLe: "2026-12-08T11:00:00Z" },
      { id: "c", serviceId: "medecine", semaine: "2026-12-14", creeLe: "2026-12-08T12:00:00Z" },
      { id: "d", serviceId: "chirurgie", semaine: "2026-12-07", creeLe: "2026-12-08T13:00:00Z" },
    ];
    expect(dernierRapport(rapports, "chirurgie", "2026-12-14")?.id).toBe("b");
    expect(dernierRapport(rapports, "ambulatoire", "2026-12-14")).toBeNull();
  });
});
