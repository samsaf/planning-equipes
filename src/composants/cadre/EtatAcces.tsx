import styles from "./cadre.module.css";

/**
 * État d'accès affiché dans l'en-tête. Sans code de démonstration, l'application est en lecture seule.
 * (La saisie du code arrive avec le glisser-déposer.)
 */
export function EtatAcces() {
  return <span className={styles.acces}>Lecture seule</span>;
}
