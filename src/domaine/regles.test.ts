/**
 * Les scénarios de la spec, section 4.3, un par un.
 * Semaine de référence : du lundi 7 au dimanche 13 décembre 2026.
 */
import { describe, expect, it } from "vitest";
import {
  DIM,
  DIM_PRECEDENT,
  JEU,
  LUN,
  MAR,
  MER,
  SAM,
  VEN,
  abs,
  aff,
  etat,
} from "./fabrique";
import {
  HORAIRES,
  JOURS_CONSECUTIFS_MAX,
  NUITS_CONSECUTIVES_MAX,
  REPOS_MINIMUM_HEURES,
  agentsDisponibles,
  alertesApresRetrait,
  alertesDuPoste,
  calculerCouverture,
  chargeSemaine,
  couvertureDuPoste,
  heuresDeRepos,
  libelleCreneau,
  libelleHoraires,
  nomComplet,
  reposSuffisant,
  verifierAffectation,
} from "./regles";
import type { Creneau, Poste, Verdict } from "./types";

const chirurgie = (jour: string, creneau: Creneau): Poste => ({
  serviceId: "chirurgie",
  jour,
  creneau,
});
const codes = (verdict: Verdict) => verdict.violations.map((v) => v.regle);

describe("constantes et libellés", () => {
  it("porte les horaires des trois créneaux", () => {
    expect(HORAIRES.matin).toEqual({ debut: 7, fin: 14 });
    expect(HORAIRES.apres_midi).toEqual({ debut: 14, fin: 21 });
    expect(HORAIRES.nuit).toEqual({ debut: 21, fin: 31 });
  });

  it("porte les trois seuils", () => {
    expect(REPOS_MINIMUM_HEURES).toBe(11);
    expect(NUITS_CONSECUTIVES_MAX).toBe(3);
    expect(JOURS_CONSECUTIFS_MAX).toBe(5);
  });

  it("écrit les noms en « Prénom NOM » et les créneaux en français", () => {
    expect(
      nomComplet({ id: "x", prenom: "Marie", nom: "Dupont", fonction: "IDE", serviceId: "chirurgie" }),
    ).toBe("Marie DUPONT");
    expect(libelleCreneau("apres_midi")).toBe("après-midi");
    expect(libelleHoraires("matin")).toBe("7 h–14 h");
    expect(libelleHoraires("nuit")).toBe("21 h–7 h");
  });
});

describe("affectation sans obstacle", () => {
  it("est autorisée, sans violation ni alerte", () => {
    const verdict = verifierAffectation(etat(), { agentId: "marie", poste: chirurgie(MAR, "matin") });
    expect(verdict).toEqual({ autorise: true, violations: [], alertes: [] });
  });
});

describe("UN_POSTE_PAR_JOUR", () => {
  const situation = etat([aff("marie", MAR, "matin")]);

  it("refuse un second poste le même jour", () => {
    const verdict = verifierAffectation(situation, {
      agentId: "marie",
      poste: chirurgie(MAR, "apres_midi"),
    });
    expect(verdict.autorise).toBe(false);
    expect(codes(verdict)).toEqual(["UN_POSTE_PAR_JOUR"]);
    expect(verdict.violations[0].message).toBe(
      "Marie DUPONT est déjà en poste le mardi 8 décembre (matin). Un agent n'a qu'un poste par jour.",
    );
  });

  it("accepte de déplacer le poste du matin vers l'après-midi du même jour", () => {
    const verdict = verifierAffectation(situation, {
      agentId: "marie",
      poste: chirurgie(MAR, "apres_midi"),
      deplaceDepuis: aff("marie", MAR, "matin").id,
    });
    expect(verdict.autorise).toBe(true);
    expect(verdict.violations).toEqual([]);
  });
});

