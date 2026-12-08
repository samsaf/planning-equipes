/**
 * Le dépôt, côté Postgres (Neon). Aucune règle métier ici : on lit, on écrit, on journalise.
 * À n'instancier qu'avec la connexion du serveur (voir serveur.ts).
 *
 * Chaque écriture fait avancer `version_planning` dans la même transaction (déclencheurs du
 * schéma) : c'est ce numéro que les écrans ouverts surveillent pour se mettre à jour.
 */
import type { Pool, PoolClient } from "pg";
import {
  ConflitDEcriture,
  NOMBRE_DE_RAPPORTS,
  TAILLE_DU_JOURNAL,
  type Depot,
  type Fenetre,
  type Instantane,
  type NouvelEvenement,
  type NouvelleAbsence,
  type NouvelleAffectation,
  type RapportGeneration,
} from "../../application/depot";
import type { Absence, Affectation, Etat, Origine, Poste } from "../../domaine/types";
import {
  depuisAgent,
  depuisEffectif,
  depuisService,
  versAbsence,
  versAffectation,
  versAgent,
  versEffectif,
  versEvenement,
  versRapport,
  versService,
  type LigneAbsence,
  type LigneAffectation,
  type LigneAgent,
  type LigneEffectif,
  type LigneEvenement,
  type LigneRapport,
  type LigneService,
} from "./lignes";

/** Contrainte d'unicité violée : un agent a déjà un poste ce jour-là. */
const DOUBLON = "23505";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ErreurDeStockage extends Error {
  constructor(operation: string, detail: string) {
    super(`Base de données (${operation}) : ${detail}`);
    this.name = "ErreurDeStockage";
  }
}

/** Ce qu'il faut pour envoyer une requête : la réserve de connexions, ou une connexion en transaction. */
type Executant = Pick<Pool | PoolClient, "query">;

interface LignesDeLEtat {
  services: LigneService[];
  effectifs: LigneEffectif[];
  agents: LigneAgent[];
  affectations: LigneAffectation[];
  absences: LigneAbsence[];
}

interface LignesDeLInstantane extends LignesDeLEtat {
  version: number;
  journal: LigneEvenement[];
  rapports: LigneRapport[];
}

// Les dates sortent en texte « AAAA-MM-JJ » : jamais d'objet Date, jamais de fuseau.
const AFFECTATION = "id, agent_id, service_id, jour::text as jour, creneau, origine, explication";
const ABSENCE = "id, agent_id, du::text as du, au::text as au, motif";

/** L'état en un seul aller-retour. $1 et $2 : la fenêtre. Les dates sortent du JSON en « AAAA-MM-JJ ». */
const CHAMPS_DE_L_ETAT = `
  'services', (select coalesce(json_agg(s order by s.ordre), '[]'::json)
    from (select id, nom, ordre, jours_ouverts from services) s),
  'effectifs', (select coalesce(json_agg(e order by e.service_id, e.creneau, e.fonction), '[]'::json)
    from (select service_id, creneau, fonction, minimum from effectifs_minimum) e),
  'agents', (select coalesce(json_agg(a order by a.id), '[]'::json)
    from (select id, prenom, nom, fonction, service_id from agents) a),
  'affectations', (select coalesce(json_agg(a order by a.jour, a.id), '[]'::json)
    from (select id, agent_id, service_id, jour, creneau, origine, explication
          from affectations where jour between $1::date and $2::date) a),
  'absences', (select coalesce(json_agg(a order by a.du, a.id), '[]'::json)
    from (select id, agent_id, du, au, motif from absences where du <= $2::date and au >= $1::date) a)`;

const LIRE_L_ETAT = `select json_build_object(${CHAMPS_DE_L_ETAT}) as lu`;

const LIRE_L_INSTANTANE = `select json_build_object(
  'version', (select numero from version_planning),
  ${CHAMPS_DE_L_ETAT},
  'journal', (select coalesce(json_agg(e order by e.cree_le desc), '[]'::json)
    from (select id, cree_le, origine, type, message, service_id, jour, creneau
          from evenements order by cree_le desc limit ${TAILLE_DU_JOURNAL}) e),
  'rapports', (select coalesce(json_agg(r order by r.cree_le desc), '[]'::json)
    from (select id, service_id, semaine, affectations_creees, non_couverts, cree_le
          from rapports_generation where semaine between $1::date and $2::date
          order by cree_le desc limit ${NOMBRE_DE_RAPPORTS}) r)
) as lu`;

