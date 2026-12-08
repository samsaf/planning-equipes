/**
 * Les cas d'usage : une fonction par action. L'API HTTP et le serveur MCP appellent
 * les mêmes. Chacune charge l'état, interroge le domaine (les règles vivent dans
 * src/domaine/regles.ts, nulle part ailleurs), écrit, puis journalise.
 */
import { construireJeuDeDemo } from "../demo/jeuDeDemo";
import {
  ajouterJours,
  ecartEnJours,
  estUnJour,
  formaterJour,
  formaterPeriode,
  formaterSemaine,
  lundiDe,
} from "../domaine/calendrier";
import { classerCandidats, genererPlanning, type BesoinNonCouvert } from "../domaine/generateur";
import {
  agentsDisponibles,
  alertesApresRetrait,
  alertesDuPoste,
  calculerCouverture,
  libelleCreneau,
  nomComplet,
  verifierAffectation,
} from "../domaine/regles";
import {
  CRENEAUX,
  FONCTIONS,
  type Absence,
  type Affectation,
  type Agent,
  type Creneau,
  type Etat,
  type Fonction,
  type NiveauCouverture,
  type Origine,
  type Poste,
  type Service,
  type Violation,
} from "../domaine/types";
import { ConflitDEcriture, type Depot, type Fenetre } from "./depot";
import { trouverAgent, trouverService } from "./reperes";

/* ------------------------------------------------------------------ */
/* Résultats                                                           */
/* ------------------------------------------------------------------ */

export type Echec =
  /** Une règle métier s'y oppose : elle est citée, avec son message. */
  | { ok: false; motif: "regle"; violations: Violation[] }
  /** La demande ne désigne rien de connu, ou n'a pas de sens. */
  | { ok: false; motif: "introuvable" | "invalide"; message: string };

export type Resultat<T> = ({ ok: true } & T) | Echec;

const introuvable = (message: string): Echec => ({ ok: false, motif: "introuvable", message });
const invalide = (message: string): Echec => ({ ok: false, motif: "invalide", message });

/** Un poste tel qu'on le désigne de l'extérieur : le service peut être un nom. */
export interface PosteDemande {
  service?: string;
  jour: string;
  creneau: string;
}

/* ------------------------------------------------------------------ */
/* Outils communs                                                      */
/* ------------------------------------------------------------------ */

/** Les règles regardent jusqu'à 5 jours en arrière et en avant : une semaine de marge suffit. */
const MARGE_JOURS = 7;
const ABSENCE_MAXIMUM_JOURS = 60;

function fenetre(...jours: string[]): Fenetre {
  const lundis = jours.map(lundiDe).sort();
  return { du: ajouterJours(lundis[0], -MARGE_JOURS), au: ajouterJours(lundis[lundis.length - 1], 6 + MARGE_JOURS) };
}

function estUnCreneau(texte: string): texte is Creneau {
  return (CRENEAUX as readonly string[]).includes(texte);
}

function verifierJourEtCreneau(jour: string, creneau: string): Echec | null {
  if (!estUnJour(jour)) return invalide(`« ${jour} » n'est pas une date : le format attendu est AAAA-MM-JJ.`);
  if (!estUnCreneau(creneau)) return invalide(`« ${creneau} » n'est pas un poste : matin, apres_midi ou nuit.`);
  return null;
}

function service(etat: Etat, id: string): Service {
  const trouve = etat.services.find((s) => s.id === id);
  if (!trouve) throw new Error(`Service inconnu : ${id}`);
  return trouve;
}

function agent(etat: Etat, id: string): Agent {
  const trouve = etat.agents.find((a) => a.id === id);
  if (!trouve) throw new Error(`Agent inconnu : ${id}`);
  return trouve;
}

/** « Chirurgie 4e, mercredi 9 décembre, matin ». */
function libellePoste(etat: Etat, poste: Poste): string {
  return `${service(etat, poste.serviceId).nom}, ${formaterJour(poste.jour)}, ${libelleCreneau(poste.creneau)}`;
}

function pluriel(nombre: number, un: string, plusieurs: string): string {
  return `${nombre} ${nombre > 1 ? plusieurs : un}`;
}

function avecAlertes(message: string, alertes: Violation[]): string {
  return [message, ...alertes.map((a) => `Alerte : ${a.message}`)].join(" ");
}

