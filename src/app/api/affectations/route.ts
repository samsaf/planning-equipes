import { affecter } from "@/application/casDUsage";
import { ecriture, texte } from "@/infra/http";

/** Affecter un agent à un poste. */
export function POST(requete: Request) {
  return ecriture(requete, (depot, corps) =>
    affecter(depot, {
      agent: texte(corps, "agentId"),
      poste: {
        service: texte(corps, "serviceId") || undefined,
        jour: texte(corps, "jour"),
        creneau: texte(corps, "creneau"),
      },
      origine: "interface",
    }),
  );
}
