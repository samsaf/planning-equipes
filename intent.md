# Intention — Planning des équipes

## Pourquoi

Dans une clinique, le cadre de santé construit le planning des IDE, AS et ASH de son service sur un tableur. Le tableur ne connaît aucune règle : un repos trop court, un poste en sous-effectif ou un agent absent affecté ne se voient qu'après coup, souvent le jour même.

« Planning des équipes » fait deux choses que le tableur ne fait pas :

1. il rend ces erreurs **impossibles** (refus motivé) ou **visibles tout de suite** (alerte) ;
2. il **construit le planning à la place du cadre** quand c'est possible, et dit pourquoi quand ça ne l'est pas.

## Pour qui

- **Utilisateur du produit** : le cadre de santé d'un service.
- **Public réel** : les développeurs Logimed (Almaviva Santé), pendant une formation Claude Code. L'app est une démonstration montrée en direct sur vidéoprojecteur. Elle doit être impressionnante, fiable et belle.
- Toutes les données sont **fictives**.

## Les quatre moments de la démo

1. **Génération automatique** — un clic remplit la semaine d'un service en respectant toutes les règles, et l'app explique chaque poste qu'elle n'a pas pu couvrir.
2. **Glisser-déposer** — déplacer un agent d'un poste à un autre ; si une règle est enfreinte, refus ou alerte immédiate, règle citée.
3. **Couverture** — une carte de chaleur service × jour × poste qui montre les sous-effectifs de la semaine d'un coup d'œil.
4. **Pilotage depuis Claude (MCP)** — « Marie Dupont, IDE, est absente demain matin en chirurgie, trouve-lui un remplaçant » : Claude utilise les outils de l'app et l'écran ouvert se met à jour en direct, sans recharger.

## Ce qui compte, par ordre de priorité

1. **Une seule source de vérité pour les règles.** Un module pur, testé, utilisé par l'interface, l'API, le générateur et le serveur MCP. Aucune règle réécrite ailleurs.
2. **Fiabilité en direct.** Rien ne doit casser devant la salle : données réinitialisables en un clic, comportement déterministe.
3. **Explicabilité.** Chaque refus cite la règle en français clair ; chaque choix du générateur s'explique en une phrase.
4. **Lisibilité au vidéoprojecteur**, dans la charte Almaviva Santé, sans tics d'interface générée.

## Décisions prises au cadrage (8 décembre 2026)

| Sujet | Décision |
| --- | --- |
| Refus ou alerte | Les règles qui protègent l'agent sont **bloquantes** (repos 11 h, 3 nuits, 5 jours, absence, autre service, un poste par jour). L'effectif minimum est une **alerte** : le déplacement est accepté, le poste dégarni est signalé. |
| Accès | **Lecture libre**, **écriture protégée** par un code de démonstration (variable d'environnement). |
| Marque | Le logo Almaviva Santé est affiché et le dossier du design system est versionné **tel quel** dans le dépôt public. Décision du commanditaire ; la charte rappelle que toute communication est validée par la direction et le service communication. |
| Générateur | Critère de choix : **équité de charge** (le moins de postes sur la semaine ; pour une nuit, le moins de nuits ; à égalité, ordre alphabétique). |
| Hébergement | GitHub `samsaf/planning-equipes` (public), Vercel équipe Gen AI, base Postgres Neon « planning-equipes-db » (Francfort), créée par la Marketplace Vercel. Prévu d'abord sur Supabase ; passé sur Neon faute de pouvoir y créer un projet. |

## Hors périmètre

- Comptes utilisateurs, rôles, authentification nominative.
- Règles RH au-delà de la liste : quotité de travail, plafond d'heures hebdomadaire, types de congés, compétences, souhaits des agents.
- Dérogations (forcer une règle avec un motif).
- Plusieurs établissements, export, impression, notifications, historique et annulation.
- Mise en page mobile : l'app vise un écran d'ordinateur projeté (1280 px de large et plus).
- Toute donnée réelle.

## Contraintes

- Next.js (App Router, TypeScript) sur Vercel ; dépôt GitHub public.
- Postgres chez Neon (à l'origine : Supabase et son temps réel) ; mise à jour en direct par surveillance d'un numéro de version.
- Serveur MCP dans l'app (`mcp-handler`, route `/api/mcp`), protégé par un jeton.
- Vitest pour les règles et le générateur.
- Générateur **déterministe**, sans appel à un LLM.
- Aucun secret dans le code ni dans les commits ; la chaîne de connexion à la base ne quitte jamais le serveur.

## C'est terminé quand

- Toutes les règles ont leurs tests, et ils passent.
- Les quatre moments marchent en production.
- Une action faite via MCP apparaît à l'écran ouvert en moins de 2 secondes.
- Le dépôt ne contient aucun secret.
- Un script de démo de 5 minutes existe, avec au moins un refus motivé par une règle.
