import { describe, expect, it } from "vitest";
import { statutHttp } from "./statut";

describe("statut HTTP d'un résultat", () => {
  it("200 quand c'est fait, 422 quand une règle s'y oppose, 404 et 400 sinon", () => {
    expect(statutHttp({ ok: true })).toBe(200);
    expect(statutHttp({ ok: false, motif: "regle", violations: [] })).toBe(422);
    expect(statutHttp({ ok: false, motif: "introuvable", message: "…" })).toBe(404);
    expect(statutHttp({ ok: false, motif: "invalide", message: "…" })).toBe(400);
  });
});
