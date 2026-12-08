import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Planning des équipes",
  description:
    "Démonstration : planning des équipes soignantes d'une clinique. Données fictives.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
