import { declarerAbsence } from "@/application/casDUsage";
import { ecriture, texte } from "@/infra/http";

/** Déclarer une absence : les postes de l'agent sur la période sont libérés. */
export function POST(requete: Request) {
  return ecriture(requete, (depot, corps) =>
    declarerAbsence(depot, {
      agent: texte(corps, "agentId"),
      du: texte(corps, "du"),
      au: texte(corps, "au"),
      motif: texte(corps, "motif") || null,
      origine: "interface",
    }),
  );
}
