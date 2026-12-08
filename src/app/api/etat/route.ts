import { lireEcran } from "@/application/ecran";
import { depotServeur } from "@/infra/base/serveur";

const SANS_CACHE = { "cache-control": "no-store" };

/**
 * Ce qu'un écran affiche : état, journal, rapports. Lecture libre.
 * Avec `?version=N`, répond « inchangé » tant qu'aucune écriture n'a eu lieu depuis.
 */
export async function GET(requete: Request) {
  const demande = new URL(requete.url).searchParams;
  try {
    const ecran = await lireEcran(depotServeur(), {
      du: demande.get("du") ?? "",
      au: demande.get("au") ?? "",
      versionConnue: demande.get("version"),
    });
    return Response.json(ecran, { status: ecran.ok ? 200 : 400, headers: SANS_CACHE });
  } catch (erreur) {
    console.error("[api/etat]", erreur);
    return Response.json(
      { ok: false, motif: "erreur", message: "Le planning est indisponible pour le moment." },
      { status: 503, headers: SANS_CACHE },
    );
  }
}
