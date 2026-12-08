import { cookies } from "next/headers";
import { DUREE_DU_COOKIE_SECONDES, NOM_DU_COOKIE, codeValide, signerAcces } from "@/infra/acces";
import { aLAcces, lireCorps, refus, texte } from "@/infra/http";

/** L'écran peut-il modifier le planning ? */
export async function GET() {
  return Response.json({ ecriture: await aLAcces() });
}

/** Échange le code de démonstration contre un cookie signé, illisible par le navigateur. */
export async function POST(requete: Request) {
  const secret = process.env.COOKIE_SECRET;
  if (!secret || !process.env.DEMO_CODE) {
    return refus(500, "erreur", "L'accès en écriture n'est pas configuré sur ce serveur.");
  }
  const corps = await lireCorps(requete);
  if (!codeValide(texte(corps, "code"), process.env.DEMO_CODE)) {
    return refus(401, "acces", "Code non reconnu. Saisissez le code de démonstration.");
  }
  (await cookies()).set(NOM_DU_COOKIE, signerAcces(secret, new Date()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DUREE_DU_COOKIE_SECONDES,
  });
  return Response.json({ ecriture: true });
}

/** Repasser en lecture seule. */
export async function DELETE() {
  (await cookies()).delete(NOM_DU_COOKIE);
  return Response.json({ ecriture: false });
}