async function refuser(depot: Depot, origine: Origine, violations: Violation[], poste: Poste): Promise<Echec> {
  await depot.journaliser({ origine, type: "refus", message: `Refus : ${violations[0].message}`, ...poste });
  return { ok: false, motif: "regle", violations };
}

/* ------------------------------------------------------------------ */
/* Lectures                                                            */
/* ------------------------------------------------------------------ */

export interface PosteDuPlanning {
  jour: string;
  creneau: Creneau;
  niveau: NiveauCouverture;
  /** « IDE 2/2, AS 1/1, ASH 0/1 » */
  effectif: string;
  /** « Marie DUPONT (IDE) » */
  agents: string[];
}

export interface PlanningDeLaSemaine {
  service: string;
  semaine: string;
  libelle: string;
  postes: PosteDuPlanning[];
  absences: string[];
  postesEnSousEffectif: number;
}

/** Le planning d'un service pour la semaine qui contient `semaine` (n'importe quel jour de cette semaine). */
export async function lirePlanning(
  depot: Depot,
  demande: { service: string; semaine: string },
): Promise<Resultat<PlanningDeLaSemaine>> {
  if (!estUnJour(demande.semaine)) return invalide(`« ${demande.semaine} » n'est pas une date (AAAA-MM-JJ).`);
  const lundi = lundiDe(demande.semaine);
  const dimanche = ajouterJours(lundi, 6);
  const etat = await depot.chargerEtat(fenetre(lundi));
  const repere = trouverService(etat.services, demande.service);
  if ("introuvable" in repere) return introuvable(repere.introuvable);
  const leService = repere.trouve;

  const postes = calculerCouverture(etat, leService.id, lundi)
    .filter((c) => c.niveau !== "ferme")
    .map((c) => ({
      jour: c.poste.jour,
      creneau: c.poste.creneau,
      niveau: c.niveau,
      effectif: c.fonctions.map((f) => `${f.fonction} ${f.presents}/${f.requis}`).join(", "),
      agents: etat.affectations
        .filter((a) => a.serviceId === leService.id && a.jour === c.poste.jour && a.creneau === c.poste.creneau)
        .map((a) => agent(etat, a.agentId))
        .sort((a, b) => FONCTIONS.indexOf(a.fonction) - FONCTIONS.indexOf(b.fonction) || a.nom.localeCompare(b.nom, "fr"))
        .map((a) => `${nomComplet(a)} (${a.fonction})`),
    }));

  const absences = etat.absences
    .filter((a) => a.au >= lundi && a.du <= dimanche && agent(etat, a.agentId).serviceId === leService.id)
    .map((a) => `${nomComplet(agent(etat, a.agentId))} : absence ${formaterPeriode(a.du, a.au)}`);

  return {
    ok: true,
    service: leService.nom,
    semaine: lundi,
    libelle: `semaine ${formaterSemaine(lundi)}`,
    postes,
    absences,
    postesEnSousEffectif: postes.filter((p) => p.niveau === "incomplet" || p.niveau === "critique").length,
  };
}

export interface PosteEnSousEffectif {
  jour: string;
  creneau: Creneau;
  niveau: NiveauCouverture;
  /** Une phrase par fonction manquante : « Chirurgie 4e, vendredi 11 décembre, nuit : aucun IDE pour 1 requis. » */
  manques: string[];
}

function sousEffectifsDuService(etat: Etat, serviceId: string, lundi: string): PosteEnSousEffectif[] {
  return calculerCouverture(etat, serviceId, lundi)
    .filter((c) => c.manqueTotal > 0)
    .map((c) => ({
      jour: c.poste.jour,
      creneau: c.poste.creneau,
      niveau: c.niveau,
      manques: alertesDuPoste(etat, c.poste).map((a) => a.message),
    }));
}

export async function postesEnSousEffectif(
  depot: Depot,
  demande: { service: string; semaine: string },
): Promise<Resultat<{ service: string; semaine: string; libelle: string; postes: PosteEnSousEffectif[] }>> {
  if (!estUnJour(demande.semaine)) return invalide(`« ${demande.semaine} » n'est pas une date (AAAA-MM-JJ).`);
  const lundi = lundiDe(demande.semaine);
  const etat = await depot.chargerEtat(fenetre(lundi));
  const repere = trouverService(etat.services, demande.service);
  if ("introuvable" in repere) return introuvable(repere.introuvable);

  const postes = sousEffectifsDuService(etat, repere.trouve.id, lundi);
  return { ok: true, service: repere.trouve.nom, semaine: lundi, libelle: `semaine ${formaterSemaine(lundi)}`, postes };
}

