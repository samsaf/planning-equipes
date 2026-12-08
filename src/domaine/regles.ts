/**
 * LES RÈGLES MÉTIER — seul endroit où elles existent.
 *
 * Module pur : il reçoit un état et répond. Aucune lecture de base, aucun accès
 * réseau, aucune horloge. Il est utilisé tel quel par l'interface, l'API,
 * le générateur et le serveur MCP.
 */
import {
  ajouterJours,
  ecartEnJours,
  formaterJour,
  formaterPeriode,
  jourSemaine,
  joursDeLaSemaine,
  lundiDe,
  nomDuJour,
} from "./calendrier";
import {
  CRENEAUX,
  FONCTIONS,
  type Affectation,
  type Agent,
  type Charge,
  type CodeRegle,
  type CouvertureFonction,
  type CouverturePoste,
  type Creneau,
  type DemandeAffectation,
  type Disponibilites,
  type Etat,
  type Fonction,
  type Poste,
  type Service,
  type Verdict,
  type Violation,
} from "./types";

/* ------------------------------------------------------------------ */
/* Les constantes des règles                                           */
/* ------------------------------------------------------------------ */

/** Heures de début et de fin de chaque créneau ; la nuit finit le lendemain (31 = 7 h à J+1). */
export const HORAIRES: Record<Creneau, { debut: number; fin: number }> = {
  matin: { debut: 7, fin: 14 },
  apres_midi: { debut: 14, fin: 21 },
  nuit: { debut: 21, fin: 31 },
};

export const REPOS_MINIMUM_HEURES = 11;
export const NUITS_CONSECUTIVES_MAX = 3;
export const JOURS_CONSECUTIFS_MAX = 5;

/** Le catalogue, dans l'ordre où les violations sont renvoyées. */
export const CATALOGUE: { regle: CodeRegle; titre: string; effet: "refus" | "alerte" }[] = [
  { regle: "UN_POSTE_PAR_JOUR", titre: "Un poste par jour", effet: "refus" },
  { regle: "REPOS_11H", titre: "Repos de 11 h entre deux postes", effet: "refus" },
  { regle: "NUITS_CONSECUTIVES", titre: "3 nuits consécutives au plus", effet: "refus" },
  { regle: "JOURS_CONSECUTIFS", titre: "5 jours d'affilée au plus", effet: "refus" },
  { regle: "AGENT_ABSENT", titre: "Agent absent", effet: "refus" },
  { regle: "AUTRE_SERVICE", titre: "Agent d'un autre service", effet: "refus" },
  { regle: "POSTE_FERME", titre: "Poste fermé", effet: "refus" },
  { regle: "EFFECTIF_MINIMUM", titre: "Effectif minimum", effet: "alerte" },
];

/** « Repos de 11 h entre deux postes ». */
export function titreRegle(regle: CodeRegle): string {
  return CATALOGUE.find((ligne) => ligne.regle === regle)?.titre ?? regle;
}

const MOTIFS_ECART: Record<CodeRegle, string> = {
  UN_POSTE_PAR_JOUR: "déjà en poste ce jour-là",
  REPOS_11H: "en repos insuffisant",
  NUITS_CONSECUTIVES: "au maximum de nuits consécutives",
  JOURS_CONSECUTIFS: "au maximum de jours d'affilée",
  AGENT_ABSENT: "en absence",
  AUTRE_SERVICE: "d'un autre service",
  POSTE_FERME: "sur un poste fermé",
  EFFECTIF_MINIMUM: "sous l'effectif minimum",
};

/** Pourquoi un agent est écarté, en quelques mots : « en repos insuffisant ». */
export function motifEcart(regle: CodeRegle): string {
  return MOTIFS_ECART[regle];
}

/* ------------------------------------------------------------------ */
/* Libellés                                                            */
/* ------------------------------------------------------------------ */

const LIBELLES_CRENEAUX: Record<Creneau, string> = {
  matin: "matin",
  apres_midi: "après-midi",
  nuit: "nuit",
};

const POSTE_DE: Record<Creneau, string> = {
  matin: "du matin",
  apres_midi: "d'après-midi",
  nuit: "de nuit",
};

/** « Marie DUPONT » : prénom puis nom en haut de casse, comme le veut la charte. */
export function nomComplet(agent: Agent): string {
  return `${agent.prenom} ${agent.nom.toLocaleUpperCase("fr")}`;
}

/** « matin », « après-midi », « nuit ». */
export function libelleCreneau(creneau: Creneau): string {
  return LIBELLES_CRENEAUX[creneau];
}

function heure(h: number): string {
  return `${h % 24} h`;
}