describe("REPOS_11H", () => {
  it.each<[Creneau, string, Creneau, string, number]>([
    ["apres_midi", LUN, "matin", MAR, 10],
    ["nuit", LUN, "matin", MAR, 0],
    ["nuit", LUN, "apres_midi", MAR, 7],
    ["nuit", LUN, "nuit", MAR, 14],
    ["matin", LUN, "matin", MAR, 17],
    ["apres_midi", LUN, "apres_midi", MAR, 17],
    ["matin", LUN, "apres_midi", MAR, 24],
    ["nuit", LUN, "matin", MER, 24],
  ])("%s le %s puis %s le %s : %i h de repos", (c1, j1, c2, j2, heures) => {
    expect(heuresDeRepos({ jour: j1, creneau: c1 }, { jour: j2, creneau: c2 })).toBe(heures);
  });

  it("accepte exactement 11 h et refuse 10 h 59", () => {
    expect(reposSuffisant(11)).toBe(true);
    expect(reposSuffisant(10 + 59 / 60)).toBe(false);
    expect(reposSuffisant(14)).toBe(true);
  });

  it("refuse un matin après un après-midi : 10 h de repos", () => {
    const verdict = verifierAffectation(etat([aff("claire", MAR, "apres_midi")]), {
      agentId: "claire",
      poste: chirurgie(MER, "matin"),
    });
    expect(verdict.autorise).toBe(false);
    expect(codes(verdict)).toEqual(["REPOS_11H"]);
    expect(verdict.violations[0].message).toBe(
      "Repos insuffisant : Claire MOREAU termine le mardi 8 décembre à 21 h et reprendrait le mercredi 9 décembre à 7 h, soit 10 h de repos. Le minimum est de 11 h.",
    );
  });

  it("refuse un après-midi le lendemain d'une nuit : 7 h de repos", () => {
    const verdict = verifierAffectation(etat([aff("paul", LUN, "nuit")]), {
      agentId: "paul",
      poste: chirurgie(MAR, "apres_midi"),
    });
    expect(codes(verdict)).toEqual(["REPOS_11H"]);
    expect(verdict.violations[0].message).toContain("soit 7 h de repos");
  });

  it("refuse un matin à la sortie d'une nuit : 0 h de repos", () => {
    const verdict = verifierAffectation(etat([aff("paul", LUN, "nuit")]), {
      agentId: "paul",
      poste: chirurgie(MAR, "matin"),
    });
    expect(codes(verdict)).toEqual(["REPOS_11H"]);
    expect(verdict.violations[0].message).toContain("soit 0 h de repos");
  });

  it("accepte deux nuits de suite : 14 h de repos", () => {
    const verdict = verifierAffectation(etat([aff("paul", LUN, "nuit")]), {
      agentId: "paul",
      poste: chirurgie(MAR, "nuit"),
    });
    expect(verdict.autorise).toBe(true);
  });

  it("regarde aussi le poste qui suit : un après-midi la veille d'un matin est refusé", () => {
    const verdict = verifierAffectation(etat([aff("hugo", MER, "matin")]), {
      agentId: "hugo",
      poste: chirurgie(MAR, "apres_midi"),
    });
    expect(codes(verdict)).toEqual(["REPOS_11H"]);
    expect(verdict.violations[0].message).toBe(
      "Repos insuffisant : Hugo LAMBERT terminerait le mardi 8 décembre à 21 h et reprend le mercredi 9 décembre à 7 h, soit 10 h de repos. Le minimum est de 11 h.",
    );
  });

  it("s'applique d'une semaine à l'autre", () => {
    const verdict = verifierAffectation(etat([aff("claire", DIM_PRECEDENT, "apres_midi")]), {
      agentId: "claire",
      poste: chirurgie(LUN, "matin"),
    });
    expect(codes(verdict)).toEqual(["REPOS_11H"]);
  });

  it("ne compte pas le poste d'origine quand on déplace", () => {
    // Claire est d'après-midi mardi ; on déplace ce poste au mercredi matin.
    const verdict = verifierAffectation(etat([aff("claire", MAR, "apres_midi")]), {
      agentId: "claire",
      poste: chirurgie(MER, "matin"),
      deplaceDepuis: aff("claire", MAR, "apres_midi").id,
    });
    expect(verdict.autorise).toBe(true);
  });
});

