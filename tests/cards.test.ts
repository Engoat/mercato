import { describe, expect, it } from "vitest";
import { CARDS } from "../src/core/data";
import type { GameState } from "../src/core/types";
import { landOn, stack, table } from "./helpers";

/** Draws `card` from Mercato (space 7) or FIFA (space 17), arriving with a 1 + 2. */
function draw(card: string, prepare?: (s: GameState) => void, from?: number): GameState {
  const s = table();
  prepare?.(s);
  stack(s, card);
  const space = from ?? (card.startsWith("M") ? 7 : 17);
  return landOn(s, 0, space);
}

const cash = (s: GameState) => s.players.map((player) => player.cash);

const buildings = (s: GameState) => {
  s.holdings[1].owner = 0;
  s.holdings[3].owner = 0;
  s.holdings[1].level = 2;
  s.holdings[3].level = 5;
};

const expected: Record<string, (s: GameState) => void> = {
  M1: (s) => expect(s.players[0]).toMatchObject({ position: 0, cash: 1700 }),
  M2: (s) => expect([s.players[0].position, s.players[0].cash, s.phase.t]).toEqual([39, 1500, "buy"]),
  M3: (s) => expect([s.players[0].position, s.players[0].cash, s.phase.t]).toEqual([24, 1500, "buy"]),
  M4: (s) => expect([s.players[0].position, s.players[0].cash]).toEqual([11, 1500]),
  M5: (s) => expect([s.players[0].position, s.phase.t]).toEqual([15, "buy"]),
  M6: (s) => expect([s.players[0].position, s.phase.t]).toEqual([15, "buy"]),
  M7: (s) => expect([s.players[0].position, s.phase.t]).toEqual([12, "buy"]),
  M8: (s) => expect(cash(s)).toEqual([1550, 1500, 1500]),
  M9: (s) => expect(s.players[0].keepCards).toEqual(["M9"]),
  M10: (s) => expect([s.players[0].position, s.players[0].cash, s.pot]).toEqual([4, 1300, 200]),
  M11: (s) => expect(s.players[0]).toMatchObject({ position: 10, inJail: true, cash: 1500 }),
  M12: (s) => expect([s.players[0].cash, s.pot]).toEqual([1350, 150]),
  M13: (s) => expect([s.players[0].cash, s.pot]).toEqual([1485, 15]),
  M14: (s) => expect([s.players[0].position, s.players[0].cash]).toEqual([15, 1500]),
  M15: (s) => expect(cash(s)).toEqual([1400, 1550, 1550]),
  M16: (s) => expect(cash(s)).toEqual([1650, 1500, 1500]),
  F1: (s) => expect(s.players[0]).toMatchObject({ position: 0, cash: 1700 }),
  F2: (s) => expect(cash(s)).toEqual([1700, 1500, 1500]),
  F3: (s) => expect([s.players[0].cash, s.pot]).toEqual([1450, 50]),
  F4: (s) => expect(cash(s)).toEqual([1550, 1500, 1500]),
  F5: (s) => expect(s.players[0].keepCards).toEqual(["F5"]),
  F6: (s) => expect(s.players[0]).toMatchObject({ position: 10, inJail: true, cash: 1500 }),
  F7: (s) => expect(cash(s)).toEqual([1600, 1500, 1500]),
  F8: (s) => expect(cash(s)).toEqual([1520, 1500, 1500]),
  F9: (s) => expect(cash(s)).toEqual([1520, 1490, 1490]),
  F10: (s) => expect(cash(s)).toEqual([1600, 1500, 1500]),
  F11: (s) => expect([s.players[0].cash, s.pot]).toEqual([1400, 100]),
  F12: (s) => expect([s.players[0].cash, s.pot]).toEqual([1450, 50]),
  F13: (s) => expect(cash(s)).toEqual([1525, 1500, 1500]),
  F14: (s) => expect([s.players[0].cash, s.pot]).toEqual([1500 - 195, 195]),
  F15: (s) => expect(cash(s)).toEqual([1510, 1500, 1500]),
  F16: (s) => expect(cash(s)).toEqual([1600, 1500, 1500]),
};

describe("les 32 cartes (§2)", () => {
  it("il y a 16 cartes Mercato et 16 cartes FIFA", () => {
    expect(CARDS.filter((card) => card.deck === "mercato")).toHaveLength(16);
    expect(CARDS.filter((card) => card.deck === "fifa")).toHaveLength(16);
  });

  for (const card of CARDS) {
    it(`${card.id} : ${card.text}`, () => {
      const prepare = card.id === "M12" || card.id === "F14" ? buildings : undefined;
      const s = draw(card.id, prepare);
      expected[card.id](s);
      const deck = s.decks[card.deck];
      if (card.effect.t === "keep") expect(deck).not.toContain(card.id);
      else expect(deck.at(-1)).toBe(card.id);
      expect(deck.length + s.players.reduce((n, p) => n + p.keepCards.length, 0)).toBe(16);
    });
  }

  it("M4 en passant par les Droits TV touche 200", () => {
    const s = draw("M4", undefined, 36);
    expect([s.players[0].position, s.players[0].cash]).toEqual([11, 1700]);
  });

  it("M15 et F9 ne concernent que les joueurs encore en jeu", () => {
    const s = draw("M15", (t) => {
      t.players[2].bankrupt = true;
    });
    expect(cash(s)).toEqual([1450, 1550, 1500]);
  });
});
