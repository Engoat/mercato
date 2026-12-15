import { BOARD, GROUPS } from "../../core/data";
import type { GameState, PlayerId } from "../../core/types";

export function Chip({ colour, name }: { colour: string; name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold">
      <span className="h-3 w-3 shrink-0 rounded-full ring-2 ring-ink/15" style={{ background: colour }} />
      {name}
    </span>
  );
}

export function PlayerChip({ state, id }: { state: GameState; id: PlayerId }) {
  const player = state.players[id];
  return <Chip colour={player.colour} name={player.name} />;
}

export function SpaceTag({ space }: { space: number }) {
  const s = BOARD[space];
  const colour = s.kind === "club" ? GROUPS[s.group].hex : s.kind === "stadium" ? "#9aa7b8" : "#7f8a99";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-1.5 shrink-0 rounded-sm" style={{ background: colour }} />
      {s.name}
    </span>
  );
}
