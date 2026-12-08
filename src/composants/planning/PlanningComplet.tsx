"use client";

/**
 * L'écran Planning et tout ce qu'on peut y faire : glisser-déposer, génération de la
 * semaine avec son rapport, déclaration d'absence, remise à zéro de la démonstration.
 * Il ne sait pas où vont les écritures : on lui donne des `Actions`.
 */
import { useCallback, useState } from "react";
import { ActionsDeDialogue, Dialogue, TexteDeDialogue } from "@/composants/cadre/Dialogue";
import { Bouton } from "@/composants/charte";
import type { Actions, EchecDAction } from "@/composants/donnees/actions";
import { avecAbsence } from "@/composants/donnees/etatLocal";
import { ajouterJours, formaterJour, joursDeLaSemaine } from "@/domaine/calendrier";
import { libelleCreneau, nomComplet } from "@/domaine/regles";
import type { Absence } from "@/domaine/types";
import { DeclarerAbsence, type AbsenceDemandee } from "./DeclarerAbsence";
import { messageDEcriture, messageDErreur, messageDeRefus } from "./messages";
import type { AgentEnPoste } from "./modele";
import { PlanningInteractif, type PlanningInteractifProps } from "./PlanningInteractif";
import { RapportDeGeneration } from "./RapportDeGeneration";
import { dernierRapport, type RapportAffiche } from "./modeleRapport";
import styles from "./planning.module.css";

export interface PlanningCompletProps
  extends Omit<PlanningInteractifProps, "actions" | "panneau" | "pied" | "piedEquipe" | "surAgent" | "actionsDuMembre"> {
  executer: Actions;
  /** Les rapports de génération connus, dans n'importe quel ordre. */
  rapports: readonly RapportAffiche[];
  /** Après une écriture en masse (génération, remise à zéro) : relire l'état, par sécurité. */
  apresEcritureEnMasse?: () => void;
}

const ORIGINE_EN_CLAIR = {
  interface: "saisie à la main",
  generateur: "proposée par le générateur",
  mcp: "faite par Claude (MCP)",
} as const;

