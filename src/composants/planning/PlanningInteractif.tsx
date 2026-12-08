"use client";

/**
 * L'écran Planning avec le glisser-déposer. Pendant le geste, les cases interdites
 * pour l'agent tenu sont grisées ; au dépôt, soit la règle enfreinte s'affiche et rien
 * ne part au serveur, soit l'écran se met à jour tout de suite et le serveur confirme.
 */
import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import type { Actions, EchecDAction } from "@/composants/donnees/actions";
import { avecAffectation, sansAffectation } from "@/composants/donnees/etatLocal";
import { formaterJour } from "@/domaine/calendrier";
import { libelleCreneau, nomComplet } from "@/domaine/regles";
import type { Affectation, Etat, Poste } from "@/domaine/types";
import { EcranPlanning, type EcranPlanningProps } from "./EcranPlanning";
import { ContenuDeCase, NomEnCase } from "./Grille";
import { deciderDepot, verdictsDeLaSemaine, type Cible, type Decision, type Saisie } from "./glisser";
import { messageDEcriture, messageDErreur, messageDeRefus, type Message } from "./messages";
import type { AgentEnPoste, CaseDuPlanning, MembreEquipe } from "./modele";
import styles from "./planning.module.css";

export interface PlanningInteractifProps
  extends Pick<EcranPlanningProps, "etat" | "serviceId" | "lundi" | "aujourdhui" | "journal" | "recents" | "actions" | "panneau" | "pied"> {
  message: Message | null;
  dire: (message: Message | null) => void;
  /** Affichage immédiat d'une modification, avant la confirmation du serveur. */
  modifier: (changement: (etat: Etat) => Etat) => void;
  executer: Actions;
  /** false : lecture seule, rien ne se déplace. */
  ecriture: boolean;
  demanderAcces: () => void;
  piedEquipe?: ReactNode;
  /** Clic sur un agent en poste. */
  surAgent?: (enPoste: AgentEnPoste) => void;
  /** Ce qu'on peut faire d'un membre de l'équipe (déclarer une absence, par exemple). */
  actionsDuMembre?: (membre: MembreEquipe) => ReactNode;
}

const DESCRIPTION = "élément déplaçable";
const dirPoste = (poste: Poste) => `${formaterJour(poste.jour)}, ${libelleCreneau(poste.creneau)}`;

/* ------------------------------------------------------------------ */
/* Clavier : les flèches vont de case en case                          */
/* ------------------------------------------------------------------ */

const DIRECTIONS: Record<string, [number, number]> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};

const versLaCaseVoisine: KeyboardCoordinateGetter = (evenement, { currentCoordinates, context }) => {
  const direction = DIRECTIONS[evenement.code];
  const tenu = context.collisionRect;
  if (!direction || !tenu) return;
  evenement.preventDefault();
  const [dx, dy] = direction;
  const centreX = tenu.left + tenu.width / 2;
  const centreY = tenu.top + tenu.height / 2;

  let meilleur: { x: number; y: number } | undefined;
  let meilleurScore = Infinity;
  for (const zone of context.droppableRects.values()) {
    const ecartX = zone.left + zone.width / 2 - centreX;
    const ecartY = zone.top + zone.height / 2 - centreY;
    const avance = ecartX * dx + ecartY * dy;
    if (avance < 12) continue; // pas dans la direction demandée
    const travers = Math.abs(ecartX * dy) + Math.abs(ecartY * dx);
    const score = avance + travers * 3;
    if (score < meilleurScore) {
      meilleurScore = score;
      meilleur = { x: ecartX, y: ecartY };
    }
  }
  if (!meilleur) return;
  return { x: currentCoordinates.x + meilleur.x, y: currentCoordinates.y + meilleur.y };
};

/** À la souris, la case sous le pointeur ; au clavier, celle que l'élément recouvre. */
const collisions: CollisionDetection = (args) => {
  const sousLePointeur = pointerWithin(args);
  return sousLePointeur.length > 0 ? sousLePointeur : rectIntersection(args);
};

const nomDeLaCible = (cible: Cible | undefined): string =>
  !cible ? "hors de la grille" : cible.type === "equipe" ? "la colonne Équipe" : dirPoste(cible.poste);

