import type { CSSProperties } from "react";
import { cx } from "./cx";
import { LOGO_SVG } from "./logoSvg";

/** Logo du groupe, avec sa zone de protection, ou bloc logo d'établissement. */
export interface LogoProps {
  /** Hauteur du logo seul, en px. Défaut 64. */
  hauteur?: number;
  /** Ajoute la zone de protection (23 % de la hauteur) tout autour. Défaut true. */
  protection?: boolean;
  /** Nom d'établissement sur deux lignes. Affiché en haut de casse sous un filet orange. */
  etablissement?: [string, string?];
  className?: string;
}

function Marque({ label }: { label: string | null }) {
  return (
    <span
      className="am-logo-mark"
      role={label ? "img" : undefined}
      aria-label={label ?? undefined}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: LOGO_SVG }}
    />
  );
}

/** Port à l'identique du composant `Logo` de design-system/components/bundle.js. */
export function Logo({ hauteur = 64, protection = true, etablissement, className }: LogoProps) {
  const style = { "--am-logo-h": `${hauteur}px` } as CSSProperties;
  return (
    <span className={cx("am-logo", protection && "am-logo-protege", className)} style={style}>
      {etablissement ? (
        <span className="am-logo-lockup" role="img" aria-label={`Almaviva Santé, ${etablissement.join(" ")}`}>
          <Marque label={null} />
          <span className="am-logo-filet" aria-hidden="true" />
          <span className="am-logo-etab" aria-hidden="true">
            <span className="am-logo-etab-1">{etablissement[0]}</span>
            {etablissement[1] ? <span className="am-logo-etab-2">{etablissement[1]}</span> : null}
          </span>
        </span>
      ) : (
        <Marque label="Almaviva Santé" />
      )}
    </span>
  );
}
