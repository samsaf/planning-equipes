/**
 * Le dépôt, côté Supabase. Aucune règle métier ici : on lit, on écrit, on journalise.
 * À n'instancier qu'avec le client serveur (voir serveur.ts).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ConflitDEcriture,
  type Depot,
  type Fenetre,
  type NouvelEvenement,
  type NouvelleAbsence,
  type NouvelleAffectation,
  type RapportGeneration,
} from "../../application/depot";
import type { Absence, Affectation, Etat, Origine, Poste } from "../../domaine/types";
import { ErreurDeStockage, lireEtat, toutesLesLignes } from "./lecture";
import {
  COLONNES_ABSENCE,
  COLONNES_AFFECTATION,
  depuisAgent,
  depuisEffectif,
  depuisService,
  enPaquets,
  versAbsence,
  versAffectation,
  type LigneAbsence,
  type LigneAffectation,
} from "./lignes";

/** Contrainte d'unicité violée : un agent a déjà un poste ce jour-là. */
const DOUBLON = "23505";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Chaque ligne écrite devient un message temps réel. Les écritures en masse
 * (génération, réinitialisation) partent par petits paquets espacés, pour rester
 * sous le débit du temps réel : l'écran se remplit jour après jour, sans rien perdre.
 */
const PAQUET = 24;
const PAUSE_MS = 250;
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

type Erreur = { message: string; code?: string } | null;

function verifier(operation: string, error: Erreur): void {
  if (!error) return;
  if (error.code === DOUBLON) throw new ConflitDEcriture();
  throw new ErreurDeStockage(operation, error.message);
}

export class DepotSupabase implements Depot {
  constructor(private readonly client: SupabaseClient) {}

  chargerEtat(fenetre: Fenetre): Promise<Etat> {
    return lireEtat(this.client, fenetre);
  }

  async trouverAffectation(id: string): Promise<Affectation | null> {
    if (!UUID.test(id)) return null;
    const { data, error } = await this.client
      .from("affectations")
      .select(COLONNES_AFFECTATION)
      .eq("id", id)
      .maybeSingle<LigneAffectation>();
    verifier("affectation", error);
    return data ? versAffectation(data) : null;
  }

  async ajouterAffectations(lignes: NouvelleAffectation[]): Promise<Affectation[]> {
    const creees: Affectation[] = [];
    const paquets = enPaquets(lignes, PAQUET);
    for (const [rang, paquet] of paquets.entries()) {
      if (rang > 0) await pause();
      const { data, error } = await this.client
        .from("affectations")
        .insert(
          paquet.map((l) => ({
            agent_id: l.agentId,
            service_id: l.serviceId,
            jour: l.jour,
            creneau: l.creneau,
            origine: l.origine,
            explication: l.explication ?? null,
          })),
        )
        .select(COLONNES_AFFECTATION)
        .returns<LigneAffectation[]>();
      verifier("ajout d'affectations", error);
      creees.push(...(data ?? []).map(versAffectation));
    }
    return creees;
  }

  async deplacerAffectation(id: string, poste: Poste, origine: Origine): Promise<Affectation> {
    const { data, error } = await this.client
      .from("affectations")
      .update({ service_id: poste.serviceId, jour: poste.jour, creneau: poste.creneau, origine, explication: null })
      .eq("id", id)
      .select(COLONNES_AFFECTATION)
      .maybeSingle<LigneAffectation>();
    verifier("déplacement", error);
    if (!data) throw new ErreurDeStockage("déplacement", `affectation ${id} introuvable`);
    return versAffectation(data);
  }

  async supprimerAffectations(ids: string[]): Promise<void> {
    await this.supprimerParPaquets("affectations", ids);
  }

  async ajouterAbsence(absence: NouvelleAbsence): Promise<Absence> {
    const { data, error } = await this.client
      .from("absences")
      .insert({ agent_id: absence.agentId, du: absence.du, au: absence.au, motif: absence.motif ?? null })
      .select(COLONNES_ABSENCE)
      .single<LigneAbsence>();
    verifier("absence", error);
    return versAbsence(data as LigneAbsence);
  }

  async enregistrerRapport(rapport: RapportGeneration): Promise<void> {
    const { error } = await this.client.from("rapports_generation").insert({
      service_id: rapport.serviceId,
      semaine: rapport.semaine,
      affectations_creees: rapport.affectationsCreees,
      non_couverts: rapport.nonCouverts,
    });
    verifier("rapport de génération", error);
  }

  async journaliser(evenement: NouvelEvenement): Promise<void> {
    const { error } = await this.client.from("evenements").insert({
      origine: evenement.origine,
      type: evenement.type,
      message: evenement.message,
      service_id: evenement.serviceId ?? null,
      jour: evenement.jour ?? null,
      creneau: evenement.creneau ?? null,
    });
    verifier("journal", error);
  }

  async remplacerTout(etat: Etat): Promise<void> {
    // 1. Vider ce qui change pendant une démonstration.
    for (const table of ["affectations", "absences", "rapports_generation", "evenements"] as const) {
      const lignes = await toutesLesLignes<{ id: string }>(table, (de, a) =>
        this.client.from(table).select("id").order("id").range(de, a),
      );
      await this.supprimerParPaquets(
        table,
        lignes.map((l) => l.id),
      );
    }

    // 2. Le référentiel ne bouge pas d'une réinitialisation à l'autre : on le remet d'aplomb.
    const referentiel = [
      ["services", etat.services.map(depuisService), "id"],
      ["effectifs_minimum", etat.effectifs.map(depuisEffectif), "service_id,creneau,fonction"],
      ["agents", etat.agents.map(depuisAgent), "id"],
    ] as const;
    for (const [table, lignes, cle] of referentiel) {
      const { error } = await this.client.from(table).upsert([...lignes], { onConflict: cle });
      verifier(table, error);
    }

    // 3. Recharger absences et affectations.
    if (etat.absences.length > 0) {
      const { error } = await this.client
        .from("absences")
        .insert(etat.absences.map((a) => ({ agent_id: a.agentId, du: a.du, au: a.au, motif: a.motif ?? null })));
      verifier("absences", error);
    }
    await this.ajouterAffectations(
      etat.affectations.map((a) => ({
        agentId: a.agentId,
        serviceId: a.serviceId,
        jour: a.jour,
        creneau: a.creneau,
        origine: a.origine ?? "interface",
        explication: a.explication ?? null,
      })),
    );
  }

  private async supprimerParPaquets(table: string, ids: string[]): Promise<void> {
    for (const [rang, paquet] of enPaquets(ids, PAQUET).entries()) {
      if (rang > 0) await pause();
      const { error } = await this.client.from(table).delete().in("id", paquet);
      verifier(`suppression dans ${table}`, error);
    }
  }
}
