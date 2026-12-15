/** Auctions: a refused or unaffordable property, and the properties of a player bankrupt to the bank. */
import { BOARD, CONFIG } from "./data";
import { log, money } from "./journal";
import { transfer } from "./money";
import { giveProperty } from "./property";
import { activePlayers } from "./rules";
import type { GameState, PlayerId, ResumePhase } from "./types";

export function startAuction(state: GameState, queue: number[], then: ResumePhase) {
  const [space, ...rest] = queue;
  const players = activePlayers(state);
  if (players.length < 2) {
    state.phase = then;
    return;
  }
  // Bidding starts with the player whose turn it is (or the next one still in the game).
  const start = players.find((id) => id >= state.active) ?? players[0];
  const startIndex = players.indexOf(start);
  const bidders = [...players.slice(startIndex), ...players.slice(0, startIndex)];
  state.phase = { t: "auction", space, bidders, turn: 0, high: 0, leader: null, queue: rest, then };
  log(
    state,
    `Enchères ouvertes pour ${BOARD[space].name} (mise de départ ${money(CONFIG.auctionMinBid)}).`,
    "property",
  );
}

export function minimumBid(high: number, leader: PlayerId | null): number {
  return leader === null ? CONFIG.auctionMinBid : high + CONFIG.auctionIncrement;
}

export function closeAuctionIfDone(state: GameState) {
  const phase = state.phase;
  if (phase.t !== "auction") return;
  const onlyLeader = phase.leader !== null && phase.bidders.length === 1 && phase.bidders[0] === phase.leader;
  if (!onlyLeader && phase.bidders.length > 0) return;
  const space = BOARD[phase.space];
  if (phase.leader !== null) {
    transfer(state, phase.leader, "bank", phase.high);
    giveProperty(state, phase.space, phase.leader);
    state.players[phase.leader].stats.propertiesBought += 1;
    log(
      state,
      `${state.players[phase.leader].name} remporte ${space.name} pour ${money(phase.high)}.`,
      "property",
    );
  } else log(state, `Personne n'a misé : ${space.name} reste à la banque.`, "property");
  if (phase.queue.length > 0) startAuction(state, phase.queue, phase.then);
  else state.phase = phase.then;
}
