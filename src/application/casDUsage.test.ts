import { beforeEach, describe, expect, it } from "vitest";
import { construireJeuDeDemo } from "../demo/jeuDeDemo";
import { verifierAffectation } from "../domaine/regles";
import type { Affectation, Etat } from "../domaine/types";
import {
  affecter,
  agentsDisponiblesPour,
  declarerAbsence,
  deplacer,
  genererSemaine,
  lirePlanning,
  postesEnSousEffectif,
  reinitialiserDemo,
  retirer,
  sousEffectifsDeLaSemaine,
  type Echec,
} from "./casDUsage";
import { ConflitDEcriture, type NouvelleAffectation } from "./depot";
import { DepotMemoire } from "./depotMemoire";

// La démo un mardi : aujourd'hui le 8 décembre 2026, demain le mercredi 9.
const AUJOURDHUI = "2026-12-08";
const DEMAIN = "2026-12-09";
const SEMAINE = "2026-12-07";
const SEMAINE_SUIVANTE = "2026-12-14";
const DEMAIN_MATIN = { service: "chirurgie", jour: DEMAIN, creneau: "matin" };

let depot: DepotMemoire;
let depart: Etat;

beforeEach(() => {
  depart = construireJeuDeDemo(AUJOURDHUI).etat;
  depot = new DepotMemoire(depart);
});

const affectationDe = (agentId: string, jour: string): Affectation => {
  const trouvee = depot.etat.affectations.find((a) => a.agentId === agentId && a.jour === jour);
  if (!trouvee) throw new Error(`${agentId} n'a pas de poste le ${jour}`);
  return trouvee;
};

/** Le planning ne contient-il toujours que des affectations conformes aux règles ? */
const fautives = (etat: Etat) =>
  etat.affectations.filter((a) => {
    const sansElle = { ...etat, affectations: etat.affectations.filter((b) => b.id !== a.id) };
    return !verifierAffectation(sansElle, { agentId: a.agentId, poste: a }).autorise;
  });

function echec(resultat: { ok: boolean }): Echec {
  expect(resultat.ok).toBe(false);
  return resultat as Echec;
}

