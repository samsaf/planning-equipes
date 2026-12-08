/**
 * La garde du serveur MCP : sans le jeton attendu, rien ne passe.
 * Le jeton vit dans une variable d'environnement, jamais dans le code.
 */
import { jetonValide } from "../infra/acces";

type Suite = (requete: Request) => Response | Promise<Response>;

const MESSAGE = "Jeton manquant ou invalide : en-tête « Authorization: Bearer <jeton> » attendu.";

/** Le jeton de l'en-tête « Authorization: Bearer … », ou null. */
function jetonPresente(requete: Request): string | null {
  const trouve = /^Bearer\s+(\S+)\s*$/i.exec(requete.headers.get("authorization") ?? "");
  return trouve ? trouve[1] : null;
}

/** N'appelle `suite` que si la requête porte le jeton attendu ; sinon 401. */
export function proteger(suite: Suite, jetonAttendu: () => string | undefined): (requete: Request) => Promise<Response> {
  return async (requete) => {
    if (!jetonValide(jetonPresente(requete), jetonAttendu())) {
      return Response.json(
        { ok: false, motif: "acces", message: MESSAGE },
        { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="planning-equipes"' } },
      );
    }
    return suite(requete);
  };
}
