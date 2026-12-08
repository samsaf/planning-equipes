import { heure } from "./Journal";
import { lignesDuRapport, placesNonCouvertes, type RapportAffiche } from "./modeleRapport";
import styles from "./planning.module.css";

const accorder = (nombre: number, singulier: string, pluriel: string) =>
  `${nombre} ${nombre > 1 ? pluriel : singulier}`;

/** Ce que le générateur vient de faire, et surtout ce qu'il n'a pas pu faire, avec la raison. */
export function RapportDeGeneration({ rapport, surFermeture }: { rapport: RapportAffiche; surFermeture: () => void }) {
  const lignes = lignesDuRapport(rapport.nonCouverts);
  const places = placesNonCouvertes(rapport.nonCouverts);
  return (
    <section className={styles.rapport} aria-labelledby="titre-rapport" data-complet={places === 0}>
      <div className={styles.rapportTete}>
        <h2 id="titre-rapport" className={styles.titreBloc}>
          Rapport de génération
        </h2>
        <button type="button" className="am-btn am-btn-discret" onClick={surFermeture}>
          Fermer
        </button>
      </div>
      <p className={styles.rapportBilan}>
        <strong>
          {rapport.affectationsCreees === 0
            ? "Aucune affectation à créer"
            : accorder(rapport.affectationsCreees, "affectation créée", "affectations créées")}
        </strong>
        {places === 0
          ? ". Tous les postes de la semaine atteignent leur effectif minimum."
          : `. ${accorder(places, "place n'a pas pu être couverte", "places n'ont pas pu être couvertes")} :`}
      </p>
      {lignes.length > 0 ? (
        <ol className={styles.rapportLignes}>
          {lignes.map((ligne) => (
            <li key={ligne.cle} className={styles.rapportLigne}>
              <p className={styles.rapportOu}>{ligne.ou}</p>
              <p className={styles.rapportQuoi}>{ligne.quoi}</p>
              <p className={styles.rapportPourquoi}>{ligne.pourquoi}</p>
            </li>
          ))}
        </ol>
      ) : null}
      <p className={styles.rapportHeure}>
        Généré à <time dateTime={rapport.creeLe}>{heure(rapport.creeLe)}</time>
      </p>
    </section>
  );
}
