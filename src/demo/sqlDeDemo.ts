/**
 * Le jeu de démonstration, sous forme de SQL : sert au premier chargement de la base.
 * (Ensuite, « Réinitialiser la démo » passe par le serveur.)
 */
import type { JeuDeDemo } from "./jeuDeDemo";

/** Chaîne SQL entre apostrophes, apostrophes doublées. */
export function texteSql(valeur: string): string {
  return `'${valeur.replaceAll("'", "''")}'`;
}

function lignes(valeurs: string[]): string {
  return valeurs.map((v) => `  (${v})`).join(",\n");
}

export function sqlDuJeuDeDemo({ etat }: JeuDeDemo): string {
  const t = texteSql;
  return [
    "-- Planning des équipes : données de démonstration. Tout est fictif.",
    "begin;",
    "delete from public.evenements;",
    "delete from public.rapports_generation;",
    "delete from public.affectations;",
    "delete from public.absences;",
    "delete from public.agents;",
    "delete from public.effectifs_minimum;",
    "delete from public.services;",
    "insert into public.services (id, nom, ordre, jours_ouverts) values\n" +
      lignes(etat.services.map((s) => `${t(s.id)}, ${t(s.nom)}, ${s.ordre}, '{${s.joursOuverts.join(",")}}'`)) +
      ";",
    "insert into public.effectifs_minimum (service_id, creneau, fonction, minimum) values\n" +
      lignes(etat.effectifs.map((e) => `${t(e.serviceId)}, ${t(e.creneau)}, ${t(e.fonction)}, ${e.minimum}`)) +
      ";",
    "insert into public.agents (id, prenom, nom, fonction, service_id) values\n" +
      lignes(etat.agents.map((a) => `${t(a.id)}, ${t(a.prenom)}, ${t(a.nom)}, ${t(a.fonction)}, ${t(a.serviceId)}`)) +
      ";",
    "insert into public.absences (agent_id, du, au, motif) values\n" +
      lignes(etat.absences.map((a) => `${t(a.agentId)}, ${t(a.du)}, ${t(a.au)}, ${a.motif ? t(a.motif) : "null"}`)) +
      ";",
    "insert into public.affectations (agent_id, service_id, jour, creneau, origine) values\n" +
      lignes(
        etat.affectations.map(
          (a) => `${t(a.agentId)}, ${t(a.serviceId)}, ${t(a.jour)}, ${t(a.creneau)}, ${t(a.origine ?? "interface")}`,
        ),
      ) +
      ";",
    "commit;",
    "",
  ].join("\n");
}
