// Joue le contrat du dépôt sur un vrai Postgres, dans le schéma jetable `contrat_test`.
// Usage : npm run test:base
import { spawnSync } from "node:child_process";

const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) {
  console.error("DATABASE_URL_UNPOOLED manquante : renseignez .env.local (voir .env.example).");
  process.exit(1);
}
const { status } = spawnSync("npx", ["vitest", "run", "src/infra/base"], {
  stdio: "inherit",
  env: { ...process.env, BASE_DE_TEST_URL: url },
});
process.exit(status ?? 1);
