/**
 * A random but legal player: it buys, builds, mortgages, lends, borrows and takes shares. Used by
 * the simulation tests and by the interface's "jouer à ma place" button.
 */
import { BOARD, CONFIG, isProperty } from "./data";
import { minimumBid } from "./game";
import {
  actor,
  buildError,
  manager,
  mortgageError,
  sellError,
  sharesTotal,
  unmortgageError,
  activePlayers,
} from "./rules";
import type { Action, GameState, PlayerId, Rng } from "./types";

/** One item at random; the list must not be empty. */
function pick<T>(items: T[], rng: Rng): T {
  const item = items[Math.floor(rng() * items.length)];
  if (item === undefined) throw new Error("pick: empty list");
  return item;
}

/** One item at random, or undefined for an empty list. Draws from rng either way. */
const pickOrNone = <T>(items: T[], rng: Rng): T | undefined => items[Math.floor(rng() * items.length)];

function owned(state: GameState, player: PlayerId): number[] {
  return state.holdings.flatMap((holding, space) => (holding.owner === player ? [space] : []));
}

function assetMove(state: GameState, player: PlayerId, rng: Rng, appetite: number): Action | null {
  const spaces = owned(state, player);
  const buildable = spaces.filter((space) => buildError(state, player, space) === null);
  const cash = state.players[player].cash;
  if (buildable.length && rng() < appetite && cash > 300) return { t: "build", space: pick(buildable, rng) };
  const unmortgage = spaces.filter((space) => unmortgageError(state, player, space) === null);
  if (unmortgage.length && rng() < appetite / 2 && cash > 500)
    return { t: "unmortgage", space: pick(unmortgage, rng) };
  const loan = state.loans.find((l) => l.borrower === player && cash > l.due + 200);
  if (loan && rng() < 0.3) return { t: "repayLoan", loanId: loan.id };

  const others = activePlayers(state).filter((id) => id !== player);
  const other = pickOrNone(others, rng);
  if (other !== undefined && rng() < 0.04) {
    // sell shares of one of its built clubs
    const club = spaces.find(
      (space) => BOARD[space].kind === "club" && sharesTotal(state.holdings[space]) < CONFIG.maxSharesTotal,
    );
    if (club !== undefined && state.players[other].cash > 100) {
      const room = CONFIG.maxSharesTotal - sharesTotal(state.holdings[club]);
      const pct = 1 + Math.floor(rng() * room);
      return {
        t: "propose",
        offer: {
          t: "shares",
          from: player,
          to: other,
          seller: player,
          buyer: other,
          space: club,
          pct,
          price: Math.min(state.players[other].cash, pct * 5),
        },
      };
    }
  }
  if (other !== undefined && rng() < 0.03 && cash > 200) {
    const amount = 10 + Math.floor(rng() * (cash / 4));
    return {
      t: "propose",
      offer: {
        t: "loan",
        from: player,
        to: other,
        lender: player,
        borrower: other,
        amount,
        rate: Math.floor(rng() * 30),
        turns: 1 + Math.floor(rng() * 8),
      },
    };
  }
  if (other !== undefined && rng() < 0.02) {
    const mine = spaces.filter(
      (space) => mortgageError(state, player, space) === null || state.holdings[space].mortgaged,
    );
    const theirs = owned(state, other).filter((space) => !state.holdings[space].level);
    const give = pickOrNone(mine, rng);
    const get = pickOrNone(theirs, rng);
    if (give !== undefined && get !== undefined) {
      return {
        t: "propose",
        offer: {
          t: "trade",
          from: player,
          to: other,
          give: { cash: 0, spaces: [give], keepCards: [], shares: [] },
          get: { cash: 0, spaces: [get], keepCards: [], shares: [] },
        },
      };
    }
  }
  return null;
}

export function botAction(state: GameState, rng: Rng): Action | null {
  const phase = state.phase;
  if (phase.t === "over") return null;
  if (state.offer) return { t: rng() < 0.5 ? "accept" : "refuse" };
  const who = actor(state);
  if (who === null) return null;
  const me = state.players[who];

  if (phase.t === "auction") {
    const min = minimumBid(phase.high, phase.leader);
    const space = BOARD[phase.space];
    const worth = isProperty(space) ? space.price : 0;
    if (me.cash >= min && min <= worth * 1.2 && rng() < 0.6) return { t: "bid", player: who, amount: min };
    return { t: "pass", player: who };
  }

  if (phase.t === "debt") {
    const spaces = owned(state, who);
    const sellable = spaces.filter((space) => sellError(state, who, space) === null);
    if (sellable.length) return { t: "sell", space: sellable[0] };
    const mortgageable = spaces.filter((space) => mortgageError(state, who, space) === null);
    if (mortgageable.length) return { t: "mortgage", space: mortgageable[0] };
    const lender = activePlayers(state).find((id) => id !== who && state.players[id].cash > 400);
    if (lender !== undefined && rng() < 0.3 && manager(state) === who) {
      const owed = state.obligations[0];
      const missing = owed.splits.reduce((sum, split) => sum + split.amount, 0) - me.cash;
      if (missing > 0 && missing <= state.players[lender].cash)
        return {
          t: "propose",
          offer: {
            t: "loan",
            from: who,
            to: lender,
            lender,
            borrower: who,
            amount: missing,
            rate: 20,
            turns: 5,
          },
        };
    }
    return { t: "bankrupt" };
  }

  if (phase.t === "buy") {
    const space = BOARD[phase.space];
    if (isProperty(space) && me.cash >= space.price && rng() < 0.85) return { t: "buy" };
    return { t: "decline" };
  }

  const move = assetMove(state, who, rng, phase.t === "end" ? 0.5 : 0.2);
  if (move) return move;

  if (phase.t === "roll") {
    if (me.inJail && me.keepCards.length && rng() < 0.5) return { t: "useCard" };
    if (me.inJail && me.cash >= CONFIG.jailFine && rng() < 0.3) return { t: "payJail" };
    return { t: "roll" };
  }
  if (phase.t === "end") return { t: "endTurn" };
  return null;
}
