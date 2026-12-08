import Link from "next/link";
import { TitrePage } from "@/composants/charte";
import { Bandeau } from "@/composants/planning/Bandeau";
import type { Message } from "@/composants/planning/messages";
import { ajouterJours, formaterSemaine, lundiDe } from "@/domaine/calendrier";
import type { Etat } from "@/domaine/types";
import { modeleDeLaCouverture, type ModeleCouverture } from "./modele";
import styles from "./couverture.module.css";

const accorder = (nombre: number, singulier: string, pluriel: string) =>
  `${nombre} ${nombre > 1 ? pluriel : singulier}`;

/** Le message par défaut : où en est la semaine, service par service. */
export function etatDeLaCouverture(modele: ModeleCouverture): Message {
  if (modele.sousEffectifs === 0) {
    return { ton: "neutre", texte: "Tous les postes de la semaine atteignent leur effectif minimum, dans tous les services." };
  }
  return {
    ton: "alerte",
    titre: `${accorder(modele.sousEffectifs, "poste", "postes")} en sous-effectif`,
    texte: modele.services
      .map((s) => `${s.service.nom} : ${s.sousEffectifs === 0 ? "aucun" : s.sousEffectifs}`)
      .join(" · "),
  };
}

export interface CouvertureProps {
  etat: Etat;
  lundi: string;
  aujourdhui: string;
  /** Les cases qui viennent de changer (clé « service|jour|créneau »). */
  recents?: ReadonlySet<string>;
  message?: Message | null;
}

/** La carte de couverture : chaque poste de la semaine, complet ou non, pour tous les services. */
export function Couverture({ etat, lundi, aujourdhui, recents, message }: CouvertureProps) {
  const modele = modeleDeLaCouverture(etat, lundi, aujourdhui);
  const semaineEnCours = lundiDe(aujourdhui);
  return (
    <>
      <TitrePage titre="Couverture des postes" sousTitre={`Tous les services · semaine ${formaterSemaine(lundi)}`} />
      <nav className={styles.semaines} aria-label="Semaines">
        <Link className="am-btn am-btn-discret" href={`/couverture/${ajouterJours(lundi, -7)}`}>
          Semaine précédente
        </Link>
        {semaineEnCours !== lundi ? (
          <Link className="am-btn am-btn-discret" href={`/couverture/${semaineEnCours}`}>
            Semaine en cours
          </Link>
        ) : null}
        <Link className="am-btn am-btn-discret" href={`/couverture/${ajouterJours(lundi, 7)}`}>
          Semaine suivante
        </Link>
      </nav>
      <Bandeau message={message ?? etatDeLaCouverture(modele)} />

      <table className={styles.carte}>
        <caption className="hors-ecran">Couverture des postes, semaine {formaterSemaine(lundi)}</caption>
        <colgroup>
          <col className={styles.colService} />
          <col className={styles.colCreneau} />
          {modele.jours.map((j) => (
            <col key={j.jour} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className={styles.tete}>
              Service
            </th>
            <th scope="col" className={styles.tete}>
              Poste
            </th>
            {modele.jours.map((j) => (
              <th key={j.jour} scope="col" className={styles.tete} data-aujourdhui={j.aujourdhui}>
                {j.abrege} {j.quantieme}
                {j.aujourdhui ? <span className={styles.teteNote}>Aujourd&apos;hui</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        {modele.services.map(({ service, sousEffectifs, placesManquantes, lignes }) => (
          <tbody key={service.id} className={styles.groupe}>
            {lignes.map((ligne, rang) => (
              <tr key={ligne.creneau}>
                {rang === 0 ? (
                  <th scope="rowgroup" rowSpan={lignes.length} className={styles.service}>
                    <Link href={`/planning/${service.id}/${lundi}`} className={styles.serviceNom}>
                      {service.nom}
                    </Link>
                    <span className={styles.serviceBilan}>
                      {sousEffectifs === 0
                        ? "Tous les postes sont couverts"
                        : `${accorder(sousEffectifs, "poste", "postes")} en sous-effectif, ${accorder(placesManquantes, "agent manquant", "agents manquants")}`}
                    </span>
                  </th>
                ) : null}
                <th scope="row" className={styles.creneau}>
                  <span className={styles.creneauNom}>{ligne.libelle}</span>
                  <span className={styles.creneauHoraires}>{ligne.horaires}</span>
                </th>
                {ligne.cases.map((laCase) => (
                  <td
                    key={laCase.cle}
                    className={styles.case}
                    data-niveau={laCase.niveau}
                    data-recent={recents?.has(laCase.cle) ?? false}
                  >
                    {laCase.niveau === "ferme" ? (
                      <span className={styles.contenu}>{laCase.texte}</span>
                    ) : (
                      <Link href={laCase.lien} className={styles.contenu} title={laCase.description}>
                        {laCase.texte}
                        <span className="hors-ecran"> — {laCase.description}</span>
                      </Link>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>

      <ul className={styles.legende} aria-label="Légende">
        <li>
          <span className={styles.pastille} data-niveau="complet" aria-hidden />
          Complet : tous les effectifs minimaux sont atteints
        </li>
        <li>
          <span className={styles.pastille} data-niveau="incomplet" aria-hidden />
          Incomplet : il manque des agents
        </li>
        <li>
          <span className={styles.pastille} data-niveau="critique" aria-hidden />
          Critique : une fonction requise n&apos;a aucun agent
        </li>
        <li>
          <span className={styles.pastille} data-niveau="ferme" aria-hidden />
          Service fermé
        </li>
      </ul>
    </>
  );
}
