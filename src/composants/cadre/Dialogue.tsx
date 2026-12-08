"use client";

import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import styles from "./cadre.module.css";

/** Une fenêtre modale de la charte : cadre droit, titre en capitales bleues, ni ombre ni arrondi. */
export function Dialogue({
  titre,
  ouvert,
  surFermeture,
  surEnvoi,
  children,
}: {
  titre: string;
  ouvert: boolean;
  surFermeture: () => void;
  /** Si le dialogue est un formulaire : ce qui se passe à la validation. */
  surEnvoi?: (evenement: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  const dialogue = useRef<HTMLDialogElement>(null);
  const idTitre = useId();

  useEffect(() => {
    const element = dialogue.current;
    if (!element) return;
    if (ouvert && !element.open) element.showModal();
    if (!ouvert && element.open) element.close();
  }, [ouvert]);

  const contenu = (
    <>
      <h2 id={idTitre} className={styles.dialogueTitre}>
        {titre}
      </h2>
      {children}
    </>
  );

  return (
    <dialog ref={dialogue} className={styles.dialogue} aria-labelledby={idTitre} onClose={surFermeture}>
      {!ouvert ? null : surEnvoi ? (
        <form className={styles.dialogueCorps} onSubmit={surEnvoi}>
          {contenu}
        </form>
      ) : (
        <div className={styles.dialogueCorps}>{contenu}</div>
      )}
    </dialog>
  );
}

export function TexteDeDialogue({ children }: { children: ReactNode }) {
  return <p className={styles.dialogueTexte}>{children}</p>;
}

export function ErreurDeDialogue({ children }: { children: ReactNode }) {
  return (
    <p className="am-champ-msg am-champ-msg-erreur" role="alert">
      {children}
    </p>
  );
}

export function ActionsDeDialogue({ children }: { children: ReactNode }) {
  return <div className={styles.dialogueActions}>{children}</div>;
}