/** « 7 h–14 h », « 21 h–7 h ». */
export function libelleHoraires(creneau: Creneau): string {
  const { debut, fin } = HORAIRES[creneau];
  return `${heure(debut)}–${heure(fin)}`;
}

/* ------------------------------------------------------------------ */
/* Accès à l'état                                                      */
/* ------------------------------------------------------------------ */

function trouverAgent(etat: Etat, agentId: string): Agent {
  const agent = etat.agents.find((a) => a.id === agentId);
  if (!agent) throw new Error(`Agent inconnu : ${agentId}`);
  return agent;
}

function trouverService(etat: Etat, serviceId: string): Service {
  const service = etat.services.find((s) => s.id === serviceId);
  if (!service) throw new Error(`Service inconnu : ${serviceId}`);
  return service;
}

function minimum(etat: Etat, poste: Poste, fonction: Fonction): number {
  return (
    etat.effectifs.find(
      (e) => e.serviceId === poste.serviceId && e.creneau === poste.creneau && e.fonction === fonction,
    )?.minimum ?? 0
  );
}

function creneauExiste(etat: Etat, serviceId: string, creneau: Creneau): boolean {
  return etat.effectifs.some((e) => e.serviceId === serviceId && e.creneau === creneau);
}

function memePoste(affectation: Affectation, poste: Poste): boolean {
  return (
    affectation.serviceId === poste.serviceId &&
    affectation.jour === poste.jour &&
    affectation.creneau === poste.creneau
  );
}

/* ------------------------------------------------------------------ */
/* Repos                                                               */
/* ------------------------------------------------------------------ */

type Tranche = { jour: string; creneau: Creneau };

/** Heures entre la fin du premier poste et le début du second. */
export function heuresDeRepos(premier: Tranche, suivant: Tranche): number {
  return (
    ecartEnJours(premier.jour, suivant.jour) * 24 +
    HORAIRES[suivant.creneau].debut -
    HORAIRES[premier.creneau].fin
  );
}

/** Vrai à partir de 11 h de repos, 11 h comprises. */
export function reposSuffisant(heures: number): boolean {
  return heures >= REPOS_MINIMUM_HEURES;
}

function momentDeFin(tranche: Tranche): string {
  const { fin } = HORAIRES[tranche.creneau];
  const jour = fin >= 24 ? ajouterJours(tranche.jour, 1) : tranche.jour;
  return `le ${formaterJour(jour)} à ${heure(fin)}`;
}

function momentDeDebut(tranche: Tranche): string {
  return `le ${formaterJour(tranche.jour)} à ${heure(HORAIRES[tranche.creneau].debut)}`;
}

/* ------------------------------------------------------------------ */
/* Séries de jours consécutifs                                         */
/* ------------------------------------------------------------------ */

/** La série de jours consécutifs qui contient `jour`, une fois `jour` ajouté à `jours`. */
function serieAutourDe(jours: Set<string>, jour: string): { debut: string; fin: string; longueur: number } {
  let debut = jour;
  while (jours.has(ajouterJours(debut, -1))) debut = ajouterJours(debut, -1);
  let fin = jour;
  while (jours.has(ajouterJours(fin, 1))) fin = ajouterJours(fin, 1);
  return { debut, fin, longueur: ecartEnJours(debut, fin) + 1 };
}

/* ------------------------------------------------------------------ */
/* Effectif minimum et couverture                                      */
/* ------------------------------------------------------------------ */

function estOuvert(etat: Etat, poste: Poste): boolean {
  const service = trouverService(etat, poste.serviceId);
  return (
    service.joursOuverts.includes(jourSemaine(poste.jour)) &&
    creneauExiste(etat, poste.serviceId, poste.creneau)
  );
}

function presents(etat: Etat, poste: Poste, fonction: Fonction): number {
  const fonctions = new Map(etat.agents.map((a) => [a.id, a.fonction]));
  return etat.affectations.filter((a) => memePoste(a, poste) && fonctions.get(a.agentId) === fonction)
    .length;
}

/** Couverture d'un poste : requis, présents et manque par fonction. */
export function couvertureDuPoste(etat: Etat, poste: Poste): CouverturePoste {
  if (!estOuvert(etat, poste)) return { poste, niveau: "ferme", fonctions: [], manqueTotal: 0 };

  const fonctions: CouvertureFonction[] = FONCTIONS.map((fonction) => {
    const requis = minimum(etat, poste, fonction);
    const nombre = presents(etat, poste, fonction);
    return { fonction, requis, presents: nombre, manque: Math.max(0, requis - nombre) };
  }).filter((ligne) => ligne.requis > 0);

  const manqueTotal = fonctions.reduce((total, ligne) => total + ligne.manque, 0);
  const fonctionAbsente = fonctions.some((ligne) => ligne.presents === 0);
  const niveau = manqueTotal === 0 ? "complet" : fonctionAbsente ? "critique" : "incomplet";
  return { poste, niveau, fonctions, manqueTotal };
}

