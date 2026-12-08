/**
 * Le serveur MCP de bout en bout, par le protocole : des requêtes JSON-RPC
 * envoyées au handler, comme le fait Claude, sur un dépôt en mémoire.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { DepotMemoire } from "../application/depotMemoire";
import { construireJeuDeDemo } from "../demo/jeuDeDemo";
import { creerServeurMcp } from "./serveur";

const AUJOURDHUI = "2026-12-08";
const DEMAIN = "2026-12-09";
const DEMAIN_MATIN = { service: "chirurgie", jour: DEMAIN, creneau: "matin" };

let depot: DepotMemoire;
let serveur: (requete: Request) => Promise<Response>;
let numero = 0;

beforeEach(() => {
  depot = new DepotMemoire(construireJeuDeDemo(AUJOURDHUI).etat);
  serveur = creerServeurMcp(() => ({ depot, aujourdhui: AUJOURDHUI }));
});

interface ReponseRpc {
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

/** Le corps peut revenir en JSON ou en flux SSE : dans les deux cas, on en tire le message JSON-RPC. */
async function lire(reponse: Response): Promise<ReponseRpc> {
  const corps = await reponse.text();
  if ((reponse.headers.get("content-type") ?? "").includes("text/event-stream")) {
    const donnees = corps
      .split("\n")
      .filter((ligne) => ligne.startsWith("data:"))
      .map((ligne) => ligne.slice(5).trim());
    return JSON.parse(donnees[donnees.length - 1]) as ReponseRpc;
  }
  return JSON.parse(corps) as ReponseRpc;
}

async function rpc(method: string, params: Record<string, unknown> = {}): Promise<ReponseRpc> {
  const reponse = await serveur(
    new Request("https://planning.test/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++numero, method, params }),
    }),
  );
  return lire(reponse);
}

async function appeler(name: string, args: Record<string, unknown>) {
  const { result, error } = await rpc("tools/call", { name, arguments: args });
  if (!result) throw new Error(`Pas de résultat : ${error?.message}`);
  return result as {
    content: { type: string; text: string }[];
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
  };
}

describe("le serveur MCP, par le protocole", () => {
  it("se présente", async () => {
    const { result } = await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "essai", version: "1.0.0" },
    });
    expect(result?.serverInfo).toMatchObject({ name: "planning-equipes" });
    expect(String(result?.instructions)).toContain("declarer_absence");
  });

  it("annonce ses sept outils avec leur schéma", async () => {
    const { result } = await rpc("tools/list");
    const outils = result?.tools as { name: string; description: string; inputSchema: { properties: Record<string, unknown>; required?: string[] }; annotations?: { readOnlyHint?: boolean } }[];
    expect(outils.map((o) => o.name).sort()).toEqual([
      "affecter",
      "agents_disponibles",
      "declarer_absence",
      "generer_planning",
      "planning",
      "postes_en_sous_effectif",
      "retirer_affectation",
    ]);
    const affecter = outils.find((o) => o.name === "affecter");
    expect(Object.keys(affecter?.inputSchema.properties ?? {})).toEqual(["agent", "poste"]);
    expect(affecter?.inputSchema.required).toEqual(["agent", "poste"]);
    expect(affecter?.annotations?.readOnlyHint).toBe(false);
    expect(outils.find((o) => o.name === "planning")?.annotations?.readOnlyHint).toBe(true);
    expect(outils.find((o) => o.name === "postes_en_sous_effectif")?.inputSchema.required).toEqual(["semaine"]);
  });

  it("répond à un appel par une phrase et des données", async () => {
    const resultat = await appeler("planning", { service: "chirurgie", semaine: DEMAIN });
    expect(resultat.isError).toBeFalsy();
    expect(resultat.content[0].text).toContain("Nous sommes le mardi 8 décembre 2026");
    expect(resultat.structuredContent).toMatchObject({ ok: true, aujourdhui: AUJOURDHUI, postesEnSousEffectif: 2 });
  });

  it("rend un refus métier comme un résultat normal, règle citée", async () => {
    const resultat = await appeler("affecter", { agent: "Claire Moreau", poste: DEMAIN_MATIN });
    expect(resultat.isError).toBeFalsy();
    expect(resultat.structuredContent).toMatchObject({ ok: false, motif: "regle", regle: "REPOS_11H" });
    expect(resultat.content[0].text).toContain("Repos de 11 h entre deux postes");
  });

  it("écrit par les mêmes cas d'usage que l'interface, origine « mcp »", async () => {
    await appeler("declarer_absence", { agent: "Marie Dupont", du: DEMAIN, au: DEMAIN });
    const resultat = await appeler("affecter", { agent: "Emma Petit", poste: DEMAIN_MATIN });
    expect(resultat.structuredContent).toMatchObject({ ok: true });
    expect(depot.evenements.map((e) => `${e.origine}:${e.type}`)).toEqual(["mcp:absence", "mcp:affectation"]);
  });

  it("signale des paramètres mal formés sans rien écrire", async () => {
    const avant = depot.etat.affectations.length;
    const { result, error } = await rpc("tools/call", { name: "affecter", arguments: { agent: "Emma Petit" } });
    expect(Boolean(error) || result?.isError === true).toBe(true);
    expect(depot.etat.affectations).toHaveLength(avant);
  });

  it("dit en français quand la base ne répond pas, sans faire tomber le protocole", async () => {
    const enPanne = creerServeurMcp(() => {
      throw new Error("connexion refusée");
    });
    const reponse = await enPanne(
      new Request("https://planning.test/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "tools/call", params: { name: "planning", arguments: { service: "chirurgie", semaine: DEMAIN } } }),
      }),
    );
    const { result } = await lire(reponse);
    expect(result?.isError).toBe(true);
    expect((result?.content as { text: string }[])[0].text).toBe("Le planning est indisponible pour le moment : connexion refusée");
  });
});
