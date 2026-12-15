/**
 * The game: `newGame` sets a table up, `apply` plays one action and returns the next state.
 * The state is plain data (JSON), never mutated in place by callers, and every random draw goes
 * through the generator passed to `apply`, so a game is replayable from its seed and its actions.
 *
 * Each rule lives in its own module; this one only routes an action to it:
 * turn (dice, Relegation, end of turn), purchase (buy, auction, bids), buildings, offers,
 * bankruptcy. What follows on its own (payments, debt mode, turn passing) runs in `settle`.
 */
import { declareBankruptcy } from "./bankruptcy";
import { build, mortgage, sell, unmortgage } from "./buildings";
import { fail, LOG_LIMIT } from "./journal";
import { accept, propose, repayLoan, withdrawOrRefuse } from "./offers";
import { bid, buy, decline, pass } from "./purchase";
import { endTurn, payJail, rollAction, settle, useKeepCard } from "./turn";
import type { Action, GameState, Rng } from "./types";

export { minimumBid } from "./auction";
export { money } from "./journal";
export { newGame, type Seat } from "./setup";

export function apply(previous: GameState, action: Action, rng: Rng): GameState {
  if (previous.phase.t === "over") fail("La partie est terminée.");
  // Log entries are never modified once written: the new state shares them instead of copying them.
  const { log: entries, ...rest } = previous;
  const state: GameState = { ...structuredClone(rest), log: entries.slice() };
  state.effects = [];
  play(state, action, rng);
  settle(state, rng);
  if (state.log.length > LOG_LIMIT) state.log = state.log.slice(-LOG_LIMIT);
  return state;
}

type Handler<T extends Action["t"]> = (state: GameState, action: Extract<Action, { t: T }>, rng: Rng) => void;

/** One handler per action: the compiler refuses an action without one. */
const HANDLERS: { [T in Action["t"]]: Handler<T> } = {
  roll: (state, _action, rng) => {
    rollAction(state, rng);
  },
  payJail: (state) => {
    payJail(state);
  },
  useCard: (state) => {
    useKeepCard(state);
  },
  buy: (state) => {
    buy(state);
  },
  decline: (state) => {
    decline(state);
  },
  bid,
  pass,
  endTurn: (state) => {
    endTurn(state);
  },
  build,
  sell,
  mortgage,
  unmortgage,
  bankrupt: (state) => {
    declareBankruptcy(state);
  },
  propose,
  accept: (state) => {
    accept(state);
  },
  refuse: withdrawOrRefuse,
  cancelOffer: withdrawOrRefuse,
  repayLoan,
};

function play(state: GameState, action: Action, rng: Rng) {
  // TypeScript cannot tie HANDLERS[action.t] to action's own type: the table above guarantees it.
  const handler = HANDLERS[action.t] as (state: GameState, action: Action, rng: Rng) => void;
  handler(state, action, rng);
}
