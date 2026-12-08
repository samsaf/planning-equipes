"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAcces } from "@/composants/cadre/Acces";
import { Bouton, TitrePage } from "@/composants/charte";
import { actionsApi } from "@/composants/donnees/actions";
import { usePlanningEnDirect } from "@/composants/donnees/usePlanningEnDirect";
import { ajouterJours, formaterSemaine } from "@/domaine/calendrier";
import { NOM_DE_L_ORIGINE, heure } from "./Journal";
import type { Message } from "./messages";
import { PlanningComplet } from "./PlanningComplet";
import styles from "./planning.module.css";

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

/** L'écran Planning branché sur la base : lecture avec la clé publique, mises à jour en direct. */
export function PlanningEnDirect({ serviceId, lundi }: { serviceId: string; lundi: string }) {
  // Les règles regardent jusqu'à 5 jours avant et après : une semaine de marge de chaque côté.
  const direct = usePlanningEnDirect(ajouterJours(lundi, -7), ajouterJours(lundi, 13));
  const acces = useAcces();
  const [message, dire] = useBandeau();

  // Chaque action reçue en direct — de l'interface, du générateur ou de Claude — est annoncée.
  const dernier = direct.dernier;
  useEffect(() => {
    if (!dernier) return;
    const ton = dernier.type === "refus" ? "refus" : dernier.message.includes("Alerte :") ? "alerte" : "info";
    const annonce = window.setTimeout(() =>
      dire({ ton, titre: NOM_DE_L_ORIGINE[dernier.origine], texte: dernier.message, suite: heure(dernier.creeLe) }),
    );
    return () => window.clearTimeout(annonce);
  }, [dernier, dire]);

  if (direct.statut !== "pret" || !direct.etat || !direct.aujourdhui) {
    return (
      <>
        <TitrePage titre="Planning des équipes" sousTitre={`Semaine ${formaterSemaine(lundi)}`} />
        <div className={styles.etat} role="status">
          {direct.statut === "erreur" ? (
            <>
              <p>Le planning n&apos;a pas pu être chargé. Vérifiez la connexion, puis réessayez.</p>
              <Bouton variante="secondaire" onClick={direct.recharger}>
                Réessayer
              </Bouton>
            </>
          ) : (
            <p>Chargement du planning…</p>
          )}
        </div>
      </>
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
      recents={direct.recents}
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
