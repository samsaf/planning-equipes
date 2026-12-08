"use client";

import { Bouton } from "@/composants/charte";
import { useAcces } from "./Acces";
import styles from "./cadre.module.css";

/** État d'accès dans l'en-tête : lecture seule, ou modification activée. */
export function EtatAcces() {
  const acces = useAcces();
  if (acces.ecriture) {
    return (
      <span className={styles.etatAcces}>
        <span className={`${styles.acces} ${styles.accesActif}`}>Modification activée</span>
        <Bouton variante="discret" onClick={() => void acces.verrouiller()}>
          Verrouiller
        </Bouton>
      </span>
    );
  }
  return (
    <span className={styles.etatAcces}>
      <span className={styles.acces}>Lecture seule</span>
      <Bouton variante="discret" onClick={acces.demander}>
        Saisir le code
      </Bouton>
    </span>
  );
}
