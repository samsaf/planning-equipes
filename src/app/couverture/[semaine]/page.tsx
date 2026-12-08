import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { TitrePage } from "@/composants/charte";
import { estUnJour, formaterSemaine, lundiDe } from "@/domaine/calendrier";

async function Couverture({ params }: Pick<PageProps<"/couverture/[semaine]">, "params">) {
  const { semaine } = await params;
  if (!estUnJour(semaine)) notFound();
  const lundi = lundiDe(semaine);
  if (lundi !== semaine) redirect(`/couverture/${lundi}`);

  return <TitrePage titre="Couverture des postes" sousTitre={`Semaine ${formaterSemaine(lundi)}`} />;
}

export default function Page({ params }: PageProps<"/couverture/[semaine]">) {
  return (
    <Suspense fallback={<TitrePage titre="Couverture des postes" sousTitre="Chargement" />}>
      <Couverture params={params} />
    </Suspense>
  );
}
