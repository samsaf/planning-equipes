import Link from "next/link";
import type { ReactNode } from "react";
import { ajouterJours } from "@/domaine/calendrier";
import type { Service } from "@/domaine/types";
import styles from "./planning.module.css";

/** Choix du service, navigation de semaine en semaine, action principale de l'écran. */
export function Barre({
  services,
  serviceId,
  lundi,
  semaineEnCours,
  actions,
}: {
  services: Service[];
  serviceId: string;
  lundi: string;
  /** Le lundi de la semaine en cours, s'il est connu. */
  semaineEnCours?: string | null;
  actions?: ReactNode;
}) {
  return (
    <div className={styles.barre}>
      <nav className={styles.services} aria-label="Services">
        {services.map((service) => (
          <Link
            key={service.id}
            href={`/planning/${service.id}/${lundi}`}
            className={styles.service}
            aria-current={service.id === serviceId ? "page" : undefined}
          >
            {service.nom}
          </Link>
        ))}
      </nav>
      <nav className={styles.semaines} aria-label="Semaines">
        <Link className="am-btn am-btn-discret" href={`/planning/${serviceId}/${ajouterJours(lundi, -7)}`}>
          Semaine précédente
        </Link>
        {semaineEnCours && semaineEnCours !== lundi ? (
          <Link className="am-btn am-btn-discret" href={`/planning/${serviceId}/${semaineEnCours}`}>
            Semaine en cours
          </Link>
        ) : null}
        <Link className="am-btn am-btn-discret" href={`/planning/${serviceId}/${ajouterJours(lundi, 7)}`}>
          Semaine suivante
        </Link>
      </nav>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  );
}
