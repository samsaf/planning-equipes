/**
 * Ce que l'écran Couverture affiche : pour chaque service, chaque créneau et chaque jour,
 * le niveau de couverture calculé par le module de règles. Fonctions pures.
 */
import { joursDeLaSemaine, nomDuJour, quantieme } from "../../domaine/calendrier";
import { couvertureDuPoste, libelleCreneau, libelleHoraires } from "../../domaine/regles";
import {
  CRENEAUX,
  type CouverturePoste,
  type Creneau,
  type Etat,
  type NiveauCouverture,
  type Poste,
  type Service,
} from "../../domaine/types";

export interface CaseDeCouverture {
  poste: Poste;
  /** « service|jour|créneau », la même clé que sur l'écran Planning. */
  cle: string;
  niveau: NiveauCouverture;
  /** Ce qui est écrit dans la case : « Complet », « −1 IDE, −1 AS », « Fermé ». */
  texte: string;
  /** Pour les lecteurs d'écran et l'infobulle : « Chirurgie 4e, jeudi 10, après-midi : il manque 1 IDE ». */
  description: string;
  /** Le planning du service, ouvert sur cette case. */
  lien: string;
  /** Agents manquants sur ce poste, toutes fonctions confondues. */
  manque: number;
}

export interface LigneDeCouverture {
  creneau: Creneau;
  libelle: string;
  horaires: string;
  cases: CaseDeCouverture[];
}

export interface ServiceCouvert {
  service: Service;
  /** Postes sous leur effectif minimum cette semaine. */
  sousEffectifs: number;
  /** Agents manquants, toutes fonctions confondues. */
  placesManquantes: number;
  lignes: LigneDeCouverture[];
}

export interface ModeleCouverture {
  jours: { jour: string; abrege: string; quantieme: string; aujourdhui: boolean }[];
  services: ServiceCouvert[];
  sousEffectifs: number;
}

/** L'ancre d'une case dans l'adresse du planning : « 2026-12-10_apres_midi ». */
export const ancreDuPoste = (poste: Pick<Poste, "jour" | "creneau">): string => `${poste.jour}_${poste.creneau}`;

/** « −1 IDE, −1 AS » : ce qui manque, fonction par fonction. Une espace insécable tient chaque manque sur une ligne. */
export function manquesEnClair(couverture: CouverturePoste): string {
  return couverture.fonctions
    .filter((f) => f.manque > 0)
    .map((f) => `−${f.manque}\u00a0${f.fonction}`)
    .join(", ");
}

function texteDeLaCase(couverture: CouverturePoste): string {
  if (couverture.niveau === "ferme") return "Fermé";
  if (couverture.niveau === "complet") return "Complet";
  return manquesEnClair(couverture);
}

function descriptionDeLaCase(service: Service, couverture: CouverturePoste): string {
  const { poste } = couverture;
  const ou = `${service.nom}, ${nomDuJour(poste.jour)} ${quantieme(poste.jour)}, ${libelleCreneau(poste.creneau)}`;
  if (couverture.niveau === "ferme") return `${ou} : service fermé`;
  if (couverture.niveau === "complet") return `${ou} : effectif complet`;
  const manques = couverture.fonctions
    .filter((f) => f.manque > 0)
    .map((f) => (f.presents === 0 ? `aucun ${f.fonction} pour ${f.requis} requis` : `${f.presents} ${f.fonction} pour ${f.requis} requis`));
  return `${ou} : ${manques.join(", ")}`;
}

export function modeleDeLaCouverture(etat: Etat, lundi: string, aujourdhui: string): ModeleCouverture {
  const jours = joursDeLaSemaine(lundi);
  const services: ServiceCouvert[] = [...etat.services]
    .sort((a, b) => a.ordre - b.ordre)
    .map((service) => {
      const lignes: LigneDeCouverture[] = CRENEAUX.map((creneau) => ({
        creneau,
        libelle: libelleCreneau(creneau),
        horaires: libelleHoraires(creneau),
        cases: jours.map((jour) => {
          const poste: Poste = { serviceId: service.id, jour, creneau };
          const couverture = couvertureDuPoste(etat, poste);
          return {
            poste,
            cle: `${service.id}|${jour}|${creneau}`,
            niveau: couverture.niveau,
            texte: texteDeLaCase(couverture),
            description: descriptionDeLaCase(service, couverture),
            lien: `/planning/${service.id}/${lundi}#${ancreDuPoste(poste)}`,
            manque: couverture.manqueTotal,
          };
        }),
      }));
      const cases = lignes.flatMap((l) => l.cases);
      return {
        service,
        sousEffectifs: cases.filter((c) => c.niveau === "incomplet" || c.niveau === "critique").length,
        placesManquantes: cases.reduce((total, c) => total + c.manque, 0),
        lignes,
      };
    });

  return {
    jours: jours.map((jour) => ({
      jour,
      abrege: `${nomDuJour(jour).slice(0, 3)}.`,
      quantieme: quantieme(jour),
      aujourdhui: jour === aujourdhui,
    })),
    services,
    sousEffectifs: services.reduce((total, s) => total + s.sousEffectifs, 0),
  };
}
