/** Checks shared by the actions: whose move it is, and in which phase. */
import { fail } from "./journal";
import { manager } from "./rules";
import type { GameState, PlayerId } from "./types";

export function needManager(state: GameState): PlayerId {
  const who = manager(state);
  if (who === null) fail("Ce n'est pas le moment.");
  return who;
}

export function needPhase(state: GameState, t: GameState["phase"]["t"]) {
  if (state.offer) fail("Une proposition attend une réponse.");
  if (state.phase.t !== t) fail("Ce n'est pas le moment.");
}
