import { useState } from "react";
import { BOARD, isProperty } from "../../core/data";
import { minimumBid, money } from "../../core/game";
import type { GameState } from "../../core/types";
import { Box } from "../../shared/ui/Box";
import { Chip, SpaceTag } from "../../shared/ui/Chip";
import { type GameApi } from "../game/useGame";

export function AuctionBox({
  state,
  dispatch,
}: {
  state: GameState;
  dispatch: (action: Parameters<GameApi["dispatch"]>[0]) => void;
}) {
  const phase = state.phase as Extract<GameState["phase"], { t: "auction" }>;
  const bidder = state.players[phase.bidders[phase.turn]];
  const min = minimumBid(phase.high, phase.leader);
  const [amount, setAmount] = useState(Math.min(min, bidder.cash));
  const space = BOARD[phase.space];
  return (
    <Box accent>
      <p className="text-xs font-semibold uppercase tracking-widest text-stamp">
        Enchères{phase.queue.length ? ` · encore ${phase.queue.length} après` : ""}
      </p>
      <p className="display mt-1 text-3xl font-semibold uppercase">
        <SpaceTag space={phase.space} />
      </p>
      <p className="text-sm text-ink-2">
        Valeur : {isProperty(space) ? money(space.price) : "—"} · Meilleure offre :{" "}
        {phase.leader === null ? (
          "aucune"
        ) : (
          <>
            <b className="text-ink">{money(phase.high)}</b> par {state.players[phase.leader].name}
          </>
        )}
      </p>
      <div className="mt-3 rounded-xl bg-ink/5 p-3">
        <p className="text-sm">
          Au tour de <Chip colour={bidder.colour} name={bidder.name} />{" "}
          <span className="text-ink-2">({money(bidder.cash)})</span>
        </p>
        <div className="mt-2 flex gap-2">
          <input
            type="number"
            className="field"
            value={amount}
            min={min}
            step={10}
            aria-label="Mise"
            onChange={(event) => setAmount(Math.floor(Number(event.target.value) || 0))}
          />
          <button
            type="button"
            className="btn btn-stamp"
            disabled={amount < min || amount > bidder.cash}
            onClick={() => dispatch({ t: "bid", player: bidder.id, amount })}
          >
            Miser
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => dispatch({ t: "pass", player: bidder.id })}
          >
            Passer
          </button>
        </div>
        <div className="mt-2 flex gap-1.5">
          {[0, 20, 50, 100].map((extra) => (
            <button
              key={extra}
              type="button"
              className="rounded-md bg-ink/10 px-2 py-1 text-xs hover:bg-ink/20 disabled:opacity-30"
              disabled={min + extra > bidder.cash}
              onClick={() => setAmount(min + extra)}
            >
              {money(min + extra)}
            </button>
          ))}
        </div>
        {bidder.cash < min && (
          <p className="mt-2 text-xs text-loss">
            Pas assez de liquide pour la mise minimale : il ne reste qu'à passer.
          </p>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-2">
        Encore en lice : {phase.bidders.map((id) => state.players[id].name).join(", ")}. Qui passe ne revient
        plus.
      </p>
    </Box>
  );
}
