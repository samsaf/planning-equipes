/** Du résultat d'un cas d'usage au statut HTTP. */
import type { Echec } from "../application/casDUsage";

export function statutHttp(resultat: { ok: true } | Echec): number {
  if (resultat.ok) return 200;
  if (resultat.motif === "regle") return 422;
  if (resultat.motif === "introuvable") return 404;
  return 400;
}
