import { deplacer, retirer } from "@/application/casDUsage";
import { ecriture, texte } from "@/infra/http";

type Contexte = { params: Promise<{ id: string }> };

/** Déplacer une affectation vers un autre poste. */
export async function PATCH(requete: Request, { params }: Contexte) {
  const { id } = await params;
  return ecriture(requete, (depot, corps) =>
    deplacer(depot, {
      affectationId: id,
      poste: {
        service: texte(corps, "serviceId") || undefined,
        jour: texte(corps, "jour"),
        creneau: texte(corps, "creneau"),
      },
      origine: "interface",
    }),
  );
}

/** Retirer une affectation. */
export async function DELETE(requete: Request, { params }: Contexte) {
  const { id } = await params;
  return ecriture(requete, (depot) => retirer(depot, { affectationId: id, origine: "interface" }));
}