export interface SousEffectifsDeLaSemaine {
  semaine: string;
  libelle: string;
  /** Un service demandé, ou tous quand aucun n'est précisé — y compris ceux où rien ne manque. */
  services: { service: string; postes: PosteEnSousEffectif[] }[];
  total: number;
}

/** Les postes sous leur minimum, pour un service ou pour toute la clinique. */
export async function sousEffectifsDeLaSemaine(
  depot: Depot,
  demande: { service?: string; semaine: string },
): Promise<Resultat<SousEffectifsDeLaSemaine>> {
  if (!estUnJour(demande.semaine)) return invalide(`« ${demande.semaine} » n'est pas une date (AAAA-MM-JJ).`);
  const lundi = lundiDe(demande.semaine);
  const etat = await depot.chargerEtat(fenetre(lundi));

  let concernes = etat.services;
  if (demande.service?.trim()) {
    const repere = trouverService(etat.services, demande.service);
    if ("introuvable" in repere) return introuvable(repere.introuvable);
    concernes = [repere.trouve];
  }
  const services = concernes.map((s) => ({ service: s.nom, postes: sousEffectifsDuService(etat, s.id, lundi) }));
  return {
    ok: true,
    semaine: lundi,
    libelle: `semaine ${formaterSemaine(lundi)}`,
    services,
    total: services.reduce((somme, s) => somme + s.postes.length, 0),
  };
}

export interface AgentDisponible {
  agent: string;
  id: string;
  fonction: Fonction;
  /** « 4 postes dont 1 nuit cette semaine » */
  charge: string;
}

export interface Disponibilite {
  poste: string;
  /** Ce qui manque sur ce poste, une phrase par fonction ; vide si le poste est complet. */
  manques: string[];
  /** Les agents que les règles autorisent, le moins chargé d'abord (le critère du générateur). */
  disponibles: AgentDisponible[];
  /** Les agents écartés, chacun avec la règle qui s'y oppose. */
  ecartes: { agent: string; fonction: Fonction; regle: string; motif: string }[];
}

