import { Bouton, TitrePage } from "@/composants/charte";
import styles from "./planning.module.css";

/** Ce qu'un écran montre tant que ses données ne sont pas là, ou si elles n'arrivent pas. */
export function Chargement({
  titre,
  sousTitre,
  echec,
  erreur,
  recharger,
}: {
  titre: string;
  sousTitre: string;
  /** La phrase à afficher si le chargement échoue. */
  echec: string;
  erreur: boolean;
  recharger: () => void;
}) {
  return (
    <>
      <TitrePage titre={titre} sousTitre={sousTitre} />
      <div className={styles.etat} role="status">
        {erreur ? (
          <>
            <p>{echec} Vérifiez la connexion, puis réessayez.</p>
            <Bouton variante="secondaire" onClick={recharger}>
              Réessayer
            </Bouton>
          </>
        ) : (
          <p>Chargement…</p>
        )}
      </div>
    </>
  );
}
