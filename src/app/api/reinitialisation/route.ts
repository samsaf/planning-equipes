import { reinitialiserDemo } from "@/application/casDUsage";
import { aujourdhuiAParis } from "@/infra/horloge";
import { ecriture } from "@/infra/http";

export const maxDuration = 60;

/** Remettre le jeu de démonstration, calé sur la date du jour. */
export function POST(requete: Request) {
  return ecriture(requete, (depot) =>
    reinitialiserDemo(depot, { aujourdhui: aujourdhuiAParis(), origine: "interface" }),
  );
}