const INSERER_DES_AFFECTATIONS = `
  insert into affectations (agent_id, service_id, jour, creneau, origine, explication)
  select agent_id, service_id, jour, creneau, origine, explication
  from json_to_recordset($1::json)
    as l(agent_id text, service_id text, jour date, creneau creneau, origine origine, explication text)
  returning ${AFFECTATION}`;

const versEtat = (lu: LignesDeLEtat): Etat => ({
  services: lu.services.map(versService),
  effectifs: lu.effectifs.map(versEffectif),
  agents: lu.agents.map(versAgent),
  affectations: lu.affectations.map(versAffectation),
  absences: lu.absences.map(versAbsence),
});

const ligneAInserer = (l: NouvelleAffectation) => ({
  agent_id: l.agentId,
  service_id: l.serviceId,
  jour: l.jour,
  creneau: l.creneau,
  origine: l.origine,
  explication: l.explication ?? null,
});

export class DepotPostgres implements Depot {
  constructor(private readonly base: Pool) {}

  /** Envoie une requête ; traduit le doublon en conflit d'écriture, le reste en erreur de stockage. */
  private async lancer<T>(operation: string, sql: string, valeurs: unknown[] = [], sur: Executant = this.base): Promise<T[]> {
    try {
      const { rows } = await sur.query(sql, valeurs);
      return rows as T[];
    } catch (erreur) {
      if ((erreur as { code?: string }).code === DOUBLON) throw new ConflitDEcriture();
      throw new ErreurDeStockage(operation, erreur instanceof Error ? erreur.message : String(erreur));
    }
  }

  async version(): Promise<number> {
    const [ligne] = await this.lancer<{ numero: string }>("version", "select numero from version_planning");
    return Number(ligne?.numero ?? 0);
  }

  async chargerEtat({ du, au }: Fenetre): Promise<Etat> {
    const [{ lu }] = await this.lancer<{ lu: LignesDeLEtat }>("lecture de l'état", LIRE_L_ETAT, [du, au]);
    return versEtat(lu);
  }

  async lireInstantane({ du, au }: Fenetre): Promise<Instantane> {
    const [{ lu }] = await this.lancer<{ lu: LignesDeLInstantane }>("lecture de l'écran", LIRE_L_INSTANTANE, [du, au]);
    return {
      version: Number(lu.version ?? 0),
      etat: versEtat(lu),
      journal: lu.journal.map(versEvenement),
      rapports: lu.rapports.map(versRapport),
    };
  }

  async trouverAffectation(id: string): Promise<Affectation | null> {
    if (!UUID.test(id)) return null;
    const [ligne] = await this.lancer<LigneAffectation>(
      "affectation",
      `select ${AFFECTATION} from affectations where id = $1`,
      [id],
    );
    return ligne ? versAffectation(ligne) : null;
  }

  /** Un seul ordre SQL : tout le lot est écrit, ou rien. */
  async ajouterAffectations(lignes: NouvelleAffectation[], sur: Executant = this.base): Promise<Affectation[]> {
    if (lignes.length === 0) return [];
    const creees = await this.lancer<LigneAffectation>(
      "ajout d'affectations",
      INSERER_DES_AFFECTATIONS,
      [JSON.stringify(lignes.map(ligneAInserer))],
      sur,
    );
    return creees.map(versAffectation);
  }

  async deplacerAffectation(id: string, poste: Poste, origine: Origine): Promise<Affectation> {
    const [ligne] = UUID.test(id)
      ? await this.lancer<LigneAffectation>(
          "déplacement",
          `update affectations set service_id = $2, jour = $3::date, creneau = $4, origine = $5, explication = null
           where id = $1 returning ${AFFECTATION}`,
          [id, poste.serviceId, poste.jour, poste.creneau, origine],
        )
      : [];
    if (!ligne) throw new ErreurDeStockage("déplacement", `affectation ${id} introuvable`);
    return versAffectation(ligne);
  }

  async supprimerAffectations(ids: string[]): Promise<void> {
    const connus = ids.filter((id) => UUID.test(id));
    if (connus.length === 0) return;
    await this.lancer("suppression d'affectations", "delete from affectations where id = any($1::uuid[])", [connus]);
  }

