import { actor, propertiesOf } from "../../core/rules";
import type { GameState, PlayerId } from "../../core/types";
import { Chip } from "../../shared/ui/Chip";
import { Money } from "../../shared/ui/Money";

export function Others({ state, except }: { state: GameState; except: PlayerId }) {
  const waiting = actor(state);
  return (
    <section className="rounded-2xl border border-edge bg-sheet p-2">
      {state.players
        .filter((player) => player.id !== except)
        .map((player) => (
          <div
            key={player.id}
            className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${player.bankrupt ? "opacity-40" : ""}`}
          >
            <span className="flex items-center gap-2">
              <Chip colour={player.colour} name={player.name} />
              {player.id === state.active && <span className="text-xs text-stamp">joue</span>}
              {player.id === waiting && player.id !== state.active && (
                <span className="text-xs text-stamp">doit répondre</span>
              )}
              {player.inJail && !player.bankrupt && <span className="text-xs text-loss">relégué</span>}
              {player.bankrupt && <span className="text-xs text-loss">faillite</span>}
            </span>
            <span className="flex items-center gap-3 text-xs text-ink-2">
              <span>{propertiesOf(state, player.id).length} prop.</span>
              <b className="text-ink">
                <Money value={player.cash} />
              </b>
            </span>
          </div>
        ))}
    </section>
  );
}
