/** The game's journal and its French wording, shared by every rule module. */
import type { GameState, LogEntry, Party } from "./types";
import { GameError } from "./types";

/** French format with a thin space between thousands ("1 500 M€"), without the cost of Intl. */
export const money = (amount: number) => `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} M€`;

/** The journal keeps the latest entries: enough to read back a game, light enough to save often. */
export const LOG_LIMIT = 400;

export function fail(message: string): never {
  throw new GameError(message);
}

export function log(state: GameState, text: string, kind: LogEntry["kind"] = "info") {
  state.log.push({ turn: state.turn, text, kind });
}

export const nameOf = (state: GameState, party: Party) =>
  party === "bank" ? "la banque" : party === "pot" ? "la cagnotte de la Trêve" : state.players[party].name;
