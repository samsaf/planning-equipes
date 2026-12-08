# Script de démonstration — 5 minutes

**Planning des équipes**, démonstration pour la formation Claude Code (Logimed, Almaviva Santé).
Toutes les données sont fictives.

- Application : https://planning-equipes-three.vercel.app
- Code : https://github.com/samsaf/planning-equipes
- Les phrases entre guillemets sont à dire ou à taper telles quelles.
- Les dates dépendent du jour de la séance ; les exemples ci-dessous sont ceux d'une séance le **mardi 8 décembre 2026** (« demain » = mercredi 9). Le scénario tombe juste quel que soit le jour : le jeu de données se cale sur la date du jour à chaque réinitialisation.

---

## Avant la séance (5 minutes, hors chrono)

| # | À faire | Ce qu'on doit voir |
| --- | --- | --- |
| 1 | Ouvrir l'application dans le navigateur projeté, plein écran, zoom 100 %, **une minute avant de commencer**. | Le planning de **Chirurgie 4e**, semaine en cours. En haut à droite : « Lecture seule ». Le tout premier affichage peut prendre une à deux secondes : la base se met en veille après cinq minutes sans visite, puis reste éveillée tant qu'un écran est ouvert. |
| 2 | **Saisir le code** (en haut à droite), entrer le code de démonstration. | « Modification activée ». |
| 3 | En bas de page : **Réinitialiser la démonstration**, confirmer. | Bandeau « Démonstration ». La semaine en cours est presque pleine, 2 postes en sous-effectif en chirurgie. |
| 4 | Ouvrir Claude Code dans un terminal à côté du navigateur. Vérifier le serveur avec `/mcp`. | Le serveur **planning** est connecté et propose 7 outils. |
| 5 | Revenir sur le planning de Chirurgie 4e, semaine en cours. Pendant le temps fort 4, ne plus toucher au navigateur, mais le garder **visible** à côté du terminal. | — |

Brancher le serveur MCP (une seule fois, le jeton reste sur votre poste) :

```bash
claude mcp add --transport http planning https://planning-equipes-three.vercel.app/api/mcp --header "Authorization: Bearer $MCP_TOKEN"
```

`$MCP_TOKEN` est la valeur de la variable du même nom dans `.env.local`. Ne pas la projeter.

---

## 0:00 — Ouverture (20 s)

**Dire :**
« Voici le planning d'une clinique : trois services, trois postes par jour, quarante et un soignants. Cette application a été construite avec Claude Code, à partir d'une spécification. Je vais vous montrer quatre choses, et à chaque fois la même idée : les règles du métier sont écrites à un seul endroit, et tout le monde passe par elles — l'écran, le générateur, et Claude. »

**À l'écran :** la grille de Chirurgie 4e, sept jours en colonnes, matin / après-midi / nuit en lignes. Deux cases cerclées d'orange avec le bandeau « Sous-effectif ». À droite : l'Équipe, puis le Journal.

---

## 0:20 — Temps fort 1 : générer une semaine en un clic (60 s)

| Je fais | Je dis | L'écran montre |
| --- | --- | --- |
| Clic sur **Semaine suivante**. | « La semaine prochaine est vide. Personne n'aime remplir ça à la main. » | Une grille vide, toutes les cases en sous-effectif. |
| Clic sur **Générer la semaine**. | « Un clic. Pas d'IA ici : un algorithme déterministe, qui applique les règles et répartit la charge équitablement. » | La grille se remplit d'un coup, les cases remplies cerclées de bleu pendant deux secondes. Panneau **Rapport de génération** : « 48 affectations créées, 2 places non couvertes ». Les agents placés par le générateur portent un filet bleu (légende : « Affectation proposée par le générateur »). |
| Montrer du doigt les deux lignes du rapport. | « Et il ne cache pas ce qu'il n'a pas su faire. Il reste deux places vides, et il dit pourquoi. » | « vendredi, matin — 1 ASH manquant. Sur 3 ASH : 1 en repos insuffisant, 1 au maximum de jours d'affilée, 1 en absence (Sylvie MERCIER). » |
| Clic sur un agent placé dans la grille. | « Chaque choix est expliqué, lui aussi. » | Bandeau **Pourquoi cet agent** : la raison du choix (le moins chargé de la semaine parmi les agents autorisés). |