/** Qui peut tenir ce poste ? Et qui ne le peut pas, et pourquoi. */
export async function agentsDisponiblesPour(
  depot: Depot,
  demande: { poste: PosteDemande & { service: string }; fonction?: string },
): Promise<Resultat<Disponibilite>> {
  const erreur = verifierJourEtCreneau(demande.poste.jour, demande.poste.creneau);
  if (erreur) return erreur;
  if (demande.fonction && !(FONCTIONS as readonly string[]).includes(demande.fonction)) {
    return invalide(`« ${demande.fonction} » n'est pas une fonction : IDE, AS ou ASH.`);
  }
  const etat = await depot.chargerEtat(fenetre(demande.poste.jour));
  const repere = trouverService(etat.services, demande.poste.service);
  if ("introuvable" in repere) return introuvable(repere.introuvable);

  const creneau = demande.poste.creneau as Creneau;
  const poste: Poste = { serviceId: repere.trouve.id, jour: demande.poste.jour, creneau };
  const { eligibles, ecartes } = agentsDisponibles(etat, poste, demande.fonction as Fonction | undefined);

  // Même ordre que le générateur, fonction par fonction : le premier est celui qu'il choisirait.
  const disponibles = FONCTIONS.flatMap((fonction) =>
    classerCandidats(
      eligibles.filter((e) => e.agent.fonction === fonction),
      creneau,
    ),
  ).map(({ agent: a, charge }) => ({
    agent: nomComplet(a),
    id: a.id,
    fonction: a.fonction,
    charge: `${pluriel(charge.postes, "poste", "postes")}${charge.nuits ? ` dont ${pluriel(charge.nuits, "nuit", "nuits")}` : ""} cette semaine`,
  }));

  return {
    ok: true,
    poste: libellePoste(etat, poste),
    manques: alertesDuPoste(etat, poste).map((a) => a.message),
    disponibles,
    ecartes: ecartes.map((e) => ({
      agent: nomComplet(e.agent),
      fonction: e.agent.fonction,
      regle: e.violations[0].regle,
      motif: e.violations[0].message,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Écritures                                                           */
/* ------------------------------------------------------------------ */

export interface Ecriture {
  /** La phrase écrite au journal. */
  message: string;
  /** Sous-effectifs créés par l'opération : elle est faite, mais signalée. */
  alertes: Violation[];
}

/** Affecter un agent à un poste. Refus motivé si une règle s'y oppose. */
export async function affecter(
  depot: Depot,
  demande: { agent: string; poste: PosteDemande; origine: Origine },
): Promise<Resultat<Ecriture & { affectation: Affectation }>> {
  const erreur = verifierJourEtCreneau(demande.poste.jour, demande.poste.creneau);
  if (erreur) return erreur;
  const laFenetre = fenetre(demande.poste.jour);
  const etat = await depot.chargerEtat(laFenetre);

  const repereAgent = trouverAgent(etat.agents, demande.agent);
  if ("introuvable" in repereAgent) return introuvable(repereAgent.introuvable);
  const lAgent = repereAgent.trouve;

  let serviceId = lAgent.serviceId;
  if (demande.poste.service) {
    const repereService = trouverService(etat.services, demande.poste.service);
    if ("introuvable" in repereService) return introuvable(repereService.introuvable);
    serviceId = repereService.trouve.id;
  }
  const poste: Poste = { serviceId, jour: demande.poste.jour, creneau: demande.poste.creneau as Creneau };

  const verdict = verifierAffectation(etat, { agentId: lAgent.id, poste });
  if (!verdict.autorise) return refuser(depot, demande.origine, verdict.violations, poste);

  let affectation: Affectation;
  try {
    [affectation] = await depot.ajouterAffectations([{ ...poste, agentId: lAgent.id, origine: demande.origine }]);
  } catch (conflit) {
    if (!(conflit instanceof ConflitDEcriture)) throw conflit;
    // Quelqu'un a écrit entre la lecture et l'écriture : les règles tranchent sur l'état frais.
    const frais = verifierAffectation(await depot.chargerEtat(laFenetre), { agentId: lAgent.id, poste });
    if (!frais.autorise) return refuser(depot, demande.origine, frais.violations, poste);
    throw conflit;
  }

  const message = `Affectation : ${nomComplet(lAgent)}, ${libellePoste(etat, poste)}.`;
  await depot.journaliser({ origine: demande.origine, type: "affectation", message, ...poste });
  return { ok: true, affectation, alertes: verdict.alertes, message };
}

/** Déplacer une affectation existante vers un autre poste. */
export async function deplacer(
  depot: Depot,
  demande: { affectationId: string; poste: PosteDemande; origine: Origine },
): Promise<Resultat<Ecriture & { affectation: Affectation }>> {
  const erreur = verifierJourEtCreneau(demande.poste.jour, demande.poste.creneau);
  if (erreur) return erreur;
  const depart = await depot.trouverAffectation(demande.affectationId);
  if (!depart) return introuvable("Cette affectation n'existe plus : le planning a changé entre-temps.");

  const laFenetre = fenetre(depart.jour, demande.poste.jour);
  const etat = await depot.chargerEtat(laFenetre);
  let serviceId = depart.serviceId;
  if (demande.poste.service) {
    const repereService = trouverService(etat.services, demande.poste.service);
    if ("introuvable" in repereService) return introuvable(repereService.introuvable);
    serviceId = repereService.trouve.id;
  }
  const poste: Poste = { serviceId, jour: demande.poste.jour, creneau: demande.poste.creneau as Creneau };
  const lAgent = agent(etat, depart.agentId);

  if (depart.serviceId === poste.serviceId && depart.jour === poste.jour && depart.creneau === poste.creneau) {
    return { ok: true, affectation: depart, alertes: [], message: `${nomComplet(lAgent)} est déjà sur ce poste.` };
  }

  const demandeDomaine = { agentId: depart.agentId, poste, deplaceDepuis: depart.id };
  const verdict = verifierAffectation(etat, demandeDomaine);
  if (!verdict.autorise) return refuser(depot, demande.origine, verdict.violations, poste);

  let affectation: Affectation;
  try {
    affectation = await depot.deplacerAffectation(depart.id, poste, demande.origine);
  } catch (conflit) {
    if (!(conflit instanceof ConflitDEcriture)) throw conflit;
    const frais = verifierAffectation(await depot.chargerEtat(laFenetre), demandeDomaine);
    if (!frais.autorise) return refuser(depot, demande.origine, frais.violations, poste);
    throw conflit;
  }

  const message = avecAlertes(
    `Déplacement : ${nomComplet(lAgent)}, du ${formaterJour(depart.jour)}, ${libelleCreneau(depart.creneau)}, au ${formaterJour(poste.jour)}, ${libelleCreneau(poste.creneau)}.`,
    verdict.alertes,
  );
  await depot.journaliser({ origine: demande.origine, type: "deplacement", message, ...poste });
  return { ok: true, affectation, alertes: verdict.alertes, message };
}

/** Retirer une affectation, désignée par son identifiant ou par l'agent et le jour. */
export async function retirer(
  depot: Depot,
  demande: ({ affectationId: string } | { agent: string; jour: string }) & { origine: Origine },
): Promise<Resultat<Ecriture & { posteLibere: Poste }>> {
  let cible: Affectation | null;
  let etat: Etat;

  if ("affectationId" in demande) {
    cible = await depot.trouverAffectation(demande.affectationId);
    if (!cible) return introuvable("Cette affectation n'existe plus : le planning a changé entre-temps.");
    etat = await depot.chargerEtat(fenetre(cible.jour));
  } else {
    if (!estUnJour(demande.jour)) return invalide(`« ${demande.jour} » n'est pas une date (AAAA-MM-JJ).`);
    etat = await depot.chargerEtat(fenetre(demande.jour));
    const repere = trouverAgent(etat.agents, demande.agent);
    if ("introuvable" in repere) return introuvable(repere.introuvable);
    const lAgent = repere.trouve;
    cible = etat.affectations.find((a) => a.agentId === lAgent.id && a.jour === demande.jour) ?? null;
    if (!cible) return introuvable(`${nomComplet(lAgent)} n'a pas de poste le ${formaterJour(demande.jour)}.`);
  }

  const alertes = alertesApresRetrait(etat, cible.id);
  await depot.supprimerAffectations([cible.id]);

  const posteLibere: Poste = { serviceId: cible.serviceId, jour: cible.jour, creneau: cible.creneau };
  const message = avecAlertes(
    `Retrait : ${nomComplet(agent(etat, cible.agentId))}, ${libellePoste(etat, posteLibere)}.`,
    alertes,
  );
  await depot.journaliser({ origine: demande.origine, type: "retrait", message, ...posteLibere });
  return { ok: true, posteLibere, alertes, message };
}

/** Déclarer une absence. Les postes de l'agent sur la période sont libérés. */
export async function declarerAbsence(
  depot: Depot,
  demande: { agent: string; du: string; au: string; motif?: string | null; origine: Origine },
): Promise<Resultat<Ecriture & { absence: Absence; postesLiberes: Poste[] }>> {
  for (const jour of [demande.du, demande.au]) {
    if (!estUnJour(jour)) return invalide(`« ${jour} » n'est pas une date (AAAA-MM-JJ).`);
  }
  if (demande.du > demande.au) return invalide("La fin de l'absence précède son début.");
  if (ecartEnJours(demande.du, demande.au) >= ABSENCE_MAXIMUM_JOURS) {
    return invalide(`Une absence ne dépasse pas ${ABSENCE_MAXIMUM_JOURS} jours dans cette démonstration.`);
  }

  const etat = await depot.chargerEtat(fenetre(demande.du, demande.au));
  const repere = trouverAgent(etat.agents, demande.agent);
  if ("introuvable" in repere) return introuvable(repere.introuvable);
  const lAgent = repere.trouve;

  const aLiberer = etat.affectations
    .filter((a) => a.agentId === lAgent.id && a.jour >= demande.du && a.jour <= demande.au)
    .sort((a, b) => a.jour.localeCompare(b.jour));

  // Les sous-effectifs se calculent poste après poste, sur l'état qui se vide.
  const alertes: Violation[] = [];
  let courant = etat;
  for (const affectation of aLiberer) {
    alertes.push(...alertesApresRetrait(courant, affectation.id));
    courant = { ...courant, affectations: courant.affectations.filter((a) => a.id !== affectation.id) };
  }

  // L'absence d'abord : dès cet instant, les règles refusent toute nouvelle affectation sur la période.
  const absence = await depot.ajouterAbsence({
    agentId: lAgent.id,
    du: demande.du,
    au: demande.au,
    motif: demande.motif?.trim() || null,
  });
  await depot.supprimerAffectations(aLiberer.map((a) => a.id));

  const postesLiberes = aLiberer.map(({ serviceId, jour, creneau }) => ({ serviceId, jour, creneau }));
  const liberes =
    aLiberer.length === 0
      ? "Aucun poste à libérer."
      : `${pluriel(aLiberer.length, "poste libéré", "postes libérés")} : ${aLiberer
          .map((a) => `${formaterJour(a.jour)}, ${libelleCreneau(a.creneau)}`)
          .join(" ; ")}.`;
  const message = avecAlertes(
    `Absence : ${nomComplet(lAgent)}, ${formaterPeriode(demande.du, demande.au)}. ${liberes}`,
    alertes,
  );
  await depot.journaliser({
    origine: demande.origine,
    type: "absence",
    message,
    serviceId: lAgent.serviceId,
    jour: postesLiberes[0]?.jour ?? demande.du,
    creneau: postesLiberes[0]?.creneau ?? null,
  });
  return { ok: true, absence, postesLiberes, alertes, message };
}

export interface Generation {
  service: string;
  semaine: string;
  message: string;
  affectationsCreees: number;
  /** Chaque affectation créée, avec la raison du choix de l'agent. */
  affectations: (Affectation & { agent: string })[];
  /** Les places restées vides, chacune avec son explication. */
  nonCouverts: BesoinNonCouvert[];
}

/** Compléter la semaine d'un service, sans rien écraser, et dire ce qui n'a pas pu être couvert. */
export async function genererSemaine(
  depot: Depot,
  demande: { service: string; semaine: string; origine: Origine },
): Promise<Resultat<Generation>> {
  if (!estUnJour(demande.semaine)) return invalide(`« ${demande.semaine} » n'est pas une date (AAAA-MM-JJ).`);
  const lundi = lundiDe(demande.semaine);
  const etat = await depot.chargerEtat(fenetre(lundi));
  const repere = trouverService(etat.services, demande.service);
  if ("introuvable" in repere) return introuvable(repere.introuvable);
  const leService = repere.trouve;

  const resultat = genererPlanning(etat, leService.id, lundi);

  let creees: Affectation[] = [];
  if (resultat.affectations.length > 0) {
    try {
      creees = await depot.ajouterAffectations(resultat.affectations.map((a) => ({ ...a, origine: "generateur" as const })));
    } catch (conflit) {
      if (!(conflit instanceof ConflitDEcriture)) throw conflit;
      return invalide("Le planning a changé pendant la génération. Relancez-la.");
    }
  }

  await depot.enregistrerRapport({
    serviceId: leService.id,
    semaine: lundi,
    affectationsCreees: creees.length,
    nonCouverts: resultat.nonCouverts,
  });

  const places = resultat.nonCouverts.reduce((total, besoin) => total + besoin.manque, 0);
  const message =
    `Génération : ${leService.nom}, semaine ${formaterSemaine(lundi)}. ` +
    `${creees.length === 0 ? "Aucune affectation à créer" : pluriel(creees.length, "affectation créée", "affectations créées")}, ` +
    `${places === 0 ? "tous les postes sont couverts" : pluriel(places, "place non couverte", "places non couvertes")}.`;
  await depot.journaliser({ origine: demande.origine, type: "generation", message, serviceId: leService.id, jour: lundi });

  return {
    ok: true,
    service: leService.nom,
    semaine: lundi,
    message,
    affectationsCreees: creees.length,
    affectations: creees.map((a) => ({ ...a, agent: nomComplet(agent(etat, a.agentId)) })),
    nonCouverts: resultat.nonCouverts,
  };
}

/** Recréer le jeu de démonstration, calé sur la date du jour. */
export async function reinitialiserDemo(
  depot: Depot,
  demande: { aujourdhui: string; origine: Origine },
): Promise<Resultat<{ message: string; affectations: number }>> {
  if (!estUnJour(demande.aujourdhui)) return invalide(`« ${demande.aujourdhui} » n'est pas une date (AAAA-MM-JJ).`);
  const { etat } = construireJeuDeDemo(demande.aujourdhui);
  await depot.remplacerTout(etat);
  const message = `Démonstration réinitialisée : données calées sur le ${formaterJour(demande.aujourdhui)}.`;
  await depot.journaliser({ origine: demande.origine, type: "reinitialisation", message });
  return { ok: true, message, affectations: etat.affectations.length };
}
