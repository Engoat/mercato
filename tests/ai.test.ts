import { describe, expect, it } from "vitest";
import { aiAction } from "../src/core/ai";
import { CONFIG } from "../src/core/data";
import { apply, newGame } from "../src/core/game";
import { seeded } from "../src/core/rng";
import type { AiLevel, GameState, Offer } from "../src/core/types";
import { NAMES, moneyInPlay, own, table } from "./helpers";

const LEVELS: AiLevel[] = ["facile", "moyen", "difficile", "expert"];

const computer = (level: AiLevel) => ({ level, boldness: 0.5, greed: 0.5, thrift: 0.5, lastProposal: -10 });

/** The answers of the computer to `offer`, over ten draws of chance. */
function answers(state: GameState, offer: Offer): string[] {
  state.offer = offer;
  return Array.from({ length: 10 }, (_, seed) => aiAction(state, seeded(seed + 1))?.t ?? "none");
}

const accepted = (list: string[]) => list.filter((answer) => answer === "accept").length;

describe("joueurs IA", () => {
  it("des IA de tous niveaux terminent leurs parties sans bloquer ni créer d'argent", () => {
    for (let seed = 1; seed <= 4; seed += 1) {
      const rng = seeded(seed);
      const seats = LEVELS.slice(0, 2 + (seed % 3)).map((ai, index) => ({
        name: NAMES[index],
        colour: String(index),
        ai,
      }));
      let state = newGame(seats, rng);
      let actions = 0;
      while (state.phase.t !== "over") {
        const action = aiAction(state, rng);
        if (!action) throw new Error(`IA bloquée en phase ${state.phase.t} (partie ${seed})`);
        state = apply(state, action, rng);
        actions += 1;
        if (actions > 200_000) throw new Error(`Partie ${seed} interminable`);
      }
      expect(moneyInPlay(state) - state.bankIssued).toBe(seats.length * CONFIG.startingCash);
    }
  }, 300_000);

  it("refuse un prêt dont elle n'a pas l'usage, emprunteuse comme prêteuse", () => {
    const state = table(3);
    state.players[1].ai = computer("expert");
    state.phase = { t: "end" };
    const borrow: Offer = {
      t: "loan",
      from: 0,
      to: 1,
      lender: 0,
      borrower: 1,
      amount: 100,
      rate: 1,
      turns: 10,
    };
    const lend: Offer = {
      t: "loan",
      from: 0,
      to: 1,
      lender: 1,
      borrower: 0,
      amount: 100,
      rate: 1,
      turns: 10,
    };
    expect(accepted(answers(state, borrow))).toBe(0);
    expect(accepted(answers(state, lend))).toBe(0);
  });

  it("accepte un prêt qui finance les constructions d'une ligue complète", () => {
    const state = table(3);
    state.players[1].ai = computer("expert");
    own(state, 1, 16, 18, 19);
    state.players[1].cash = 150;
    state.phase = { t: "end" };
    const offer: Offer = {
      t: "loan",
      from: 0,
      to: 1,
      lender: 0,
      borrower: 1,
      amount: 600,
      rate: 10,
      turns: 8,
    };
    expect(accepted(answers(state, offer))).toBeGreaterThanOrEqual(8);
  });

  it("vend ses parts au prix des loyers attendus, pas au prix d'achat du club", () => {
    const state = table(3);
    state.players[1].ai = computer("expert");
    own(state, 1, 37, 39);
    state.holdings[37].level = 3;
    state.holdings[39].level = 3;
    state.phase = { t: "end" };
    const sale = (price: number): Offer => ({
      t: "shares",
      from: 0,
      to: 1,
      seller: 1,
      buyer: 0,
      space: 39,
      pct: 20,
      price,
    });
    expect(accepted(answers(state, sale(80)))).toBe(0);
    expect(accepted(answers(state, sale(700)))).toBeGreaterThanOrEqual(8);
  });

  it("deux IA s'échangent les clubs qui complètent chacune une ligue", () => {
    const state = table(3);
    state.players[0].ai = computer("expert");
    state.players[1].ai = computer("expert");
    own(state, 0, 16, 18, 21);
    own(state, 1, 23, 24, 19);
    state.turn = 5;
    state.phase = { t: "end" };
    // the computer whose turn it is looks for the deal by itself
    const proposals = Array.from({ length: 30 }, (_, seed) => aiAction(state, seeded(seed + 1))).filter(
      (action) => action?.t === "propose" && action.offer.t === "trade" && action.offer.to === 1,
    );
    expect(proposals.length).toBeGreaterThan(0);
    // and the other one accepts the swap
    const swap: Offer = {
      t: "trade",
      from: 0,
      to: 1,
      give: { cash: 0, spaces: [21], keepCards: [], shares: [] },
      get: { cash: 0, spaces: [19], keepCards: [], shares: [] },
    };
    expect(accepted(answers(state, swap))).toBeGreaterThanOrEqual(8);
  });
});
