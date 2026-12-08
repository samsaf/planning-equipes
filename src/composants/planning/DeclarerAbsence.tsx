"use client";

import { useId, useState, type FormEvent } from "react";
import { ActionsDeDialogue, Dialogue, ErreurDeDialogue, TexteDeDialogue } from "@/composants/cadre/Dialogue";
import { Bouton, Champ } from "@/composants/charte";
import { nomComplet } from "@/domaine/regles";
import type { Agent } from "@/domaine/types";

export interface AbsenceDemandee {
  agentId: string;
  du: string;
  au: string;
  motif?: string;
}

/** Déclarer l'absence d'un agent du service. Ses postes sur la période sont libérés. */
export function DeclarerAbsence({
  ouvert,
  agents,
  premierJour,
  surFermeture,
  surValidation,
}: {
  ouvert: boolean;
  agents: Agent[];
  /** La date proposée par défaut. */
  premierJour: string;
  surFermeture: () => void;
  /** Renvoie un message d'erreur, ou null si l'absence est enregistrée. */
  surValidation: (absence: AbsenceDemandee) => Promise<string | null>;
}) {
  const idAgent = useId();
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function valider(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const saisie = new FormData(evenement.currentTarget);
    const du = String(saisie.get("du") ?? "");
    const au = String(saisie.get("au") ?? "") || du;
    setEnvoi(true);
    const refus = await surValidation({
      agentId: String(saisie.get("agent") ?? ""),
      du,
      au,
      motif: String(saisie.get("motif") ?? "").trim() || undefined,
    });
    setEnvoi(false);
    setErreur(refus);
  }

  function fermer() {
    setErreur(null);
    surFermeture();
  }

  return (
    <Dialogue titre="Déclarer une absence" ouvert={ouvert} surFermeture={fermer} surEnvoi={valider}>
      <>
        <TexteDeDialogue>
          Les postes de l&apos;agent sur la période sont libérés, et il ne peut plus y être affecté.
        </TexteDeDialogue>
        <div className="am-champ">
          <label className="am-champ-label" htmlFor={idAgent}>
            Agent
          </label>
          <select id={idAgent} name="agent" className="am-champ-input" required autoFocus>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {nomComplet(agent)} — {agent.fonction}
              </option>
            ))}
          </select>
        </div>
        <Champ label="Premier jour d'absence" name="du" type="date" required defaultValue={premierJour} />
        <Champ
          label="Dernier jour d'absence"
          name="au"
          type="date"
          defaultValue={premierJour}
          aide="Laissez la même date pour une seule journée."
        />
        <Champ label="Motif (facultatif)" name="motif" type="text" maxLength={80} />
        {erreur ? <ErreurDeDialogue>{erreur}</ErreurDeDialogue> : null}
        <ActionsDeDialogue>
          <Bouton type="submit" disabled={envoi}>
            Déclarer l&apos;absence
          </Bouton>
          <Bouton variante="discret" onClick={fermer}>
            Annuler
          </Bouton>
        </ActionsDeDialogue>
      </>
    </Dialogue>
  );
}
