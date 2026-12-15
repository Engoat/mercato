/** Buying the property one stops on, or sending it to auction, and the bids. */
import { BOARD, isProperty } from "./data";
import { closeAuctionIfDone, minimumBid, startAuction } from "./auction";
import { needPhase } from "./guards";
import { fail, log, money } from "./journal";
import { afterLanding } from "./landing";
import { transfer } from "./money";
import { giveProperty } from "./property";
import type { Action, GameState } from "./types";

type ActionOf<T extends Action["t"]> = Extract<Action, { t: T }>;

export function buy(state: GameState) {
  const me = state.players[state.active];
  needPhase(state, "buy");
  const space = (state.phase as { space: number }).space;
  const s = BOARD[space];
  if (!isProperty(s)) fail("Rien à acheter.");
  if (me.cash < s.price) fail(`Il faut ${money(s.price)}.`);
  transfer(state, state.active, "bank", s.price);
  giveProperty(state, space, state.active);
  me.stats.propertiesBought += 1;
  log(state, `${me.name} achète ${s.name} pour ${money(s.price)}.`, "property");
  state.phase = afterLanding(state);
}

export function decline(state: GameState) {
  const me = state.players[state.active];
  needPhase(state, "buy");
  const space = (state.phase as { space: number }).space;
  log(state, `${me.name} ne l'achète pas : ${BOARD[space].name} part aux enchères.`, "property");
  startAuction(state, [space], afterLanding(state));
}

export function bid(state: GameState, action: ActionOf<"bid">) {
  needPhase(state, "auction");
  const phase = state.phase as Extract<GameState["phase"], { t: "auction" }>;
  if (phase.bidders[phase.turn] !== action.player) fail("Ce n'est pas ton tour d'enchérir.");
  const min = minimumBid(phase.high, phase.leader);
  if (!Number.isInteger(action.amount) || action.amount < min) fail(`La mise minimale est de ${money(min)}.`);
  if (action.amount > state.players[action.player].cash) fail("On ne mise pas plus que son liquide.");
  phase.high = action.amount;
  phase.leader = action.player;
  phase.turn = (phase.turn + 1) % phase.bidders.length;
  log(state, `${state.players[action.player].name} mise ${money(action.amount)}.`, "property");
  closeAuctionIfDone(state);
}

export function pass(state: GameState, action: ActionOf<"pass">) {
  needPhase(state, "auction");
  const phase = state.phase as Extract<GameState["phase"], { t: "auction" }>;
  if (phase.bidders[phase.turn] !== action.player) fail("Ce n'est pas ton tour d'enchérir.");
  phase.bidders.splice(phase.turn, 1);
  if (phase.bidders.length > 0) phase.turn %= phase.bidders.length;
  log(state, `${state.players[action.player].name} passe.`, "property");
  closeAuctionIfDone(state);
}
