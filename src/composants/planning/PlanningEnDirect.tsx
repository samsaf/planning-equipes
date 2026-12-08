"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAcces } from "@/composants/cadre/Acces";
import { actionsApi } from "@/composants/donnees/actions";
import { usePlanningEnDirect, type EvenementJournal } from "@/composants/donnees/usePlanningEnDirect";
import { ajouterJours, formaterSemaine } from "@/domaine/calendrier";
import { NOM_DE_L_ORIGINE, heure } from "./Journal";
import type { Message } from "./messages";
import { PlanningComplet } from "./PlanningComplet";
import { Chargement } from "./Chargement";

/** Un message reste affiché ce temps-là, puis l'état de la semaine revient. */
const DUREE_DU_MESSAGE_MS = 20000;

/** Le bandeau : le dernier qui parle a la parole, puis le silence revient. */
export function useBandeau(): [Message | null, (message: Message | null) => void] {
  const [message, setMessage] = useState<Message | null>(null);
  const minuterie = useRef<number | undefined>(undefined);
  const dire = useCallback((nouveau: Message | null) => {
    window.clearTimeout(minuterie.current);
    setMessage(nouveau);
    if (nouveau) minuterie.current = window.setTimeout(() => setMessage(null), DUREE_DU_MESSAGE_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(minuterie.current), []);
  return [message, dire];
}

/** Chaque action reçue en direct — de l'interface, du générateur ou de Claude — est annoncée. */
export function useAnnonces(dernier: EvenementJournal | null, dire: (message: Message | null) => void) {
  useEffect(() => {
    if (!dernier) return;
    const ton = dernier.type === "refus" ? "refus" : dernier.message.includes("Alerte :") ? "alerte" : "info";
    const annonce = window.setTimeout(() =>
      dire({ ton, titre: NOM_DE_L_ORIGINE[dernier.origine], texte: dernier.message, suite: heure(dernier.creeLe) }),
    );
    return () => window.clearTimeout(annonce);
  }, [dernier, dire]);
}

/** La mise en évidence d'une case visée par l'adresse dure ce temps-là. */
const DUREE_DE_LA_VISEE_MS = 6000;

/** Arrivé depuis la carte de couverture : l'adresse désigne une case (« #2026-12-10_apres_midi »). */
function useCaseVisee(serviceId: string): string | null {
  const [visee, setVisee] = useState<string | null>(null);
  useEffect(() => {
    const [jour, ...creneau] = decodeURIComponent(window.location.hash.slice(1)).split("_");
    if (!jour || creneau.length === 0) return;
    const allumage = window.setTimeout(() => setVisee(`${serviceId}|${jour}|${creneau.join("_")}`));
    const extinction = window.setTimeout(() => setVisee(null), DUREE_DE_LA_VISEE_MS);
    return () => {
      window.clearTimeout(allumage);
      window.clearTimeout(extinction);
    };
  }, [serviceId]);
  return visee;
}

/** L'écran Planning branché sur la base : lecture avec la clé publique, mises à jour en direct. */
export function PlanningEnDirect({ serviceId, lundi }: { serviceId: string; lundi: string }) {
  // Les règles regardent jusqu'à 5 jours avant et après : une semaine de marge de chaque côté.
  const direct = usePlanningEnDirect(ajouterJours(lundi, -7), ajouterJours(lundi, 13));
  const acces = useAcces();
  const [message, dire] = useBandeau();

  useAnnonces(direct.dernier, dire);
  const visee = useCaseVisee(serviceId);
  const recents = useMemo(
    () => (visee ? new Set([...direct.recents, visee]) : direct.recents),
    [direct.recents, visee],
  );

  if (direct.statut !== "pret" || !direct.etat || !direct.aujourdhui) {
    return (
      <Chargement
        titre="Planning des équipes"
        sousTitre={`Semaine ${formaterSemaine(lundi)}`}
        echec="Le planning n'a pas pu être chargé."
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
    <PlanningComplet
      etat={direct.etat}
      serviceId={serviceId}
      lundi={lundi}
      aujourdhui={direct.aujourdhui}
      journal={direct.journal}
      recents={recents}
      message={affiche}
      dire={dire}
      modifier={direct.modifier}
      executer={actionsApi}
      ecriture={acces.ecriture === true}
      demanderAcces={acces.demander}
      rapports={direct.rapports}
      apresEcritureEnMasse={direct.recharger}
    />
  );
}
