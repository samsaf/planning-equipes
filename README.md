# Planning des équipes

Application de démonstration : le planning des IDE, AS et ASH d'un service de clinique, avec des règles métier qui rendent les erreurs impossibles ou visibles tout de suite. Construite pour une formation Claude Code. **Toutes les données sont fictives.**

- `intent.md` : pourquoi et pour qui.
- `spec.md` : modèle de données, règles en Étant donné / Quand / Alors, outils MCP, écrans.
- `plan.md` : les étapes, chacune avec sa preuve.
- `design-system/` : la charte Almaviva Santé appliquée à l'interface.

## Lancer en local

```bash
npm install
cp .env.example .env.local   # puis renseigner les valeurs
npm run dev
```

## Tests

```bash
npm test
```

Les règles métier vivent dans un seul module pur, `src/domaine/regles.ts`, utilisé par l'interface, l'API, le générateur et le serveur MCP.
