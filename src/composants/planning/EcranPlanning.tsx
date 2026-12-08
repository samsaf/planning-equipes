import type { ReactNode } from "react";
import { TitrePage } from "@/composants/charte";
import type { EvenementJournal } from "@/composants/donnees/usePlanningEnDirect";
import { formaterSemaine, lundiDe } from "@/domaine/calendrier";
import type { Etat } from "@/domaine/types";
import { Bandeau } from "./Bandeau";
import { etatDeLaSemaine, type Message } from "./messages";
import { Barre } from "./Barre";
import { Equipe, type ZoneDeDepot } from "./Equipe";
import { Grille, Legende, type GrilleProps } from "./Grille";
import { Journal } from "./Journal";
import { modeleDuPlanning, type MembreEquipe } from "./modele";
import styles from "./planning.module.css";

export interface EcranPlanningProps {
  etat: Etat;
  serviceId: string;
  lundi: string;
  aujourdhui: string;
  journal: EvenementJournal[];
  recents?: ReadonlySet<string>;
  /** Ce que l'écran a à dire maintenant ; à défaut, l'état de la semaine. */
  message?: Message | null;
  actions?: ReactNode;
  rendreCase?: GrilleProps["rendreCase"];
  rendreNom?: (membre: MembreEquipe) => ReactNode;
  actionsDuMembre?: (membre: MembreEquipe) => ReactNode;
  zoneEquipe?: ZoneDeDepot;
  piedEquipe?: ReactNode;
  /** Au-dessus de l'équipe : le rapport de génération, par exemple. */
  panneau?: ReactNode;
  /** Tout en bas de la colonne principale. */
  pied?: ReactNode;
}

/** L'écran Planning, entièrement décrit par ses propriétés : aucune lecture, aucune écriture ici. */
export function EcranPlanning(props: EcranPlanningProps) {
  const { etat, serviceId, lundi, aujourdhui } = props;
  const services = [...etat.services].sort((a, b) => a.ordre - b.ordre);
  const service = services.find((s) => s.id === serviceId);

  if (!service) {
    return (
      <>
        <TitrePage titre="Planning des équipes" sousTitre={`Semaine ${formaterSemaine(lundi)}`} />
        <Barre services={services} serviceId="" lundi={lundi} />
        <div className={styles.etat}>
          <p>Ce service n&apos;existe pas. Choisissez un service dans la liste ci-dessus.</p>
        </div>
      </>
    );
  }

  const modele = modeleDuPlanning(etat, serviceId, lundi, aujourdhui);
  return (
    <>
      <TitrePage titre="Planning des équipes" sousTitre={`${service.nom} · semaine ${formaterSemaine(lundi)}`} />
      <Barre
        services={services}
        serviceId={serviceId}
        lundi={lundi}
        semaineEnCours={lundiDe(aujourdhui)}
        actions={props.actions}
      />
      <Bandeau message={props.message ?? etatDeLaSemaine(modele.sousEffectifs)} />
      <div className={styles.corps}>
        <div className={styles.principal}>
          <Grille
            modele={modele}
            recents={props.recents}
            rendreCase={props.rendreCase}
            legende={`Planning de ${service.nom}, semaine ${formaterSemaine(lundi)}`}
          />
          <Legende />
          <Journal evenements={props.journal} />
          {props.pied}
        </div>
        <div className={styles.cote}>
          {props.panneau}
          <Equipe
            equipe={modele.equipe}
            rendreNom={props.rendreNom}
            actionsDuMembre={props.actionsDuMembre}
            zone={props.zoneEquipe}
            pied={props.piedEquipe}
          />
        </div>
      </div>
    </>
  );
}