describe("affecter", () => {
  it("écrit l'affectation et la journalise avec son origine", async () => {
    await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, origine: "mcp" });
    const resultat = await affecter(depot, { agent: "Emma Petit", poste: DEMAIN_MATIN, origine: "mcp" });

    expect(resultat).toMatchObject({
      ok: true,
      alertes: [],
      message: "Affectation : Emma PETIT, Chirurgie 4e, mercredi 9 décembre, matin.",
      affectation: { agentId: "emma-petit", serviceId: "chirurgie", jour: DEMAIN, creneau: "matin", origine: "mcp" },
    });
    expect(affectationDe("emma-petit", DEMAIN).creneau).toBe("matin");
    expect(depot.evenements.at(-1)).toMatchObject({ origine: "mcp", type: "affectation", jour: DEMAIN, creneau: "matin" });
    expect(fautives(depot.etat)).toEqual([]);
  });

  it("refuse en citant la règle, n'écrit rien, et journalise le refus", async () => {
    const avant = depot.etat.affectations.length;
    const resultat = echec(await affecter(depot, { agent: "Claire Moreau", poste: DEMAIN_MATIN, origine: "mcp" }));

    expect(resultat).toEqual({
      ok: false,
      motif: "regle",
      violations: [
        {
          regle: "REPOS_11H",
          message:
            "Repos insuffisant : Claire MOREAU termine le mardi 8 décembre à 21 h et reprendrait le mercredi 9 décembre à 7 h, soit 10 h de repos. Le minimum est de 11 h.",
        },
      ],
    });
    expect(depot.etat.affectations).toHaveLength(avant);
    expect(depot.evenements).toEqual([
      expect.objectContaining({ origine: "mcp", type: "refus", message: expect.stringMatching(/^Refus : Repos insuffisant : Claire MOREAU/) }),
    ]);
  });

  it("place l'agent dans son service quand le service n'est pas précisé", async () => {
    await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, origine: "interface" });
    const resultat = await affecter(depot, { agent: "emma-petit", poste: { jour: DEMAIN, creneau: "matin" }, origine: "interface" });
    expect(resultat).toMatchObject({ ok: true, affectation: { serviceId: "chirurgie" } });
  });

  it("refuse un agent d'un autre service", async () => {
    const resultat = echec(await affecter(depot, { agent: "Lucas Bernard", poste: DEMAIN_MATIN, origine: "interface" }));
    expect(resultat.motif).toBe("regle");
    if (resultat.motif === "regle") expect(resultat.violations.map((v) => v.regle)).toContain("AUTRE_SERVICE");
  });

  it("signale un agent, un service, une date ou un poste inconnus sans rien écrire", async () => {
    const essais = [
      [{ agent: "Jeanne Martin", poste: DEMAIN_MATIN }, "introuvable", "Aucun agent ne s'appelle « Jeanne Martin »."],
      [{ agent: "Emma Petit", poste: { ...DEMAIN_MATIN, service: "pédiatrie" } }, "introuvable", "Le service « pédiatrie » n'existe pas. Services : Chirurgie 4e, Médecine, Ambulatoire."],
      [{ agent: "Emma Petit", poste: { ...DEMAIN_MATIN, jour: "demain" } }, "invalide", "« demain » n'est pas une date : le format attendu est AAAA-MM-JJ."],
      [{ agent: "Emma Petit", poste: { ...DEMAIN_MATIN, creneau: "soir" } }, "invalide", "« soir » n'est pas un poste : matin, apres_midi ou nuit."],
    ] as const;
    for (const [demande, motif, message] of essais) {
      expect(await affecter(depot, { ...demande, origine: "mcp" })).toEqual({ ok: false, motif, message });
    }
    expect(depot.evenements).toEqual([]);
  });

  it("s'en remet aux règles quand une autre écriture est passée juste avant", async () => {
    await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, origine: "interface" });

    // Entre la lecture et l'écriture, quelqu'un place Emma l'après-midi du même jour.
    class DepotDouble extends DepotMemoire {
      private dejaDouble = false;
      async ajouterAffectations(lignes: NouvelleAffectation[]) {
        if (!this.dejaDouble) {
          this.dejaDouble = true;
          await super.ajouterAffectations([
            { agentId: "emma-petit", serviceId: "chirurgie", jour: DEMAIN, creneau: "apres_midi", origine: "interface" },
          ]);
        }
        return super.ajouterAffectations(lignes);
      }
    }
    const double = new DepotDouble(depot.etat);
    const resultat = echec(await affecter(double, { agent: "Emma Petit", poste: DEMAIN_MATIN, origine: "mcp" }));

    expect(resultat.motif).toBe("regle");
    if (resultat.motif === "regle") {
      expect(resultat.violations[0]).toEqual({
        regle: "UN_POSTE_PAR_JOUR",
        message: "Emma PETIT est déjà en poste le mercredi 9 décembre (après-midi). Un agent n'a qu'un poste par jour.",
      });
    }
    expect(double.etat.affectations.filter((a) => a.agentId === "emma-petit" && a.jour === DEMAIN)).toHaveLength(1);
  });

  it("laisse remonter un conflit que les règles n'expliquent pas", async () => {
    class DepotEnPanne extends DepotMemoire {
      async ajouterAffectations(): Promise<Affectation[]> {
        throw new ConflitDEcriture();
      }
    }
    await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, origine: "interface" });
    await expect(
      affecter(new DepotEnPanne(depot.etat), { agent: "Emma Petit", poste: DEMAIN_MATIN, origine: "mcp" }),
    ).rejects.toBeInstanceOf(ConflitDEcriture);
  });
});

