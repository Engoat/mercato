/** Building, selling back, mortgaging and lifting a mortgage, during one's own turn or in debt mode. */
import { BOARD, isProperty } from "./data";
import { needManager } from "./guards";
import { fail, log, money } from "./journal";
import { transfer } from "./money";
import { buildError, mortgageError, sellError, unmortgageCost, unmortgageError } from "./rules";
import type { Action, GameState } from "./types";

type ActionOf<T extends Action["t"]> = Extract<Action, { t: T }>;

export function build(state: GameState, action: ActionOf<"build">) {
  const who = needManager(state);
  const error = buildError(state, who, action.space);
  if (error) fail(error);
  const s = BOARD[action.space] as Extract<(typeof BOARD)[number], { kind: "club" }>;
  const holding = state.holdings[action.space];
  transfer(state, who, "bank", s.build);
  if (holding.level === 4) {
    state.stock.centres += 4;
    state.stock.stadiums -= 1;
    holding.level = 5;
    log(
      state,
      `${state.players[who].name} construit un Stade nouvelle génération à ${s.name} (${money(s.build)}).`,
      "build",
    );
  } else {
    state.stock.centres -= 1;
    holding.level += 1;
    log(
      state,
      `${state.players[who].name} construit un Centre d'entraînement à ${s.name} (${money(s.build)}).`,
      "build",
    );
  }
  return;
}

export function sell(state: GameState, action: ActionOf<"sell">) {
  const who = needManager(state);
  const error = sellError(state, who, action.space);
  if (error) fail(error);
  const s = BOARD[action.space] as Extract<(typeof BOARD)[number], { kind: "club" }>;
  const holding = state.holdings[action.space];
  const half = s.build / 2;
  if (holding.level === 5) {
    // The stadium becomes 4 centres if the stock allows it, otherwise only what the stock allows.
    const back = Math.min(4, state.stock.centres);
    state.stock.stadiums += 1;
    state.stock.centres -= back;
    holding.level = back;
    const refund = half * (1 + (4 - back));
    transfer(state, "bank", who, refund);
    log(
      state,
      `${state.players[who].name} revend le Stade nouvelle génération de ${s.name}${back < 4 ? ` (stock : ${back} Centre(s) seulement)` : ""} : +${money(refund)}.`,
      "build",
    );
  } else {
    holding.level -= 1;
    state.stock.centres += 1;
    transfer(state, "bank", who, half);
    log(
      state,
      `${state.players[who].name} revend un Centre d'entraînement de ${s.name} : +${money(half)}.`,
      "build",
    );
  }
  return;
}

export function mortgage(state: GameState, action: ActionOf<"mortgage">) {
  const who = needManager(state);
  const error = mortgageError(state, who, action.space);
  if (error) fail(error);
  const s = BOARD[action.space];
  if (!isProperty(s)) fail("Impossible.");
  state.holdings[action.space].mortgaged = true;
  transfer(state, "bank", who, s.mortgage);
  log(state, `${state.players[who].name} hypothèque ${s.name} : +${money(s.mortgage)}.`, "property");
  return;
}

export function unmortgage(state: GameState, action: ActionOf<"unmortgage">) {
  const who = needManager(state);
  const error = unmortgageError(state, who, action.space);
  if (error) fail(error);
  const cost = unmortgageCost(action.space);
  state.holdings[action.space].mortgaged = false;
  transfer(state, who, "bank", cost);
  log(
    state,
    `${state.players[who].name} lève l'hypothèque de ${BOARD[action.space].name} : −${money(cost)}.`,
    "property",
  );
  return;
}
