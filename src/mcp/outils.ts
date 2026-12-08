/**
 * Les outils du serveur MCP : ce que Claude peut lire et faire sur le planning.
 *
 * Chaque outil appelle un cas d'usage — les mêmes que l'API de l'interface — et met
 * le résultat en phrases. Aucune règle n'est écrite ici : un refus vient toujours de
 * src/domaine/regles.ts, et l'outil se contente de le citer.
 */
import { z } from "zod";
import {
  affecter,
  agentsDisponiblesPour,
  declarerAbsence,
  genererSemaine,
  lirePlanning,
  retirer,
  sousEffectifsDeLaSemaine,
  type Echec,
} from "../application/casDUsage";
import type { Depot } from "../application/depot";
import { formaterJour } from "../domaine/calendrier";
import { libelleCreneau, titreRegle } from "../domaine/regles";
import { CRENEAUX, FONCTIONS, type Poste, type Violation } from "../domaine/types";

/** Ce dont un outil a besoin pour travailler : où lire et écrire, et quel jour on est. */
export interface Contexte {
  depot: Depot;
  /** AAAA-MM-JJ, à Paris. */
  aujourdhui: string;
}

/** Une phrase pour être lue, des données pour être exploitées. */
export interface ReponseOutil {
  texte: string;
  donnees: { ok: boolean } & Record<string, unknown>;
}

export interface Outil {
  nom: string;
  titre: string;
  description: string;
  schema: z.ZodObject;
  /** false : l'outil ne fait que lire. */
  ecrit: boolean;
  executer(args: unknown, contexte: Contexte): Promise<ReponseOutil>;
}

function outil<S extends z.ZodObject>(definition: {
  nom: string;
  titre: string;
  description: string;
  schema: S;
  ecrit: boolean;
  executer: (args: z.infer<S>, contexte: Contexte) => Promise<ReponseOutil>;
}): Outil {
  return { ...definition, executer: (args, contexte) => definition.executer(definition.schema.parse(args), contexte) };
}

/* ------------------------------------------------------------------ */
/* Paramètres communs                                                  */
/* ------------------------------------------------------------------ */

const service = z
  .string()
  .describe("Le service : chirurgie, medecine ou ambulatoire. Le nom affiché (« Chirurgie 4e ») est accepté.");
const semaine = z
  .string()
  .describe("Une date AAAA-MM-JJ quelconque de la semaine voulue ; elle est ramenée au lundi.");
const agent = z
  .string()
  .describe("L'agent : « Prénom Nom » (« Marie Dupont ») ou son identifiant (« marie-dupont »).");
const jour = z.string().describe("Une date au format AAAA-MM-JJ.");
const creneau = z.enum(CRENEAUX).describe("Le poste de la journée : matin, apres_midi ou nuit.");
const poste = z.object({ service, jour, creneau }).describe("Un poste : un service, un jour, un créneau.");

/* ------------------------------------------------------------------ */
/* Mise en forme                                                       */
/* ------------------------------------------------------------------ */

/** Une violation avec le titre de sa règle, tel que l'écran l'affiche. */
function citer(violation: Violation) {
  return { regle: violation.regle, titre: titreRegle(violation.regle), message: violation.message };
}

/** Un refus ou une demande incomprise : un résultat comme un autre, que Claude peut rapporter. */
function echec(resultat: Echec): ReponseOutil {
  if (resultat.motif === "regle") {
    const violations = resultat.violations.map(citer);
    return {
      texte: `Refusé. ${violations.map((v) => `Règle « ${v.titre} » : ${v.message}`).join(" ")}`,
      donnees: { ok: false, motif: "regle", ...violations[0], violations },
    };
  }
  return { texte: resultat.message, donnees: { ok: false, motif: resultat.motif, message: resultat.message } };
}

function decrirePoste(p: Poste) {
  return { service: p.serviceId, jour: p.jour, creneau: p.creneau };
}

function pluriel(nombre: number, un: string, plusieurs: string): string {
  return `${nombre} ${nombre > 1 ? plusieurs : un}`;
}

const enSousEffectif = (nombre: number) =>
  nombre === 0 ? "Aucun poste en sous-effectif" : `${pluriel(nombre, "poste", "postes")} en sous-effectif`;

/* ------------------------------------------------------------------ */
/* Les sept outils                                                     */
/* ------------------------------------------------------------------ */

