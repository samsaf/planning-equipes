import { describe, expect, it } from "vitest";
import { construireJeuDeDemo } from "../../demo/jeuDeDemo";
import { ajouterJours, lundiDe } from "../../domaine/calendrier";
import { calculerCouverture } from "../../domaine/regles";
import { ancreDuPoste, modeleDeLaCouverture } from "./modele";

const AUJOURDHUI = "2026-12-08";
const LUNDI = lundiDe(AUJOURDHUI);

describe("la carte de couverture", () => {
  const { etat } = construireJeuDeDemo(AUJOURDHUI);
  const modele = modeleDeLaCouverture(etat, LUNDI, AUJOURDHUI);

  it("a une ligne par service et par créneau, une colonne par jour", () => {
    expect(modele.services.map((s) => s.service.id)).toEqual(["chirurgie", "medecine", "ambulatoire"]);
    expect(modele.jours).toHaveLength(7);
    for (const service of modele.services) {
      expect(service.lignes.map((l) => l.creneau)).toEqual(["matin", "apres_midi", "nuit"]);
      for (const ligne of service.lignes) expect(ligne.cases).toHaveLength(7);
    }
    expect(modele.jours.filter((j) => j.aujourdhui).map((j) => j.jour)).toEqual([AUJOURDHUI]);
  });

  it("reprend le niveau calculé par le module de règles, sans le recalculer", () => {
    for (const service of modele.services) {
      const attendu = calculerCouverture(etat, service.service.id, LUNDI);
      const cases = service.lignes.flatMap((l) => l.cases);
      for (const couverture of attendu) {
        const laCase = cases.find((c) => c.poste.jour === couverture.poste.jour && c.poste.creneau === couverture.poste.creneau);
        expect(laCase?.niveau).toBe(couverture.niveau);
      }
      expect(service.sousEffectifs).toBe(attendu.filter((c) => c.manqueTotal > 0).length);
      expect(service.placesManquantes).toBe(attendu.reduce((total, c) => total + c.manqueTotal, 0));
    }
    expect(modele.sousEffectifs).toBe(modele.services.reduce((total, s) => total + s.sousEffectifs, 0));
  });

  it("écrit toujours le niveau dans la case", () => {
    const cases = modele.services.flatMap((s) => s.lignes.flatMap((l) => l.cases));
    for (const laCase of cases) {
      if (laCase.niveau === "complet") expect(laCase.texte).toBe("Complet");
      else if (laCase.niveau === "ferme") expect(laCase.texte).toBe("Fermé");
      else expect(laCase.texte).toMatch(/^−\d+\u00a0(IDE|AS|ASH)(, −\d+\u00a0(IDE|AS|ASH))*$/);
      expect(laCase.description).toContain(":");
    }
  });

  it("le sous-effectif de la démonstration est écrit « −1 IDE », jeudi après-midi en chirurgie", () => {
    const jeudi = ajouterJours(LUNDI, 3);
    const laCase = modele.services[0].lignes[1].cases.find((c) => c.poste.jour === jeudi);
    expect(laCase?.niveau).toBe("incomplet");
    expect(laCase?.texte).toBe("−1\u00a0IDE");
    expect(laCase?.description).toBe("Chirurgie 4e, jeudi 10, après-midi : 1 IDE pour 2 requis");
  });

  it("une semaine vide est critique partout où le service est ouvert, fermée ailleurs", () => {
    const vide = modeleDeLaCouverture({ ...etat, affectations: [] }, LUNDI, AUJOURDHUI);
    const ambulatoire = vide.services[2].lignes.flatMap((l) => l.cases);
    expect(ambulatoire.some((c) => c.niveau === "ferme")).toBe(true);
    expect(ambulatoire.every((c) => c.niveau === "ferme" || c.niveau === "critique")).toBe(true);
  });

  it("chaque case mène au planning du service, sur cette case", () => {
    const laCase = modele.services[1].lignes[2].cases[4];
    expect(laCase.lien).toBe(`/planning/medecine/${LUNDI}#${ajouterJours(LUNDI, 4)}_nuit`);
    expect(ancreDuPoste(laCase.poste)).toBe(`${ajouterJours(LUNDI, 4)}_nuit`);
  });
});
