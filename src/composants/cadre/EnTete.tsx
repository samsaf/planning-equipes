import Link from "next/link";
import type { ReactNode } from "react";
import { Etiquette, Logo } from "@/composants/charte";
import styles from "./cadre.module.css";

/** En-tête commun : logo sur fond blanc, navigation, mention de démonstration, état d'accès. */
export function EnTete({ navigation, acces }: { navigation: ReactNode; acces: ReactNode }) {
  return (
    <header className={styles.entete}>
      <Link href="/" className={styles.marque} aria-label="Planning des équipes, accueil">
        <Logo hauteur={52} />
      </Link>
      {navigation}
      <div className={styles.mentions}>
        <Etiquette>Démonstration — données fictives</Etiquette>
        {acces}
      </div>
    </header>
  );
}

/** Pied de page : la baseline du groupe, telle quelle, et le rappel que tout est fictif. */
export function PiedDePage() {
  return (
    <footer className={styles.pied}>
      <p className={`baseline ${styles.signature}`}>Tous acteurs de votre santé</p>
      <p className={styles.note}>Application de démonstration. Agents, services et plannings sont fictifs.</p>
    </footer>
  );
}
