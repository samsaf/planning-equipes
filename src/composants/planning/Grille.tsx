import type { ReactNode } from "react";
import { nomComplet } from "@/domaine/regles";
import type { NiveauCouverture } from "@/domaine/types";
import {
  compteur,
  type AgentEnPoste,
  type CaseDuPlanning,
  type GroupeFonction,
  type ModelePlanning,
} from "./modele";
import styles from "./planning.module.css";

const NOM_DU_NIVEAU: Record<NiveauCouverture, string> = {
  complet: "Effectif complet",
  incomplet: "Sous-effectif",
  critique: "Sous-effectif",
  ferme: "Fermé",
};

/** Le nom d'un agent dans une case : toujours « Prénom NOM », et sa provenance dite aussi en toutes lettres. */
export function NomEnCase({ enPoste }: { enPoste: AgentEnPoste }) {
  return (
    <>
      {nomComplet(enPoste.agent)}
      {enPoste.affectation.origine === "generateur" ? (
        <span className="hors-ecran">, proposé par le générateur</span>
      ) : null}
    </>
  );
}

function AgentFixe({ enPoste }: { enPoste: AgentEnPoste }) {
  return (
    <span
      className={styles.agent}
      data-genere={enPoste.affectation.origine === "generateur"}
      title={nomComplet(enPoste.agent)}
    >
      <NomEnCase enPoste={enPoste} />
    </span>
  );
}

function Groupe({ groupe, rendreAgent }: { groupe: GroupeFonction; rendreAgent: (enPoste: AgentEnPoste) => ReactNode }) {
  const aucun = groupe.requis > 0 && groupe.presents === 0;
  return (
    <div className={styles.groupe}>
      <p className={styles.compteur} data-manque={groupe.manque > 0} data-aucun={aucun}>
        {compteur(groupe)}
      </p>
      <ul className={styles.agents}>
        {groupe.agents.map((enPoste) => (
          <li key={enPoste.affectation.id}>{rendreAgent(enPoste)}</li>
        ))}
        {Array.from({ length: groupe.manque }, (_, rang) => (
          <li key={`vacant-${rang}`}>
            <span className={styles.vacant}>À pourvoir</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Le contenu d'une case : étiquette de sous-effectif, puis les agents par fonction. */
export function ContenuDeCase({
  laCase,
  rendreAgent = (enPoste) => <AgentFixe enPoste={enPoste} />,
}: {
  laCase: CaseDuPlanning;
  rendreAgent?: (enPoste: AgentEnPoste) => ReactNode;
}) {
  if (laCase.niveau === "ferme") return <div className={styles.contenu}>Fermé</div>;
  const sousEffectif = laCase.niveau === "incomplet" || laCase.niveau === "critique";
  return (
    <div className={styles.contenu}>
      {sousEffectif ? (
        <p className={styles.caseAlerte}>Sous-effectif</p>
      ) : (
        <span className="hors-ecran">{NOM_DU_NIVEAU[laCase.niveau]}. </span>
      )}
      {laCase.groupes.map((groupe) => (
        <Groupe key={groupe.fonction} groupe={groupe} rendreAgent={rendreAgent} />
      ))}
    </div>
  );
}

export interface GrilleProps {
  modele: ModelePlanning;
  /** Les cases qui viennent de changer. */
  recents?: ReadonlySet<string>;
  /** Remplace la cellule par défaut (glisser-déposer). */
  rendreCase?: (laCase: CaseDuPlanning, recent: boolean) => ReactNode;
  legende?: string;
}

/** La grille de la semaine : trois créneaux en lignes, sept jours en colonnes. */
export function Grille({ modele, recents, rendreCase, legende }: GrilleProps) {
  return (
    <table className={styles.grille}>
      <caption className="hors-ecran">{legende ?? "Planning de la semaine"}</caption>
      <colgroup>
        <col className={styles.colCreneau} />
        {modele.jours.map((j) => (
          <col key={j.jour} />
        ))}
      </colgroup>
      <thead>
        <tr>
          <td className={styles.coin} />
          {modele.jours.map((j) => (
            <th key={j.jour} scope="col" className={styles.jour} data-aujourdhui={j.aujourdhui}>
              {j.abrege} {j.quantieme}
              {j.aujourdhui ? <span className={styles.jourNote}>Aujourd&apos;hui</span> : null}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {modele.lignes.map((ligne) => (
          <tr key={ligne.creneau}>
            <th scope="row" className={styles.creneau}>
              <span className={styles.creneauNom}>{ligne.libelle}</span>
              <span className={styles.creneauHoraires}>{ligne.horaires}</span>
            </th>
            {ligne.cases.map((laCase) => {
              const recent = recents?.has(laCase.cle) ?? false;
              return rendreCase ? (
                rendreCase(laCase, recent)
              ) : (
                <td key={laCase.cle} className={styles.case} data-niveau={laCase.niveau} data-recent={recent}>
                  <ContenuDeCase laCase={laCase} />
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Ce que veulent dire les marques de la grille. */
export function Legende() {
  return (
    <ul className={styles.legende} aria-label="Légende">
      <li>
        <span className={styles.legendeCadre} aria-hidden="true" />
        Poste sous l&apos;effectif minimum
      </li>
      <li>
        <span className={styles.legendeVacant} aria-hidden="true" />
        Place à pourvoir
      </li>
      <li>
        <span className={styles.legendeAgent} data-genere="true" aria-hidden="true" />
        Affectation proposée par le générateur
      </li>
    </ul>
  );
}
