/**
 * Le client Supabase du navigateur : clé publique, lecture seule (la base refuse
 * toute écriture à cette clé). Sert aux lectures et à l'abonnement temps réel.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

export function clientNavigateur(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !cle) throw new Error("Configuration Supabase manquante (URL ou clé publique).");
  client = createClient(url, cle, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}