  async ajouterAbsence(absence: NouvelleAbsence): Promise<Absence> {
    const [ligne] = await this.lancer<LigneAbsence>(
      "absence",
      `insert into absences (agent_id, du, au, motif) values ($1, $2::date, $3::date, $4) returning ${ABSENCE}`,
      [absence.agentId, absence.du, absence.au, absence.motif ?? null],
    );
    return versAbsence(ligne);
  }

  async enregistrerRapport(rapport: RapportGeneration): Promise<void> {
    await this.lancer(
      "rapport de génération",
      `insert into rapports_generation (service_id, semaine, affectations_creees, non_couverts)
       values ($1, $2::date, $3, $4::jsonb)`,
      [rapport.serviceId, rapport.semaine, rapport.affectationsCreees, JSON.stringify(rapport.nonCouverts)],
    );
  }

  async journaliser(evenement: NouvelEvenement): Promise<void> {
    await this.lancer(
      "journal",
      `insert into evenements (origine, type, message, service_id, jour, creneau)
       values ($1, $2, $3, $4, $5::date, $6)`,
      [
        evenement.origine,
        evenement.type,
        evenement.message,
        evenement.serviceId ?? null,
        evenement.jour ?? null,
        evenement.creneau ?? null,
      ],
    );
  }

  /** Une seule transaction : les écrans ouverts passent de l'ancien planning au nouveau, sans état intermédiaire. */
  async remplacerTout(etat: Etat): Promise<void> {
    let connexion: PoolClient;
    try {
      connexion = await this.base.connect();
    } catch (erreur) {
      throw new ErreurDeStockage("réinitialisation", erreur instanceof Error ? erreur.message : String(erreur));
    }
    const lancer = <T>(operation: string, sql: string, valeurs: unknown[] = []) =>
      this.lancer<T>(operation, sql, valeurs, connexion);
    try {
      await lancer("réinitialisation", "begin");

      // 1. Vider ce qui change pendant une démonstration.
      for (const table of ["affectations", "absences", "rapports_generation", "evenements"]) {
        await lancer(`vidage de ${table}`, `delete from ${table}`);
      }

      // 2. Le référentiel ne bouge pas d'une réinitialisation à l'autre : on le remet d'aplomb.
      await lancer(
        "services",
        `insert into services (id, nom, ordre, jours_ouverts)
         select id, nom, ordre, jours_ouverts
         from json_to_recordset($1::json) as l(id text, nom text, ordre integer, jours_ouverts integer[])
         on conflict (id) do update set nom = excluded.nom, ordre = excluded.ordre, jours_ouverts = excluded.jours_ouverts`,
        [JSON.stringify(etat.services.map(depuisService))],
      );
      await lancer(
        "effectifs",
        `insert into effectifs_minimum (service_id, creneau, fonction, minimum)
         select service_id, creneau, fonction, minimum
         from json_to_recordset($1::json) as l(service_id text, creneau creneau, fonction fonction, minimum integer)
         on conflict (service_id, creneau, fonction) do update set minimum = excluded.minimum`,
        [JSON.stringify(etat.effectifs.map(depuisEffectif))],
      );
      await lancer(
        "agents",
        `insert into agents (id, prenom, nom, fonction, service_id)
         select id, prenom, nom, fonction, service_id
         from json_to_recordset($1::json) as l(id text, prenom text, nom text, fonction fonction, service_id text)
         on conflict (id) do update set prenom = excluded.prenom, nom = excluded.nom,
           fonction = excluded.fonction, service_id = excluded.service_id`,
        [JSON.stringify(etat.agents.map(depuisAgent))],
      );

      // 3. Recharger absences et affectations.
      if (etat.absences.length > 0) {
        await lancer(
          "absences",
          `insert into absences (agent_id, du, au, motif)
           select agent_id, du, au, motif
           from json_to_recordset($1::json) as l(agent_id text, du date, au date, motif text)`,
          [JSON.stringify(etat.absences.map((a) => ({ agent_id: a.agentId, du: a.du, au: a.au, motif: a.motif ?? null })))],
        );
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
        connexion,
      );

      await lancer("réinitialisation", "commit");
    } catch (erreur) {
      await connexion.query("rollback").catch(() => undefined);
      throw erreur;
    } finally {
      connexion.release();
    }
  }
}