/** Couverture des 21 postes d'une semaine, dans l'ordre chronologique. */
export function calculerCouverture(etat: Etat, serviceId: string, lundi: string): CouverturePoste[] {
  return joursDeLaSemaine(lundiDe(lundi)).flatMap((jour) =>
    CRENEAUX.map((creneau) => couvertureDuPoste(etat, { serviceId, jour, creneau })),
  );
}

/** L'alerte de sous-effectif d'un poste pour une fonction, s'il y en a une. */
function alerteEffectif(etat: Etat, poste: Poste, fonction: Fonction): Violation[] {
  if (!estOuvert(etat, poste)) return [];
  const requis = minimum(etat, poste, fonction);
  const nombre = presents(etat, poste, fonction);
  if (nombre >= requis) return [];
  const service = trouverService(etat, poste.serviceId);
  const combien = nombre === 0 ? "aucun" : String(nombre);
  return [
    {
      regle: "EFFECTIF_MINIMUM",
      message: `${service.nom}, ${formaterJour(poste.jour)}, ${libelleCreneau(poste.creneau)} : ${combien} ${fonction} pour ${requis} requis.`,
    },
  ];
}

/** Les sous-effectifs actuels d'un poste : une alerte par fonction sous son minimum. */
export function alertesDuPoste(etat: Etat, poste: Poste): Violation[] {
  return FONCTIONS.flatMap((fonction) => alerteEffectif(etat, poste, fonction));
}

/** Sous-effectifs que créerait le retrait de cette affectation. */
export function alertesApresRetrait(etat: Etat, affectationId: string): Violation[] {
  const affectation = etat.affectations.find((a) => a.id === affectationId);
  if (!affectation) throw new Error(`Affectation inconnue : ${affectationId}`);
  const agent = trouverAgent(etat, affectation.agentId);
  const apres = { ...etat, affectations: etat.affectations.filter((a) => a.id !== affectationId) };
  return alerteEffectif(apres, affectation, agent.fonction);
}

/* ------------------------------------------------------------------ */
/* Le verdict                                                          */
/* ------------------------------------------------------------------ */

