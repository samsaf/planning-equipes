import { describe, expect, it } from "vitest";
import { connexionVerifiee } from "./connexion";

describe("chaîne de connexion", () => {
  it("exige la vérification complète du certificat, quel que soit le mode demandé", () => {
    expect(connexionVerifiee("postgresql://u:p@hote/base?sslmode=require&channel_binding=require")).toBe(
      "postgresql://u:p@hote/base?sslmode=verify-full&channel_binding=require",
    );
    expect(connexionVerifiee("postgresql://u:p@hote/base")).toBe("postgresql://u:p@hote/base?sslmode=verify-full");
    expect(connexionVerifiee("postgresql://u:p@hote/base?sslmode=verify-full")).toBe(
      "postgresql://u:p@hote/base?sslmode=verify-full",
    );
  });

  it("retire les guillemets laissés par un fichier d'environnement", () => {
    expect(connexionVerifiee('"postgresql://u:p@hote/base?sslmode=require"')).toBe(
      "postgresql://u:p@hote/base?sslmode=verify-full",
    );
  });
});
