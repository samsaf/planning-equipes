/**
 * Le client Supabase du serveur. Il porte la clé de service, qui a tous les droits :
 * ce module ne doit jamais être importé par du code qui part au navigateur.
 */
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Depot } from "../../application/depot";
import { DepotSupabase } from "./depotSupabase";

let client: SupabaseClient | undefined;

export class ConfigurationManquante extends Error {
  constructor(variable: string) {
    super(`Variable d'environnement manquante : ${variable}.`);
    this.name = "ConfigurationManquante";
  }
}

function clientServeur(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new ConfigurationManquante("NEXT_PUBLIC_SUPABASE_URL");
  if (!cle) throw new ConfigurationManquante("SUPABASE_SERVICE_ROLE_KEY");
  client = createClient(url, cle, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

/** Le dépôt utilisé par l'API et par le serveur MCP. */
export function depotServeur(): Depot {
  return new DepotSupabase(clientServeur());
}