describe("déplacer", () => {
  it("refuse de passer Paul GIRARD du matin demain : repos de 10 h", async () => {
    const paul = affectationDe("paul-girard", DEMAIN);
    const resultat = echec(await deplacer(depot, { affectationId: paul.id, poste: { jour: DEMAIN, creneau: "matin" }, origine: "interface" }));

    expect(resultat.motif).toBe("regle");
    if (resultat.motif === "regle") expect(resultat.violations.map((v) => v.regle)).toEqual(["REPOS_11H"]);
    expect(affectationDe("paul-girard", DEMAIN).creneau).toBe("apres_midi");
    expect(depot.evenements.at(-1)).toMatchObject({ type: "refus", origine: "interface" });
  });

  it("déplace Marie DUPONT l'après-midi et signale le matin sous l'effectif", async () => {
    const marie = affectationDe("marie-dupont", DEMAIN);
    const resultat = await deplacer(depot, { affectationId: marie.id, poste: { jour: DEMAIN, creneau: "apres_midi" }, origine: "interface" });

    expect(resultat).toMatchObject({
      ok: true,
      alertes: [{ regle: "EFFECTIF_MINIMUM", message: "Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis." }],
      message:
        "Déplacement : Marie DUPONT, du mercredi 9 décembre, matin, au mercredi 9 décembre, après-midi. Alerte : Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis.",
    });
    expect(affectationDe("marie-dupont", DEMAIN)).toMatchObject({ id: marie.id, creneau: "apres_midi", origine: "interface" });
    expect(fautives(depot.etat)).toEqual([]);
  });

  it("ne fait rien si le poste est le même, et dit quand l'affectation a disparu", async () => {
    const marie = affectationDe("marie-dupont", DEMAIN);
    expect(await deplacer(depot, { affectationId: marie.id, poste: { jour: DEMAIN, creneau: "matin" }, origine: "interface" })).toMatchObject({
      ok: true,
      alertes: [],
      message: "Marie DUPONT est déjà sur ce poste.",
    });
    expect(depot.evenements).toEqual([]);
    expect(await deplacer(depot, { affectationId: "inconnue", poste: { jour: DEMAIN, creneau: "matin" }, origine: "interface" })).toEqual({
      ok: false,
      motif: "introuvable",
      message: "Cette affectation n'existe plus : le planning a changé entre-temps.",
    });
  });
});

describe("retirer", () => {
  it("libère le poste et signale le sous-effectif créé", async () => {
    const resultat = await retirer(depot, { agent: "Marie Dupont", jour: DEMAIN, origine: "mcp" });
    expect(resultat).toMatchObject({
      ok: true,
      posteLibere: { serviceId: "chirurgie", jour: DEMAIN, creneau: "matin" },
      alertes: [{ regle: "EFFECTIF_MINIMUM" }],
      message:
        "Retrait : Marie DUPONT, Chirurgie 4e, mercredi 9 décembre, matin. Alerte : Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis.",
    });
    expect(depot.etat.affectations.some((a) => a.agentId === "marie-dupont" && a.jour === DEMAIN)).toBe(false);
  });

  it("retire aussi par identifiant, et dit quand il n'y a rien à retirer", async () => {
    const hugo = affectationDe("hugo-lambert", DEMAIN);
    expect(await retirer(depot, { affectationId: hugo.id, origine: "interface" })).toMatchObject({ ok: true });
    expect(await retirer(depot, { affectationId: hugo.id, origine: "interface" })).toMatchObject({ ok: false, motif: "introuvable" });
    expect(await retirer(depot, { agent: "Claire Moreau", jour: DEMAIN, origine: "mcp" })).toEqual({
      ok: false,
      motif: "introuvable",
      message: "Claire MOREAU n'a pas de poste le mercredi 9 décembre.",
    });
  });
});

