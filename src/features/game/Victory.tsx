import { CONFIG } from "../../core/data";
import { money } from "../../core/game";
import { netWorth } from "../../core/rules";
import type { GameState } from "../../core/types";
import { PlayerChip } from "../../shared/ui/Chip";
import { IconTrophy } from "../../shared/ui/icons";
import { Modal } from "../../shared/ui/Modal";

export function Victory({ state, onNew }: { state: GameState; onNew: () => void }) {
  if (state.phase.t !== "over") return null;
  const winner = state.phase.winner;
  const ranking = [...state.players].sort((a, b) => {
    if (a.id === winner) return -1;
    if (b.id === winner) return 1;
    if (!a.bankrupt && !b.bankrupt) return netWorth(state, b.id) - netWorth(state, a.id);
    if (!a.bankrupt) return -1;
    if (!b.bankrupt) return 1;
    return (b.eliminatedRank ?? 0) - (a.eliminatedRank ?? 0);
  });
  return (
    <Modal title="Fin de la partie" wide>
      <div className="text-center">
        <IconTrophy className="mx-auto h-16 w-16 text-stamp" />
        <p className="logo-sticker mt-4 text-5xl">{state.players[winner].name}</p>
        <p className="mt-1 text-ink-2">
          {state.phase.reason === "last"
            ? "dernier président en jeu"
            : `le plus riche après ${CONFIG.maxTurns} tours`}
        </p>
      </div>
      <table className="mt-6 w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-ink-2">
          <tr>
            <th className="py-2">#</th>
            <th>Président</th>
            <th className="text-right">Argent max</th>
            <th className="text-right">Loyers perçus</th>
            <th className="text-right">Propriétés achetées</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((player, index) => (
            <tr key={player.id} className="border-t border-edge">
              <td className="py-2 font-bold">{index + 1}</td>
              <td>
                <PlayerChip state={state} id={player.id} />
                {player.bankrupt && (
                  <span className="ml-2 text-xs text-loss">faillite n° {player.eliminatedRank}</span>
                )}
              </td>
              <td className="text-right">{money(player.stats.maxCash)}</td>
              <td className="text-right">{money(player.stats.rentReceived)}</td>
              <td className="text-right">{player.stats.propertiesBought}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-6 text-center">
        <button type="button" className="btn btn-stamp px-6 py-3" onClick={onNew}>
          Nouvelle partie
        </button>
      </div>
    </Modal>
  );
}