const planning = outil({
  nom: "planning",
  titre: "Lire le planning d'une semaine",
  description:
    "Donne la date du jour, puis le planning d'un service pour une semaine : agents en poste par jour et par créneau, " +
    "couverture par fonction (présents/requis), absences. À appeler en premier pour savoir quel jour on est " +
    "avant de traduire « demain » ou « lundi prochain » en date.",
  schema: z.object({ service, semaine }),
  ecrit: false,
  async executer(args, { depot, aujourdhui }) {
    const resultat = await lirePlanning(depot, args);
    if (!resultat.ok) return echec(resultat);

    const lignes = [
      `Nous sommes le ${formaterJour(aujourdhui)} ${aujourdhui.slice(0, 4)} (${aujourdhui}).`,
      `${resultat.service}, ${resultat.libelle} : ${enSousEffectif(resultat.postesEnSousEffectif).toLowerCase()}.`,
    ];
    let jourCourant = "";
    for (const p of resultat.postes) {
      if (p.jour !== jourCourant) {
        jourCourant = p.jour;
        lignes.push("", `${formaterJour(p.jour)} (${p.jour})`);
      }
      const alerte = p.niveau === "incomplet" || p.niveau === "critique" ? " [sous-effectif]" : "";
      lignes.push(`- ${libelleCreneau(p.creneau)} : ${p.effectif} — ${p.agents.join(", ") || "personne"}${alerte}`);
    }
    lignes.push(
      "",
      resultat.absences.length ? `Absences : ${resultat.absences.join(" ; ")}.` : "Aucune absence cette semaine.",
    );
    const { ok, ...donnees } = resultat;
    return { texte: lignes.join("\n"), donnees: { ok, aujourdhui, ...donnees } };
  },
});

const postesEnSousEffectif = outil({
  nom: "postes_en_sous_effectif",
  titre: "Lister les postes en sous-effectif",
  description:
    "Liste les postes sous leur effectif minimum pour une semaine, avec ce qui manque par fonction (IDE, AS, ASH). " +
    "Sans service, parcourt les trois services de la clinique.",
  schema: z.object({ service: service.optional(), semaine }),
  ecrit: false,
  async executer(args, { depot }) {
    const resultat = await sousEffectifsDeLaSemaine(depot, args);
    if (!resultat.ok) return echec(resultat);

    const manques = resultat.services.flatMap((s) => s.postes.flatMap((p) => p.manques));
    const texte = [`${enSousEffectif(resultat.total)}, ${resultat.libelle}.`, ...manques.map((m) => `- ${m}`)].join("\n");
    return { texte, donnees: { ...resultat } };
  },
});

const agentsDisponibles = outil({
  nom: "agents_disponibles",
  titre: "Trouver qui peut tenir un poste",
  description:
    "Pour un poste donné, liste les agents que les règles autorisent, le moins chargé de la semaine d'abord " +
    "(le premier est celui que le générateur choisirait), puis les agents écartés avec la règle qui s'y oppose. " +
    "Sert à trouver un remplaçant.",
  schema: z.object({
    poste,
    fonction: z.enum(FONCTIONS).optional().describe("Limiter à une fonction : IDE, AS ou ASH."),
  }),
  ecrit: false,
  async executer(args, { depot }) {
    const resultat = await agentsDisponiblesPour(depot, args);
    if (!resultat.ok) return echec(resultat);

    const ecartes = resultat.ecartes.map((e) => ({ ...e, titre: titreRegle(e.regle as Violation["regle"]) }));
    const lignes = [
      `${resultat.poste}.`,
      resultat.manques.length ? `Manque : ${resultat.manques.join(" ")}` : "Le poste est à l'effectif.",
      "",
      resultat.disponibles.length
        ? "Disponibles, le moins chargé d'abord :"
        : "Aucun agent disponible : les règles écartent toute l'équipe.",
      ...resultat.disponibles.map((d, rang) => `${rang + 1}. ${d.agent} (${d.fonction}) — ${d.charge}`),
    ];
    if (ecartes.length) {
      lignes.push("", "Écartés :", ...ecartes.map((e) => `- ${e.agent} (${e.fonction}) — ${e.titre} : ${e.motif}`));
    }
    return { texte: lignes.join("\n"), donnees: { ...resultat, ecartes } };
  },
});

