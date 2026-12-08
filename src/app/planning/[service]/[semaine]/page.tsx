import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { TitrePage } from "@/composants/charte";
import { PlanningEnDirect } from "@/composants/planning/PlanningEnDirect";
import { estUnJour, lundiDe } from "@/domaine/calendrier";

async function Planning({ params }: Pick<PageProps<"/planning/[service]/[semaine]">, "params">) {
  const { service, semaine } = await params;
  if (!estUnJour(semaine)) notFound();
  // N'importe quel jour de la semaine désigne cette semaine : l'adresse est ramenée au lundi.
  const lundi = lundiDe(semaine);
  if (lundi !== semaine) redirect(`/planning/${service}/${lundi}`);

  return <PlanningEnDirect serviceId={service} lundi={lundi} />;
}

export default function Page({ params }: PageProps<"/planning/[service]/[semaine]">) {
  return (
    <Suspense fallback={<TitrePage titre="Planning des équipes" sousTitre="Chargement" />}>
      <Planning params={params} />
    </Suspense>
  );
}
