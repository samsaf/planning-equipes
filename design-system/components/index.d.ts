import type * as React from 'react';

/** Logo du groupe, avec sa zone de protection, ou bloc logo d'établissement. */
export interface LogoProps {
  /** Hauteur du logo seul, en px. Défaut 64. */
  hauteur?: number;
  /** Ajoute la zone de protection (23 % de la hauteur) tout autour. Défaut true. */
  protection?: boolean;
  /** Nom d'établissement sur deux lignes, ex. ['Hôpital privé du', "Val d'Yerres"]. Affiché en haut de casse sous un filet orange. */
  etablissement?: [string, string?];
  className?: string;
}
export declare function Logo(props: LogoProps): React.ReactElement;

/** Le « A » de Almaviva en élément graphique ou en filigrane. */
export interface FiligraneAProps {
  /** Opacité : 1, 0.2 ou 0.15. Défaut 0.15. */
  opacite?: 1 | 0.2 | 0.15;
  /** false : « A » sans barre, documents administratifs uniquement. Défaut true. */
  barre?: boolean;
  /** Hauteur en px. Défaut 240. */
  taille?: number;
  className?: string;
}
export declare function FiligraneA(props: FiligraneAProps): React.ReactElement;

/** Titre de page à la manière de la charte : numéro, filet vertical, titre en haut de casse, sous-titre. */
export interface TitrePageProps {
  titre: React.ReactNode;
  sousTitre?: React.ReactNode;
  numero?: number | string;
  /** Page intercalaire : fond noir 80 %, titre blanc. */
  intercalaire?: boolean;
  className?: string;
}
export declare function TitrePage(props: TitrePageProps): React.ReactElement;

export interface BoutonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** principal : aplat bleu ; secondaire : contour bleu ; discret : lien souligné. Défaut principal. */
  variante?: 'principal' | 'secondaire' | 'discret';
}
export declare function Bouton(props: BoutonProps): React.ReactElement;

export interface ChampProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'> {
  label: React.ReactNode;
  /** Texte d'aide sous le champ. */
  aide?: React.ReactNode;
  /** Message d'erreur : remplace l'aide et passe la bordure en rouge. */
  erreur?: React.ReactNode;
  className?: string;
}
export declare function Champ(props: ChampProps): React.ReactElement;

export interface EtiquetteProps {
  /** neutre : gris ; bleu : aplat bleu, texte blanc ; orange : aplat orange, texte noir. Défaut neutre. */
  ton?: 'neutre' | 'bleu' | 'orange';
  children?: React.ReactNode;
  className?: string;
}
export declare function Etiquette(props: EtiquetteProps): React.ReactElement;

export interface EncadreProps {
  /** blanc : cadre blanc d'un filet, posé sur photo ; angles : quatre angles orange, autour d'un nom. Défaut blanc. */
  variante?: 'blanc' | 'angles';
  children?: React.ReactNode;
  className?: string;
}
export declare function Encadre(props: EncadreProps): React.ReactElement;

/** Habillage d'une vidéo : nom dans l'encadré orange, fonction dans l'encadré bleu, logo en bas à droite. */
export interface BandeauIntervenantProps {
  nom: React.ReactNode;
  fonction: React.ReactNode;
  /** Affiche le logo en bas à droite. Défaut true. */
  logo?: boolean;
  className?: string;
}
export declare function BandeauIntervenant(props: BandeauIntervenantProps): React.ReactElement;

export interface BanniereLien { titre: string; sousTitre?: string; href?: string }
/** Bannière de site : photo de l'établissement (ou bannière standard bleue) et baseline du groupe. */
export interface BanniereProps {
  /** URL de la photo. Sans photo : bannière standard en bleu Almaviva. */
  image?: string;
  /** Défaut « Tous acteurs de votre santé ». */
  titre?: React.ReactNode;
  sousTitre?: React.ReactNode;
  liens?: BanniereLien[];
  /** Voile sombre sur la photo pour la lisibilité du texte blanc. Défaut true. */
  voile?: boolean;
  className?: string;
}
export declare function Banniere(props: BanniereProps): React.ReactElement;

export interface PictoProps {
  /** URL d'un picto de assets/Pictogrammes. */
  src: string;
  /** Texte alternatif ; vide si le picto est décoratif. */
  alt?: string;
  /** Cercle gris noir-10 (livret d'accueil). Défaut false. */
  cercle?: boolean;
  /** Côté en px. Défaut 64. */
  taille?: number;
  className?: string;
}
export declare function Picto(props: PictoProps): React.ReactElement;

declare global {
  interface Window {
    Almaviva: {
      Logo: typeof Logo; FiligraneA: typeof FiligraneA; TitrePage: typeof TitrePage; Bouton: typeof Bouton;
      Champ: typeof Champ; Etiquette: typeof Etiquette; Encadre: typeof Encadre;
      BandeauIntervenant: typeof BandeauIntervenant; Banniere: typeof Banniere; Picto: typeof Picto;
    };
  }
}