describe("NUITS_CONSECUTIVES", () => {
  const troisNuits = [aff("paul", LUN, "nuit"), aff("paul", MAR, "nuit"), aff("paul", MER, "nuit")];

  it("accepte la 3e nuit", () => {
    const verdict = verifierAffectation(etat(troisNuits.slice(0, 2)), {
      agentId: "paul",
      poste: chirurgie(MER, "nuit"),
    });
    expect(verdict.autorise).toBe(true);
  });

  it("refuse la 4e nuit consécutive", () => {
    const verdict = verifierAffectation(etat(troisNuits), {
      agentId: "paul",
      poste: chirurgie(JEU, "nuit"),
    });
    expect(verdict.autorise).toBe(false);
    expect(codes(verdict)).toEqual(["NUITS_CONSECUTIVES"]);
    expect(verdict.violations[0].message).toBe(
      "Paul GIRARD enchaînerait 4 nuits consécutives, du lundi 7 au jeudi 10 décembre. Le maximum est de 3.",
    );
  });

  it("accepte une nuit après un jour sans poste : nouvelle série", () => {
    const verdict = verifierAffectation(etat(troisNuits), {
      agentId: "paul",
      poste: chirurgie(VEN, "nuit"),
    });
    expect(verdict.autorise).toBe(true);
  });

  it("refuse la nuit qui relie deux séries", () => {
    const verdict = verifierAffectation(
      etat([
        aff("paul", LUN, "nuit"),
        aff("paul", MAR, "nuit"),
        aff("paul", JEU, "nuit"),
        aff("paul", VEN, "nuit"),
      ]),
      { agentId: "paul", poste: chirurgie(MER, "nuit") },
    );
    expect(codes(verdict)).toEqual(["NUITS_CONSECUTIVES"]);
    expect(verdict.violations[0].message).toContain("5 nuits consécutives, du lundi 7 au vendredi 11 décembre");
  });

  it("ne concerne pas un poste de jour", () => {
    // Après trois nuits (fin jeudi 7 h), un après-midi le vendredi reste possible.
    const verdict = verifierAffectation(etat(troisNuits), {
      agentId: "paul",
      poste: chirurgie(VEN, "apres_midi"),
    });
    expect(codes(verdict)).not.toContain("NUITS_CONSECUTIVES");
    expect(verdict.autorise).toBe(true);
  });
});

describe("JOURS_CONSECUTIFS", () => {
  const cinqJours = [LUN, MAR, MER, JEU, VEN].map((jour) => aff("emma", jour, "matin"));

  it("accepte le 5e jour", () => {
    const verdict = verifierAffectation(etat(cinqJours.slice(0, 4)), {
      agentId: "emma",
      poste: chirurgie(VEN, "matin"),
    });
    expect(verdict.autorise).toBe(true);
  });

  it("refuse le 6e jour d'affilée", () => {
    const verdict = verifierAffectation(etat(cinqJours), {
      agentId: "emma",
      poste: chirurgie(SAM, "matin"),
    });
    expect(verdict.autorise).toBe(false);
    expect(codes(verdict)).toEqual(["JOURS_CONSECUTIFS"]);
    expect(verdict.violations[0].message).toBe(
      "Emma PETIT travaillerait 6 jours d'affilée, du lundi 7 au samedi 12 décembre. Le maximum est de 5.",
    );
  });

  it("accepte de reprendre après un jour de repos", () => {
    const verdict = verifierAffectation(etat(cinqJours), {
      agentId: "emma",
      poste: chirurgie(DIM, "matin"),
    });
    expect(verdict.autorise).toBe(true);
  });

  it("compte à cheval sur deux semaines", () => {
    const duJeudiAuLundi = ["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", LUN].map((jour) =>
      aff("emma", jour, "matin"),
    );
    const verdict = verifierAffectation(etat(duJeudiAuLundi), {
      agentId: "emma",
      poste: chirurgie(MAR, "matin"),
    });
    expect(codes(verdict)).toEqual(["JOURS_CONSECUTIFS"]);
    expect(verdict.violations[0].message).toContain("du jeudi 3 au mardi 8 décembre");
  });

  it("refuse le jour qui relie deux séries", () => {
    const verdict = verifierAffectation(
      etat([LUN, MAR, JEU, VEN, SAM].map((jour) => aff("emma", jour, "matin"))),
      { agentId: "emma", poste: chirurgie(MER, "matin") },
    );
    expect(codes(verdict)).toEqual(["JOURS_CONSECUTIFS"]);
    expect(verdict.violations[0].message).toContain("6 jours d'affilée");
  });

  it("compte une nuit comme un jour travaillé, le jour où elle commence", () => {
    const verdict = verifierAffectation(
      etat([
        aff("emma", LUN, "matin"),
        aff("emma", MAR, "matin"),
        aff("emma", MER, "nuit"),
        aff("emma", JEU, "nuit"),
        aff("emma", VEN, "nuit"),
      ]),
      { agentId: "emma", poste: chirurgie(SAM, "nuit") },
    );
    expect(codes(verdict)).toContain("JOURS_CONSECUTIFS");
  });
});

