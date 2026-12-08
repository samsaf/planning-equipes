# Spécification — Planning des équipes

Référence : `intent.md`. Les exemples chiffrés utilisent la semaine du **lundi 7 au dimanche 13 décembre 2026**. Tous les noms sont inventés.

Les points que j'ai dû trancher sans consigne sont regroupés en fin de document, section 13 : c'est la partie à relire en priorité.

---

## 1. Vocabulaire

| Terme | Sens dans l'app |
| --- | --- |
| **Service** | Unité de soins : Chirurgie 4e, Médecine, Ambulatoire. |
| **Agent** | Un soignant, rattaché à un seul service, avec une seule fonction. |
| **Fonction** | `IDE` (infirmier), `AS` (aide-soignant), `ASH` (agent des services hospitaliers). |
| **Créneau** | `matin` 7 h–14 h, `apres_midi` 14 h–21 h, `nuit` 21 h–7 h le lendemain. |
| **Poste** | Un créneau d'un service un jour donné : (service, jour, créneau). « Chirurgie 4e, mardi 8, matin ». |
| **Affectation** | Un agent placé sur un poste. |
| **Effectif minimum** | Nombre d'agents requis par service, créneau et fonction. |
| **Sous-effectif** | Poste où au moins une fonction est sous son minimum. |
| **Semaine** | Du lundi au dimanche, désignée par la date de son lundi (`2026-12-07`). |

Un poste appartient au **jour où il commence** : la nuit du lundi 7 va du lundi 21 h au mardi 7 h et compte pour le lundi. Les heures sont des heures locales, Europe/Paris.

---

## 2. Modèle de données (Postgres, hébergé chez Neon)

```
services ──< agents ──< affectations
   │            └────< absences
   └──< effectifs_minimum
rapports_generation, evenements (journal d'activité)
```

| Table | Colonnes | Contraintes |
| --- | --- | --- |
| `services` | `id` text (`chirurgie`, `medecine`, `ambulatoire`), `nom` text, `ordre` int, `jours_ouverts` int[] (1 = lundi … 7 = dimanche) | PK `id` |
| `effectifs_minimum` | `service_id`, `creneau`, `fonction`, `minimum` int ≥ 1 | PK (`service_id`, `creneau`, `fonction`). Pas de ligne = créneau fermé ou fonction non requise. |
| `agents` | `id` text lisible (`marie-dupont`), `prenom`, `nom`, `fonction`, `service_id` | PK `id` |
| `affectations` | `id` uuid, `agent_id`, `service_id`, `jour` date, `creneau`, `origine` (`interface`, `generateur`, `mcp`), `explication` text nul, `cree_le` | PK `id` ; unique (`agent_id`, `jour`) |
| `absences` | `id` uuid, `agent_id`, `du` date, `au` date, `motif` text nul, `cree_le` | `du` ≤ `au` |
| `rapports_generation` | `id` uuid, `service_id`, `semaine` date, `affectations_creees` int, `non_couverts` jsonb, `cree_le` | — |
| `evenements` | `id` uuid, `cree_le`, `origine`, `type`, `message` text, `service_id` nul, `jour` nul, `creneau` nul | Journal affiché à l'écran. |

Types énumérés Postgres : `creneau`, `fonction`, `origine`.

**La contrainte unique (`agent_id`, `jour`)** n'est pas une seconde implémentation de la règle « un poste par jour » : c'est un filet contre deux écritures simultanées. Le refus motivé vient toujours du module de règles.

**Accès à la base** : seul le serveur Next.js s'y connecte, avec la chaîne de connexion `DATABASE_URL`. Le navigateur n'a ni clé ni accès direct : il lit par `GET /api/etat` et écrit par les routes protégées.

**Numéro de version** : la table `version_planning` tient en une ligne (`numero` bigint). Un déclencheur l'incrémente à chaque écriture sur `affectations`, `absences`, `rapports_generation` et `evenements`, **dans la même transaction** : le nouveau numéro n'est visible qu'une fois les données validées. C'est ce numéro que les écrans ouverts surveillent (section 9).

Le schéma est versionné dans `base/schema.sql` ; il est rejouable (`npm run base:schema`).

