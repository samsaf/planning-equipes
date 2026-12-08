// Applique base/schema.sql à la base désignée par DATABASE_URL_UNPOOLED (ou DATABASE_URL).
// Rejouable sans risque. Usage : npm run base:schema
import { readFileSync } from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquante : renseignez .env.local (voir .env.example).");
  process.exit(1);
}

// TLS avec vérification complète du certificat, écrit en toutes lettres.
const adresse = new URL(url.trim().replace(/^"(.*)"$/, "$1"));
adresse.searchParams.set("sslmode", "verify-full");

const client = new pg.Client({ connectionString: adresse.toString() });
await client.connect();
try {
  await client.query(readFileSync(new URL("../base/schema.sql", import.meta.url), "utf8"));
  const { rows } = await client.query(
    "select table_name from information_schema.tables where table_schema = current_schema() order by table_name",
  );
  console.log(`Schéma appliqué. Tables : ${rows.map((r) => r.table_name).join(", ")}.`);
} finally {
  await client.end();
}