const ANNONCES: Announcements = {
  onDragStart: ({ active }) => `${nomComplet((active.data.current as Saisie).agent)} : pris.`,
  onDragOver: ({ active, over }) =>
    `${nomComplet((active.data.current as Saisie).agent)} au-dessus de ${nomDeLaCible(over?.data.current as Cible | undefined)}.`,
  onDragEnd: ({ active, over }) =>
    `${nomComplet((active.data.current as Saisie).agent)} : déposé sur ${nomDeLaCible(over?.data.current as Cible | undefined)}.`,
  onDragCancel: ({ active }) => `Déplacement de ${nomComplet((active.data.current as Saisie).agent)} annulé.`,
};

const CONSIGNE = {
  draggable:
    "Espace pour prendre l'agent, flèches pour aller de case en case, Espace pour le déposer, Échap pour annuler.",
};

/* ------------------------------------------------------------------ */
/* Éléments déplaçables et cibles                                      */
/* ------------------------------------------------------------------ */

function AgentDeplacable({
  enPoste,
  ecriture,
  surClic,
}: {
  enPoste: AgentEnPoste;
  ecriture: boolean;
  surClic?: (enPoste: AgentEnPoste) => void;
}) {
  const saisie: Saisie = { type: "affectation", agent: enPoste.agent, affectation: enPoste.affectation };
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `affectation:${enPoste.affectation.id}`,
    data: saisie,
    disabled: !ecriture,
    attributes: { roleDescription: DESCRIPTION },
  });
  return (
    <button
      type="button"
      ref={setNodeRef}
      className={styles.agent}
      data-genere={enPoste.affectation.origine === "generateur"}
      data-saisissable={ecriture}
      data-tenu={isDragging}
      title={nomComplet(enPoste.agent)}
      {...listeners}
      {...attributes}
      onClick={surClic ? () => surClic(enPoste) : undefined}
    >
      <NomEnCase agent={enPoste.agent} />
    </button>
  );
}

function MembreDeplacable({ membre, ecriture }: { membre: MembreEquipe; ecriture: boolean }) {
  const saisie: Saisie = { type: "agent", agent: membre.agent };
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `agent:${membre.agent.id}`,
    data: saisie,
    disabled: !ecriture,
    attributes: { roleDescription: DESCRIPTION },
  });
  if (!ecriture) return <span className={styles.membreNom}>{nomComplet(membre.agent)}</span>;
  return (
    <button
      type="button"
      ref={setNodeRef}
      className={`${styles.membreNom} ${styles.poignee}`}
      data-tenu={isDragging}
      {...listeners}
      {...attributes}
    >
      {nomComplet(membre.agent)}
    </button>
  );
}

function CaseCible({
  laCase,
  recent,
  interdit,
  children,
}: {
  laCase: CaseDuPlanning;
  recent: boolean;
  /** Vrai pendant un glisser, si l'agent tenu ne peut pas venir ici. */
  interdit: boolean;
  children: ReactNode;
}) {
  const cible: Cible = { type: "case", poste: laCase.poste };
  const { setNodeRef, isOver } = useDroppable({ id: `case:${laCase.cle}`, data: cible });
  return (
    <td
      ref={setNodeRef}
      className={styles.case}
      data-niveau={laCase.niveau}
      data-recent={recent}
      data-interdit={interdit}
      data-survol={isOver ? (interdit ? "interdit" : "permis") : undefined}
    >
      {children}
    </td>
  );
}

/* ------------------------------------------------------------------ */
/* L'écran                                                             */
/* ------------------------------------------------------------------ */

/** Rendu sous le DndContext : les cibles (cases, colonne Équipe) s'y enregistrent. */
function EcranAvecCibles({
  saisie,
  verdicts,
  ...props
}: PlanningInteractifProps & { saisie: Saisie | null; verdicts: ReturnType<typeof verdictsDeLaSemaine> | null }) {
  const { ecriture } = props;
  const zoneEquipe = useDroppable({ id: "equipe", data: { type: "equipe" } satisfies Cible });
  const retraitPossible = saisie?.type === "affectation";

  return (
    <EcranPlanning
      etat={props.etat}
      serviceId={props.serviceId}
      lundi={props.lundi}
      aujourdhui={props.aujourdhui}
      journal={props.journal}
      recents={props.recents}
      message={props.message}
      actions={props.actions}
      panneau={props.panneau}
      pied={props.pied}
      piedEquipe={props.piedEquipe}
      zoneEquipe={{
        ref: zoneEquipe.setNodeRef,
        active: retraitPossible,
        survol: retraitPossible && zoneEquipe.isOver,
      }}
      rendreNom={(membre) => <MembreDeplacable membre={membre} ecriture={ecriture} />}
      actionsDuMembre={props.actionsDuMembre}
      rendreCase={(laCase, recent) => (
        <CaseCible
          key={laCase.cle}
          laCase={laCase}
          recent={recent}
          interdit={verdicts ? verdicts.get(laCase.cle)?.autorise === false : false}
        >
          <ContenuDeCase
            laCase={laCase}
            rendreAgent={(enPoste) => (
              <AgentDeplacable enPoste={enPoste} ecriture={ecriture} surClic={props.surAgent} />
            )}
          />
        </CaseCible>
      )}
    />
  );
}

