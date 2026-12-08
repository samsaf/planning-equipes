import { NextResponse, type NextRequest } from "next/server";
import { lundiDe } from "@/domaine/calendrier";
import { aujourdhuiAParis } from "@/infra/horloge";

/**
 * Les adresses sans semaine renvoient à la semaine en cours (heure de Paris).
 * La cible dépend de la date du jour : elle se calcule ici, à chaque requête,
 * et non pendant le rendu d'une page.
 */
export function proxy(request: NextRequest) {
  const lundi = lundiDe(aujourdhuiAParis());
  const [, ecran, service] = request.nextUrl.pathname.split("/");
  const cible = ecran === "couverture" ? `/couverture/${lundi}` : `/planning/${service || "chirurgie"}/${lundi}`;
  return NextResponse.redirect(new URL(cible, request.url));
}

export const config = {
  matcher: ["/", "/planning", "/planning/:service", "/couverture"],
};
