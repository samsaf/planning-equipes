import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";

export interface BoutonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** principal : aplat bleu ; secondaire : contour bleu ; discret : lien souligné. Défaut principal. */
  variante?: "principal" | "secondaire" | "discret";
}

/** Port à l'identique du composant `Bouton` de design-system/components/bundle.js. */
export function Bouton({ variante = "principal", className, children, type = "button", ...reste }: BoutonProps) {
  return (
    <button {...reste} type={type} className={cx("am-btn", `am-btn-${variante}`, className)}>
      {children}
    </button>
  );
}
