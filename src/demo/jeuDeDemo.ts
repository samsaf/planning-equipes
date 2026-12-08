/**
 * Le jeu de données de démonstration. Tout est fictif.
 *
 * Fonction pure et déterministe, calée sur la date du jour : la semaine en cours
 * est presque complète, la suivante est à construire, et le scénario de la démo
 * (« Marie Dupont est absente demain matin ») tombe juste quel que soit le jour.
 *
 * Le planning de départ est produit par le générateur lui-même, donc par les
 * règles : aucune affectation de départ n'en enfreint une.
 */
import { ajouterJours, lundiDe } from "../domaine/calendrier";
import { genererPlanning } from "../domaine/generateur";
import { couvertureDuPoste } from "../domaine/regles";
import type {
  Absence,
  Affectation,
  Agent,
  Creneau,
  EffectifMinimum,
  Etat,
  Fonction,
  Poste,
  Service,
} from "../domaine/types";

/* ------------------------------------------------------------------ */
/* Services et effectifs minimum (spec, section 3)                     */
/* ------------------------------------------------------------------ */

const TOUS_LES_JOURS = [1, 2, 3, 4, 5, 6, 7];
const DU_LUNDI_AU_VENDREDI = [1, 2, 3, 4, 5];

export const SERVICES_DEMO: Service[] = [
  { id: "chirurgie", nom: "Chirurgie 4e", ordre: 1, joursOuverts: TOUS_LES_JOURS },
  { id: "medecine", nom: "Médecine", ordre: 2, joursOuverts: TOUS_LES_JOURS },
  { id: "ambulatoire", nom: "Ambulatoire", ordre: 3, joursOuverts: DU_LUNDI_AU_VENDREDI },
];

/** [créneau, IDE, AS, ASH] ; 0 = fonction non requise ; pas de ligne = créneau fermé. */
const MINIMUMS: Record<string, [Creneau, number, number, number][]> = {
  chirurgie: [
    ["matin", 2, 1, 1],
    ["apres_midi", 2, 1, 1],
    ["nuit", 1, 1, 0],
  ],
  medecine: [
    ["matin", 2, 1, 1],
    ["apres_midi", 1, 1, 1],
    ["nuit", 1, 1, 0],
  ],
  ambulatoire: [
    ["matin", 2, 1, 1],
    ["apres_midi", 2, 1, 0],
  ],
};

export const EFFECTIFS_DEMO: EffectifMinimum[] = Object.entries(MINIMUMS).flatMap(([serviceId, lignes]) =>
  lignes.flatMap(([creneau, ide, as, ash]) =>
    (
      [
        ["IDE", ide],
        ["AS", as],
        ["ASH", ash],
      ] as [Fonction, number][]
    )
      .filter(([, minimum]) => minimum > 0)
      .map(([fonction, minimum]) => ({ serviceId, creneau, fonction, minimum })),
  ),
);

/* ------------------------------------------------------------------ */
/* Les 41 agents — noms inventés                                       */
/* ------------------------------------------------------------------ */

const EQUIPES: Record<string, Record<Fonction, string[]>> = {
  chirurgie: {
    IDE: [
      "Marie Dupont",
      "Claire Moreau",
      "Emma Petit",
      "Paul Girard",
      "Hugo Lambert",
      "Inès Roussel",
      "Julien Faure",
      "Nadia Benali",
    ],
    AS: ["Sophie Martinez", "Thomas Leroy", "Aïcha Diallo", "Camille Robin", "Yann Le Gall"],
    ASH: ["Karim Haddad", "Sylvie Mercier", "David Nguyen"],
  },
  medecine: {
    IDE: [
      "Lucas Bernard",
      "Léa Fontaine",
      "Antoine Chevalier",
      "Fatou Ndiaye",
      "Mathilde Gautier",
      "Romain Perrin",
      "Sarah Cohen",
    ],
    AS: ["Manon Dubois", "Kevin Marchand", "Chloé Renard", "Mehdi Bouzid", "Laura Picard"],
    ASH: ["Bruno Caron", "Élodie Vidal", "Samuel Roche"],
  },
  ambulatoire: {
    IDE: ["Nina Colin", "Pierre Aubert", "Jade Lemaire", "Olivier Brun", "Amina Traoré"],
    AS: ["Céline Huet", "Maxime Blanc", "Lina Royer"],
    ASH: ["Gaëlle Dumas", "Victor Pons"],
  },
};