describe("déclarer une absence", () => {
  it("crée l'absence, libère les postes de la période et signale les sous-effectifs", async () => {
    const resultat = await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, motif: " Maladie ", origine: "mcp" });

    expect(resultat).toMatchObject({
      ok: true,
      absence: { agentId: "marie-dupont", du: DEMAIN, au: DEMAIN, motif: "Maladie" },
      postesLiberes: [{ serviceId: "chirurgie", jour: DEMAIN, creneau: "matin" }],
      alertes: [{ regle: "EFFECTIF_MINIMUM", message: "Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis." }],
      message:
        "Absence : Marie DUPONT, le mercredi 9 décembre. 1 poste libéré : mercredi 9 décembre, matin. Alerte : Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis.",
    });
    // Seul le poste de la période est libéré : ses autres postes sont conservés.
    const avant = depart.affectations.filter((a) => a.agentId === "marie-dupont").map((a) => a.jour);
    const apres = depot.etat.affectations.filter((a) => a.agentId === "marie-dupont").map((a) => a.jour);
    expect(avant).toContain("2026-12-10");
    expect(apres.sort()).toEqual(avant.filter((jour) => jour !== DEMAIN).sort());
    expect(depot.evenements.at(-1)).toMatchObject({ origine: "mcp", type: "absence", serviceId: "chirurgie", jour: DEMAIN, creneau: "matin" });
  });

  it("libère plusieurs postes sur une absence de plusieurs jours", async () => {
    const resultat = await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: "2026-12-10", origine: "interface" });
    expect(resultat).toMatchObject({ ok: true, postesLiberes: [{ jour: DEMAIN }, { jour: "2026-12-10" }] });
    if (resultat.ok) expect(resultat.message).toContain("Absence : Marie DUPONT, du mercredi 9 au jeudi 10 décembre. 2 postes libérés :");
  });

  it("rend l'agent inaffectable sur la période", async () => {
    await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, origine: "mcp" });
    const resultat = echec(await affecter(depot, { agent: "Marie Dupont", poste: DEMAIN_MATIN, origine: "mcp" }));
    if (resultat.motif === "regle") {
      expect(resultat.violations[0].message).toBe(
        "Marie DUPONT est en absence le mercredi 9 décembre. Un agent absent ne peut pas être affecté.",
      );
    }
  });

  it("n'a rien à libérer pour un agent sans poste, et refuse les périodes incohérentes", async () => {
    const claire = await declarerAbsence(depot, { agent: "Claire Moreau", du: DEMAIN, au: DEMAIN, origine: "interface" });
    expect(claire).toMatchObject({ ok: true, postesLiberes: [], alertes: [] });
    if (claire.ok) expect(claire.message).toBe("Absence : Claire MOREAU, le mercredi 9 décembre. Aucun poste à libérer.");

    expect(await declarerAbsence(depot, { agent: "Emma Petit", du: "2026-12-10", au: DEMAIN, origine: "mcp" })).toEqual({
      ok: false,
      motif: "invalide",
      message: "La fin de l'absence précède son début.",
    });
    expect(await declarerAbsence(depot, { agent: "Emma Petit", du: DEMAIN, au: "2027-06-01", origine: "mcp" })).toMatchObject({ ok: false, motif: "invalide" });
    expect(await declarerAbsence(depot, { agent: "Emma Petit", du: "9 décembre", au: DEMAIN, origine: "mcp" })).toMatchObject({ ok: false, motif: "invalide" });
  });
});

describe("qui peut tenir ce poste", () => {
  it("après l'absence de Marie : une disponible, et les écartés avec leur règle", async () => {
    await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, origine: "mcp" });
    const resultat = await agentsDisponiblesPour(depot, { poste: DEMAIN_MATIN, fonction: "IDE" });

    expect(resultat).toMatchObject({
      ok: true,
      poste: "Chirurgie 4e, mercredi 9 décembre, matin",
      manques: ["Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis."],
      disponibles: [{ agent: "Emma PETIT", id: "emma-petit", fonction: "IDE", charge: "4 postes cette semaine" }],
    });
    if (!resultat.ok) return;
    const claire = resultat.ecartes.find((e) => e.agent === "Claire MOREAU");
    expect(claire).toMatchObject({ regle: "REPOS_11H", motif: expect.stringContaining("soit 10 h de repos") });
    expect(resultat.ecartes.find((e) => e.agent === "Marie DUPONT")).toMatchObject({ regle: "AGENT_ABSENT" });
    expect(resultat.ecartes).toHaveLength(7);
  });

  it("sans fonction précisée, classe les disponibles de chaque fonction, le moins chargé d'abord", async () => {
    const resultat = await agentsDisponiblesPour(depot, { poste: { service: "Chirurgie 4e", jour: "2026-12-16", creneau: "nuit" } });
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.manques).toEqual([
      "Chirurgie 4e, mercredi 16 décembre, nuit : aucun IDE pour 1 requis.",
      "Chirurgie 4e, mercredi 16 décembre, nuit : aucun AS pour 1 requis.",
    ]);
    expect(new Set(resultat.disponibles.map((d) => d.fonction))).toEqual(new Set(["IDE", "AS", "ASH"]));
    expect(resultat.ecartes.find((e) => e.agent === "Sylvie MERCIER")).toMatchObject({ regle: "AGENT_ABSENT" });
    expect(await agentsDisponiblesPour(depot, { poste: DEMAIN_MATIN, fonction: "médecin" })).toMatchObject({ ok: false, motif: "invalide" });
  });
});

