import { genererSemaine } from "@/application/casDUsage";
import { ecriture, texte } from "@/infra/http";

/** Une génération écrit par paquets espacés : on lui laisse le temps. */
export const maxDuration = 60;

/** Compléter la semaine d'un service et dire ce qui n'a pas pu être couvert. */
export function POST(requete: Request) {
  return ecriture(requete, (depot, corps) =>
    genererSemaine(depot, {
      service: texte(corps, "serviceId"),
      semaine: texte(corps, "semaine"),
      origine: "interface",
    }),
  );
}
