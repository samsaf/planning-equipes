Almaviva Santé est un groupe d'hôpitaux et de cliniques privés. Son identité tient en deux couleurs, un bleu et un orange, un logo manuscrit et une silhouette qui lève les bras. Ces règles valent pour tout écran ou support produit à partir de ce système. Toute communication est validée en amont par la direction et par le service communication.

## Fondamentaux de contenu

- Vouvoyez le patient et donnez des consignes à l'impératif, courtes et concrètes : « Lavez-vous régulièrement les mains », « Gardez une distance d'1 m », « Restez chez vous ».
- En communication interne RH ou RSE, la première personne est permise : « J'éteins les appareils de cuisson lorsqu'ils ne sont pas utilisés ».
- Titres en HAUT DE CASSE, texte courant en bas de casse. Les noms s'écrivent « Prénom NOM » (« Dr Jean-Sébastien BERANGER »).
- La baseline du groupe est « Tous acteurs de votre santé ». Elle s'écrit telle quelle, sans point, dans le style `baseline`.
- L'écriture inclusive au point médian simplifié est employée par la charte (« intervenant.e », « intervenant.es ») : gardez-la pour les fonctions.
- Pas d'émoji, pas de point d'exclamation dans les titres, pas de superlatifs.

## Logo

- Utilisez `assets/Logos/almaviva-sante-logo.svg`, jamais redessiné ni recomposé. Le « A » et la silhouette sont en `bleu-almaviva`, « lma » et « iva » en `orange-almaviva`, « santé » en `bleu-almaviva` (Helvetica Regular). Le mot « Almaviva » est en Complete in Him, police du logo uniquement.
- Zone de protection : autour du logo, un vide au moins égal à deux fois la hauteur du « a » de « santé », soit 23 % de la hauteur du logo. Le composant `Logo` l'applique.
- Fond : blanc ou gris jusqu'à `noir-20`. Sur une photo ou un fond coloré, posez le logo dans une réserve `blanc` ou `noir-10`. Il n'existe pas de version négative : ne passez jamais le logo en blanc.
- Logo d'établissement : logo du groupe aligné à droite, filet `orange-almaviva` de `trait-filet`, puis le nom de l'établissement en Century Gothic `bleu-almaviva`, sur deux lignes (« HÔPITAL PRIVÉ DU » / « VAL D'YERRES », la seconde 1,5 fois plus grande). Le composant `Logo` le compose avec la prop `etablissement`.
- Logos de dispositifs (`patient-debout.svg`, `rse.svg`) : réservés à leur dispositif, jamais à la place du logo du groupe. Leur baseline « By Almaviva » est en Confession.
- En haut ou en bas d'une affiche, d'un roll-up ou d'un document, en respectant la protection et la lisibilité du nom de l'établissement.

## Élément graphique : le « A »

- Le « A » de Almaviva (`assets/Graphisme/a-almaviva.svg`) s'emploie seul : à 100 % comme élément graphique, ou en filigrane à `opacite-a-20` ou `opacite-a-15` pour habiller un document (cartes de visite, cartons praticien).
- Le « A » sans sa barre (`a-almaviva-sans-barre.svg`) est une variation exceptionnelle, réservée aux documents administratifs.
- Le composant `FiligraneA` le pose en arrière-plan.

## Couleurs

- Les deux couleurs principales sont `bleu-almaviva` et `orange-almaviva`. Le bleu porte le texte en couleur, les titres, les aplats et les actions ; l'orange reste un accent (barre du A, filets, encadré en angles, puces).
- L'orange ne porte jamais de texte sur fond clair et ne reçoit jamais de texte blanc : le contraste est de 2,98:1. Sur un aplat orange, écrivez en `noir-100`.
- Texte : `noir-100` ou `noir-80` sur `blanc` ou sur gris. Un titre peut être en `bleu-almaviva`, uniquement sur fond blanc.
- Fonds gris : `noir-10` et `noir-20` au maximum. Pages intercalaires : `intercalaire` (noir 80 %) avec le titre en blanc.
- Les palettes secondaires ne se mélangent pas : livret d'accueil (`accueil-beige`, `accueil-rouge`, avec bleu, orange et `noir-80`) ; maternité (`maternite-bleu`, `maternite-magenta`, `maternite-corail`, `maternite-rose`, orange, `noir-80`, `noir-50`) ; communication RH, et elle seule (`rh-gris-bleu`, `rh-ambre`, `rh-ciel`, bleu, orange) ; RSE (`rse-vert` avec bleu) ; Managers (`managers-vert`, `managers-vert-clair`, orange, noir).
- La charte ne donne une valeur écran que pour les deux couleurs principales (#004899 et #ee7203). Les autres valeurs sont converties de leur CMJN et notées « à valider » dans leurs tokens.
- Pour une interface, passez par les alias : `surface`, `surface-grise`, `texte`, `texte-secondaire`, `filet`, `bordure-champ`, `action`, `sur-action`, `accent`, `erreur`, `focus`.

## Typographie

- Helvetica Neue pour les titres et le texte courant : titres en haut de casse (`titre-page`, Thin, lettres espacées à 0,16 em), texte en bas de casse (`texte`). Prenez garde à la lisibilité : en couleur uniquement sur fond blanc, sinon en noir 100 % ou 80 % sur blanc ou gris.
- DIN pour les sous-titres en haut de casse (`sous-titre`). Le bas de casse est possible pour un texte court, mais préférez Helvetica Neue pour le texte courant. DIN sert aussi aux coordonnées (`coordonnees`) et aux noms (`nom`) sur la papeterie et la signalétique.
- Muli Light en alternative pour les gros titres (`gros-titre`) et pour la baseline (`baseline` : noir 80 %, approche 70, fonds clairs uniquement).
- Arial en alternative pour le texte courant (`texte-arial`) et en repli de DIN pour la signalétique.
- Polices des logos, à ne jamais employer en texte : Complete in Him (Almaviva), Century Gothic (établissements), Ronda (Patient debout, Box patient), Confession (« By Almaviva »), Quicksand (RSE), Avant-garde Extra-light (Managers).
- Helvetica Neue et DIN sont des polices sous licence : aucun fichier n'est fourni ici. Sans licence, les piles retombent sur Helvetica puis Arial ; Muli est chargée depuis Google Fonts sous son nom actuel, Mulish.

## Pictogrammes

- Le style de la charte : un trait irrégulier fait à main levée, en `noir-100`, des contours pas obligatoirement fermés, une forme de couleur qui déborde des contours. Les visages ont tous la même physionomie, homme ou femme ; on ajoute des accessoires (lunettes, chapeau) ou des rides pour une personne âgée.
- Utilisez les pictos de `assets/Pictogrammes/` tels quels. Leur aplat est le bleu clair du catalogue ; la charte autorise de le remplacer par une couleur de la palette du support.
- Livret d'accueil : les pictos sont toujours posés dans un cercle gris (`noir-10`, `rayon-cercle`) : composant `Picto` avec `cercle`.
- Placez-les pour expliquer ou introduire un sujet : sur le rabat d'une chemise les uns au-dessus des autres, ou en bas de page les uns à côté des autres.
- N'utilisez pas d'icônes d'une autre famille à côté de ces pictos. Pour une interface dense (actions de tableau), une famille d'icônes au trait régulier n'est pas définie par la charte : à demander au service communication.

## Mise en page

- Titre de page : numéro (`numero-page`), filet vertical `trait-filet` en `texte`, titre en haut de casse (`titre-page`) et sous-titre (`sous-titre-page`) dessous. Composant `TitrePage`.
- Formes : encadrés, bandeaux et bannières sont à angles droits (`rayon-droit`). Les formes rondes et douces sont réservées aux pictos et aux supports RSE.
- Pas d'ombres portées, pas de dégradés : la charte n'en emploie pas.
- Papeterie : en-tête avec marges de 12 et 17 mm, mentions légales en DIN Regular 6 pt et 8 pt noir 100 % ; cartes de correspondance avec marges de 8 et 14 mm.
- Photos : du personnel de santé en activité ou l'établissement lui-même, avec l'encadré blanc de la charte (`Encadre` variante `blanc`) et le nom de la clinique avec « Almaviva Santé ».
- Vidéos : générique avec logo animé, slogan et sujet en Helvetica sur le bleu de la charte ; intervenant.e présenté avec le `BandeauIntervenant` (encadré orange en angles, nom en blanc, fonction en blanc dans l'encadré bleu, logo en bas à droite).
- Site internet : photo de l'établissement ou bannière standard, avec la baseline du groupe dans les typographies de la charte (`Banniere`).
- Signature mail : logo du groupe ou de l'établissement, Prénom NOM, fonction, adresse postale, adresse mail, site et réseaux sociaux, dans les typographies de la charte.

## Interface

- Les composants écran (`Bouton`, `Champ`, `Etiquette`) sont des ajouts : la charte ne dessine pas d'interface. Ils n'emploient que ses couleurs et ses typographies.
- Bouton principal en `action` avec texte `sur-action` ; un seul bouton principal par écran.
- Focus clavier : anneau plein de 2 px en `focus`, décalé de 2 px, sur tout élément interactif.
- Les composants sont dans `components/bundle.js` sous `window.Almaviva` et attendent React 18 sur la page.
