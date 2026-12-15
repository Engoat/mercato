import { GROUP_SPACES, GROUPS, type GroupId } from "../../core/data";
import type { GameState } from "../../core/types";

/** How far the album is filled, league by league: stickers stuck over stickers to collect. */
export function Collection({ state }: { state: GameState }) {
  return (
    <ul
      className="flex max-w-[60cqw] flex-wrap justify-center gap-[0.7cqw]"
      aria-label="Clubs achetés par championnat"
    >
      {(Object.keys(GROUPS) as GroupId[]).map((id) => {
        const spaces = GROUP_SPACES[id];
        const stuck = spaces.filter((space) => state.holdings[space].owner !== null).length;
        return (
          <li
            key={id}
            className="flex items-center gap-[0.5cqw] rounded-full bg-sheet px-[0.9cqw] py-[0.3cqw] text-[1cqw] font-semibold shadow-sm"
            title={`${GROUPS[id].league} : ${stuck} club(s) acheté(s) sur ${spaces.length}`}
          >
            <span className="h-[1cqw] w-[1cqw] rounded-full" style={{ background: GROUPS[id].hex }} />
            {GROUPS[id].league}
            <span className="tabular-nums text-ink-3">
              {stuck}/{spaces.length}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
