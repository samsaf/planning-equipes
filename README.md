# Planning des équipes

Application de démonstration : le planning des IDE, AS et ASH d'un service de clinique, avec des règles métier qui rendent les erreurs impossibles ou visibles tout de suite. Construite pour une formation Claude Code. **Toutes les données sont fictives.**

- `intent.md` : pourquoi et pour qui.
- `spec.md` : modèle de données, règles en Étant donné / Quand / Alors, outils MCP, écrans.
- `plan.md` : les étapes, chacune avec sa preuve.
- `demo.md` : le script de démonstration de 5 minutes.
- `design-system/` : la charte Almaviva Santé appliquée à l'interface.
- `preuves/` : ce qui a été vérifié à chaque étape.

En ligne : https://planning-equipes-three.vercel.app

## Lancer en local

```bash
npm install
cp .env.example .env.local   # puis renseigner les valeurs
npm run base:schema          # crée les tables dans la base Postgres (rejouable)
npm run dev
```

La base est un Postgres (Neon). Une fois l'application ouverte, saisir le code de démonstration puis « Réinitialiser la démonstration » charge le jeu de données fictives, calé sur la date du jour.

## Tests

```bash
npm test             # règles, générateur, cas d'usage, serveur MCP : sans base de données
npm run test:base    # le contrat du dépôt sur le vrai Postgres, dans un schéma jetable
```

Les règles métier vivent dans un seul module pur, `src/domaine/regles.ts`, utilisé par l'interface, l'API, le générateur et le serveur MCP.