describe("AGENT_ABSENT", () => {
  const situation = etat([], [abs("marie", MER, JEU)]);

  it("refuse un poste pendant l'absence", () => {
    const verdict = verifierAffectation(situation, { agentId: "marie", poste: chirurgie(MER, "matin") });
    expect(verdict.autorise).toBe(false);
    expect(codes(verdict)).toEqual(["AGENT_ABSENT"]);
    expect(verdict.violations[0].message).toBe(
      "Marie DUPONT est en absence du mercredi 9 au jeudi 10 décembre. Un agent absent ne peut pas être affecté.",
    );
  });

  it("refuse aussi le dernier jour de l'absence", () => {
    const verdict = verifierAffectation(situation, { agentId: "marie", poste: chirurgie(JEU, "nuit") });
    expect(codes(verdict)).toEqual(["AGENT_ABSENT"]);
  });

  it("accepte un poste après le retour", () => {
    const verdict = verifierAffectation(situation, { agentId: "marie", poste: chirurgie(VEN, "matin") });
    expect(verdict.autorise).toBe(true);
  });

  it("écrit une absence d'un seul jour sans « du … au »", () => {
    const verdict = verifierAffectation(etat([], [abs("marie", MER, MER)]), {
      agentId: "marie",
      poste: chirurgie(MER, "matin"),
    });
    expect(verdict.violations[0].message).toContain("est en absence le mercredi 9 décembre.");
  });
});

describe("AUTRE_SERVICE", () => {
  it("refuse un agent de Médecine en Chirurgie 4e", () => {
    const verdict = verifierAffectation(etat(), { agentId: "lucas", poste: chirurgie(MAR, "matin") });
    expect(verdict.autorise).toBe(false);
    expect(codes(verdict)).toEqual(["AUTRE_SERVICE"]);
    expect(verdict.violations[0].message).toBe(
      "Lucas BERNARD relève du service Médecine : pas d'affectation possible en Chirurgie 4e.",
    );
  });
});

describe("POSTE_FERME", () => {
  it("refuse le samedi en Ambulatoire", () => {
    const verdict = verifierAffectation(etat(), {
      agentId: "nina",
      poste: { serviceId: "ambulatoire", jour: SAM, creneau: "matin" },
    });
    expect(codes(verdict)).toEqual(["POSTE_FERME"]);
    expect(verdict.violations[0].message).toBe("Le service Ambulatoire est fermé le samedi.");
  });

  it("refuse la nuit en Ambulatoire", () => {
    const verdict = verifierAffectation(etat(), {
      agentId: "nina",
      poste: { serviceId: "ambulatoire", jour: MAR, creneau: "nuit" },
    });
    expect(codes(verdict)).toEqual(["POSTE_FERME"]);
    expect(verdict.violations[0].message).toBe("Le service Ambulatoire n'a pas de poste de nuit.");
  });

  it("accepte un matin de semaine en Ambulatoire", () => {
    const verdict = verifierAffectation(etat(), {
      agentId: "nina",
      poste: { serviceId: "ambulatoire", jour: MAR, creneau: "matin" },
    });
    expect(verdict.autorise).toBe(true);
  });
});

