import { actor } from "../../core/rules";
import type { GameState } from "../../core/types";
import { Box } from "../../shared/ui/Box";
import { Chip } from "../../shared/ui/Chip";

/** Shown while the computer plays: nothing to click, the game moves on by itself. */
export function AiBox({ state }: { state: GameState }) {
  const who = state.players[actor(state) ?? state.active];
  const what = state.offer
    ? "étudie la proposition"
    : state.phase.t === "auction"
      ? "réfléchit à sa mise"
      : state.phase.t === "debt"
        ? "cherche de l'argent"
        : "joue son tour";
  return (
    <Box accent>
      <p className="text-xs font-semibold uppercase tracking-widest text-stamp">
        Ordinateur · {who.ai?.level}
      </p>
      <p className="mt-1 text-2xl">
        <Chip colour={who.colour} name={who.name} />
      </p>
      <p className="mt-2 text-sm text-ink-2" role="status">
        {who.name} {what}…
      </p>
    </Box>
  );
}
