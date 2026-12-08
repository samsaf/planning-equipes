/**
 * La connexion du serveur à la base. La chaîne de connexion donne tous les droits :
 * ce module ne doit jamais être importé par du code qui part au navigateur.
 */
import "server-only";
import { Pool } from "pg";
import type { Depot } from "../../application/depot";
import { connexionVerifiee } from "./connexion";
import { DepotPostgres } from "./depotPostgres";

let reserve: Pool | undefined;

export class ConfigurationManquante extends Error {
  constructor(variable: string) {
    super(`Variable d'environnement manquante : ${variable}.`);
    this.name = "ConfigurationManquante";
  }
}

/** Une petite réserve de connexions, gardée d'une requête à l'autre tant que la fonction vit. */
function reserveServeur(): Pool {
  if (reserve) return reserve;
  const url = process.env.DATABASE_URL;
  if (!url) throw new ConfigurationManquante("DATABASE_URL");
  reserve = new Pool({
    connectionString: connexionVerifiee(url),
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 8_000,
  });
  // Une connexion au repos coupée par la base ne doit pas faire tomber le serveur.
  reserve.on("error", (erreur) => console.error("[base] connexion au repos perdue :", erreur.message));
  return reserve;
}

/** Le dépôt utilisé par l'API et par le serveur MCP. */
export function depotServeur(): Depot {
  return new DepotPostgres(reserveServeur());
}