> **Changement par rapport à la version validée** : la spec prévoyait Supabase (RLS, clé `anon`, Realtime). La création du projet Supabase étant bloquée par la limite de projets du compte, la base est passée sur Neon à la demande du commanditaire. Le modèle de données, les règles, l'API d'écriture et le serveur MCP sont inchangés ; seuls changent la lecture (par l'API) et la mise à jour en direct (section 9).

---

## 3. Paramétrage des services

| Service | Jours ouverts | Créneau | IDE | AS | ASH |
| --- | --- | --- | --- | --- | --- |
| Chirurgie 4e | 7 j / 7 | matin | 2 | 1 | 1 |
| | | après-midi | 2 | 1 | 1 |
| | | nuit | 1 | 1 | — |
| Médecine | 7 j / 7 | matin | 2 | 1 | 1 |
| | | après-midi | 1 | 1 | 1 |
| | | nuit | 1 | 1 | — |
| Ambulatoire | lundi–vendredi | matin | 2 | 1 | 1 |
| | | après-midi | 2 | 1 | — |
| | | nuit | fermé | | |

Les minimums sont identiques tous les jours d'ouverture. Ce sont des minimums : un poste peut compter plus d'agents.

Effectifs : Chirurgie 4e 16 agents (8 IDE, 5 AS, 3 ASH) ; Médecine 15 (7 IDE, 5 AS, 3 ASH) ; Ambulatoire 10 (5 IDE, 3 AS, 2 ASH). Total 41.

---

## 4. Règles métier

### 4.1 Le module

Un seul module pur, `src/domaine/regles.ts` : aucune lecture de base, aucun accès réseau, aucune horloge. Il reçoit un **état** (services, effectifs minimum, agents, affectations, absences) et répond.

```ts
verifierAffectation(etat, { agentId, poste, deplaceDepuis? }) → Verdict
calculerCouverture(etat, serviceId, lundi) → CouverturePoste[]
agentsDisponibles(etat, poste, fonction?) → { eligibles, ecartes }

type Verdict = {
  autorise: boolean        // false dès qu'il y a une violation
  violations: Violation[]  // règles bloquantes enfreintes, toutes listées
  alertes: Violation[]     // sous-effectifs créés par l'opération
}
type Violation = { regle: CodeRegle; message: string }
```

Les constantes (horaires des créneaux, 11 h, 3 nuits, 5 jours) n'existent que dans ce fichier. Qui l'appelle :

| Appelant | Usage |
| --- | --- |
| Interface | Pendant le glisser : quelles cases sont interdites et pourquoi, sans aller-retour serveur. |
| API | Revalide côté serveur avant toute écriture. |
| Générateur | Ne retient que les candidats dont le verdict est `autorise`. |
| Serveur MCP | Passe par les mêmes cas d'usage que l'API. |

Un test d'architecture vérifie qu'aucun autre fichier de `src/` ne compare des heures de repos ni ne compte des nuits ou des jours consécutifs.

### 4.2 Catalogue

| Code | Règle | Effet |
| --- | --- | --- |
| `UN_POSTE_PAR_JOUR` | Un agent n'a qu'un poste par jour. | Refus |
| `REPOS_11H` | Au moins 11 h entre la fin d'un poste et le début du suivant. | Refus |
| `NUITS_CONSECUTIVES` | Au plus 3 nuits consécutives. | Refus |
| `JOURS_CONSECUTIFS` | Au plus 5 jours travaillés d'affilée. | Refus |
| `AGENT_ABSENT` | Un agent absent ne peut pas être affecté. | Refus |
| `AUTRE_SERVICE` | Un agent ne travaille que dans son service. | Refus |
| `POSTE_FERME` | Le service n'ouvre pas ce créneau ce jour-là. | Refus |
| `EFFECTIF_MINIMUM` | Minimum par service, créneau et fonction. | Alerte |

Toutes les violations sont renvoyées, dans l'ordre du tableau ; l'interface affiche la première en titre et les autres dessous.

### 4.3 Scénarios

Agents des exemples, tous en Chirurgie 4e sauf mention : Marie DUPONT, Claire MOREAU, Emma PETIT, Paul GIRARD, Hugo LAMBERT (IDE) ; Lucas BERNARD (IDE, Médecine).

#### `UN_POSTE_PAR_JOUR`

- **Étant donné** Marie DUPONT affectée le mardi 8, matin
  **Quand** on l'affecte en plus le mardi 8, après-midi
  **Alors** refus : « Marie DUPONT est déjà en poste le mardi 8 décembre (matin). Un agent n'a qu'un poste par jour. »
- **Étant donné** la même situation
  **Quand** on **déplace** son poste du mardi 8 matin vers le mardi 8 après-midi
  **Alors** accepté : le poste d'origine est libéré, ce n'est pas un second poste.

#### `REPOS_11H`

Repos entre deux postes, calculé de la fin du premier au début du second :

| Premier poste | Poste suivant | Repos | Verdict |
| --- | --- | --- | --- |
| après-midi J (fin 21 h) | matin J+1 (7 h) | 10 h | **refus** |
| nuit J (fin J+1 à 7 h) | matin J+1 (7 h) | 0 h | **refus** |
| nuit J (fin J+1 à 7 h) | après-midi J+1 (14 h) | 7 h | **refus** |
| nuit J | nuit J+1 (21 h) | 14 h | accepté |
| matin J (fin 14 h) | matin J+1 | 17 h | accepté |
| après-midi J | après-midi J+1 | 17 h | accepté |
| matin J | après-midi J+1 | 24 h | accepté |
| nuit J | matin J+2 | 24 h | accepté |

- **Étant donné** Claire MOREAU affectée le mardi 8, après-midi (fin 21 h)
  **Quand** on l'affecte le mercredi 9, matin (début 7 h)
  **Alors** refus : « Repos insuffisant : Claire MOREAU termine le mardi 8 décembre à 21 h et reprendrait le mercredi 9 décembre à 7 h, soit 10 h de repos. Le minimum est de 11 h. »
- **Étant donné** Paul GIRARD affecté la nuit du lundi 7 (fin mardi 7 h)
  **Quand** on l'affecte le mardi 8, après-midi (14 h)
  **Alors** refus, 7 h de repos.
- **Étant donné** Paul GIRARD affecté la nuit du lundi 7
  **Quand** on l'affecte la nuit du mardi 8 (21 h)
  **Alors** accepté, 14 h de repos.
- **Dans l'autre sens** — **Étant donné** Hugo LAMBERT affecté le mercredi 9, matin
  **Quand** on l'affecte le mardi 8, après-midi
  **Alors** refus : « Repos insuffisant : Hugo LAMBERT terminerait le mardi 8 décembre à 21 h et reprend le mercredi 9 décembre à 7 h, soit 10 h de repos. Le minimum est de 11 h. »
- **Seuil** — la fonction de calcul accepte exactement 11 h (≥ 11) et refuse 10 h 59. Aucun enchaînement des trois créneaux ne tombe sur 11 h ; le seuil est testé sur la fonction de calcul.

#### `NUITS_CONSECUTIVES`

- **Étant donné** Paul GIRARD de nuit les lundi 7, mardi 8 et mercredi 9
  **Quand** on l'affecte la nuit du jeudi 10
  **Alors** refus : « Paul GIRARD enchaînerait 4 nuits consécutives, du lundi 7 au jeudi 10 décembre. Le maximum est de 3. »
- **Étant donné** la même série, et jeudi 10 sans poste
  **Quand** on l'affecte la nuit du vendredi 11
  **Alors** accepté : une nouvelle série commence.
- **Pont** — **Étant donné** des nuits les lundi 7, mardi 8, jeudi 10 et vendredi 11
  **Quand** on ajoute la nuit du mercredi 9
  **Alors** refus : la série irait du lundi 7 au vendredi 11, soit 5 nuits.

#### `JOURS_CONSECUTIFS`

Un jour est travaillé dès qu'un poste y commence, quel que soit le créneau.

- **Étant donné** Emma PETIT en poste du lundi 7 au vendredi 11 (5 jours)
  **Quand** on l'affecte le samedi 12
  **Alors** refus : « Emma PETIT travaillerait 6 jours d'affilée, du lundi 7 au samedi 12 décembre. Le maximum est de 5. »
- **Étant donné** la même série, samedi 12 sans poste
  **Quand** on l'affecte le dimanche 13
  **Alors** accepté.
- **À cheval sur deux semaines** — **Étant donné** des postes du jeudi 3 au lundi 7 décembre
  **Quand** on l'affecte le mardi 8
  **Alors** refus : 6e jour. Les règles regardent les jours voisins, pas la semaine affichée.
- **Pont** — **Étant donné** des postes les lundi 7, mardi 8, jeudi 10, vendredi 11 et samedi 12
  **Quand** on ajoute le mercredi 9
  **Alors** refus : 6 jours d'affilée.

#### `AGENT_ABSENT`

- **Étant donné** Marie DUPONT absente du mercredi 9 au jeudi 10
  **Quand** on l'affecte le mercredi 9, matin
  **Alors** refus : « Marie DUPONT est en absence du mercredi 9 au jeudi 10 décembre. Un agent absent ne peut pas être affecté. »
- **Quand** on l'affecte le vendredi 11, matin → accepté.

#### `AUTRE_SERVICE`

- **Étant donné** Lucas BERNARD, IDE rattaché à Médecine
  **Quand** on l'affecte en Chirurgie 4e le mardi 8, matin
  **Alors** refus : « Lucas BERNARD relève du service Médecine : pas d'affectation possible en Chirurgie 4e. »

#### `POSTE_FERME`

- **Quand** on affecte un agent d'Ambulatoire le samedi 12, matin
  **Alors** refus : « Le service Ambulatoire est fermé le samedi. »
- **Quand** on l'affecte le mardi 8, nuit
  **Alors** refus : « Le service Ambulatoire n'a pas de poste de nuit. »

#### `EFFECTIF_MINIMUM` (alerte)

- **Étant donné** Chirurgie 4e, mardi 8, matin : 2 IDE (Marie DUPONT, Claire MOREAU), 1 AS, 1 ASH, pour un minimum de 2 IDE, 1 AS, 1 ASH
  **Quand** on déplace Marie DUPONT vers le mardi 8, après-midi
  **Alors** accepté, avec l'alerte : « Chirurgie 4e, mardi 8 décembre, matin : 1 IDE pour 2 requis. »
- **Couverture** — pour ce poste après le déplacement : IDE 1/2 (manque 1), AS 1/1, ASH 1/1 ; le poste est en sous-effectif.
- **Étant donné** Chirurgie 4e, nuit du mardi 8 : 0 IDE, 1 AS
  **Alors** la couverture indique IDE 0/1 : fonction requise sans aucun agent (niveau critique de la carte de chaleur).

#### Plusieurs règles à la fois

- **Étant donné** Marie DUPONT absente le mercredi 9 et affectée le mardi 8, après-midi
  **Quand** on l'affecte le mercredi 9, matin
  **Alors** refus avec deux violations, dans l'ordre : `REPOS_11H`, puis `AGENT_ABSENT`.

---

## 5. Générateur

`src/domaine/generateur.ts`, pur et déterministe : mêmes données, même planning.

```ts
genererPlanning(etat, serviceId, lundi) → { affectations: AffectationProposee[], nonCouverts: BesoinNonCouvert[] }
```

**Algorithme**

1. Il **conserve** les affectations existantes et ne complète que ce qui manque pour atteindre les minimums.
2. Il parcourt la semaine dans l'ordre du cadre : jour par jour, puis matin, après-midi, nuit, puis IDE, AS, ASH.
3. Pour chaque place manquante, il prend les agents du service ayant la bonne fonction et ne garde que ceux pour qui `verifierAffectation` autorise le poste (en tenant compte de ce qu'il a déjà placé).
4. Il choisit par **équité de charge** :
   - créneau de jour : le moins de postes sur la semaine ;
   - créneau de nuit : le moins de nuits sur la semaine, puis le moins de postes ;
   - à égalité : ordre alphabétique du nom, puis du prénom.
5. S'il ne reste aucun candidat, la place est déclarée non couverte, avec le décompte des raisons.

**Explication stockée avec chaque affectation générée**
« Emma PETIT : 2 postes cette semaine, la charge la plus faible des 3 IDE disponibles (Claire MOREAU 4, Hugo LAMBERT 4). »

**Explication d'une place non couverte**
« Chirurgie 4e, samedi 12 décembre, nuit — 1 IDE manquant. Sur 8 IDE : 1 absente (Marie DUPONT), 3 en repos insuffisant, 2 à 5 jours d'affilée, 2 déjà en poste ce jour-là. »

**Scénarios**

- **Déterminisme** — deux exécutions sur le même état donnent exactement le même résultat.
- **Aucune violation** — chaque affectation proposée, rejouée dans l'ordre, obtient un verdict `autorise`.
- **Équité** — **Étant donné** jeudi 10 matin, 1 IDE manquant ; Claire MOREAU a 4 postes, Emma PETIT 2, Marie DUPONT est absente
  **Alors** Emma PETIT est choisie.
- **Égalité** — **Étant donné** Claire MOREAU et Emma PETIT à 2 postes chacune → Claire MOREAU (M avant P).
- **Nuit** — **Étant donné** une nuit à pourvoir ; Paul GIRARD a 1 nuit et 2 postes, Hugo LAMBERT 0 nuit et 4 postes → Hugo LAMBERT.
- **Existant conservé** — aucune affectation présente avant la génération n'est modifiée ni supprimée.
- **Juste le minimum** — un poste déjà au minimum ne reçoit personne.
- **Non couvert expliqué** — **Étant donné** tous les IDE écartés pour une nuit
  **Alors** la place figure dans `nonCouverts` avec le nombre d'agents écartés par règle, et la somme égale le nombre d'IDE du service.
- **Jeu de démonstration** — sur les données de démo, la génération de la semaine suivante en Chirurgie 4e laisse entre 1 et 3 places non couvertes (pour que le moment 1 ait quelque chose à expliquer).

---

## 6. Cas d'usage et API

`src/application/` contient un cas d'usage par action : il charge l'état nécessaire depuis le dépôt, appelle le domaine, écrit, journalise un événement. L'API HTTP et le serveur MCP appellent **les mêmes fonctions**.

| Cas d'usage | Effet |
| --- | --- |
| `lirePlanning(service, semaine)` | Affectations, absences, couverture de la semaine. |
| `affecter(agent, poste, origine)` | Vérifie, écrit ou refuse. |
| `deplacer(affectation, poste, origine)` | Vérifie en ignorant le poste d'origine, met à jour, renvoie les alertes. |
| `retirer(affectation, origine)` | Supprime, renvoie les alertes de sous-effectif. |
| `declarerAbsence(agent, du, au, motif?)` | Crée l'absence, **libère les postes de l'agent sur la période**, renvoie les postes libérés et les sous-effectifs créés. |
| `genererPlanning(service, semaine, origine)` | Lance le générateur, écrit les affectations et le rapport. |
| `reinitialiserDemo()` | Recrée le jeu de données calé sur la date du jour. |

**Routes** (écriture : cookie d'accès requis)

| Route | Rôle |
| --- | --- |
| `POST /api/affectations` | Affecter. |
| `PATCH /api/affectations/:id` | Déplacer. |
| `DELETE /api/affectations/:id` | Retirer. |
| `POST /api/absences` | Déclarer une absence. |
| `POST /api/generation` | Générer une semaine. |
| `POST /api/acces` | Échange le code de démonstration contre un cookie signé, `httpOnly`. |
| `POST /api/reinitialisation` | Réinitialiser la démo. |
| `/api/mcp` | Serveur MCP (jeton). |

Réponses : `200 { ok: true, …, alertes: [] }` ; refus métier `422 { ok: false, violations: [{ regle, message }] }` ; accès manquant `401`.

La lecture passe par `GET /api/etat?du=AAAA-MM-JJ&au=AAAA-MM-JJ[&version=N]`, libre d'accès : état de la fenêtre, 40 derniers événements du journal, rapports de génération, numéro de version. Avec `version=N`, la réponse est `{ ok: true, inchange: true, version }` tant qu'aucune écriture n'a eu lieu depuis ; fenêtre invalide ou de plus de 63 jours : `400`.

---

## 7. Serveur MCP

Route `/api/mcp` (`mcp-handler`, transport HTTP). En-tête `Authorization: Bearer <MCP_TOKEN>` obligatoire ; sans jeton valide : `401`.

Paramètres communs :
- `service` : `chirurgie`, `medecine`, `ambulatoire` (le nom affiché est accepté, sans tenir compte de la casse ni des accents) ;
- `semaine` : une date `AAAA-MM-JJ` quelconque de la semaine, ramenée au lundi ;
- `agent` : « Prénom Nom » ou identifiant. Nom ambigu ou inconnu → erreur listant les candidats ;
- `poste` : `{ service, jour: "AAAA-MM-JJ", creneau: "matin" | "apres_midi" | "nuit" }`.

| Outil | Paramètres | Résultat |
| --- | --- | --- |
| `planning` | `service`, `semaine` | Date du jour, puis pour chaque jour et créneau : agents affectés (nom, fonction), couverture par fonction, absences de la semaine. |
| `postes_en_sous_effectif` | `service?`, `semaine` | Liste des postes sous le minimum : requis, présents, manque par fonction. Sans `service` : les trois. |
| `agents_disponibles` | `poste`, `fonction?` | Agents éligibles, triés par charge (postes et nuits de la semaine), et agents écartés avec la règle et le message. |
| `affecter` | `agent`, `poste` | Succès avec alertes éventuelles, ou refus avec la règle enfreinte et le message. |
| `retirer_affectation` | `agent`, `jour` | Poste libéré et sous-effectifs créés. |
| `declarer_absence` | `agent`, `du`, `au`, `motif?` | Absence créée, postes libérés, sous-effectifs créés. |
| `generer_planning` | `service`, `semaine` | Nombre d'affectations créées, places non couvertes avec leur explication. |

Chaque résultat contient une phrase en français et les données structurées. Les outils sont décrits comme des données (`src/mcp/outils.ts`) et testés deux fois : directement sur un dépôt en mémoire, puis par le protocole JSON-RPC. Un refus métier est un résultat normal (`ok: false`, `regle`, `message`), pas une erreur de protocole : Claude peut citer la règle.

`retirer_affectation` s'ajoute aux six outils demandés pour qu'on puisse corriger une affectation depuis Claude.

**Déroulé du moment 4** — « Marie Dupont, IDE, est absente demain matin en chirurgie, trouve-lui un remplaçant » :
`declarer_absence` (libère son poste, signale le sous-effectif) → `agents_disponibles` sur ce poste → `affecter` le premier éligible. L'écran montre, dans l'ordre : Marie retirée, la case en alerte, le remplaçant qui arrive.

---

## 8. Écrans

### 8.1 Cadre commun

- En-tête sur fond blanc : logo Almaviva Santé (composant `Logo`, zone de protection respectée), navigation **Planning** / **Couverture**, étiquette « Démonstration — données fictives », état d'accès (« Lecture seule » ou « Modification activée »).
- Un `TitrePage` par écran : titre en haut de casse, sous-titre « Chirurgie 4e · semaine du 7 au 13 décembre 2026 ».
- Tokens `tokens.css` et styles `bundle.css` importés sans modification. Les composants `Logo`, `TitrePage`, `Bouton`, `Champ`, `Etiquette` sont portés à l'identique en modules TypeScript (le bundle fourni attend un `React` global, incompatible avec Next.js).
- Règles de la charte appliquées : angles droits pour les aplats et les cases, ni ombre ni dégradé, orange en accent seulement et jamais en texte, un seul bouton principal par écran, anneau de focus de 2 px, noms en « Prénom NOM », pas d'émoji.
- Pas d'icônes : la charte ne définit pas de famille pour les interfaces denses. Les actions sont des libellés. Les pictogrammes de la charte servent d'illustration (état vide).
- Polices : Helvetica Neue et DIN ne sont pas fournies (licence) ; les piles de la charte retombent sur Helvetica puis Arial. Mulish est chargée pour la baseline.

### 8.2 Planning (`/planning/[service]/[semaine]`, accueil)

```
[Logo]   Planning   Couverture          DÉMONSTRATION   Lecture seule
│ PLANNING DES ÉQUIPES
│ Chirurgie 4e · semaine du 7 au 13 décembre 2026
[Chirurgie 4e] [Médecine] [Ambulatoire]     ‹ Semaine précédente  Semaine suivante ›    [Générer la semaine]
┌────────────┬────────┬────────┬─────┬─────────────────┐
│            │ LUN 7  │ MAR 8  │ …   │ ÉQUIPE          │
│ MATIN      │ IDE 2/2│ IDE 1/2│     │ Marie DUPONT IDE│
│ 7 h–14 h   │ M. DUP…│ C. MOR…│     │  4 postes       │
│ APRÈS-MIDI │ …      │ …      │     │ …               │
│ NUIT       │ …      │ …      │     │ JOURNAL         │
└────────────┴────────┴────────┴─────┴─────────────────┘
```

- **Grille** : 3 lignes (créneaux) × 7 colonnes (jours). Chaque case liste ses agents, regroupés par fonction, avec le compteur « IDE 1/2 ». Une case en sous-effectif porte un cadre orange et un bandeau « Sous-effectif » ; une fonction requise sans aucun agent passe en `erreur`.
- **Colonne Équipe** : les agents du service, leur fonction, leur nombre de postes et de nuits sur la semaine, la mention « Absence du … au … ». On peut y déclarer une absence.
- **Glisser-déposer** (bibliothèque `dnd-kit`, utilisable au clavier) :
  - de la colonne Équipe vers une case : affecter ;
  - d'une case à une autre : déplacer ;
  - d'une case vers la colonne Équipe : retirer.
- **Pendant le glisser**, les cases interdites pour cet agent sont grisées, calculées dans le navigateur par le module de règles.
- **Au dépôt sur une case interdite** : l'agent revient à sa place et un bandeau affiche la règle et son message (zone `aria-live`). Rien n'est envoyé au serveur.
- **Au dépôt accepté** : affichage immédiat, puis confirmation du serveur ; si le serveur refuse (état changé entre-temps), retour à la place d'origine avec le message. Une alerte de sous-effectif s'affiche dans le même bandeau, en ton d'alerte et non de refus.
- **Bouton principal « Générer la semaine »** : lance le générateur, puis ouvre le **rapport** : nombre d'affectations créées, liste des places non couvertes avec leur explication. Les affectations générées portent un filet bleu à gauche, expliqué dans la légende (« Généré ») ; un clic sur l'agent affiche pourquoi il a été choisi.
- **Journal** : les derniers événements, avec leur origine : « Interface », « Générateur », « Claude (MCP) ». C'est là qu'on voit arriver les actions de Claude.
- **Lecture seule** : sans code, le glisser est désactivé et « Générer la semaine » ouvre la saisie du code (composant `Champ`). Le lien discret « Réinitialiser la démo » demande une confirmation.

### 8.3 Couverture (`/couverture/[semaine]`)

Carte de chaleur : une ligne par service et créneau (9 lignes), une colonne par jour.

| Niveau | Condition | Rendu (tokens de la charte) |
| --- | --- | --- |
| Complet | Tous les minimums atteints | Fond `surface`, « Complet » en `texte-secondaire` |
| Incomplet | Il manque des agents, mais chaque fonction requise est représentée | Aplat `orange-almaviva`, texte `noir-100` : « −1 IDE » |
| Critique | Une fonction requise n'a aucun agent | Aplat `erreur`, texte `blanc` : « −1 IDE, −1 AS » |
| Fermé | Service fermé | Fond `surface-grise`, « Fermé » |

- Le niveau est toujours écrit dans la case, jamais porté par la couleur seule.
- En tête : total des postes en sous-effectif sur la semaine, par service.
- Un clic sur une case ouvre le planning du service sur cette semaine, case mise en évidence.
- Mise à jour en direct, comme le planning.

---

## 9. Mise à jour en direct

- Un écran ouvert interroge `GET /api/etat` toutes les **700 ms** avec le numéro de version qu'il affiche. Tant que rien n'a été écrit, le serveur ne lit que ce numéro et répond « inchangé ».
- Dès que le numéro a bougé, la même réponse apporte le nouvel état : l'écran le remplace, compare l'ancienne et la nouvelle lecture, et met en évidence pendant 2 secondes les cases dont l'équipe a changé (cadre bleu, sans animation si l'utilisateur a demandé à réduire les mouvements). Le dernier événement du journal est annoncé dans le bandeau.
- Une génération ou une réinitialisation est écrite en une transaction : l'écran passe de l'ancien planning au nouveau en une fois.
- Objectif : une écriture faite via MCP visible à l'écran en **moins de 2 secondes**. Mesure : horodatage de la réponse de l'outil MCP comparé à celui du changement à l'écran, sur l'URL de production.
- Après trois lectures ratées de suite, un indicateur « Connexion interrompue » apparaît ; l'écran continue d'essayer et se remet à jour dès que le serveur répond.
- Onglet masqué : l'écran cesse d'interroger, et reprend dès qu'il revient au premier plan.

---

## 10. Sécurité

| Variable | Où | Exposée au navigateur |
| --- | --- | --- |
| `DATABASE_URL` | Vercel (posée par l'intégration Neon), `.env.local` | **Jamais** : lue uniquement par `src/infra/base/serveur.ts`, marqué `server-only` ; un test d'architecture le vérifie |
| `DATABASE_URL_UNPOOLED` | Vercel, `.env.local` | **Jamais** : sert seulement aux scripts `base:schema` et `test:base` |
| `MCP_TOKEN` | Vercel, `.env.local`, config Claude Code locale | Non |
| `DEMO_CODE` | Vercel, `.env.local` | Non |
| `COOKIE_SECRET` | Vercel, `.env.local` | Non |

- `.env.local` dans `.gitignore` ; `.env.example` versionné avec des valeurs vides.
- Le code de démonstration est comparé en temps constant ; le cookie est signé (HMAC), `httpOnly`, `sameSite=lax`, `secure`.
- La configuration MCP de Claude Code qui contient le jeton reste locale (non versionnée).
- Avant chaque poussée : recherche de secrets dans l'index et l'historique git. Vérification finale documentée.

---

## 11. Données de démonstration

- 3 services, 41 agents aux noms inventés (aucun homonyme d'une personne réelle recherché ; noms courants combinés au hasard).
- Deux semaines : la **semaine en cours** (presque complète : 4 postes en sous-effectif répartis sur les 3 services, dont 2 critiques, et 1 absence en Médecine) et la **semaine suivante** (remplie à environ 30 % : seuls le lundi et le mardi sont posés, et une ASH de Chirurgie 4e est en congés toute la semaine), pour que la génération ait une semaine à construire.
- Le planning de départ est produit par le générateur lui-même : aucune affectation de départ n'enfreint une règle.
- Le jeu de données est produit par une fonction déterministe **calée sur la date du jour** : « Réinitialiser la démo » le recrée pour la semaine en cours, quel que soit le jour de la formation.
- Scénario garanti par construction, vérifié par un test :
  - Marie DUPONT, IDE en Chirurgie 4e, est en poste **demain matin** ;
  - une seule IDE de chirurgie est éligible pour la remplacer (Emma PETIT), pour que le script de démo annonce un nom sûr ;
  - Claire MOREAU est écartée par une règle nommable (elle termine l'après-midi d'aujourd'hui : 10 h de repos) — matière du refus motivé de la démo ;
  - déplacer Paul GIRARD de demain après-midi à demain matin est refusé pour `REPOS_11H` ; déplacer Marie DUPONT de demain matin à demain après-midi déclenche l'alerte `EFFECTIF_MINIMUM` ;
  - la génération de la semaine suivante en Chirurgie 4e laisse 2 places d'ASH non couvertes, chacune expliquée.
- Ces garanties sont testées pour les sept jours de la semaine, y compris à cheval sur un mois et sur une année.
- Premier chargement : « Réinitialiser la démonstration » (ou `POST /api/reinitialisation`) écrit ce jeu dans la base.

---

## 12. Architecture et tests

```
design-system/          charte Almaviva (dossier Design/ renommé)
src/domaine/            pur : types, calendrier, regles, couverture, generateur, messages
src/application/        cas d'usage (chargent, appellent le domaine, écrivent)
src/infra/              base Postgres (dépôt, connexion du serveur), accès par code
src/app/                écrans, routes API, /api/mcp
src/mcp/                serveur MCP : les sept outils, la garde par jeton
src/composants/         composants de la charte portés + composants du planning
base/schema.sql         schéma versionné, rejouable
src/demo/               jeu de données de démonstration (fonction pure, testée)
```

- `src/domaine/` n'importe rien d'autre que lui-même.
- **Vitest** : une suite par règle (scénarios de la section 4.3), une suite pour la couverture, une pour le générateur (section 5), une pour le jeu de démonstration (section 11), un test d'architecture (section 4.1).
- Ordre de travail : tests des règles d'abord (rouges), puis le code jusqu'au vert, puis le générateur de la même façon, puis l'interface.

---

## 13. Ce que j'ai tranché sans consigne — à valider

1. **Dossier du design system** : je renomme `Design/` en `design-system/`, comme dans votre énoncé.
2. **Jours et créneaux d'ouverture** : Chirurgie 4e et Médecine 7 j / 7 avec nuits ; Ambulatoire du lundi au vendredi, sans nuit. D'où une règle ajoutée, `POSTE_FERME`.
3. **Effectifs minimum** : le tableau de la section 3 (seul « chirurgie, matin : 2 IDE, 1 AS, 1 ASH » venait de vous).
4. **Jour d'un poste de nuit** : il compte pour le jour où il commence, pour « un poste par jour », « 5 jours d'affilée » et les absences.
5. **Absences à la journée** : « absente demain matin » devient une absence sur la journée de demain. Pas d'absence au créneau.
6. **Déclarer une absence libère les postes** de l'agent sur la période, automatiquement.
7. **Le générateur complète sans écraser** : il garde l'existant et s'arrête au minimum.
8. **Ordre de remplissage chronologique** (jour, créneau, fonction), plus simple à expliquer qu'un ordre « postes les plus difficiles d'abord », au prix de quelques places non couvertes en fin de semaine.
9. **Septième outil MCP** : `retirer_affectation`.
10. **Semaine désignée par une date** (`2026-12-07`) plutôt que par un numéro ISO.
11. **Données calées sur la date du jour** à chaque réinitialisation, plutôt que sur une date de formation fixe.
12. **Mention « Démonstration — données fictives »** dans l'en-tête, à côté du logo Almaviva, puisque l'URL est publique.
13. **Carte de chaleur à trois niveaux** bâtie sur `orange-almaviva` et `erreur`, la charte ne prévoyant pas de couleurs d'état.
14. **Pas d'icônes** dans l'interface, faute de famille définie par la charte.
15. **Écran d'ordinateur uniquement** (1280 px et plus), pas de mise en page mobile.