---

## 1:20 — Temps fort 2 : glisser-déposer, refus et alerte (70 s)

Clic sur **Semaine en cours** pour revenir à aujourd'hui.

| Je fais | Je dis | L'écran montre |
| --- | --- | --- |
| Attraper **Paul GIRARD** (demain, après-midi) et commencer à le déplacer. | « Je veux passer Paul du soir au matin, demain. Regardez les cases pendant que je le tiens. » | Les cases où Paul ne peut pas aller se grisent **avant** que je lâche. |
| Le lâcher sur **demain, matin**. | « Refusé. Et l'application ne dit pas "erreur" : elle cite la règle. » | Bandeau rouge **« Refusé — Repos de 11 h entre deux postes »** : « Repos insuffisant : Paul GIRARD termine le mardi 8 décembre à 21 h et reprendrait le mercredi 9 décembre à 7 h, soit 10 h de repos. Le minimum est de 11 h. » Paul n'a pas bougé. |
| Glisser **Marie DUPONT** de demain matin vers **demain, après-midi**. | « Deuxième cas : ce déplacement-là est permis, mais il dégarnit le matin. On laisse faire, et on prévient. » | Bandeau orange **« Enregistré, avec une alerte »** : « Chirurgie 4e, mercredi 9 décembre, matin : 1 IDE pour 2 requis. » La case du matin se cercle d'orange. |
| Remettre Marie sur **demain, matin**. | « Je la remets : l'alerte disparaît. Refus pour les règles de sécurité, alerte pour l'effectif : c'est un choix de la spécification. » | Bandeau « Enregistré ». La case du matin redevient normale. |

*Variante clavier, si la question vient :* Tab jusqu'à l'agent, Espace pour le saisir, flèches pour choisir la case, Espace pour déposer.

---

## 2:30 — Temps fort 3 : la carte de couverture (40 s)

| Je fais | Je dis | L'écran montre |
| --- | --- | --- |
| Clic sur **Couverture** dans l'en-tête. | « La même donnée, vue d'en haut : tous les services, tous les postes, toute la semaine. » | Un tableau service × poste × jour. Cases blanches : à l'effectif. Orange : incomplet, avec ce qui manque (« −1 IDE »). Rouge : critique, une fonction entière absente. Gris : service fermé. |
| Montrer la case rouge de Chirurgie, nuit. | « Quatre postes sous l'effectif cette semaine. Le rouge, c'est une nuit sans infirmier. » | « 4 postes en sous-effectif ». |
| Clic sur cette case rouge. | « Un clic m'emmène au bon endroit du planning. » | Le planning de Chirurgie 4e, la case concernée cerclée de bleu quelques secondes. |

---

## 3:10 — Temps fort 4 : piloter depuis Claude (90 s)

Placer le navigateur et le terminal côte à côte. **Ne plus toucher au navigateur**, et ne pas le recouvrir : un onglet masqué cesse de se mettre à jour, puis rattrape tout dès qu'il redevient visible.

**Dire :**
« Dernière chose. Il est 7 h, le téléphone sonne : une infirmière est malade. Je ne vais pas ouvrir l'application. Je vais le dire à Claude. »

**Taper dans Claude Code :**

> Marie Dupont, IDE, est absente demain matin en chirurgie, trouve-lui un remplaçant.

| Ce que fait Claude | L'écran du planning, sans rechargement |
| --- | --- |
| `planning` — lit la date du jour et la semaine. | Rien ne bouge. |
| `declarer_absence` — Marie DUPONT, demain. | Marie disparaît de demain matin. La case se cercle d'orange : « 1 IDE pour 2 requis ». Journal : **Claude (MCP)** — « Absence : Marie DUPONT, le mercredi 9 décembre. 1 poste libéré… ». |
| `agents_disponibles` — demain matin, IDE. | Rien ne bouge. Claude reçoit : 1 disponible (Emma PETIT), 7 écartés, chacun avec sa règle. |
| `affecter` — Emma PETIT. | **Emma PETIT** apparaît dans la case, qui redevient normale. Journal : **Claude (MCP)** — « Affectation : Emma PETIT, Chirurgie 4e, mercredi 9 décembre, matin. » |

