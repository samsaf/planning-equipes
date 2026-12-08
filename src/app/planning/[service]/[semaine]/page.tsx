import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { TitrePage } from "@/composants/charte";
import { estUnJour, formaterSemaine, lundiDe } from "@/domaine/calendrier";

async function Planning({ params }: Pick<PageProps<"/planning/[service]/[semaine]">, "params">) {
  const { service, semaine } = await params;
  if (!estUnJour(semaine)) notFound();
  // N'importe quel jour de la semaine désigne cette semaine : l'adresse est ramenée au lundi.
  const lundi = lundiDe(semaine);
  if (lundi !== semaine) redirect(`/planning/${service}/${lundi}`);

  return <TitrePage titre="Planning des équipes" sousTitre={`Semaine ${formaterSemaine(lundi)}`} />;
}

export default function Page({ params }: PageProps<"/planning/[service]/[semaine]">) {
  return (
    <Suspense fallback={<TitrePage titre="Planning des équipes" sousTitre="Chargement" />}>
      <Planning params={params} />
    </Suspense>
  );
}
