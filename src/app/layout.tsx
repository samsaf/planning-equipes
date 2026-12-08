import type { Metadata } from "next";
import { Suspense } from "react";
// La charte Almaviva, importée telle quelle : tokens puis styles des composants.
import "../../design-system/tokens.css";
import "../../design-system/components/bundle.css";
import "./globals.css";
import { FournisseurAcces } from "@/composants/cadre/Acces";
import { EnTete, PiedDePage } from "@/composants/cadre/EnTete";
import { EtatAcces } from "@/composants/cadre/EtatAcces";
import { Navigation } from "@/composants/cadre/Navigation";
import styles from "@/composants/cadre/cadre.module.css";

export const metadata: Metadata = {
  title: "Planning des équipes",
  description: "Démonstration : planning des équipes soignantes d'une clinique. Données fictives.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>
        <FournisseurAcces>
          <div className={styles.page}>
            <EnTete
              navigation={
                // La navigation lit l'adresse : elle se résout après l'enveloppe statique.
                <Suspense fallback={<nav className={styles.navigation} aria-label="Écrans" />}>
                  <Navigation />
                </Suspense>
              }
              acces={<EtatAcces />}
            />
            <main className={styles.contenu}>{children}</main>
            <PiedDePage />
          </div>
        </FournisseurAcces>
      </body>
    </html>
  );
}
