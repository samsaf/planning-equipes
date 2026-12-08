import { describe, expect, it } from "vitest";
import { construireJeuDeDemo } from "./jeuDeDemo";
import { sqlDuJeuDeDemo, texteSql } from "./sqlDeDemo";

describe("le SQL de démonstration", () => {
  it("double les apostrophes", () => {
    expect(texteSql("l'après-midi")).toBe("'l''après-midi'");
  });

  it("vide puis recharge toutes les tables, dans une transaction", () => {
    const jeu = construireJeuDeDemo("2026-12-08");
    const sql = sqlDuJeuDeDemo(jeu);
    expect(sql).toContain("begin;");
    expect(sql.trimEnd().endsWith("commit;")).toBe(true);
    expect(sql).toContain("('marie-dupont', 'Marie', 'Dupont', 'IDE', 'chirurgie')");
    expect(sql).toContain("('marie-dupont', 'chirurgie', '2026-12-09', 'matin', 'interface')");
    expect(sql).toContain("('chirurgie', 'Chirurgie 4e', 1, '{1,2,3,4,5,6,7}')");

    const lignesDe = (table: string) => {
      const bloc = sql.split(`insert into public.${table} `)[1].split(";")[0];
      return bloc.split("\n").filter((l) => l.startsWith("  (")).length;
    };
    expect(lignesDe("services")).toBe(3);
    expect(lignesDe("agents")).toBe(41);
    expect(lignesDe("effectifs_minimum")).toBe(jeu.etat.effectifs.length);
    expect(lignesDe("absences")).toBe(2);
    expect(lignesDe("affectations")).toBe(jeu.etat.affectations.length);
  });
});
