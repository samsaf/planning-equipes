"use client";

import { usePlanningEnDirect } from "@/composants/donnees/usePlanningEnDirect";
import { Chargement } from "@/composants/planning/Chargement";
import type { Message } from "@/composants/planning/messages";
import { useAnnonces, useBandeau } from "@/composants/planning/PlanningEnDirect";
import { ajouterJours, formaterSemaine } from "@/domaine/calendrier";
import { Couverture } from "./Couverture";

/** La carte de couverture branchée sur la base : elle bouge dès qu'un poste change. */
export function CouvertureEnDirect({ lundi }: { lundi: string }) {
  const direct = usePlanningEnDirect(lundi, ajouterJours(lundi, 6));
  const [message, dire] = useBandeau();
  useAnnonces(direct.dernier, dire);

  if (direct.statut !== "pret" || !direct.etat || !direct.aujourdhui) {
    return (
      <Chargement
        titre="Couverture des postes"
        sousTitre={`Semaine ${formaterSemaine(lundi)}`}
        echec="La couverture n'a pas pu être chargée."
        erreur={direct.statut === "erreur"}
        recharger={direct.recharger}
      />
    );
  }

  const affiche: Message | null =
    direct.connexion === "interrompue"
      ? {
          ton: "alerte",
          titre: "Connexion interrompue",
          texte: "L'écran se remettra à jour dès que la connexion sera rétablie.",
        }
      : message;

  return (
    <Couverture
      etat={direct.etat}
      lundi={lundi}
      aujourdhui={direct.aujourdhui}
      recents={direct.recents}
      message={affiche}
    />
  );
}