describe("lire le planning", () => {
  it("donne les postes ouverts de la semaine, leurs agents et les absences du service", async () => {
    const resultat = await lirePlanning(depot, { service: "chirurgie", semaine: "2026-12-10" });
    expect(resultat).toMatchObject({ ok: true, service: "Chirurgie 4e", semaine: SEMAINE, libelle: "semaine du 7 au 13 décembre 2026", postesEnSousEffectif: 2, absences: [] });
    if (!resultat.ok) return;
    expect(resultat.postes).toHaveLength(21);
    expect(resultat.postes.find((p) => p.jour === DEMAIN && p.creneau === "matin")).toMatchObject({
      niveau: "complet",
      effectif: "IDE 2/2, AS 1/1, ASH 1/1",
      agents: expect.arrayContaining(["Marie DUPONT (IDE)", "Hugo LAMBERT (IDE)"]),
    });
  });

  it("omet les postes fermés et cite les absences", async () => {
    const ambulatoire = await lirePlanning(depot, { service: "Ambulatoire", semaine: SEMAINE });
    if (ambulatoire.ok) expect(ambulatoire.postes).toHaveLength(10);
    const medecine = await lirePlanning(depot, { service: "médecine", semaine: SEMAINE });
    expect(medecine).toMatchObject({ ok: true, absences: ["Romain PERRIN : absence du mercredi 9 au vendredi 11 décembre"] });
    expect(await lirePlanning(depot, { service: "urgences", semaine: SEMAINE })).toMatchObject({ ok: false, motif: "introuvable" });
  });
});

describe("postes en sous-effectif", () => {
  it("liste les postes sous leur minimum, avec ce qui manque", async () => {
    const resultat = await postesEnSousEffectif(depot, { service: "chirurgie", semaine: SEMAINE });
    expect(resultat).toMatchObject({
      ok: true,
      service: "Chirurgie 4e",
      postes: [
        { jour: "2026-12-10", creneau: "apres_midi", niveau: "incomplet", manques: ["Chirurgie 4e, jeudi 10 décembre, après-midi : 1 IDE pour 2 requis."] },
        { jour: "2026-12-11", creneau: "nuit", niveau: "critique", manques: ["Chirurgie 4e, vendredi 11 décembre, nuit : aucun IDE pour 1 requis."] },
      ],
    });
  });
});

describe("sous-effectifs de la semaine", () => {
  it("sans service, parcourt toute la clinique, y compris les services où rien ne manque", async () => {
    const resultat = await sousEffectifsDeLaSemaine(depot, { semaine: "2026-12-13" });
    if (!resultat.ok) throw new Error("résultat attendu");
    expect(resultat).toMatchObject({ semaine: SEMAINE, libelle: "semaine du 7 au 13 décembre 2026" });
    expect(resultat.services.map((s) => s.service)).toEqual(["Chirurgie 4e", "Médecine", "Ambulatoire"]);
    expect(resultat.services[0].postes.map((p) => `${p.jour} ${p.creneau}`)).toEqual(["2026-12-10 apres_midi", "2026-12-11 nuit"]);
    expect(resultat.total).toBe(resultat.services.reduce((somme, s) => somme + s.postes.length, 0));
  });

  it("avec un service, s'y limite et donne le même résultat que la lecture par service", async () => {
    const tous = await sousEffectifsDeLaSemaine(depot, { service: "Chirurgie", semaine: SEMAINE });
    const un = await postesEnSousEffectif(depot, { service: "chirurgie", semaine: SEMAINE });
    if (!tous.ok || !un.ok) throw new Error("résultats attendus");
    expect(tous.services).toEqual([{ service: "Chirurgie 4e", postes: un.postes }]);
    expect(tous.total).toBe(2);
  });

  it("refuse un service inconnu ou une date mal écrite", async () => {
    expect(await sousEffectifsDeLaSemaine(depot, { service: "urgences", semaine: SEMAINE })).toMatchObject({ ok: false, motif: "introuvable" });
    expect(await sousEffectifsDeLaSemaine(depot, { semaine: "lundi" })).toMatchObject({ ok: false, motif: "invalide" });
  });
});

