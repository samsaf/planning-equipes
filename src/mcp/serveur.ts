/**
 * Le serveur MCP : les outils de ./outils.ts, exposés par mcp-handler (HTTP, sans état).
 * Le contexte — dépôt et date du jour — est demandé à chaque appel.
 */
import { createMcpHandler } from "mcp-handler";
import { OUTILS, type Contexte } from "./outils";

const INSTRUCTIONS = [
  "Planning des équipes soignantes d'une clinique (démonstration, données fictives).",
  "Trois services : chirurgie, medecine, ambulatoire. Trois postes par jour : matin, apres_midi, nuit. Trois fonctions : IDE, AS, ASH.",
  "Les dates s'écrivent AAAA-MM-JJ. L'outil « planning » donne la date du jour : s'y fier pour traduire « demain ».",
  "Quand un outil refuse, il cite la règle métier enfreinte et son message : les rapporter tels quels, sans contourner la règle.",
  "Pour remplacer un agent absent : declarer_absence, puis agents_disponibles sur le poste libéré, puis affecter le premier disponible.",
  "Chaque écriture apparaît en direct sur l'écran du planning.",
].join("\n");

export function creerServeurMcp(contexte: () => Contexte): (requete: Request) => Promise<Response> {
  return createMcpHandler(
    (serveur) => {
      for (const outil of OUTILS) {
        serveur.registerTool(
          outil.nom,
          {
            title: outil.titre,
            description: outil.description,
            inputSchema: outil.schema,
            annotations: { readOnlyHint: !outil.ecrit, destructiveHint: false, openWorldHint: false },
          },
          async (args) => {
            try {
              const reponse = await outil.executer(args, contexte());
              return { content: [{ type: "text" as const, text: reponse.texte }], structuredContent: reponse.donnees };
            } catch (erreur) {
              // Base injoignable, configuration absente : Claude doit pouvoir le dire, pas rester sans réponse.
              const detail = erreur instanceof Error ? erreur.message : "erreur inconnue";
              return {
                content: [{ type: "text" as const, text: `Le planning est indisponible pour le moment : ${detail}` }],
                isError: true,
              };
            }
          },
        );
      }
    },
    { serverInfo: { name: "planning-equipes", version: "1.0.0" }, instructions: INSTRUCTIONS },
  );
}