**Dire, pendant que l'écran se met à jour :**
« Je n'ai pas touché au navigateur. Claude a appelé quatre outils sur le serveur MCP de l'application ; chaque écriture arrive à l'écran en une seconde environ. »

**Le refus motivé — taper ensuite :**

> Finalement, mets plutôt Claire Moreau à la place d'Emma Petit demain matin.

| Ce que fait Claude | L'écran du planning |
| --- | --- |
| `retirer_affectation` — Emma PETIT, demain. | Emma disparaît, la case repasse en alerte. |
| `affecter` — Claire MOREAU → **refusé**. | Claire n'apparaît pas. Journal : **Claude (MCP)** — « Refus : Repos insuffisant : Claire MOREAU termine le mardi 8 décembre à 21 h et reprendrait le mercredi 9 décembre à 7 h, soit 10 h de repos. Le minimum est de 11 h. » |
| Claude répond en citant la règle **« Repos de 11 h entre deux postes »**, et propose de remettre Emma PETIT. | Si on accepte : Emma revient, la case redevient normale. |

**Dire :**
« Claude ne peut pas contourner la règle : il passe par le même code que mon glisser-déposer de tout à l'heure. Même fichier, mêmes tests, même message. »

*Si Claude vérifie d'abord avec `agents_disponibles` et annonce le refus sans tenter l'affectation, c'est le même résultat : la règle et le message viennent du même endroit. Pour forcer la tentative : « Essaie quand même de l'affecter. »*

---

## 4:40 — Conclusion (20 s)

**Dire :**
« Une spécification validée avant d'écrire une ligne. Un seul fichier pour les règles, `src/domaine/regles.ts`, couvert par des tests écrits avant le code. Et quatre façons de s'en servir : l'écran, le générateur, la carte de couverture, Claude. Le dépôt est public, sans aucun secret dedans. »

**À l'écran :** le planning de Chirurgie 4e, le Journal montrant côte à côte des lignes « Interface », « Générateur » et « Claude (MCP) ».

---

## Si quelque chose se passe mal

| Symptôme | Geste |
| --- | --- |
| Le planning n'est pas dans l'état de départ (répétition précédente). | **Réinitialiser la démonstration** en bas de page, puis reprendre. Une seconde. |
| « Lecture seule » : un glisser-déposer ouvre la fenêtre du code. | Saisir le code de démonstration ; l'accès tient 12 heures. |
| Indicateur « Connexion interrompue ». | Attendre : l'écran continue d'interroger le serveur et se remet à jour seul. Sinon, recharger la page. |
| Rien ne bouge à l'écran alors que Claude a répondu. | Le navigateur est masqué ou recouvert : le remettre au premier plan, il se met à jour aussitôt. |
| Claude ne trouve pas le serveur. | `/mcp` dans Claude Code ; s'il manque, relancer la commande `claude mcp add` ci-dessus. |
| Claude demande la date. | « Appelle l'outil planning, il te donne la date du jour. » |
| Le réseau de la salle tombe. | Passer en partage de connexion : l'application et sa base sont en ligne, rien ne tourne en local. À défaut, montrer les captures du dossier `preuves/`. |

## Questions probables

- **« Et si deux personnes modifient en même temps ? »** Une contrainte d'unicité en base (un poste par agent et par jour) tranche ; l'application relit les règles et renvoie le refus motivé.
- **« Le générateur utilise-t-il une IA ? »** Non. Même entrée, même sortie : c'est testé.
- **« Qui peut écrire ? »** L'interface avec le code de démonstration, Claude avec un jeton. La lecture est libre. La chaîne de connexion à la base ne quitte jamais le serveur : le navigateur ne parle qu'à l'API.
- **« Comment l'écran se met-il à jour sans rechargement ? »** Chaque écriture fait avancer un numéro de version en base, dans la même transaction. L'écran demande ce numéro au serveur toutes les 700 millisecondes ; s'il a bougé, il reçoit le nouvel état et met en évidence les cases changées. Mesuré en production : 0,6 à 1,2 seconde entre l'appel de l'outil et l'affichage.
- **« Où sont les règles ? »** `src/domaine/regles.ts`. Un test d'architecture échoue si une règle est réécrite ailleurs.
