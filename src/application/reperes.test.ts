import { describe, expect, it } from "vitest";
import { AGENTS_DEMO, SERVICES_DEMO } from "../demo/jeuDeDemo";
import type { Agent } from "../domaine/types";
import { normaliser, trouverAgent, trouverService } from "./reperes";

describe("retrouver un agent", () => {
  const trouve = (texte: string, agents: Agent[] = AGENTS_DEMO) => {
    const repere = trouverAgent(agents, texte);
    return "trouve" in repere ? repere.trouve.id : repere.introuvable;
  };

  it("par son identifiant, son prénom et son nom dans les deux ordres, sans casse ni accent", () => {
    expect(trouve("marie-dupont")).toBe("marie-dupont");
    expect(trouve("Marie Dupont")).toBe("marie-dupont");
    expect(trouve("DUPONT Marie")).toBe("marie-dupont");
    expect(trouve("  ines   roussel ")).toBe("ines-roussel");
    expect(trouve("Aïcha DIALLO")).toBe("aicha-diallo");
    expect(trouve("Yann Le Gall")).toBe("yann-le-gall");
  });

  it("par son nom seul ou son prénom seul, s'il ne désigne qu'une personne", () => {
    expect(trouve("Dupont")).toBe("marie-dupont");
    expect(trouve("Emma")).toBe("emma-petit");
  });

  it("demande de préciser quand le nom désigne plusieurs agents", () => {
    const homonymes: Agent[] = [
      { id: "marie-dupont", prenom: "Marie", nom: "Dupont", fonction: "IDE", serviceId: "chirurgie" },
      { id: "paul-dupont", prenom: "Paul", nom: "Dupont", fonction: "AS", serviceId: "medecine" },
    ];
    expect(trouve("Dupont", homonymes)).toBe(
      "« Dupont » désigne plusieurs agents : Marie DUPONT, Paul DUPONT. Précisez le prénom et le nom.",
    );
    expect(trouve("Paul Dupont", homonymes)).toBe("paul-dupont");
  });

  it("dit qu'il ne connaît pas l'agent", () => {
    expect(trouve("Jeanne Martin")).toBe("Aucun agent ne s'appelle « Jeanne Martin ».");
    expect(trouve("   ")).toBe("Aucun agent n'est indiqué.");
  });
});

describe("retrouver un service", () => {
  const trouve = (texte: string) => {
    const repere = trouverService(SERVICES_DEMO, texte);
    return "trouve" in repere ? repere.trouve.id : repere.introuvable;
  };

  it("par son identifiant, son nom, ou le début de son nom", () => {
    expect(trouve("chirurgie")).toBe("chirurgie");
    expect(trouve("Chirurgie 4e")).toBe("chirurgie");
    expect(trouve("Médecine")).toBe("medecine");
    expect(trouve("AMBULATOIRE")).toBe("ambulatoire");
  });

  it("liste les services quand il ne le connaît pas", () => {
    expect(trouve("pédiatrie")).toBe(
      "Le service « pédiatrie » n'existe pas. Services : Chirurgie 4e, Médecine, Ambulatoire.",
    );
  });
});

describe("normaliser", () => {
  it("retire accents, casse et ponctuation", () => {
    expect(normaliser("  Élodie  VIDAL-Roche ")).toBe("elodie vidal roche");
  });
});
