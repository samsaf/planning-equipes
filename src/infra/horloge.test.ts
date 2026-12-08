import { describe, expect, it } from "vitest";
import { aujourdhuiAParis } from "./horloge";

describe("la date du jour à Paris", () => {
  it("donne AAAA-MM-JJ", () => {
    expect(aujourdhuiAParis(new Date("2026-12-08T10:00:00Z"))).toBe("2026-12-08");
  });

  it("suit l'heure de Paris, pas l'heure universelle", () => {
    // 23 h 30 UTC le 8 décembre : il est déjà 0 h 30 le 9 à Paris.
    expect(aujourdhuiAParis(new Date("2026-12-08T23:30:00Z"))).toBe("2026-12-09");
    // 22 h 30 UTC le 30 juin : 0 h 30 le 1er juillet à Paris (heure d'été).
    expect(aujourdhuiAParis(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01");
  });
});
