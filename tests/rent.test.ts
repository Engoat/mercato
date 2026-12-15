import { describe, expect, it } from "vitest";
import { rentFor } from "../src/core/rules";
import { act, landOn, own, stack, table } from "./helpers";
import { loadedDice } from "../src/core/rng";

describe("loyers (§3.4, §1.2, §1.3)", () => {
  it("loyer nu", () => {
    const s = table();
    own(s, 1, 1);
    expect(rentFor(s, 1, { dice: 5 })).toBe(2);
  });

  it("loyer nu doublé avec tout le championnat", () => {
    const s = table();
    own(s, 1, 1, 3);
    expect(rentFor(s, 1, { dice: 5 })).toBe(4);
    expect(rentFor(s, 3, { dice: 5 })).toBe(8);
  });

  it("pas de doublement si un club du championnat est hypothéqué", () => {
    const s = table();
    own(s, 1, 6, 8, 9);
    s.holdings[9].mortgaged = true;
    expect(rentFor(s, 6, { dice: 5 })).toBe(6);
    expect(rentFor(s, 9, { dice: 5 })).toBe(0);
  });

  it("chaque niveau de Centre d'entraînement et le Stade nouvelle génération", () => {
    const s = table();
    own(s, 1, 37, 39);
    [200, 600, 1400, 1700, 2000].forEach((rent, index) => {
      s.holdings[39].level = index + 1;
      expect(rentFor(s, 39, { dice: 5 })).toBe(rent);
    });
  });

  it("stades : 25, 50, 100, 200 selon le nombre possédé", () => {
    const s = table();
    const stadiums = [5, 15, 25, 35];
    [25, 50, 100, 200].forEach((rent, index) => {
      own(s, 1, stadiums[index]);
      expect(rentFor(s, 5, { dice: 7 })).toBe(rent);
    });
  });

  it("équipementiers : dés × 4 avec un seul, dés × 10 avec les deux", () => {
    const s = table();
    own(s, 1, 12);
    expect(rentFor(s, 12, { dice: 7 })).toBe(28);
    own(s, 1, 28);
    expect(rentFor(s, 12, { dice: 7 })).toBe(70);
  });

  it("carte M5 : double du loyer du stade", () => {
    let s = table();
    own(s, 1, 15, 25);
    stack(s, "M5");
    s = landOn(s, 0, 7, [3, 4]); // Mercato case 7 → Wembley (15)
    expect(s.players[0].position).toBe(15);
    expect(s.players[1].cash).toBe(1500 + 100);
  });

  it("carte M7 : dés × 10 même avec un seul équipementier", () => {
    let s = table();
    own(s, 1, 12);
    stack(s, "M7");
    s.active = 0;
    s.phase = { t: "roll" };
    s.players[0].position = 4;
    // 1 + 2 to reach Mercato (7), then 3 + 3 for the supplier rent
    s = act(s, { t: "roll" }, loadedDice(1, 2, 3, 3));
    expect(s.players[0].position).toBe(12);
    expect(s.players[1].cash).toBe(1500 + 60);
  });

  it("aucun loyer sur une propriété hypothéquée, et le relégué touche ses loyers", () => {
    let s = table();
    own(s, 1, 39);
    s.holdings[39].mortgaged = true;
    s = landOn(s, 0, 39);
    expect(s.players[0].cash).toBe(1500);
    s.holdings[39].mortgaged = false;
    s.players[1].inJail = true;
    s.phase = { t: "end" };
    s = landOn(s, 2, 39);
    expect(s.players[1].cash).toBe(1550);
  });
});
