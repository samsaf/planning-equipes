import type { ReactNode } from "react";
import { cx } from "./cx";

export interface EtiquetteProps {
  /** neutre : gris ; bleu : aplat bleu, texte blanc ; orange : aplat orange, texte noir. Défaut neutre. */
  ton?: "neutre" | "bleu" | "orange";
  children?: ReactNode;
  className?: string;
}

/** Port à l'identique du composant `Etiquette` de design-system/components/bundle.js. */
export function Etiquette({ ton = "neutre", children, className }: EtiquetteProps) {
  return <span className={cx("am-etiquette", `am-etiquette-${ton}`, className)}>{children}</span>;
}
