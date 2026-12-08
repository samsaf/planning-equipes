# Plan — Planning des équipes

Référence : `intent.md`, `spec.md` (validés le 8 décembre 2026).

Chaque étape est courte, se termine par **un commit** et par **une preuve** que je vous montre avant de passer à la suivante. Si une preuve échoue, je m'arrête et je le dis.

> **Mise à jour du 8 décembre 2026.** Les étapes 6 et 9 ont été réalisées autrement que prévu : la création du projet Supabase étant bloquée (limite de projets du compte), la base est sur **Neon** (Postgres), et le temps réel Supabase est remplacé par la surveillance d'un numéro de version (spec, sections 2 et 9). Les lignes ci-dessous gardent le texte validé à l'origine.

## Ce dont j'ai besoin de vous

| Quand | Quoi |
| --- | --- |
| Avant l'étape 6 | Connecter le **MCP Supabase** (bouton « Connecter » de la conversation). Sans lui, je m'arrête à la fin de l'étape 5. |
| Étape 15 | Rien à saisir : je génère `MCP_TOKEN`, `DEMO_CODE` et `COOKIE_SECRET` dans `.env.local` et dans Vercel, sans les afficher dans la conversation. Vous lirez le code de démonstration dans `.env.local`. |

## Un écart par rapport à votre méthode, à valider

Votre énoncé place le déploiement après toute l'implémentation. Je propose de **déployer dès le premier écran** (étape 9) : chaque étape d'interface est alors prouvée sur l'URL de production, et les surprises propres à Vercel (variables, Realtime, route MCP) arrivent tôt plutôt que la veille de la démo. L'étape 15 reste la mise en production complète et son contrôle.

## Étapes

### A. Socle

| # | Étape | Preuve | Commit |
| --- | --- | --- | --- |
| 1 | **Projet.** Renommer `Design/` en `design-system/`. Next.js (App Router, TypeScript), Vitest, `.gitignore` avec `.env.local`, `.env.example` vide. Dépôt public `samsaf/planning-equipes`. | `npm run build` et `npm test` passent ; URL du dépôt ; `git ls-files` sans fichier d'environnement. | `socle : Next.js, Vitest, design system` |

### B. Domaine — tests d'abord

| # | Étape | Preuve | Commit |
| --- | --- | --- | --- |
| 2 | **Tests des règles, rouges.** Types du domaine, signatures vides, et tous les scénarios de la spec 4.3 (8 règles, seuil des 11 h, ponts, chevauchement de semaines, violations multiples) plus la couverture. | Sortie Vitest : tous les tests en échec, aucun en erreur de compilation. | `règles : tests (rouges)` |
| 3 | **Règles, vert.** `regles.ts`, `couverture`, messages en français. Test d'architecture : aucune règle hors du module. | Sortie Vitest : tout vert. | `règles : implémentation` |
| 4 | **Tests du générateur, rouges.** Scénarios de la spec 5 : déterminisme, aucune violation, équité, égalité, nuit, existant conservé, juste le minimum, non-couvert expliqué. | Sortie Vitest : tests du générateur en échec, règles toujours vertes. | `générateur : tests (rouges)` |
| 5 | **Générateur, vert**, et **jeu de démonstration** calé sur la date du jour, avec son test (Marie DUPONT en poste demain matin, un remplaçant éligible, un IDE écarté pour repos, 1 à 3 places non couvertes en semaine suivante). | Sortie Vitest : tout vert ; extrait d'un rapport de génération lisible. | `générateur et données de démo` |

### C. Données

| # | Étape | Preuve | Commit |
| --- | --- | --- | --- |
| 6 | **Supabase.** Projet « planning-equipes » (Paris), schéma, RLS, publication Realtime, via le MCP Supabase ; migrations versionnées. Chargement des données de démo. | Liste des tables et nombre de lignes ; une lecture avec la clé `anon` réussit, une écriture avec la clé `anon` est refusée. | `supabase : schéma, RLS, realtime` |
| 7 | **Cas d'usage et API.** `affecter`, `deplacer`, `retirer`, `declarerAbsence`, `genererPlanning`, `reinitialiserDemo` ; routes ; accès par code et cookie signé. | Appels réels en local : affectation acceptée, refus `422` avec la règle citée, `401` sans cookie, alerte de sous-effectif. | `application et API` |

### D. Interface

| # | Étape | Preuve | Commit |
| --- | --- | --- | --- |
| 8 | **Charte et cadre commun.** `tokens.css` et `bundle.css` importés tels quels ; `Logo`, `TitrePage`, `Bouton`, `Champ`, `Etiquette` portés ; en-tête, navigation, mention de démonstration. | Capture d'écran en 1280 px. | `interface : charte et cadre` |
| 9 | **Planning en lecture, en direct.** Grille, compteurs, colonne Équipe, journal, abonnement Realtime. **Premier déploiement Vercel.** | URL de production ; une ligne modifiée en base apparaît à l'écran sans recharger (capture avant / après). | `planning : lecture et temps réel` |
| 10 | **Glisser-déposer.** Affecter, déplacer, retirer ; cases interdites grisées pendant le glisser ; bandeau de refus et d'alerte ; saisie du code. | Captures sur la production : un refus `REPOS_11H` avec son message, une alerte `EFFECTIF_MINIMUM`. | `planning : glisser-déposer et règles` |
| 11 | **Génération.** Bouton, rapport, explication par agent, déclaration d'absence, réinitialisation. | Capture du rapport avec au moins une place non couverte expliquée. | `planning : génération et rapport` |
| 12 | **Couverture.** Carte de chaleur à trois niveaux, totaux, lien vers le planning, mise à jour en direct. | Capture ; un retrait d'agent fait changer une case de niveau sans recharger. | `couverture : carte de chaleur` |
| 13 | **Relecture d'interface.** Lisibilité à distance (tailles, contrastes), clavier, respect de la charte point par point, chasse aux tics d'interface générée. | Liste des écarts trouvés et corrigés ; captures finales des deux écrans. | `interface : relecture` |

### E. MCP et production

| # | Étape | Preuve | Commit |
| --- | --- | --- | --- |
| 14 | **Serveur MCP.** Route `/api/mcp`, jeton, les 7 outils branchés sur les cas d'usage. | En local : `401` sans jeton ; liste des outils ; un appel réussi par outil. | `mcp : serveur et outils` |
| 15 | **Production.** Variables dans Vercel, déploiement, contrôle des secrets (index et historique git, bundle client sans clé `service_role`). | URL de production ; résultat du contrôle des secrets. | `production` |
| 16 | **MCP dans Claude Code.** Branchement, vérification de chaque outil sur la production, mesure du délai d'affichage. | Un appel par outil depuis Claude ; délai mesuré entre l'action MCP et l'écran, objectif moins de 2 s. | — |
| 17 | **Script de démo de 5 minutes** (`demo.md`) : phrases exactes à dire à Claude, ce qui doit apparaître à chaque étape, un refus motivé. Répétition complète sur la production, depuis une réinitialisation. | `demo.md` ; compte rendu de la répétition, étape par étape. | `script de démo` |

## Critères de fin, repris de l'énoncé

| Critère | Vérifié à l'étape |
| --- | --- |
| Toutes les règles ont leurs tests, et ils passent | 3, 5, puis à chaque commit |
| Les quatre moments marchent en production | 10, 11, 12, 16, rejoués en 17 |
| Une action MCP apparaît à l'écran en moins de 2 s | 16 |
| Le dépôt ne contient aucun secret | 1, 15 |
