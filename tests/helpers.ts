import { apply, newGame } from "../src/engine/game";
import { loadedDice, seeded } from "../src/engine/rng";
import type { Action, GameState, PlayerId, Rng } from "../src/engine/types";

export const NAMES = ["Ana", "Bilal", "Chloé", "Dario", "Emma", "Farid"];
const COLOURS = ["rouge", "bleu", "jaune", "violet", "orange", "cyan"];

/** A fresh table; players keep the seat order (ids 0, 1, 2…) whatever the opening rolls. */
export function table(players = 3): GameState {
  const state = newGame(
    NAMES.slice(0, players).map((name, index) => ({ name, colour: COLOURS[index] })),
    seeded(7),
  );
  state.players.forEach((player, index) => {
    player.name = NAMES[index];
    player.colour = COLOURS[index];
  });
  state.active = 0;
  state.log = [];
  return state;
}

export function own(state: GameState, player: PlayerId, ...spaces: number[]) {
  for (const space of spaces) state.holdings[space].owner = player;
}

export function act(state: GameState, action: Action, rng: Rng = seeded(1)): GameState {
  return apply(state, action, rng);
}

/** Puts the player `steps` spaces before `target` and rolls those dice (not a double by default). */
export function landOn(
  state: GameState,
  player: PlayerId,
  target: number,
  faces: [number, number] = [1, 2],
): GameState {
  state.active = player;
  state.phase = { t: "roll" };
  state.players[player].position = (target - faces[0] - faces[1] + 40) % 40;
  return act(state, { t: "roll" }, loadedDice(...faces));
}

/** Total money in the game: must only change through the bank. */
export function moneyInPlay(state: GameState): number {
  return state.players.reduce((sum, player) => sum + player.cash, 0) + state.pot;
}

/** Stacks the deck so the next card drawn is `card`. */
export function stack(state: GameState, card: string) {
  const deck = card.startsWith("M") ? "mercato" : "fifa";
  state.decks[deck] = [card, ...state.decks[deck].filter((id) => id !== card)];
}
