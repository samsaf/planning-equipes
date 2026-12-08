/**
 * Le contrat du dépôt, joué sur un vrai Postgres.
 *
 * Désactivé par défaut : `npm test` ne touche jamais à une base. Pour le lancer,
 * `npm run test:base` fournit BASE_DE_TEST_URL (la connexion directe, sans réserve).
 * Les tests travaillent dans un schéma à part, `contrat_test`, créé puis supprimé :
 * les tables de l'application ne sont ni lues ni modifiées.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { afterAll, beforeAll } from "vitest";
import { contratDuDepot } from "../../application/contratDepot";
import { connexionVerifiee } from "./connexion";
import { DepotPostgres } from "./depotPostgres";

const url = process.env.BASE_DE_TEST_URL;
const SCHEMA_DE_TEST = "contrat_test";
const schemaSql = readFileSync(fileURLToPath(new URL("../../../base/schema.sql", import.meta.url)), "utf8");

let base: Pool | undefined;

beforeAll(async () => {
  if (!url) return;
  base = new Pool({ connectionString: connexionVerifiee(url), options: `-c search_path=${SCHEMA_DE_TEST}`, max: 2 });
  await base.query(`drop schema if exists ${SCHEMA_DE_TEST} cascade; create schema ${SCHEMA_DE_TEST}`);
  await base.query(schemaSql);
}, 30_000);

afterAll(async () => {
  if (!base) return;
  await base.query(`drop schema if exists ${SCHEMA_DE_TEST} cascade`);
  await base.end();
}, 30_000);

contratDuDepot("Postgres", async () => new DepotPostgres(base as Pool), { actif: Boolean(url), delaiMs: 30_000 });
