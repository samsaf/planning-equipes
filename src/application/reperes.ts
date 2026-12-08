/**
 * Retrouver un agent ou un service à partir de ce qu'on en dit :
 * un identifiant, « Marie Dupont », « DUPONT Marie », « chirurgie »…
 */
import { nomComplet } from "../domaine/regles";
import type { Agent, Service } from "../domaine/types";

export type Repere<T> = { trouve: T } | { introuvable: string };

/** Minuscules, sans accent, ponctuation ramenée à des espaces. */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function trouverAgent(agents: Agent[], texte: string): Repere<Agent> {
  const cherche = normaliser(texte);
  if (!cherche) return { introuvable: "Aucun agent n'est indiqué." };

  const exacts = agents.filter((a) => {
    const prenom = normaliser(a.prenom);
    const nom = normaliser(a.nom);
    return [normaliser(a.id), `${prenom} ${nom}`, `${nom} ${prenom}`].includes(cherche);
  });
  if (exacts.length === 1) return { trouve: exacts[0] };

  // À défaut : le nom seul, ou le prénom seul, s'il ne désigne qu'une personne.
  const partiels = agents.filter((a) => [normaliser(a.nom), normaliser(a.prenom)].includes(cherche));
  if (partiels.length === 1) return { trouve: partiels[0] };
  if (partiels.length > 1) {
    return {
      introuvable: `« ${texte.trim()} » désigne plusieurs agents : ${partiels.map(nomComplet).join(", ")}. Précisez le prénom et le nom.`,
    };
  }
  return { introuvable: `Aucun agent ne s'appelle « ${texte.trim()} ».` };
}

export function trouverService(services: Service[], texte: string): Repere<Service> {
  const cherche = normaliser(texte);
  if (!cherche) return { introuvable: "Aucun service n'est indiqué." };
  const trouves = services.filter((s) => {
    const nom = normaliser(s.nom);
    return normaliser(s.id) === cherche || nom === cherche || nom.startsWith(`${cherche} `);
  });
  if (trouves.length === 1) return { trouve: trouves[0] };
  return {
    introuvable: `Le service « ${texte.trim()} » n'existe pas. Services : ${services.map((s) => s.nom).join(", ")}.`,
  };
}
