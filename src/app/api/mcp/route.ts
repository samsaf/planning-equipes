import { aujourdhuiAParis } from "@/infra/horloge";
import { depotServeur } from "@/infra/base/serveur";
import { proteger } from "@/mcp/garde";
import { creerServeurMcp } from "@/mcp/serveur";

/** Marge pour un démarrage à froid de la base. */
export const maxDuration = 30;

const serveur = creerServeurMcp(() => ({ depot: depotServeur(), aujourdhui: aujourdhuiAParis() }));

/** Serveur MCP du planning. Sans « Authorization: Bearer <MCP_TOKEN> » : 401. */
const route = proteger(serveur, () => process.env.MCP_TOKEN);

export { route as GET, route as POST, route as DELETE };
