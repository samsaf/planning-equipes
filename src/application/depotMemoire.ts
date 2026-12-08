/** Un dépôt en mémoire, pour tester les cas d'usage sans base de données. */
import type { Absence, Affectation, Etat, Origine, Poste } from "../domaine/types";
import {
  ConflitDEcriture,
  type Depot,
  type Fenetre,
  type NouvelEvenement,
  type NouvelleAbsence,
  type NouvelleAffectation,
  type RapportGeneration,
} from "./depot";

export class DepotMemoire implements Depot {
  etat: Etat;
  evenements: NouvelEvenement[] = [];
  rapports: RapportGeneration[] = [];
  private compteur = 0;

  constructor(etat: Etat) {
    this.etat = structuredClone(etat);
  }

  async chargerEtat({ du, au }: Fenetre): Promise<Etat> {
    return structuredClone({
      ...this.etat,
      affectations: this.etat.affectations.filter((a) => a.jour >= du && a.jour <= au),
      absences: this.etat.absences.filter((a) => a.au >= du && a.du <= au),
    });
  }

  async trouverAffectation(id: string): Promise<Affectation | null> {
    return structuredClone(this.etat.affectations.find((a) => a.id === id) ?? null);
  }

  private occupe(agentId: string, jour: string, saufId?: string): boolean {
    return this.etat.affectations.some((a) => a.agentId === agentId && a.jour === jour && a.id !== saufId);
  }

  async ajouterAffectations(lignes: NouvelleAffectation[]): Promise<Affectation[]> {
    const jours = new Set<string>();
    for (const l of lignes) {
      const cle = `${l.agentId}@${l.jour}`;
      if (this.occupe(l.agentId, l.jour) || jours.has(cle)) throw new ConflitDEcriture();
      jours.add(cle);
    }
    const creees = lignes.map((l) => ({ ...l, id: `mem-${++this.compteur}` }));
    this.etat.affectations.push(...creees);
    return structuredClone(creees);
  }

  async deplacerAffectation(id: string, poste: Poste, origine: Origine): Promise<Affectation> {
    const affectation = this.etat.affectations.find((a) => a.id === id);
    if (!affectation) throw new Error(`Affectation ${id} introuvable.`);
    if (this.occupe(affectation.agentId, poste.jour, id)) throw new ConflitDEcriture();
    Object.assign(affectation, { ...poste, origine, explication: null });
    return structuredClone(affectation);
  }

  async supprimerAffectations(ids: string[]): Promise<void> {
    this.etat.affectations = this.etat.affectations.filter((a) => !ids.includes(a.id));
  }

  async ajouterAbsence(absence: NouvelleAbsence): Promise<Absence> {
    const creee = { ...absence, id: `mem-${++this.compteur}` };
    this.etat.absences.push(creee);
    return structuredClone(creee);
  }

  async enregistrerRapport(rapport: RapportGeneration): Promise<void> {
    this.rapports.push(structuredClone(rapport));
  }

  async journaliser(evenement: NouvelEvenement): Promise<void> {
    this.evenements.push(evenement);
  }

  async remplacerTout(etat: Etat): Promise<void> {
    this.etat = structuredClone(etat);
    this.evenements = [];
    this.rapports = [];
  }
}
