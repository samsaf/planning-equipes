/**
 * Ce que l'écran Planning affiche, calculé à partir de l'état. Fonctions pures :
 * la couverture et la charge viennent du module de règles, rien n'est recalculé ici.
 */
import { ajouterJours, formaterPeriode, joursDeLaSemaine, nomDuJour, quantieme } from "../../domaine/calendrier";
import { chargeSemaine, couvertureDuPoste, libelleCreneau, libelleHoraires } from "../../domaine/regles";
import {
  CRENEAUX,
  FONCTIONS,
  type Absence,
  type Affectation,
  type Agent,
  type Charge,
  type Creneau,
  type Etat,
  type Fonction,
  type NiveauCouverture,
  type Poste,
} from "../../domaine/types";

export const clePoste = (poste: Poste): string => `${poste.serviceId}|${poste.jour}|${poste.creneau}`;

export interface AgentEnPoste {
  affectation: Affectation;
  agent: Agent;
}

export interface GroupeFonction {
  fonction: Fonction;
  /** 0 quand la fonction n'est pas requise sur ce poste. */
  requis: number;
  presents: number;
  manque: number;
  agents: AgentEnPoste[];
}

export interface CaseDuPlanning {
  poste: Poste;
  cle: string;
  niveau: NiveauCouverture;
  groupes: GroupeFonction[];
}

export interface JourDeGrille {
  jour: string;
  /** « lun. » */
  abrege: string;
  /** « 7 », « 1er » */
  quantieme: string;
  aujourdhui: boolean;
}

export interface LigneDeGrille {
  creneau: Creneau;
  libelle: string;
  horaires: string;
  cases: CaseDuPlanning[];
}

export interface MembreEquipe {
  agent: Agent;
  charge: Charge;
  /** « 4 postes, dont 1 nuit » */
  chargeEnClair: string;
  /** « Absence du mercredi 9 au vendredi 11 décembre », si elle touche la semaine. */
  absence?: string;
}

export interface ModelePlanning {
  jours: JourDeGrille[];
  lignes: LigneDeGrille[];
  equipe: { fonction: Fonction; membres: MembreEquipe[] }[];
  /** Nombre de postes sous leur effectif minimum cette semaine. */
  sousEffectifs: number;
}

const parNom = (a: Agent, b: Agent) => a.nom.localeCompare(b.nom, "fr") || a.prenom.localeCompare(b.prenom, "fr");

/** « 4 postes, dont 1 nuit », « 1 poste », « Aucun poste ». */
export function chargeEnClair({ postes, nuits }: Charge): string {
  if (postes === 0) return "Aucun poste";
  const base = `${postes} poste${postes > 1 ? "s" : ""}`;
  return nuits > 0 ? `${base}, dont ${nuits} nuit${nuits > 1 ? "s" : ""}` : base;
}

/** « IDE 1/2 » quand la fonction est requise, « ASH 1 » sinon. */
export function compteur({ fonction, requis, presents }: Pick<GroupeFonction, "fonction" | "requis" | "presents">): string {
  return requis > 0 ? `${fonction} ${presents}/${requis}` : `${fonction} ${presents}`;
}

function caseDuPlanning(etat: Etat, agents: Map<string, Agent>, poste: Poste): CaseDuPlanning {
  const couverture = couvertureDuPoste(etat, poste);
  const enPoste: AgentEnPoste[] = etat.affectations
    .filter((a) => a.serviceId === poste.serviceId && a.jour === poste.jour && a.creneau === poste.creneau)
    .flatMap((affectation) => {
      const agent = agents.get(affectation.agentId);
      return agent ? [{ affectation, agent }] : [];
    })
    .sort((a, b) => parNom(a.agent, b.agent));

  const groupes: GroupeFonction[] = FONCTIONS.flatMap((fonction) => {
    const ligne = couverture.fonctions.find((f) => f.fonction === fonction);
    const membres = enPoste.filter((e) => e.agent.fonction === fonction);
    if (!ligne && membres.length === 0) return [];
    return [
      {
        fonction,
        requis: ligne?.requis ?? 0,
        presents: membres.length,
        manque: ligne?.manque ?? 0,
        agents: membres,
      },
    ];
  });
  return { poste, cle: clePoste(poste), niveau: couverture.niveau, groupes };
}

function absenceDeLaSemaine(absences: Absence[], agentId: string, lundi: string): string | undefined {
  const dimanche = ajouterJours(lundi, 6);
  const absence = absences
    .filter((a) => a.agentId === agentId && a.du <= dimanche && a.au >= lundi)
    .sort((a, b) => a.du.localeCompare(b.du))[0];
  return absence ? `Absence ${formaterPeriode(absence.du, absence.au)}` : undefined;
}

export function modeleDuPlanning(etat: Etat, serviceId: string, lundi: string, aujourdhui: string): ModelePlanning {
  const agents = new Map(etat.agents.map((a) => [a.id, a]));
  const jours = joursDeLaSemaine(lundi);

  const lignes: LigneDeGrille[] = CRENEAUX.map((creneau) => ({
    creneau,
    libelle: libelleCreneau(creneau),
    horaires: libelleHoraires(creneau),
    cases: jours.map((jour) => caseDuPlanning(etat, agents, { serviceId, jour, creneau })),
  }));

  const duService = etat.agents.filter((a) => a.serviceId === serviceId).sort(parNom);
  const equipe = FONCTIONS.map((fonction) => ({
    fonction,
    membres: duService
      .filter((a) => a.fonction === fonction)
      .map((agent) => {
        const charge = chargeSemaine(etat, agent.id, lundi);
        return {
          agent,
          charge,
          chargeEnClair: chargeEnClair(charge),
          absence: absenceDeLaSemaine(etat.absences, agent.id, lundi),
        };
      }),
  })).filter((groupe) => groupe.membres.length > 0);

  return {
    jours: jours.map((jour) => ({
      jour,
      abrege: `${nomDuJour(jour).slice(0, 3)}.`,
      quantieme: quantieme(jour),
      aujourdhui: jour === aujourdhui,
    })),
    lignes,
    equipe,
    sousEffectifs: lignes
      .flatMap((l) => l.cases)
      .filter((c) => c.niveau === "incomplet" || c.niveau === "critique").length,
  };
}

/** « M. DUPONT » : le nom tel qu'il tient dans une case étroite. */
export function nomAbrege(agent: Agent): string {
  const initiales = agent.prenom
    .split(/([\s-]+)/)
    .map((morceau) => (/^[\s-]+$/.test(morceau) ? morceau.trim() : `${morceau.charAt(0).toUpperCase()}.`))
    .join("");
  return `${initiales} ${agent.nom.toUpperCase()}`;
}
