import type { Message } from "./messages";
import styles from "./planning.module.css";

/**
 * La zone où l'écran parle : refus motivé par une règle, alerte de sous-effectif,
 * action reçue en direct. Toujours présente, pour que la grille ne saute pas.
 */
export function Bandeau({ message }: { message: Message }) {
  return (
    <div className={styles.bandeau} data-ton={message.ton} role="status" aria-live="polite" aria-atomic="true">
      {message.titre ? <strong className={styles.bandeauTitre}>{message.titre}</strong> : null}
      <p className={styles.bandeauTexte}>{message.texte}</p>
      {message.suite ? <span className={styles.bandeauSuite}>{message.suite}</span> : null}
    </div>
  );
}
