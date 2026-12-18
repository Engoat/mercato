/**
 * The computer players. Each decision is taken in three steps:
 * 1. read the board (board.ts): visits, rents, exposure, liquidity, solidity, stock, who leads;
 * 2. value whole positions with one shared valuation (value.ts), which carries the plan: which
 *    leagues to build and how far, what that needs in cash, what reserve to keep, what loans weigh;
 * 3. choose the move (moves.ts), answer an offer or make one (deal.ts, proposals.ts) by how it
 *    changes that value, its own and its rivals'.
 * The level sets how far and how clearly it sees; its character and chance do the rest, so two
 * identical situations do not always get the same answer.
 */
import { BOARD, isProperty } from "../data";
import { apply } from "../game";
import { actor } from "../rules";
import {
  GameError,
  type Action,
  type AiProfile,
  type GameState,
  type Offer,
  type PlayerId,
  type Rng,
} from "../types";
import { after, judge, margin, sketch } from "./deal";
import { makeMind, shake, type Mind } from "./mind";
import { bidAction, buyAction, jailAction, liquidateAction, manageAction } from "./moves";
import { proposal } from "./proposals";

/** Size of a deal, to scale what it must bring. */
function size(offer: Offer): number {
  switch (offer.t) {
    case "trade": {
      const worth = (spaces: number[]) =>
        spaces.reduce((sum, space) => {
          const s = BOARD[space];
          return sum + (isProperty(s) ? s.price : 0);
        }, 0);
      return offer.give.cash + offer.get.cash + worth(offer.give.spaces) + worth(offer.get.spaces);
    }
    case "loan":
    case "repay":
      return offer.amount;
    case "renegotiate":
      return offer.due;
    case "shares":
      return offer.price;
  }
}

/** Accepts what serves it, weighing the rival's gain; a close call may go wrong for a weak player. */
function answer(mind: Mind, offer: Offer): Action {
  const verdict = judge(mind, after(mind.state, offer), offer.from);
  const edge = verdict.mine - margin(mind, size(offer)) * shake(mind);
  const close = Math.abs(edge) < 0.2 * size(offer) + 15;
  const yes = edge > 0;
  return yes !== (close && mind.rng() < mind.level.blunder) ? { t: "accept" } : { t: "refuse" };
}

/** What the debtor still owes beyond his cash. */
function owed(state: GameState, who: PlayerId): number {
  return state.obligations
    .filter((obligation) => obligation.from === who)
    .reduce(
      (sum, obligation) => sum + obligation.splits.reduce((total, split) => total + split.amount, 0),
      0,
    );
}

/** May it make a proposal now: a few per turn at most, then it lets the table breathe. */
function mayPropose(mind: Mind, debt: boolean): boolean {
  const { profile, level, state, rng } = mind;
  const used = profile.lastProposal === state.turn ? (profile.proposals ?? 0) : 0;
  if (used >= level.rounds) return false;
  if (debt) return rng() < 0.4 + level.insight * 0.6;
  if (used > 0) return rng() < 0.75;
  if (state.turn - profile.lastProposal < 2) return false;
  return rng() < level.initiative * (0.7 + 0.6 * (1 - mind.lens.caution));
}

/** In debt mode the debt is seen as already paid: what is missing is negative cash, to be raised. */
function debtMind(state: GameState, who: PlayerId, rng: Rng): Mind {
  const view = sketch(state);
  view.players[who].cash -= owed(state, who);
  return makeMind(view, who, state.players[who].ai as AiProfile, rng);
}

function decide(state: GameState, who: PlayerId, rng: Rng): Action | null {
  const profile = state.players[who].ai;
  if (!profile) return null;
  if (state.offer) return answer(makeMind(state, who, profile, rng), state.offer);
  const phase = state.phase;
  switch (phase.t) {
    case "auction":
      return bidAction(makeMind(state, who, profile, rng));
    case "debt": {
      const missing = owed(state, who) - state.players[who].cash;
      const mind = debtMind(state, who, rng);
      const offer = mayPropose(mind, true) ? proposal(mind, Math.max(missing, 10)) : null;
      return offer ? { t: "propose", offer } : liquidateAction(mind);
    }
    case "buy":
      return buyAction(makeMind(state, who, profile, rng), phase.space);
    case "roll": {
      const mind = makeMind(state, who, profile, rng);
      return manageAction(mind) ?? jailAction(mind) ?? { t: "roll" };
    }
    case "end": {
      const mind = makeMind(state, who, profile, rng);
      const move = manageAction(mind);
      if (move) return move;
      const offer = mayPropose(mind, false) ? proposal(mind, 0) : null;
      return offer ? { t: "propose", offer } : { t: "endTurn" };
    }
    case "move":
    case "over":
      return null;
  }
}

/** What to do when a wanted move is refused: always legal, and always moves the game on. */
function fallback(state: GameState, who: PlayerId): Action | null {
  if (state.offer) return { t: "refuse" };
  switch (state.phase.t) {
    case "roll":
      return { t: "roll" };
    case "buy":
      return { t: "decline" };
    case "end":
      return { t: "endTurn" };
    case "auction":
      return { t: "pass", player: who };
    case "debt":
      return { t: "bankrupt" };
    case "move":
    case "over":
      return null;
  }
}

/** The computer's next action, checked against the rules before it is returned. */
export function aiAction(state: GameState, rng: Rng): Action | null {
  const who = actor(state);
  if (who === null || !state.players[who].ai) return null;
  const wanted = decide(state, who, rng);
  if (wanted === null) return null;
  if (legal(state, wanted)) return wanted;
  // a proposal the rules refuse in debt mode falls back on raising the money, not on giving up
  if (state.phase.t === "debt" && !state.offer) {
    const raise = liquidateAction(debtMind(state, who, rng));
    if (legal(state, raise)) return raise;
  }
  return fallback(state, who);
}

function legal(state: GameState, action: Action): boolean {
  try {
    apply(state, action, () => 0.5);
    return true;
  } catch (caught) {
    if (!(caught instanceof GameError)) throw caught;
    return false;
  }
}
