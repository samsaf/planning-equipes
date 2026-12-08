import { Etiquette } from "@/composants/charte";
import type { EvenementJournal } from "@/composants/donnees/usePlanningEnDirect";
import type { Origine } from "@/domaine/types";
import styles from "./planning.module.css";

export const NOM_DE_L_ORIGINE: Record<Origine, string> = {
  interface: "Interface",
  generateur: "Générateur",
  mcp: "Claude (MCP)",
};

const heureDeParis = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** « 14:32:07 » à Paris. */
export function heure(creeLe: string): string {
  return heureDeParis.format(new Date(creeLe));
}

/** Le journal : qui a fait quoi, le plus récent en haut. C'est là qu'on voit arriver Claude. */
export function Journal({ evenements, maximum = 12 }: { evenements: EvenementJournal[]; maximum?: number }) {
  return (
    <section className={styles.journal} aria-labelledby="titre-journal">
      <h2 id="titre-journal" className={styles.titreBloc}>
        Journal
      </h2>
      {evenements.length === 0 ? (
        <p className={styles.vide}>Aucune action pour l&apos;instant.</p>
      ) : (
        <ol className={styles.entrees}>
          {evenements.slice(0, maximum).map((evenement) => (
            <li key={evenement.id} className={styles.entree}>
              <time className={styles.entreeHeure} dateTime={evenement.creeLe}>
                {heure(evenement.creeLe)}
              </time>
              <span>
                <Etiquette ton={evenement.origine === "mcp" ? "bleu" : "neutre"}>
                  {NOM_DE_L_ORIGINE[evenement.origine]}
                </Etiquette>
              </span>
              <p className={styles.entreeMessage}>{evenement.message}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
