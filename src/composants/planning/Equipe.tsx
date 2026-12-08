import type { ReactNode } from "react";
import { nomComplet } from "@/domaine/regles";
import type { MembreEquipe, ModelePlanning } from "./modele";
import styles from "./planning.module.css";

const NOM_DE_FONCTION = { IDE: "Infirmier.es (IDE)", AS: "Aides-soignant.es (AS)", ASH: "Agent.es de service (ASH)" } as const;

function MembreFixe({ membre }: { membre: MembreEquipe }) {
  return <span className={styles.membreNom}>{nomComplet(membre.agent)}</span>;
}

/** Quand on glisse un agent en poste, l'équipe devient l'endroit où le lâcher pour le retirer. */
export interface ZoneDeDepot {
  ref: (element: HTMLElement | null) => void;
  active: boolean;
  survol: boolean;
}

/** Les agents du service : fonction, charge de la semaine, absence éventuelle. */
export function Equipe({
  equipe,
  rendreNom = (membre) => <MembreFixe membre={membre} />,
  actionsDuMembre,
  zone,
  pied,
}: {
  equipe: ModelePlanning["equipe"];
  rendreNom?: (membre: MembreEquipe) => ReactNode;
  actionsDuMembre?: (membre: MembreEquipe) => ReactNode;
  zone?: ZoneDeDepot;
  pied?: ReactNode;
}) {
  return (
    <section
      ref={zone?.ref}
      className={styles.equipe}
      aria-labelledby="titre-equipe"
      data-cible={zone?.active}
      data-survol={zone?.survol}
    >
      <h2 id="titre-equipe" className={styles.titreBloc}>
        Équipe
      </h2>
      <p className={styles.equipeConsigne} data-visible={zone?.active ?? false}>
        Déposez ici pour retirer l&apos;agent du planning.
      </p>
      {equipe.map((groupe) => (
        <div key={groupe.fonction}>
          <h3 className={styles.fonction}>
            <span>{NOM_DE_FONCTION[groupe.fonction]}</span>
            <span>{groupe.membres.length}</span>
          </h3>
          <ul className={styles.membres}>
            {groupe.membres.map((membre) => (
              <li key={membre.agent.id} className={styles.membre}>
                {rendreNom(membre)}
                <span className={styles.membreCharge}>{membre.chargeEnClair}</span>
                {membre.absence ? <span className={styles.membreAbsence}>{membre.absence}</span> : null}
                {actionsDuMembre ? <span className={styles.membreActions}>{actionsDuMembre(membre)}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {pied}
    </section>
  );
}