describe("EFFECTIF_MINIMUM (alerte, jamais un refus)", () => {
  // Chirurgie 4e, mardi matin : minimum 2 IDE, 1 AS, 1 ASH — exactement atteint.
  const mardiMatinComplet = [
    aff("marie", MAR, "matin"),
    aff("claire", MAR, "matin"),
    aff("sophie", MAR, "matin"),
    aff("karim", MAR, "matin"),
  ];

  it("accepte le déplacement qui dégarnit un poste, avec une alerte", () => {
    const verdict = verifierAffectation(etat(mardiMatinComplet), {
      agentId: "marie",
      poste: chirurgie(MAR, "apres_midi"),
      deplaceDepuis: aff("marie", MAR, "matin").id,
    });
    expect(verdict.autorise).toBe(true);
    expect(verdict.violations).toEqual([]);
    expect(verdict.alertes).toEqual([
      {
        regle: "EFFECTIF_MINIMUM",
        message: "Chirurgie 4e, mardi 8 décembre, matin : 1 IDE pour 2 requis.",
      },
    ]);
  });

  it("n'alerte pas si le poste d'origine reste au minimum", () => {
    const verdict = verifierAffectation(etat([...mardiMatinComplet, aff("emma", MAR, "matin")]), {
      agentId: "emma",
      poste: chirurgie(MER, "matin"),
      deplaceDepuis: aff("emma", MAR, "matin").id,
    });
    expect(verdict.autorise).toBe(true);
    expect(verdict.alertes).toEqual([]);
  });

  it("n'alerte pas pour une simple affectation", () => {
    const verdict = verifierAffectation(etat(), { agentId: "marie", poste: chirurgie(MAR, "matin") });
    expect(verdict.alertes).toEqual([]);
  });

  it("signale le sous-effectif que créerait un retrait", () => {
    expect(alertesApresRetrait(etat(mardiMatinComplet), aff("sophie", MAR, "matin").id)).toEqual([
      {
        regle: "EFFECTIF_MINIMUM",
        message: "Chirurgie 4e, mardi 8 décembre, matin : aucun AS pour 1 requis.",
      },
    ]);
  });

  it("liste les sous-effectifs d'un poste, une alerte par fonction, et rien pour un poste complet ou fermé", () => {
    expect(alertesDuPoste(etat(mardiMatinComplet), chirurgie(MAR, "matin"))).toEqual([]);
    expect(alertesDuPoste(etat(), chirurgie(MAR, "nuit")).map((a) => a.message)).toEqual([
      "Chirurgie 4e, mardi 8 décembre, nuit : aucun IDE pour 1 requis.",
      "Chirurgie 4e, mardi 8 décembre, nuit : aucun AS pour 1 requis.",
    ]);
    expect(alertesDuPoste(etat(), { serviceId: "ambulatoire", jour: SAM, creneau: "matin" })).toEqual([]);
  });

  it("calcule la couverture d'un poste après le déplacement", () => {
    const apres = etat([
      aff("claire", MAR, "matin"),
      aff("sophie", MAR, "matin"),
      aff("karim", MAR, "matin"),
    ]);
    const couverture = couvertureDuPoste(apres, chirurgie(MAR, "matin"));
    expect(couverture.fonctions).toEqual([
      { fonction: "IDE", requis: 2, presents: 1, manque: 1 },
      { fonction: "AS", requis: 1, presents: 1, manque: 0 },
      { fonction: "ASH", requis: 1, presents: 1, manque: 0 },
    ]);
    expect(couverture.manqueTotal).toBe(1);
    expect(couverture.niveau).toBe("incomplet");
  });

  it("classe « complet » un poste au minimum, et au-dessus du minimum", () => {
    expect(couvertureDuPoste(etat(mardiMatinComplet), chirurgie(MAR, "matin")).niveau).toBe("complet");
    const avecRenfort = etat([...mardiMatinComplet, aff("emma", MAR, "matin")]);
    const couverture = couvertureDuPoste(avecRenfort, chirurgie(MAR, "matin"));
    expect(couverture.niveau).toBe("complet");
    expect(couverture.fonctions[0]).toEqual({ fonction: "IDE", requis: 2, presents: 3, manque: 0 });
  });

  it("classe « critique » un poste où une fonction requise n'a aucun agent", () => {
    // Nuit du mardi : minimum 1 IDE, 1 AS. Seule l'AS est là.
    const couverture = couvertureDuPoste(etat([aff("sophie", MAR, "nuit")]), chirurgie(MAR, "nuit"));
    expect(couverture.fonctions).toEqual([
      { fonction: "IDE", requis: 1, presents: 0, manque: 1 },
      { fonction: "AS", requis: 1, presents: 1, manque: 0 },
    ]);
    expect(couverture.niveau).toBe("critique");
  });

  it("classe « fermé » un poste que le service n'ouvre pas", () => {
    const samedi = couvertureDuPoste(etat(), { serviceId: "ambulatoire", jour: SAM, creneau: "matin" });
    const nuit = couvertureDuPoste(etat(), { serviceId: "ambulatoire", jour: MAR, creneau: "nuit" });
    expect(samedi).toMatchObject({ niveau: "ferme", fonctions: [], manqueTotal: 0 });
    expect(nuit).toMatchObject({ niveau: "ferme", fonctions: [], manqueTotal: 0 });
  });

  it("couvre les 21 postes d'une semaine, dans l'ordre", () => {
    const semaine = calculerCouverture(etat(mardiMatinComplet), "chirurgie", LUN);
    expect(semaine).toHaveLength(21);
    expect(semaine[0].poste).toEqual(chirurgie(LUN, "matin"));
    expect(semaine[2].poste).toEqual(chirurgie(LUN, "nuit"));
    expect(semaine[3].poste).toEqual(chirurgie(MAR, "matin"));
    expect(semaine[3].niveau).toBe("complet");
    expect(semaine[20].poste).toEqual(chirurgie(DIM, "nuit"));
    // Une semaine vide en chirurgie : 4 + 4 + 2 agents manquants par jour.
    const vide = calculerCouverture(etat(), "chirurgie", LUN);
    expect(vide.reduce((total, p) => total + p.manqueTotal, 0)).toBe(70);
    expect(vide.every((p) => p.niveau === "critique")).toBe(true);
  });

  it("marque fermés les postes d'Ambulatoire le week-end et la nuit", () => {
    const semaine = calculerCouverture(etat(), "ambulatoire", LUN);
    expect(semaine.filter((p) => p.niveau === "ferme")).toHaveLength(5 + 6);
  });
});

