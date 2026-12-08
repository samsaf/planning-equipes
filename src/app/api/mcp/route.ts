import { aujourdhuiAParis } from "@/infra/horloge";
import { depotServeur } from "@/infra/supabase/serveur";
import { proteger } from "@/mcp/garde";
import { creerServeurMcp } from "@/mcp/serveur";

/** Une génération écrit par paquets espacés : on lui laisse le temps. */
export const maxDuration = 60;

const serveur = creerServeurMcp(() => ({ depot: depotServeur(), aujourdhui: aujourdhuiAParis() }));

/** Serveur MCP du planning. Sans « Authorization: Bearer <MCP_TOKEN> » : 401. */
const route = proteger(serveur, () => process.env.MCP_TOKEN);

export { route as GET, route as POST, route as DELETE };