describe("générer une semaine", () => {
  it("complète la semaine suivante de chirurgie, explique chaque choix et chaque place vide", async () => {
    const avant = depot.etat.affectations.length;
    const resultat = await genererSemaine(depot, { service: "chirurgie", semaine: "2026-12-17", origine: "mcp" });

    expect(resultat).toMatchObject({
      ok: true,
      service: "Chirurgie 4e",
      semaine: SEMAINE_SUIVANTE,
      affectationsCreees: 48,
      message: "Génération : Chirurgie 4e, semaine du 14 au 20 décembre 2026. 48 affectations créées, 2 places non couvertes.",
    });
    if (!resultat.ok) return;
    expect(depot.etat.affectations).toHaveLength(avant + 48);
    expect(resultat.affectations.every((a) => a.origine === "generateur" && !!a.explication && !!a.agent)).toBe(true);
    expect(resultat.nonCouverts.map((n) => n.explication)).toEqual([
      "Chirurgie 4e, vendredi 18 décembre, matin — 1 ASH manquant. Sur 3 ASH : 1 en repos insuffisant, 1 au maximum de jours d'affilée, 1 en absence (Sylvie MERCIER).",
      "Chirurgie 4e, samedi 19 décembre, après-midi — 1 ASH manquant. Sur 3 ASH : 1 déjà en poste ce jour-là, 1 au maximum de jours d'affilée, 1 en absence (Sylvie MERCIER).",
    ]);
    expect(depot.rapports).toEqual([
      expect.objectContaining({ serviceId: "chirurgie", semaine: SEMAINE_SUIVANTE, affectationsCreees: 48 }),
    ]);
    expect(depot.evenements.at(-1)).toMatchObject({ origine: "mcp", type: "generation", serviceId: "chirurgie" });
    expect(fautives(depot.etat)).toEqual([]);
  });

  it("ne crée rien quand la semaine est déjà complétée, sans rien écraser", async () => {
    await genererSemaine(depot, { service: "medecine", semaine: SEMAINE_SUIVANTE, origine: "interface" });
    const apres = structuredClone(depot.etat.affectations);
    const seconde = await genererSemaine(depot, { service: "medecine", semaine: SEMAINE_SUIVANTE, origine: "interface" });
    expect(seconde).toMatchObject({
      ok: true,
      affectationsCreees: 0,
      message: "Génération : Médecine, semaine du 14 au 20 décembre 2026. Aucune affectation à créer, tous les postes sont couverts.",
    });
    expect(depot.etat.affectations).toEqual(apres);
  });
});

describe("réinitialiser la démonstration", () => {
  it("remet le jeu de données de départ, quoi qu'on ait fait avant", async () => {
    await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, origine: "mcp" });
    await genererSemaine(depot, { service: "chirurgie", semaine: SEMAINE_SUIVANTE, origine: "mcp" });

    const resultat = await reinitialiserDemo(depot, { aujourdhui: AUJOURDHUI, origine: "interface" });
    expect(resultat).toEqual({
      ok: true,
      affectations: depart.affectations.length,
      message: "Démonstration réinitialisée : données calées sur le mardi 8 décembre.",
    });
    expect(depot.etat).toEqual(depart);
    expect(depot.rapports).toEqual([]);
    expect(depot.evenements).toEqual([expect.objectContaining({ type: "reinitialisation" })]);
  });
});

describe("le moment 4 de la démo, de bout en bout", () => {
  it("« Marie Dupont, IDE, est absente demain matin en chirurgie, trouve-lui un remplaçant »", async () => {
    // 1. Claude déclare l'absence : le poste se libère, la case passe en alerte.
    const absence = await declarerAbsence(depot, { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN, origine: "mcp" });
    expect(absence).toMatchObject({ ok: true, alertes: [{ regle: "EFFECTIF_MINIMUM" }] });

    // 2. Claude demande qui peut tenir le poste.
    const dispo = await agentsDisponiblesPour(depot, { poste: DEMAIN_MATIN, fonction: "IDE" });
    if (!dispo.ok) throw new Error("disponibilités attendues");
    expect(dispo.disponibles.map((d) => d.agent)).toEqual(["Emma PETIT"]);

    // 3. S'il tente Claire MOREAU, le refus est motivé par la règle.
    const refus = echec(await affecter(depot, { agent: "Claire Moreau", poste: DEMAIN_MATIN, origine: "mcp" }));
    expect(refus.motif).toBe("regle");

    // 4. Il affecte la remplaçante : le poste est de nouveau complet.
    expect(await affecter(depot, { agent: dispo.disponibles[0].id, poste: DEMAIN_MATIN, origine: "mcp" })).toMatchObject({ ok: true });
    const apres = await postesEnSousEffectif(depot, { service: "chirurgie", semaine: SEMAINE });
    if (apres.ok) expect(apres.postes.some((p) => p.jour === DEMAIN)).toBe(false);

    expect(depot.evenements.map((e) => `${e.origine}:${e.type}`)).toEqual(["mcp:absence", "mcp:refus", "mcp:affectation"]);
    expect(fautives(depot.etat)).toEqual([]);
  });
});