/** « Aïcha Diallo » → « aicha-diallo ». */
export function identifiant(nomComplet: string): string {
  return nomComplet
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const AGENTS_DEMO: Agent[] = Object.entries(EQUIPES).flatMap(([serviceId, parFonction]) =>
  (Object.entries(parFonction) as [Fonction, string[]][]).flatMap(([fonction, noms]) =>
    noms.map((nomComplet) => {
      const [prenom, ...nom] = nomComplet.split(" ");
      return { id: identifiant(nomComplet), prenom, nom: nom.join(" "), fonction, serviceId };
    }),
  ),
);

/* ------------------------------------------------------------------ */
/* Le scénario de la démo                                              */
/* ------------------------------------------------------------------ */

/** Les IDE de Chirurgie 4e, chacun avec son rôle dans la démonstration. */
export const MARIE = "marie-dupont"; // en poste demain matin : c'est elle qu'il faudra remplacer
export const CLAIRE = "claire-moreau"; // d'après-midi aujourd'hui, libre demain : écartée pour repos
export const EMMA = "emma-petit"; // du matin aujourd'hui, libre demain : la remplaçante attendue
export const PAUL = "paul-girard"; // d'après-midi aujourd'hui et demain : son passage au matin est refusé
const HUGO = "hugo-lambert";
const INES = "ines-roussel";
const JULIEN = "julien-faure";
const NADIA = "nadia-benali"; // de nuit aujourd'hui : écartée demain matin, elle aussi pour repos
const ROMAIN = "romain-perrin"; // IDE de médecine, en formation cette semaine
const SYLVIE = "sylvie-mercier"; // ASH de chirurgie, en congés la semaine suivante

export interface Deplacement {
  agentId: string;
  de: Poste;
  vers: Poste;
}

export interface Scenario {
  aujourdhui: string;
  demain: string;
  semaineCourante: string;
  semaineSuivante: string;
  /** Le poste que Marie DUPONT tient demain matin, et qu'il faudra remplacer. */
  posteDeMarie: Poste;
  /** La seule IDE de chirurgie libre et reposée demain matin. */
  remplacanteAttendue: string;
  /** Finit aujourd'hui à 21 h : demain matin lui est refusé (10 h de repos). */
  ecarteePourRepos: string;
  /** Paul GIRARD de demain après-midi à demain matin : refusé, repos de 10 h. */
  deplacementRefuse: Deplacement;
  /** Marie DUPONT de demain matin à demain après-midi : accepté, le matin passe sous l'effectif. */
  deplacementAvecAlerte: Deplacement;
}

export interface JeuDeDemo {
  etat: Etat;
  scenario: Scenario;
}

/* ------------------------------------------------------------------ */
/* Construction                                                        */
/* ------------------------------------------------------------------ */

/**
 * Les sous-effectifs de la semaine en cours :
 * [service, créneau, fonction, jours à essayer dans l'ordre (1 = lundi)].
 * Le premier jour qui n'est ni aujourd'hui ni demain est retenu.
 */
const TROUS: [string, Creneau, Fonction, number[]][] = [
  ["chirurgie", "nuit", "IDE", [5, 6, 4, 3]],
  ["chirurgie", "apres_midi", "IDE", [4, 3, 6, 7]],
  ["medecine", "matin", "ASH", [6, 7, 5, 4]],
  ["ambulatoire", "apres_midi", "IDE", [4, 5, 3, 2]],
];

/** La semaine suivante est à construire : seuls ses deux premiers jours sont posés. */
const JOURS_POSES_SEMAINE_SUIVANTE = 2;

export function construireJeuDeDemo(aujourdhui: string): JeuDeDemo {
  const demain = ajouterJours(aujourdhui, 1);
  const apresDemain = ajouterJours(aujourdhui, 2);
  const semaineCourante = lundiDe(aujourdhui);
  const semaineSuivante = ajouterJours(semaineCourante, 7);

  let compteur = 0;
  const nouvelle = (agentId: string, poste: Poste): Affectation => ({
    id: `demo-${++compteur}`,
    agentId,
    serviceId: poste.serviceId,
    jour: poste.jour,
    creneau: poste.creneau,
    origine: "interface",
  });
  const enChirurgie = (jour: string, creneau: Creneau): Poste => ({ serviceId: "chirurgie", jour, creneau });

  const absences: Absence[] = [
    {
      id: "demo-absence-1",
      agentId: ROMAIN,
      du: ajouterJours(semaineCourante, 2),
      au: ajouterJours(semaineCourante, 4),
      motif: "Formation",
    },
    // Une ASH de chirurgie en congés toute la semaine suivante : les deux autres ne peuvent pas
    // tenir 14 postes sans dépasser 5 jours d'affilée. Le générateur le dira, et dira pourquoi.
    {
      id: "demo-absence-2",
      agentId: SYLVIE,
      du: semaineSuivante,
      au: ajouterJours(semaineSuivante, 6),
      motif: "Congés",
    },
  ];

  // 1. Le scénario, posé avant tout le reste : le générateur construit autour.
  //    Les IDE de chirurgie d'aujourd'hui et de demain sont choisis à la main.
  const posteDeMarie = enChirurgie(demain, "matin");
  const scenario: Affectation[] = [
    nouvelle(EMMA, enChirurgie(aujourdhui, "matin")),
    nouvelle(CLAIRE, enChirurgie(aujourdhui, "apres_midi")),
    nouvelle(PAUL, enChirurgie(aujourdhui, "apres_midi")),
    nouvelle(NADIA, enChirurgie(aujourdhui, "nuit")),
    nouvelle(MARIE, posteDeMarie),
    nouvelle(HUGO, enChirurgie(demain, "matin")),
    nouvelle(PAUL, enChirurgie(demain, "apres_midi")),
    nouvelle(INES, enChirurgie(demain, "apres_midi")),
    nouvelle(JULIEN, enChirurgie(demain, "nuit")),
    // Marie est d'après-midi après-demain : la passer d'après-midi demain ne casse pas son repos.
    nouvelle(MARIE, enChirurgie(apresDemain, "apres_midi")),
  ];

  const etat: Etat = {
    services: SERVICES_DEMO,
    effectifs: EFFECTIFS_DEMO,
    agents: AGENTS_DEMO,
    affectations: [...scenario],
    absences,
  };

  // 2. Les deux semaines, construites par le générateur, service après service.
  for (const semaine of [semaineCourante, semaineSuivante]) {
    for (const service of SERVICES_DEMO) {
      for (const proposee of genererPlanning(etat, service.id, semaine).affectations) {
        etat.affectations.push(nouvelle(proposee.agentId, proposee));
      }
    }
  }

  // 3. La semaine suivante reste à construire : on n'en garde que les premiers jours.
  const dernierJourPose = ajouterJours(semaineSuivante, JOURS_POSES_SEMAINE_SUIVANTE - 1);
  const duScenario = new Set(scenario.map((a) => a.id));
  etat.affectations = etat.affectations.filter((a) => a.jour <= dernierJourPose || duScenario.has(a.id));

  // 4. Quelques sous-effectifs dans la semaine en cours, hors des deux jours du scénario.
  const fonctions = new Map(AGENTS_DEMO.map((a) => [a.id, a.fonction]));
  for (const [serviceId, creneau, fonction, joursPossibles] of TROUS) {
    const numero = joursPossibles.find((n) => {
      const jour = ajouterJours(semaineCourante, n - 1);
      return jour !== aujourdhui && jour !== demain;
    });
    if (numero === undefined) continue;
    const poste: Poste = { serviceId, jour: ajouterJours(semaineCourante, numero - 1), creneau };
    const ligne = couvertureDuPoste(etat, poste).fonctions.find((f) => f.fonction === fonction);
    if (!ligne || ligne.manque > 0) continue; // déjà en sous-effectif : inutile d'en rajouter

    const retiree = etat.affectations
      .filter(
        (a) =>
          a.serviceId === serviceId &&
          a.jour === poste.jour &&
          a.creneau === creneau &&
          fonctions.get(a.agentId) === fonction &&
          !duScenario.has(a.id),
      )
      .sort((a, b) => a.agentId.localeCompare(b.agentId))
      .at(-1);
    if (retiree) etat.affectations = etat.affectations.filter((a) => a.id !== retiree.id);
  }

  return {
    etat,
    scenario: {
      aujourdhui,
      demain,
      semaineCourante,
      semaineSuivante,
      posteDeMarie,
      remplacanteAttendue: EMMA,
      ecarteePourRepos: CLAIRE,
      deplacementRefuse: {
        agentId: PAUL,
        de: enChirurgie(demain, "apres_midi"),
        vers: enChirurgie(demain, "matin"),
      },
      deplacementAvecAlerte: {
        agentId: MARIE,
        de: posteDeMarie,
        vers: enChirurgie(demain, "apres_midi"),
      },
    },
  };
}
