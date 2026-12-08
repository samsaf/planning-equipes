import type { ReactNode } from "react";
import { cx } from "./cx";

/** Titre de page à la manière de la charte : numéro, filet vertical, titre en haut de casse, sous-titre. */
export interface TitrePageProps {
  titre: ReactNode;
  sousTitre?: ReactNode;
  numero?: number | string;
  /** Page intercalaire : fond noir 80 %, titre blanc. */
  intercalaire?: boolean;
  className?: string;
}

/** Port à l'identique du composant `TitrePage` de design-system/components/bundle.js. */
export function TitrePage({ titre, sousTitre, numero, intercalaire, className }: TitrePageProps) {
  if (intercalaire) {
    return (
      <header className={cx("am-intercalaire", className)}>
        <h1 className="am-intercalaire-titre">{titre}</h1>
        {sousTitre ? <p className="am-intercalaire-sous">{sousTitre}</p> : null}
      </header>
    );
  }
  return (
    <header className={cx("am-titre", className)}>
      {numero != null ? <span className="am-titre-num">{numero}</span> : null}
      <span className="am-titre-filet" aria-hidden="true" />
      <div className="am-titre-txt">
        <h1 className="am-titre-h">{titre}</h1>
        {sousTitre ? <p className="am-titre-sous">{sousTitre}</p> : null}
      </div>
    </header>
  );
}
