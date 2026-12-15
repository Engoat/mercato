import { describe, expect, it } from "vitest";
import { sharesStatus, splitRent } from "../src/engine/rules";
import type { Offer } from "../src/engine/types";
import { act, landOn, own, table } from "./helpers";

// Owner 0 (O), shareholders 1 (A) and 2 (C), third party 3 (B).
const club = () => {
  const s = table(4);
  own(s, 0, 37, 39);
  s.holdings[39].level = 3; // rent 1400
  return s;
};

describe("parts de propriété (§5)", () => {
  it("exemple 1 du §5.3 : R = 1000, A 30 %, un tiers paie 1000, A reçoit 300, le propriétaire 700", () => {
    const s = club();
    s.holdings[39].shares = { 1: 30 };
    expect(splitRent(s, 39, 3, 1000)).toEqual([
      { to: 0, amount: 700 },
      { to: 1, amount: 300 },
    ]);
  });

  it("exemple 2 du §5.3 : A 30 % et C 19 %, A tombe dessus : paie 700, C reçoit 190, le propriétaire 510", () => {
    const s = club();
    s.holdings[39].shares = { 1: 30, 2: 19 };
    expect(splitRent(s, 39, 1, 1000)).toEqual([
      { to: 0, amount: 510 },
      { to: 2, amount: 190 },
    ]);
  });

  it("le loyer réparti est réellement payé sur le plateau", () => {
    let s = club();
    s.holdings[39].shares = { 1: 30, 2: 19 };
    s = landOn(s, 3, 39);
    expect(s.players[3].cash).toBe(1500 - 1400);
    expect(s.players[1].cash).toBe(1500 + 420);
    expect(s.players[2].cash).toBe(1500 + 266);
    expect(s.players[0].cash).toBe(1500 + 714);
  });

  it("inactives sans construction : l'actionnaire paie le loyer plein", () => {
    const s = club();
    s.holdings[39].level = 0;
    s.holdings[39].shares = { 1: 30 };
    expect(sharesStatus(s, 39)).toBe("inactive");
    expect(splitRent(s, 39, 1, 100)).toEqual([{ to: 0, amount: 100 }]);
  });

  it("suspendues pendant l'hypothèque", () => {
    const s = club();
    s.holdings[39].level = 0;
    s.holdings[39].mortgaged = true;
    s.holdings[39].shares = { 1: 30 };
    expect(sharesStatus(s, 39)).toBe("suspended");
  });

  it("plafond de 49 % pour l'ensemble des actionnaires, jamais sur son propre club", () => {
    let s = club();
    s.phase = { t: "roll" };
    const sell = (buyer: number, pct: number): Offer => ({
      t: "shares",
      from: 0,
      to: buyer,
      seller: 0,
      buyer,
      space: 39,
      pct,
      price: 100,
    });
    s = act(s, { t: "propose", offer: sell(1, 30) });
    s = act(s, { t: "accept" });
    expect(s.holdings[39].shares).toEqual({ 1: 30 });
    expect(s.players[0].cash).toBe(1600);
    expect(() => act(s, { t: "propose", offer: sell(2, 20) })).toThrow(/49 %/);
    s = act(s, { t: "propose", offer: sell(2, 19) });
    s = act(s, { t: "accept" });
    expect(s.holdings[39].shares).toEqual({ 1: 30, 2: 19 });
  });

  it("revendues au propriétaire, les parts disparaissent", () => {
    let s = club();
    s.holdings[39].shares = { 1: 30 };
    s.phase = { t: "roll" };
    s = act(s, {
      t: "propose",
      offer: { t: "shares", from: 0, to: 1, seller: 1, buyer: 0, space: 39, pct: 30, price: 250 },
    });
    s = act(s, { t: "accept" });
    expect(s.holdings[39].shares).toEqual({});
    expect(s.players[1].cash).toBe(1750);
  });

  it("disparaissent sans remboursement quand le club change de propriétaire", () => {
    let s = club();
    s.holdings[39].level = 0;
    s.holdings[37].level = 0;
    s.holdings[39].shares = { 2: 30 };
    s.phase = { t: "roll" };
    s = act(s, {
      t: "propose",
      offer: {
        t: "trade",
        from: 0,
        to: 1,
        give: { cash: 0, spaces: [39], keepCards: [], shares: [] },
        get: { cash: 500, spaces: [], keepCards: [], shares: [] },
      },
    });
    s = act(s, { t: "accept" });
    expect(s.holdings[39].owner).toBe(1);
    expect(s.holdings[39].shares).toEqual({});
    expect(s.players[2].cash).toBe(1500);
  });

  it("faillite d'un actionnaire : parts au créancier, ou disparition si c'est le propriétaire", () => {
    let s = table(4);
    own(s, 0, 37, 39);
    own(s, 3, 31, 32, 34);
    s.holdings[39].level = 1;
    s.holdings[37].level = 1;
    s.holdings[31].level = 3;
    s.holdings[39].shares = { 1: 20 };
    s.holdings[34].shares = { 1: 10 };
    s.players[1].cash = 10;
    s = landOn(s, 1, 31); // rent 900 to player 3
    expect(s.phase.t).toBe("debt");
    s = act(s, { t: "bankrupt" });
    expect(s.players[1].bankrupt).toBe(true);
    expect(s.holdings[39].shares).toEqual({ 3: 20 });
    expect(s.holdings[34].shares).toEqual({}); // creditor owns that club
  });
});
