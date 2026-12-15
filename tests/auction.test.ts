import { describe, expect, it } from "vitest";
import type { GameState } from "../src/engine/types";
import { act, landOn, table } from "./helpers";

const opened = (): GameState => {
  let s = landOn(table(), 0, 39);
  expect(s.phase).toEqual({ t: "buy", space: 39 });
  s = act(s, { t: "decline" });
  return s;
};

describe("enchères (§3.3)", () => {
  it("un refus ouvre l'enchère à tous, y compris celui qui a refusé", () => {
    const s = opened();
    expect(s.phase).toMatchObject({
      t: "auction",
      space: 39,
      bidders: [0, 1, 2],
      turn: 0,
      high: 0,
      leader: null,
    });
  });

  it("sans assez d'argent, l'enchère est obligatoire", () => {
    const t = table();
    t.players[0].cash = 100;
    const s = landOn(t, 0, 39);
    expect(s.phase).toMatchObject({ t: "auction", space: 39 });
  });

  it("mise de départ 10, incrément minimal 10", () => {
    let s = opened();
    expect(() => act(s, { t: "bid", player: 0, amount: 5 })).toThrow(/minimale/);
    s = act(s, { t: "bid", player: 0, amount: 10 });
    expect(() => act(s, { t: "bid", player: 1, amount: 15 })).toThrow(/20/);
    s = act(s, { t: "bid", player: 1, amount: 20 });
    expect(s.phase).toMatchObject({ high: 20, leader: 1, turn: 2 });
  });

  it("on joue à son tour, et on ne mise pas plus que son liquide", () => {
    const s = opened();
    expect(() => act(s, { t: "bid", player: 1, amount: 10 })).toThrow(/ton tour/);
    s.players[0].cash = 50;
    expect(() => act(s, { t: "bid", player: 0, amount: 60 })).toThrow(/liquide/);
  });

  it("qui passe ne revient plus ; le dernier enchérisseur gagne et paie sa mise", () => {
    let s = opened();
    s = act(s, { t: "bid", player: 0, amount: 100 });
    s = act(s, { t: "pass", player: 1 });
    s = act(s, { t: "bid", player: 2, amount: 150 });
    expect((s.phase as { bidders: number[] }).bidders).toEqual([0, 2]);
    s = act(s, { t: "pass", player: 0 });
    expect(s.holdings[39].owner).toBe(2);
    expect(s.players[2].cash).toBe(1350);
    expect(s.players[0].cash).toBe(1500);
    expect(s.phase.t).toBe("end");
  });

  it("si personne ne mise, la propriété reste à la banque", () => {
    let s = opened();
    s = act(s, { t: "pass", player: 0 });
    s = act(s, { t: "pass", player: 1 });
    s = act(s, { t: "pass", player: 2 });
    expect(s.holdings[39].owner).toBe(null);
    expect(s.phase.t).toBe("end");
  });
});
