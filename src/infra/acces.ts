/**
 * Accès en écriture : un code de démonstration, échangé contre un cookie signé.
 * Fonctions pures (le secret et l'heure sont passés en paramètres) : faciles à tester.
 * Ce module ne tourne que côté serveur.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const NOM_DU_COOKIE = "planning_acces";
/** Une journée de formation : 12 heures. */
export const DUREE_DU_COOKIE_SECONDES = 12 * 60 * 60;

const VERSION = "v1";

/** Comparaison en temps constant : on compare des empreintes, de longueur toujours égale. */
export function egalEnTempsConstant(a: string, b: string): boolean {
  const empreinte = (texte: string) => createHash("sha256").update(texte, "utf8").digest();
  return timingSafeEqual(empreinte(a), empreinte(b));
}

/** Le code saisi est-il le code de démonstration ? Un code attendu vide n'ouvre jamais rien. */
export function codeValide(saisi: string, attendu: string | undefined): boolean {
  if (!attendu) return false;
  return egalEnTempsConstant(saisi.trim().toUpperCase(), attendu.trim().toUpperCase());
}

/** Le jeton présenté est-il le jeton attendu (serveur MCP) ? */
export function jetonValide(presente: string | null | undefined, attendu: string | undefined): boolean {
  if (!attendu || !presente) return false;
  return egalEnTempsConstant(presente, attendu);
}

function signature(charge: string, secret: string): string {
  return createHmac("sha256", secret).update(charge, "utf8").digest("base64url");
}

/** Valeur du cookie : « v1.<expiration>.<signature> ». */
export function signerAcces(secret: string, maintenant: Date): string {
  if (!secret) throw new Error("COOKIE_SECRET manquant : impossible de signer l'accès.");
  const expiration = Math.floor(maintenant.getTime() / 1000) + DUREE_DU_COOKIE_SECONDES;
  const charge = `${VERSION}.${expiration}`;
  return `${charge}.${signature(charge, secret)}`;
}

/** Le cookie est-il authentique et encore valable ? */
export function accesValide(cookie: string | undefined, secret: string | undefined, maintenant: Date): boolean {
  if (!cookie || !secret) return false;
  const [version, expiration, signe, ...reste] = cookie.split(".");
  if (version !== VERSION || !expiration || !signe || reste.length > 0) return false;
  if (!/^\d+$/.test(expiration)) return false;
  if (!egalEnTempsConstant(signe, signature(`${version}.${expiration}`, secret))) return false;
  return Number(expiration) > Math.floor(maintenant.getTime() / 1000);
}
