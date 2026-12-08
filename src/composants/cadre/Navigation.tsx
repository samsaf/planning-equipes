"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./cadre.module.css";

/**
 * Les deux écrans de l'application. On passe de l'un à l'autre en gardant la semaine affichée.
 * Sans semaine connue, « /planning » et « /couverture » renvoient à la semaine en cours.
 */
export function Navigation() {
  const chemin = usePathname();
  const [, ecran, premier, second] = chemin.split("/");
  const semaine = ecran === "planning" ? second : ecran === "couverture" ? premier : undefined;

  const liens = [
    { ecran: "planning", libelle: "Planning", href: semaine ? `/planning/chirurgie/${semaine}` : "/planning" },
    { ecran: "couverture", libelle: "Couverture", href: semaine ? `/couverture/${semaine}` : "/couverture" },
  ];

  return (
    <nav className={styles.navigation} aria-label="Écrans">
      {liens.map((lien) => (
        <Link
          key={lien.ecran}
          href={ecran === lien.ecran ? chemin : lien.href}
          className={styles.lien}
          aria-current={ecran === lien.ecran ? "page" : undefined}
        >
          {lien.libelle}
        </Link>
      ))}
    </nav>
  );
}
