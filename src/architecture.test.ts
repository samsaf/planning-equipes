/**
 * Garde-fou : les règles n'existent que dans src/domaine/regles.ts.
 *
 * Ce test lit les sources. Il ne prouve pas l'absence de toute duplication,
 * mais il fait échouer les trois façons les plus probables d'en introduire une.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));
const REGLES = "domaine/regles.ts";

function sources(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) return sources(chemin);
    return /\.(ts|tsx)$/.test(entree.name) && !/\.test\.ts$/.test(entree.name) ? [chemin] : [];
  });
}

const fichiers = sources(SRC).map((chemin) => ({
  nom: relative(SRC, chemin),
  texte: readFileSync(chemin, "utf8"),
}));
const horsRegles = fichiers.filter((f) => f.nom !== REGLES);

function fautifs(motif: RegExp, parmi = horsRegles): string[] {
  return parmi.filter((f) => motif.test(f.texte)).map((f) => f.nom);
}

describe("architecture", () => {
  it("le domaine est pur : il n'importe que lui-même", () => {
    const domaine = fichiers.filter((f) => f.nom.startsWith("domaine/"));
    expect(domaine.length).toBeGreaterThan(0);
    const importsExternes = domaine.flatMap((f) =>
      [...f.texte.matchAll(/from\s+"([^"]+)"/g)]
        .map((m) => m[1])
        .filter((cible) => !cible.startsWith("./"))
        .map((cible) => `${f.nom} importe ${cible}`),
    );
    expect(importsExternes).toEqual([]);
  });

  it("seul regles.ts fabrique une violation", () => {
    // Un littéral { regle: "…" } ailleurs serait une règle réécrite.
    expect(fautifs(/regle:\s*["'`]/)).toEqual([]);
  });

  it("seul regles.ts calcule un repos ou compare à un seuil", () => {
    expect(fautifs(/\b(heuresDeRepos|reposSuffisant)\s*\(/)).toEqual([]);
    expect(
      fautifs(/\b(REPOS_MINIMUM_HEURES|NUITS_CONSECUTIVES_MAX|JOURS_CONSECUTIFS_MAX)\b\s*(=[^=]|[<>])/),
    ).toEqual([]);
    expect(fautifs(/[<>]=?\s*(REPOS_MINIMUM_HEURES|NUITS_CONSECUTIVES_MAX|JOURS_CONSECUTIFS_MAX)\b/)).toEqual(
      [],
    );
  });

  it("seul regles.ts définit les horaires des créneaux", () => {
    expect(fautifs(/\bHORAIRES\b\s*(:[^=]*)?=[^=]/)).toEqual([]);
  });
  it("la connexion à la base ne quitte pas le serveur", () => {
    // Un seul module lit la chaîne de connexion, et il est marqué « server-only ».
    expect(fautifs(/process\.env\.(DATABASE_URL|POSTGRES|PG)/, fichiers)).toEqual(["infra/base/serveur.ts"]);
    const serveur = fichiers.find((f) => f.nom === "infra/base/serveur.ts");
    expect(serveur?.texte).toMatch(/^import "server-only";$/m);
    expect(fichiers.find((f) => f.nom === "infra/http.ts")?.texte).toMatch(/^import "server-only";$/m);

    // Seuls ce module et le dépôt Postgres touchent au pilote de la base.
    expect(fautifs(/from "pg"/, fichiers).sort()).toEqual(["infra/base/depotPostgres.ts", "infra/base/serveur.ts"]);

    // Aucun composant client, ni rien sous composants/, n'importe le serveur : l'écran lit par l'API.
    const cotesClient = fichiers.filter((f) => /^\s*["']use client["']/.test(f.texte) || f.nom.startsWith("composants/"));
    expect(fautifs(/infra\/(base\/(serveur|depotPostgres|connexion)|http|acces)["']/, cotesClient)).toEqual([]);
    expect(fautifs(/from "pg"/, cotesClient)).toEqual([]);
    // Le serveur MCP non plus : il ne part pas au navigateur.
    expect(fautifs(/["'](@\/|(\.\.\/)+)mcp\//, cotesClient)).toEqual([]);
    // Seules les variables NEXT_PUBLIC_* sont lues côté client.
    expect(fautifs(/process\.env\.(?!NEXT_PUBLIC_|NODE_ENV)/, cotesClient)).toEqual([]);
  });

  it("le jeton du serveur MCP n'est lu qu'à l'entrée de sa route, et n'y est pas écrit", () => {
    expect(fautifs(/MCP_TOKEN/, fichiers)).toEqual(["app/api/mcp/route.ts"]);
    const route = fichiers.find((f) => f.nom === "app/api/mcp/route.ts");
    expect(route?.texte).toMatch(/proteger\(serveur, \(\) => process\.env\.MCP_TOKEN\)/);
    // Les outils ne connaissent que les cas d'usage : ni base de données, ni variables d'environnement.
    const outils = fichiers.filter((f) => f.nom.startsWith("mcp/"));
    expect(fautifs(/infra\/base|from "pg"|process\.env/i, outils)).toEqual([]);
  });
});
