import { describe, expect, it } from "vitest";
import { proteger } from "./garde";

const JETON = "jeton-de-test-0123456789";
const suite = async () => new Response("ouvert", { status: 200 });

function requete(autorisation?: string): Request {
  return new Request("https://planning.test/api/mcp", {
    method: "POST",
    headers: autorisation ? { authorization: autorisation } : {},
  });
}

describe("la garde du serveur MCP", () => {
  const garde = proteger(suite, () => JETON);

  it("laisse passer le bon jeton", async () => {
    const reponse = await garde(requete(`Bearer ${JETON}`));
    expect(reponse.status).toBe(200);
    expect(await reponse.text()).toBe("ouvert");
    expect((await garde(requete(`bearer ${JETON}`))).status).toBe(200);
  });

  it("répond 401 sans jeton, avec un mauvais jeton ou un autre schéma", async () => {
    for (const autorisation of [undefined, "Bearer mauvais", `Basic ${JETON}`, JETON, "Bearer ", `Bearer ${JETON}x`]) {
      const reponse = await garde(requete(autorisation));
      expect(reponse.status).toBe(401);
      expect(reponse.headers.get("www-authenticate")).toBe('Bearer realm="planning-equipes"');
      expect(await reponse.json()).toEqual({
        ok: false,
        motif: "acces",
        message: "Jeton manquant ou invalide : en-tête « Authorization: Bearer <jeton> » attendu.",
      });
    }
  });

  it("n'ouvre jamais quand aucun jeton n'est configuré", async () => {
    for (const attendu of [undefined, ""]) {
      const fermee = proteger(suite, () => attendu);
      expect((await fermee(requete("Bearer "))).status).toBe(401);
      expect((await fermee(requete("Bearer undefined"))).status).toBe(401);
      expect((await fermee(requete())).status).toBe(401);
    }
  });

  it("ne répète pas le jeton reçu dans la réponse", async () => {
    const reponse = await garde(requete("Bearer secret-presente"));
    expect(await reponse.text()).not.toContain("secret-presente");
  });
});
