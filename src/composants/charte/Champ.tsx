import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "./cx";

export interface ChampProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "className"> {
  label: ReactNode;
  /** Texte d'aide sous le champ. */
  aide?: ReactNode;
  /** Message d'erreur : remplace l'aide et passe la bordure en rouge. */
  erreur?: ReactNode;
  className?: string;
}

/**
 * Port du composant `Champ` de design-system/components/bundle.js.
 * Seul écart : l'identifiant vient de `useId` (stable entre serveur et navigateur)
 * au lieu d'un compteur global.
 */
export function Champ({ label, aide, erreur, className, id, ...reste }: ChampProps) {
  const idGenere = useId();
  const idChamp = id ?? `am-champ-${idGenere}`;
  const idAide = `${idChamp}-aide`;
  return (
    <div className={cx("am-champ", !!erreur && "am-champ-erreur", className)}>
      <label className="am-champ-label" htmlFor={idChamp}>
        {label}
      </label>
      <input
        {...reste}
        id={idChamp}
        className="am-champ-input"
        aria-invalid={erreur ? true : undefined}
        aria-describedby={aide || erreur ? idAide : undefined}
      />
      {erreur ? (
        <p className="am-champ-msg am-champ-msg-erreur" id={idAide}>
          {erreur}
        </p>
      ) : aide ? (
        <p className="am-champ-msg" id={idAide}>
          {aide}
        </p>
      ) : null}
    </div>
  );
}