export function PlanningComplet(props: PlanningCompletProps) {
  const { etat, serviceId, lundi, aujourdhui, ecriture, executer, modifier, dire, demanderAcces, rapports } = props;
  const [enCours, setEnCours] = useState<"generation" | "reinitialisation" | null>(null);
  const [rapportsFermes, setRapportsFermes] = useState<ReadonlySet<string>>(new Set());
  const [absenceOuverte, setAbsenceOuverte] = useState(false);
  const [confirmation, setConfirmation] = useState(false);

  const rapport = dernierRapport(rapports, serviceId, lundi);
  const rapportAffiche = rapport && !rapportsFermes.has(rapport.id) ? rapport : null;

  const direEchec = useCallback(
    (echec: EchecDAction) => {
      if (echec.motif === "regle") return dire(messageDeRefus(echec.violations));
      dire(messageDErreur(echec.message));
      if (echec.motif === "acces") demanderAcces();
    },
    [dire, demanderAcces],
  );

  /** Sans le code de démonstration, toute écriture commence par le demander. */
  const siEcriture = (action: () => void) => () => (ecriture ? action() : demanderAcces());

  async function generer() {
    setEnCours("generation");
    const reponse = await executer.generer(serviceId, lundi);
    setEnCours(null);
    if (!reponse.ok) return direEchec(reponse);
    setRapportsFermes(new Set());
    dire({
      ton: reponse.nonCouverts.length > 0 ? "alerte" : "info",
      titre: "Générateur",
      texte: reponse.message,
    });
    props.apresEcritureEnMasse?.();
  }

  async function reinitialiser() {
    setConfirmation(false);
    setEnCours("reinitialisation");
    const reponse = await executer.reinitialiser();
    setEnCours(null);
    if (!reponse.ok) return direEchec(reponse);
    setRapportsFermes(new Set());
    dire({ ton: "info", titre: "Démonstration", texte: reponse.message });
    props.apresEcritureEnMasse?.();
  }

  async function declarer(demande: AbsenceDemandee): Promise<string | null> {
    const reponse = await executer.declarerAbsence(demande.agentId, demande.du, demande.au, demande.motif);
    if (!reponse.ok) {
      if (reponse.motif === "regle") return reponse.violations.map((v) => v.message).join(" ");
      if (reponse.motif === "acces") demanderAcces();
      return reponse.message;
    }
    const absence: Absence = reponse.absence;
    modifier((avant) => ({
      ...avecAbsence(avant, absence),
      affectations: avant.affectations.filter(
        (a) => !(a.agentId === absence.agentId && a.jour >= absence.du && a.jour <= absence.au),
      ),
    }));
    setAbsenceOuverte(false);
    dire(messageDEcriture(reponse.message, reponse.alertes));
    return null;
  }

  /** Un clic sur un agent en poste : d'où vient cette affectation, et pourquoi lui. */
  function expliquer({ agent, affectation }: AgentEnPoste) {
    const ou = `${formaterJour(affectation.jour)}, ${libelleCreneau(affectation.creneau)}`;
    if (affectation.explication) {
      return dire({ ton: "info", titre: "Pourquoi cet agent", texte: affectation.explication, suite: ou });
    }
    dire({
      ton: "info",
      titre: nomComplet(agent),
      texte: `Affectation ${ORIGINE_EN_CLAIR[affectation.origine ?? "interface"]}.`,
      suite: ou,
    });
  }

  const agentsDuService = etat.agents
    .filter((agent) => agent.serviceId === serviceId)
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.prenom.localeCompare(b.prenom, "fr"));
  // Par défaut : demain si la semaine affichée le contient, sinon son lundi.
  const demain = ajouterJours(aujourdhui, 1);
  const premierJour = joursDeLaSemaine(lundi).includes(demain) ? demain : lundi;

  return (
    <>
      <PlanningInteractif
        {...props}
        surAgent={expliquer}
        actions={
          <Bouton onClick={siEcriture(() => void generer())} disabled={enCours !== null}>
            {enCours === "generation" ? "Génération en cours…" : "Générer la semaine"}
          </Bouton>
        }
        panneau={
          rapportAffiche ? (
            <RapportDeGeneration
              rapport={rapportAffiche}
              surFermeture={() => setRapportsFermes((avant) => new Set(avant).add(rapportAffiche.id))}
            />
          ) : null
        }
        piedEquipe={
          <div className={styles.equipePied}>
            <Bouton variante="secondaire" onClick={siEcriture(() => setAbsenceOuverte(true))}>
              Déclarer une absence
            </Bouton>
          </div>
        }
        pied={
          <p className={styles.piedEcran}>
            Toutes les données sont fictives.{" "}
            <Bouton variante="discret" onClick={siEcriture(() => setConfirmation(true))} disabled={enCours !== null}>
              {enCours === "reinitialisation" ? "Réinitialisation en cours…" : "Réinitialiser la démonstration"}
            </Bouton>
          </p>
        }
      />
      <DeclarerAbsence
        ouvert={absenceOuverte}
        agents={agentsDuService}
        premierJour={premierJour}
        surFermeture={() => setAbsenceOuverte(false)}
        surValidation={declarer}
      />
      <Dialogue
        titre="Réinitialiser la démonstration"
        ouvert={confirmation}
        surFermeture={() => setConfirmation(false)}
      >
        <TexteDeDialogue>
          Les affectations, les absences, les rapports et le journal sont remplacés par le jeu de départ, calé sur la
          date du jour. Tous les écrans ouverts se mettent à jour.
        </TexteDeDialogue>
        <ActionsDeDialogue>
          <Bouton onClick={() => void reinitialiser()}>Réinitialiser</Bouton>
          <Bouton variante="discret" onClick={() => setConfirmation(false)}>
            Annuler
          </Bouton>
        </ActionsDeDialogue>
      </Dialogue>
    </>
  );
}
