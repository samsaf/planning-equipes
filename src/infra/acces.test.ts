import { describe, expect, it } from "vitest";
import { DUREE_DU_COOKIE_SECONDES, accesValide, codeValide, jetonValide, signerAcces } from "./acces";

const SECRET = "secret-de-test-uniquement";
const MIDI = new Date("2026-12-08T11:00:00Z");
const plusTard = (secondes: number) => new Date(MIDI.getTime() + secondes * 1000);

describe("le code de démonstration", () => {
  it("accepte le bon code, sans tenir compte de la casse ni des espaces autour", () => {
    expect(codeValide("ABCD-2345", "ABCD-2345")).toBe(true);
    expect(codeValide("  abcd-2345 ", "ABCD-2345")).toBe(true);
  });

  it("refuse un mauvais code, un code vide, et tout code si aucun n'est configuré", () => {
    expect(codeValide("ABCD-2346", "ABCD-2345")).toBe(false);
    expect(codeValide("", "ABCD-2345")).toBe(false);
    expect(codeValide("ABCD-2345", undefined)).toBe(false);
    expect(codeValide("", "")).toBe(false);
  });
});

describe("le jeton du serveur MCP", () => {
  it("n'accepte que le jeton exact", () => {
    expect(jetonValide("jeton-exact", "jeton-exact")).toBe(true);
    expect(jetonValide("jeton-exac", "jeton-exact")).toBe(false);
    expect(jetonValide(null, "jeton-exact")).toBe(false);
    expect(jetonValide("jeton-exact", undefined)).toBe(false);
    expect(jetonValide("", "")).toBe(false);
  });
});

describe("le cookie d'accès", () => {
  it("est valable dès sa signature et jusqu'à 12 heures", () => {
    const cookie = signerAcces(SECRET, MIDI);
    expect(accesValide(cookie, SECRET, MIDI)).toBe(true);
    expect(accesValide(cookie, SECRET, plusTard(DUREE_DU_COOKIE_SECONDES - 1))).toBe(true);
  });

  it("expire au bout de 12 heures", () => {
    const cookie = signerAcces(SECRET, MIDI);
    expect(accesValide(cookie, SECRET, plusTard(DUREE_DU_COOKIE_SECONDES))).toBe(false);
  });

  it("est refusé s'il est absent, falsifié, prolongé à la main ou signé avec un autre secret", () => {
    const cookie = signerAcces(SECRET, MIDI);
    const [version, expiration, signe] = cookie.split(".");
    expect(accesValide(undefined, SECRET, MIDI)).toBe(false);
    expect(accesValide("", SECRET, MIDI)).toBe(false);
    expect(accesValide("n'importe quoi", SECRET, MIDI)).toBe(false);
    expect(accesValide(`${version}.${Number(expiration) + 86400}.${signe}`, SECRET, MIDI)).toBe(false);
    expect(accesValide(`${version}.${expiration}.${signe}x`, SECRET, MIDI)).toBe(false);
    expect(accesValide(`${cookie}.suite`, SECRET, MIDI)).toBe(false);
    expect(accesValide(cookie, "autre-secret", MIDI)).toBe(false);
    expect(accesValide(cookie, undefined, MIDI)).toBe(false);
  });

  it("ne se signe pas sans secret", () => {
    expect(() => signerAcces("", MIDI)).toThrow("COOKIE_SECRET manquant");
  });
});