let compteurProvisoire = 0;

export function PlanningInteractif(props: PlanningInteractifProps) {
  const { etat, serviceId, lundi, executer, modifier, dire, demanderAcces } = props;
  const [saisie, setSaisie] = useState<Saisie | null>(null);

  const capteurs = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: versLaCaseVoisine }),
  );

  // Calculé dans le navigateur par le module de règles, une fois par geste.
  const verdicts = useMemo(
    () => (saisie ? verdictsDeLaSemaine(etat, saisie, serviceId, lundi) : null),
    [etat, saisie, serviceId, lundi],
  );

  const surEchec = useCallback(
    (echec: EchecDAction) => {
      if (echec.motif === "regle") return dire(messageDeRefus(echec.violations));
      dire(messageDErreur(echec.message));
      if (echec.motif === "acces") demanderAcces();
    },
    [dire, demanderAcces],
  );

  const appliquer = useCallback(
    async (decision: Decision) => {
      if (decision.action === "rien") return;
      if (decision.action === "refus") return dire(messageDeRefus(decision.violations));

      if (decision.action === "affecter") {
        const provisoire: Affectation = {
          id: `provisoire-${++compteurProvisoire}`,
          agentId: decision.agent.id,
          ...decision.poste,
          origine: "interface",
        };
        modifier((e) => avecAffectation(e, provisoire));
        const reponse = await executer.affecter(decision.agent.id, decision.poste);
        if (!reponse.ok) {
          modifier((e) => sansAffectation(e, provisoire.id));
          return surEchec(reponse);
        }
        modifier((e) => avecAffectation(e, reponse.affectation));
        return dire(messageDEcriture(reponse.message, reponse.alertes));
      }

      if (decision.action === "deplacer") {
        const origine = decision.affectation;
        modifier((e) => avecAffectation(e, { ...origine, ...decision.poste, origine: "interface", explication: null }));
        const reponse = await executer.deplacer(origine.id, decision.poste);
        if (!reponse.ok) {
          modifier((e) => avecAffectation(e, origine));
          return surEchec(reponse);
        }
        modifier((e) => avecAffectation(e, reponse.affectation));
        return dire(messageDEcriture(reponse.message, reponse.alertes));
      }

      const retiree = decision.affectation;
      modifier((e) => sansAffectation(e, retiree.id));
      const reponse = await executer.retirer(retiree.id);
      if (!reponse.ok) {
        modifier((e) => avecAffectation(e, retiree));
        return surEchec(reponse);
      }
      dire(messageDEcriture(reponse.message, reponse.alertes));
    },
    [dire, executer, modifier, surEchec],
  );

  const surDebut = useCallback(({ active }: DragStartEvent) => {
    setSaisie(active.data.current as Saisie);
  }, []);

  const surFin = useCallback(
    ({ active, over }: DragEndEvent) => {
      setSaisie(null);
      const tenu = active.data.current as Saisie;
      const cible = (over?.data.current as Cible | undefined) ?? null;
      void appliquer(deciderDepot(etat, tenu, cible));
    },
    [appliquer, etat],
  );

  return (
    <DndContext
      id="planning"
      sensors={capteurs}
      collisionDetection={collisions}
      onDragStart={surDebut}
      onDragEnd={surFin}
      onDragCancel={() => setSaisie(null)}
      accessibility={{ announcements: ANNONCES, screenReaderInstructions: CONSIGNE }}
    >
      <EcranAvecCibles {...props} saisie={saisie} verdicts={verdicts} />
      <DragOverlay dropAnimation={null}>
        {saisie ? <span className={styles.fantome}>{nomComplet(saisie.agent)}</span> : null}
      </DragOverlay>
    </DndContext>
  );
}
