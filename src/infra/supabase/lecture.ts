/**
 * Lecture de l'état du planning. Sert au serveur (clé de service) comme au
 * navigateur (clé publique, lecture seule) : même requêtes, même résultat.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Fenetre } from "../../application/depot";
import type { Etat } from "../../domaine/types";
import {
  COLONNES_ABSENCE,
  COLONNES_AFFECTATION,
  versAbsence,
  versAffectation,
  versAgent,
  versEffectif,
  versService,
  type LigneAbsence,
  type LigneAffectation,
  type LigneAgent,
  type LigneEffectif,
  type LigneService,
} from "./lignes";

/** Supabase rend au plus 1000 lignes par requête : on lit page par page. */
const PAGE = 1000;

interface Reponse<T> {
  data: T[] | null;
  error: { message: string; code?: string } | null;
}

export class ErreurDeStockage extends Error {
  constructor(operation: string, detail: string) {
    super(`Supabase (${operation}) : ${detail}`);
    this.name = "ErreurDeStockage";
  }
}

export async function toutesLesLignes<T>(
  operation: string,
  page: (de: number, a: number) => PromiseLike<Reponse<T>>,
): Promise<T[]> {
  const lignes: T[] = [];
  for (let de = 0; ; de += PAGE) {
    const { data, error } = await page(de, de + PAGE - 1);
    if (error) throw new ErreurDeStockage(operation, error.message);
    lignes.push(...(data ?? []));
    if (!data || data.length < PAGE) return lignes;
  }
}

/** Services, effectifs et agents en entier ; affectations et absences de la fenêtre. */
export async function lireEtat(client: SupabaseClient, { du, au }: Fenetre): Promise<Etat> {
  const [services, effectifs, agents, affectations, absences] = await Promise.all([
    toutesLesLignes<LigneService>("services", (de, a) =>
      client.from("services").select("id, nom, ordre, jours_ouverts").order("ordre").range(de, a),
    ),
    toutesLesLignes<LigneEffectif>("effectifs", (de, a) =>
      client
        .from("effectifs_minimum")
        .select("service_id, creneau, fonction, minimum")
        .order("service_id")
        .order("creneau")
        .order("fonction")
        .range(de, a),
    ),
    toutesLesLignes<LigneAgent>("agents", (de, a) =>
      client.from("agents").select("id, prenom, nom, fonction, service_id").order("id").range(de, a),
    ),
    toutesLesLignes<LigneAffectation>("affectations", (de, a) =>
      client
        .from("affectations")
        .select(COLONNES_AFFECTATION)
        .gte("jour", du)
        .lte("jour", au)
        .order("jour")
        .order("id")
        .range(de, a),
    ),
    toutesLesLignes<LigneAbsence>("absences", (de, a) =>
      client.from("absences").select(COLONNES_ABSENCE).lte("du", au).gte("au", du).order("du").order("id").range(de, a),
    ),
  ]);
  return {
    services: services.map(versService),
    effectifs: effectifs.map(versEffectif),
    agents: agents.map(versAgent),
    affectations: affectations.map(versAffectation),
    absences: absences.map(versAbsence),
  };
}
