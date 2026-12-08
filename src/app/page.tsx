import { redirect } from "next/navigation";

/** L'accueil est le planning de la semaine en cours : `src/proxy.ts` y renvoie avant le rendu. */
export default function Accueil() {
  redirect("/planning");
}