/** Peut-on placer cet agent sur ce poste ? Toutes les violations sont renvoyées. */
export function verifierAffectation(etat: Etat, demande: DemandeAffectation): Verdict {
  const { poste } = demande;
  const agent = trouverAgent(etat, demande.agentId);
  const service = trouverService(etat, poste.serviceId);
  const qui = nomComplet(agent);

  // Les autres postes de l'agent ; le poste d'origine d'un déplacement est libéré.
  const autres = etat.affectations.filter(
    (a) => a.agentId === agent.id && a.id !== demande.deplaceDepuis,
  );
  const violations: Violation[] = [];

  // 1. Un poste par jour.
  const memeJour = autres.find((a) => a.jour === poste.jour);
  if (memeJour) {
    violations.push({
      regle: "UN_POSTE_PAR_JOUR",
      message: `${qui} est déjà en poste le ${formaterJour(poste.jour)} (${libelleCreneau(memeJour.creneau)}). Un agent n'a qu'un poste par jour.`,
    });
  }

  // 2. Repos de 11 h, avec le poste qui précède comme avec celui qui suit.
  const voisins = autres
    .filter((a) => a.jour !== poste.jour)
    .sort((a, b) => a.jour.localeCompare(b.jour));
  for (const voisin of voisins) {
    const voisinAvant = voisin.jour < poste.jour;
    const repos = voisinAvant ? heuresDeRepos(voisin, poste) : heuresDeRepos(poste, voisin);
    if (reposSuffisant(repos)) continue;
    const detail = voisinAvant
      ? `termine ${momentDeFin(voisin)} et reprendrait ${momentDeDebut(poste)}`
      : `terminerait ${momentDeFin(poste)} et reprend ${momentDeDebut(voisin)}`;
    violations.push({
      regle: "REPOS_11H",
      message: `Repos insuffisant : ${qui} ${detail}, soit ${repos} h de repos. Le minimum est de ${REPOS_MINIMUM_HEURES} h.`,
    });
  }

  // 3. Trois nuits consécutives au plus.
  if (poste.creneau === "nuit") {
    const nuits = new Set(autres.filter((a) => a.creneau === "nuit").map((a) => a.jour));
    const serie = serieAutourDe(nuits, poste.jour);
    if (serie.longueur > NUITS_CONSECUTIVES_MAX) {
      violations.push({
        regle: "NUITS_CONSECUTIVES",
        message: `${qui} enchaînerait ${serie.longueur} nuits consécutives, ${formaterPeriode(serie.debut, serie.fin)}. Le maximum est de ${NUITS_CONSECUTIVES_MAX}.`,
      });
    }
  }

  // 4. Cinq jours travaillés d'affilée au plus. Un jour est travaillé dès qu'un poste y commence.
  const joursTravailles = new Set(autres.map((a) => a.jour));
  const serieDeJours = serieAutourDe(joursTravailles, poste.jour);
  if (serieDeJours.longueur > JOURS_CONSECUTIFS_MAX) {
    violations.push({
      regle: "JOURS_CONSECUTIFS",
      message: `${qui} travaillerait ${serieDeJours.longueur} jours d'affilée, ${formaterPeriode(serieDeJours.debut, serieDeJours.fin)}. Le maximum est de ${JOURS_CONSECUTIFS_MAX}.`,
    });
  }

  // 5. Agent absent.
  const absence = etat.absences.find(
    (a) => a.agentId === agent.id && a.du <= poste.jour && poste.jour <= a.au,
  );
  if (absence) {
    violations.push({
      regle: "AGENT_ABSENT",
      message: `${qui} est en absence ${formaterPeriode(absence.du, absence.au)}. Un agent absent ne peut pas être affecté.`,
    });
  }

  // 6. Agent d'un autre service.
  if (agent.serviceId !== poste.serviceId) {
    const sonService = trouverService(etat, agent.serviceId);
    violations.push({
      regle: "AUTRE_SERVICE",
      message: `${qui} relève du service ${sonService.nom} : pas d'affectation possible en ${service.nom}.`,
    });
  }

  // 7. Poste fermé.
  if (!service.joursOuverts.includes(jourSemaine(poste.jour))) {
    violations.push({
      regle: "POSTE_FERME",
      message: `Le service ${service.nom} est fermé le ${nomDuJour(poste.jour)}.`,
    });
  } else if (!creneauExiste(etat, poste.serviceId, poste.creneau)) {
    violations.push({
      regle: "POSTE_FERME",
      message: `Le service ${service.nom} n'a pas de poste ${POSTE_DE[poste.creneau]}.`,
    });
  }

  if (violations.length > 0) return { autorise: false, violations, alertes: [] };

  // 8. Effectif minimum : une alerte, pas un refus. Seul un déplacement dégarnit un poste.
  let alertes: Violation[] = [];
  const origine = etat.affectations.find((a) => a.id === demande.deplaceDepuis);
  if (origine && !memePoste(origine, poste)) {
    const apres: Etat = {
      ...etat,
      affectations: [
        ...etat.affectations.filter((a) => a.id !== origine.id),
        { ...origine, serviceId: poste.serviceId, jour: poste.jour, creneau: poste.creneau },
      ],
    };
    alertes = alerteEffectif(apres, origine, agent.fonction);
  }
  return { autorise: true, violations: [], alertes };
}

/* ------------------------------------------------------------------ */
/* Charge et disponibilités                                            */
/* ------------------------------------------------------------------ */

/** Nombre de postes et de nuits d'un agent sur la semaine qui commence le `lundi`. */
export function chargeSemaine(etat: Etat, agentId: string, lundi: string): Charge {
  const debut = lundiDe(lundi);
  const fin = ajouterJours(debut, 6);
  const semaine = etat.affectations.filter(
    (a) => a.agentId === agentId && a.jour >= debut && a.jour <= fin,
  );
  return { postes: semaine.length, nuits: semaine.filter((a) => a.creneau === "nuit").length };
}

/** Agents du service qui peuvent tenir ce poste, et ceux qui sont écartés, avec la règle. */
export function agentsDisponibles(etat: Etat, poste: Poste, fonction?: Fonction): Disponibilites {
  const lundi = lundiDe(poste.jour);
  const resultat: Disponibilites = { eligibles: [], ecartes: [] };
  const candidats = etat.agents
    .filter((a) => a.serviceId === poste.serviceId && (!fonction || a.fonction === fonction))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.prenom.localeCompare(b.prenom, "fr"));

  for (const agent of candidats) {
    const charge = chargeSemaine(etat, agent.id, lundi);
    const verdict = verifierAffectation(etat, { agentId: agent.id, poste });
    if (verdict.autorise) resultat.eligibles.push({ agent, charge });
    else resultat.ecartes.push({ agent, charge, violations: verdict.violations });
  }
  return resultat;
}
