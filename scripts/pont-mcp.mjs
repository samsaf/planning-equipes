#!/usr/bin/env node
// Passerelle entre un client MCP local (entrée et sortie standard) et le serveur MCP
// de l'application, qui parle HTTP. Elle sert aux clients qui ne savent lancer que des
// serveurs locaux, comme l'onglet Chat de l'app Claude de bureau.
//
// Aucune dépendance. Le jeton vient de MCP_TOKEN, sinon du fichier .env.local du projet ;
// il n'est ni affiché ni recopié ailleurs.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const ADRESSE =
  process.env.PLANNING_MCP_URL ?? "https://planning-equipes-three.vercel.app/api/mcp";
const ATTENTE_MAXIMALE_MS = 30_000;

function lireLeJeton() {
  if (process.env.MCP_TOKEN) return process.env.MCP_TOKEN.trim();
  const fichier = join(dirname(fileURLToPath(import.meta.url)), "..", ".env.local");
  try {
    const ligne = readFileSync(fichier, "utf8")
      .split("\n")
      .find((l) => l.startsWith("MCP_TOKEN="));
    return ligne ? ligne.slice("MCP_TOKEN=".length).trim().replace(/^"|"$/g, "") : "";
  } catch {
    return "";
  }
}

const jeton = lireLeJeton();
if (!jeton) {
  console.error("pont-mcp : MCP_TOKEN introuvable (variable d'environnement ou .env.local).");
  process.exit(1);
}

let session = null;
let versionDuProtocole = null;

function ecrire(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function estUneRequete(message) {
  return message && typeof message === "object" && "id" in message && "method" in message;
}

function refuser(message, texte) {
  console.error(`pont-mcp : ${texte}`);
  const requetes = Array.isArray(message) ? message.filter(estUneRequete) : [message].filter(estUneRequete);
  for (const requete of requetes) {
    ecrire({ jsonrpc: "2.0", id: requete.id, error: { code: -32000, message: texte } });
  }
}

function retenirLaVersion(reponse) {
  const version = reponse?.result?.protocolVersion;
  if (typeof version === "string") versionDuProtocole = version;
}

function transmettre(reponse) {
  for (const element of Array.isArray(reponse) ? reponse : [reponse]) retenirLaVersion(element);
  ecrire(reponse);
}

// Une réponse en flux d'événements : chaque bloc « data: » porte un message JSON.
async function lireLeFlux(corps) {
  const decodeur = new TextDecoder();
  let reste = "";
  const vider = (bloc) => {
    const donnees = bloc
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trimStart())
      .join("\n");
    if (donnees) transmettre(JSON.parse(donnees));
  };
  for await (const morceau of corps) {
    reste += decodeur.decode(morceau, { stream: true });
    const blocs = reste.split(/\r?\n\r?\n/);
    reste = blocs.pop() ?? "";
    blocs.forEach(vider);
  }
  if (reste.trim()) vider(reste);
}

async function envoyer(message) {
  const entetes = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: `Bearer ${jeton}`,
  };
  if (session) entetes["mcp-session-id"] = session;
  if (versionDuProtocole) entetes["mcp-protocol-version"] = versionDuProtocole;

  let reponse;
  try {
    reponse = await fetch(ADRESSE, {
      method: "POST",
      headers: entetes,
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(ATTENTE_MAXIMALE_MS),
    });
  } catch (erreur) {
    return refuser(message, `serveur planning injoignable (${erreur?.name ?? "erreur"}).`);
  }

  session = reponse.headers.get("mcp-session-id") ?? session;
  const type = reponse.headers.get("content-type") ?? "";

  try {
    if (type.includes("text/event-stream") && reponse.body) return await lireLeFlux(reponse.body);
    const texte = await reponse.text();
    if (type.includes("application/json") && texte) {
      const corps = JSON.parse(texte);
      // Le serveur répond parfois par une erreur JSON-RPC complète, parfois par un simple objet.
      if (Array.isArray(corps) || corps.jsonrpc) return transmettre(corps);
    }
    if (!reponse.ok) {
      const motif = reponse.status === 401 ? "jeton refusé" : `réponse ${reponse.status}`;
      return refuser(message, `serveur planning : ${motif}.`);
    }
  } catch {
    return refuser(message, "réponse illisible du serveur planning.");
  }
}

// Les messages partent dans l'ordre où le client les écrit, un par ligne.
let file = Promise.resolve();
const lignes = createInterface({ input: process.stdin, crlfDelay: Infinity });
lignes.on("line", (ligne) => {
  if (!ligne.trim()) return;
  let message;
  try {
    message = JSON.parse(ligne);
  } catch {
    console.error("pont-mcp : ligne ignorée, ce n'est pas du JSON.");
    return;
  }
  file = file.then(() => envoyer(message));
});
lignes.on("close", () => {
  file.finally(() => process.exit(0));
});