const affecterAgent = outil({
  nom: "affecter",
  titre: "Affecter un agent à un poste",
  description:
    "Affecte un agent à un poste. Si une règle s'y oppose (repos de 11 h, un poste par jour, nuits ou jours consécutifs, " +
    "absence, autre service), rien n'est écrit et le résultat cite la règle et son message : à rapporter tel quel. " +
    "Une affectation acceptée peut s'accompagner d'alertes de sous-effectif.",
  schema: z.object({ agent, poste }),
  ecrit: true,
  async executer(args, { depot }) {
    const resultat = await affecter(depot, { ...args, origine: "mcp" });
    if (!resultat.ok) return echec(resultat);
    const { id, agentId, serviceId, jour: leJour, creneau: leCreneau } = resultat.affectation;
    return {
      texte: resultat.message,
      donnees: {
        ok: true,
        message: resultat.message,
        affectation: { id, agent: agentId, service: serviceId, jour: leJour, creneau: leCreneau },
        alertes: resultat.alertes.map(citer),
      },
    };
  },
});

const retirerAffectation = outil({
  nom: "retirer_affectation",
  titre: "Retirer un agent de son poste",
  description:
    "Retire le poste qu'un agent tient un jour donné. Donne le poste libéré et les sous-effectifs que le retrait crée.",
  schema: z.object({ agent, jour }),
  ecrit: true,
  async executer(args, { depot }) {
    const resultat = await retirer(depot, { ...args, origine: "mcp" });
    if (!resultat.ok) return echec(resultat);
    return {
      texte: resultat.message,
      donnees: {
        ok: true,
        message: resultat.message,
        posteLibere: decrirePoste(resultat.posteLibere),
        alertes: resultat.alertes.map(citer),
      },
    };
  },
});

const declarerUneAbsence = outil({
  nom: "declarer_absence",
  titre: "Déclarer une absence",
  description:
    "Déclare l'absence d'un agent du … au … (dates incluses ; la même date deux fois pour un seul jour). " +
    "Ses postes sur la période sont libérés ; le résultat liste ces postes et les sous-effectifs créés. " +
    "Pour le remplacer : appeler ensuite agents_disponibles sur chaque poste libéré, puis affecter.",
  schema: z.object({
    agent,
    du: jour.describe("Premier jour d'absence, AAAA-MM-JJ."),
    au: jour.describe("Dernier jour d'absence, AAAA-MM-JJ."),
    motif: z.string().optional().describe("Motif, facultatif."),
  }),
  ecrit: true,
  async executer(args, { depot }) {
    const resultat = await declarerAbsence(depot, { ...args, origine: "mcp" });
    if (!resultat.ok) return echec(resultat);
    const { id, agentId, du, au, motif } = resultat.absence;
    return {
      texte: resultat.message,
      donnees: {
        ok: true,
        message: resultat.message,
        absence: { id, agent: agentId, du, au, motif: motif ?? null },
        postesLiberes: resultat.postesLiberes.map(decrirePoste),
        alertes: resultat.alertes.map(citer),
      },
    };
  },
});

const genererPlanning = outil({
  nom: "generer_planning",
  titre: "Générer le planning d'une semaine",
  description:
    "Complète automatiquement la semaine d'un service en respectant toutes les règles, sans rien écraser de ce qui existe. " +
    "Donne le nombre d'affectations créées et, pour chaque place restée vide, l'explication : qui a été écarté et par quelle règle.",
  schema: z.object({ service, semaine }),
  ecrit: true,
  async executer(args, { depot }) {
    const resultat = await genererSemaine(depot, { ...args, origine: "mcp" });
    if (!resultat.ok) return echec(resultat);
    const nonCouverts = resultat.nonCouverts.map((n) => ({
      jour: n.poste.jour,
      creneau: n.poste.creneau,
      fonction: n.fonction,
      manque: n.manque,
      explication: n.explication,
    }));
    return {
      texte: [resultat.message, ...nonCouverts.map((n) => `- ${n.explication}`)].join("\n"),
      donnees: {
        ok: true,
        service: resultat.service,
        semaine: resultat.semaine,
        message: resultat.message,
        affectationsCreees: resultat.affectationsCreees,
        nonCouverts,
      },
    };
  },
});

export const OUTILS: readonly Outil[] = [
  planning,
  postesEnSousEffectif,
  agentsDisponibles,
  affecterAgent,
  retirerAffectation,
  declarerUneAbsence,
  genererPlanning,
];

export function appelerOutil(nom: string, args: unknown, contexte: Contexte): Promise<ReponseOutil> {
  const trouve = OUTILS.find((o) => o.nom === nom);
  if (!trouve) return Promise.reject(new Error(`Outil inconnu : ${nom}`));
  return trouve.executer(args, contexte);
}