describe("plusieurs règles à la fois", () => {
  it("renvoie toutes les violations, dans l'ordre du catalogue", () => {
    const verdict = verifierAffectation(etat([aff("marie", MAR, "apres_midi")], [abs("marie", MER, MER)]), {
      agentId: "marie",
      poste: chirurgie(MER, "matin"),
    });
    expect(verdict.autorise).toBe(false);
    expect(codes(verdict)).toEqual(["REPOS_11H", "AGENT_ABSENT"]);
  });

  it("refuse sans alerte : une alerte n'accompagne qu'une opération acceptée", () => {
    const verdict = verifierAffectation(
      etat([aff("marie", MAR, "matin"), aff("claire", MAR, "matin")], [abs("marie", MER, MER)]),
      {
        agentId: "marie",
        poste: chirurgie(MER, "matin"),
        deplaceDepuis: aff("marie", MAR, "matin").id,
      },
    );
    expect(verdict.autorise).toBe(false);
    expect(verdict.alertes).toEqual([]);
  });
});

describe("charge et disponibilités", () => {
  it("compte les postes et les nuits d'un agent sur la semaine", () => {
    const situation = etat([
      aff("paul", DIM_PRECEDENT, "nuit"), // semaine précédente : ne compte pas
      aff("paul", LUN, "nuit"),
      aff("paul", MAR, "nuit"),
      aff("paul", JEU, "matin"),
    ]);
    expect(chargeSemaine(situation, "paul", LUN)).toEqual({ postes: 3, nuits: 2 });
    expect(chargeSemaine(situation, "emma", LUN)).toEqual({ postes: 0, nuits: 0 });
  });

  it("sépare les agents éligibles des agents écartés, avec la règle", () => {
    // Mercredi matin en chirurgie. Marie est absente, Claire finit mardi à 21 h, Paul est déjà en poste.
    const situation = etat(
      [aff("claire", MAR, "apres_midi"), aff("paul", MER, "apres_midi"), aff("emma", LUN, "matin")],
      [abs("marie", MER, MER)],
    );
    const resultat = agentsDisponibles(situation, chirurgie(MER, "matin"), "IDE");

    expect(resultat.eligibles.map((e) => e.agent.id).sort()).toEqual(["emma", "hugo"]);
    expect(resultat.eligibles.find((e) => e.agent.id === "emma")?.charge).toEqual({ postes: 1, nuits: 0 });

    const ecartes = Object.fromEntries(
      resultat.ecartes.map((e) => [e.agent.id, e.violations.map((v) => v.regle)]),
    );
    expect(ecartes).toEqual({
      marie: ["AGENT_ABSENT"],
      claire: ["REPOS_11H"],
      paul: ["UN_POSTE_PAR_JOUR"],
    });
  });

  it("ne propose que les agents du service, et filtre par fonction si on le demande", () => {
    const tous = agentsDisponibles(etat(), chirurgie(MER, "matin"));
    const ids = [...tous.eligibles, ...tous.ecartes].map((e) => e.agent.id);
    expect(ids).not.toContain("lucas");
    expect(ids).not.toContain("nina");
    expect(ids).toContain("sophie");
    expect(ids).toContain("karim");

    const lesAs = agentsDisponibles(etat(), chirurgie(MER, "matin"), "AS");
    expect(lesAs.eligibles.map((e) => e.agent.id)).toEqual(["sophie"]);
  });
});
