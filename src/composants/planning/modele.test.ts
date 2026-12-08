import { describe, expect, it } from "vitest";
import { construireJeuDeDemo } from "../../demo/jeuDeDemo";
import { chargeEnClair, clePoste, compteur, modeleDuPlanning, nomAbrege } from "./modele";

const AUJOURDHUI = "2026-12-08";
const { etat } = construireJeuDeDemo(AUJOURDHUI);
const chirurgie = modeleDuPlanning(etat, "chirurgie", "2026-12-07", AUJOURDHUI);
const caseDe = (modele: typeof chirurgie, jour: string, creneau: string) =>
  modele.lignes.find((l) => l.creneau === creneau)!.cases.find((c) => c.poste.jour === jour)!;

describe("modèle de l'écran Planning", () => {
  it("donne sept jours, lundi d'abord, et repère aujourd'hui", () => {
    expect(chirurgie.jours.map((j) => `${j.abrege} ${j.quantieme}`)).toEqual([
      "lun. 7", "mar. 8", "mer. 9", "jeu. 10", "ven. 11", "sam. 12", "dim. 13",
    ]);
    expect(chirurgie.jours.filter((j) => j.aujourdhui).map((j) => j.jour)).toEqual([AUJOURDHUI]);
  });

  it("donne trois lignes avec leurs horaires", () => {
    expect(chirurgie.lignes.map((l) => `${l.libelle} ${l.horaires}`)).toEqual([
      "matin 7 h–14 h",
      "après-midi 14 h–21 h",
      "nuit 21 h–7 h",
    ]);
    expect(chirurgie.lignes.every((l) => l.cases.length === 7)).toBe(true);
  });

  it("regroupe les agents d'une case par fonction, avec le compteur", () => {
    const demainMatin = caseDe(chirurgie, "2026-12-09", "matin");
    expect(demainMatin.niveau).toBe("complet");
    expect(demainMatin.cle).toBe(clePoste({ serviceId: "chirurgie", jour: "2026-12-09", creneau: "matin" }));
    expect(demainMatin.groupes.map(compteur)).toEqual(["IDE 2/2", "AS 1/1", "ASH 1/1"]);
    expect(demainMatin.groupes[0].agents.map((a) => nomAbrege(a.agent))).toEqual(["M. DUPONT", "H. LAMBERT"]);
  });

  it("signale ce qui manque dans une case en sous-effectif", () => {
    const jeudi = caseDe(chirurgie, "2026-12-10", "apres_midi");
    expect(jeudi.niveau).toBe("incomplet");
    expect(jeudi.groupes[0]).toMatchObject({ fonction: "IDE", requis: 2, presents: 1, manque: 1 });

    const vendredi = caseDe(chirurgie, "2026-12-11", "nuit");
    expect(vendredi.niveau).toBe("critique");
    expect(compteur(vendredi.groupes[0])).toBe("IDE 0/1");
    expect(vendredi.groupes[0].agents).toEqual([]);
    expect(chirurgie.sousEffectifs).toBe(2);
  });

  it("marque les cases d'un service fermé", () => {
    const ambulatoire = modeleDuPlanning(etat, "ambulatoire", "2026-12-07", AUJOURDHUI);
    expect(caseDe(ambulatoire, "2026-12-12", "matin")).toMatchObject({ niveau: "ferme", groupes: [] });
    expect(caseDe(ambulatoire, "2026-12-08", "nuit").niveau).toBe("ferme");
    expect(caseDe(ambulatoire, "2026-12-08", "matin").niveau).toBe("complet");
  });

  it("liste l'équipe du service par fonction, avec charge et absence de la semaine", () => {
    expect(chirurgie.equipe.map((g) => `${g.fonction} ${g.membres.length}`)).toEqual(["IDE 8", "AS 5", "ASH 3"]);
    const noms = chirurgie.equipe[0].membres.map((m) => m.agent.nom);
    expect(noms).toEqual([...noms].sort((a, b) => a.localeCompare(b, "fr")));
    expect(chirurgie.equipe.flatMap((g) => g.membres).every((m) => m.agent.serviceId === "chirurgie")).toBe(true);

    const medecine = modeleDuPlanning(etat, "medecine", "2026-12-07", AUJOURDHUI);
    const romain = medecine.equipe.flatMap((g) => g.membres).find((m) => m.agent.id === "romain-perrin");
    expect(romain?.absence).toBe("Absence du mercredi 9 au vendredi 11 décembre");

    const suivante = modeleDuPlanning(etat, "medecine", "2026-12-14", AUJOURDHUI);
    expect(suivante.equipe.flatMap((g) => g.membres).find((m) => m.agent.id === "romain-perrin")?.absence).toBeUndefined();
  });

  it("écrit la charge en clair", () => {
    expect(chargeEnClair({ postes: 0, nuits: 0 })).toBe("Aucun poste");
    expect(chargeEnClair({ postes: 1, nuits: 0 })).toBe("1 poste");
    expect(chargeEnClair({ postes: 4, nuits: 1 })).toBe("4 postes, dont 1 nuit");
    expect(chargeEnClair({ postes: 5, nuits: 3 })).toBe("5 postes, dont 3 nuits");
  });

  it("abrège un nom pour une case étroite", () => {
    const agent = { id: "x", fonction: "IDE" as const, serviceId: "chirurgie" };
    expect(nomAbrege({ ...agent, prenom: "Marie", nom: "Dupont" })).toBe("M. DUPONT");
    expect(nomAbrege({ ...agent, prenom: "Jean-Luc", nom: "Le Gall" })).toBe("J.-L. LE GALL");
    expect(compteur({ fonction: "ASH", requis: 0, presents: 1 })).toBe("ASH 1");
  });
});
