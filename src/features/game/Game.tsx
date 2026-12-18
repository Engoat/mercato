import { useEffect, useState } from "react";
import { manager } from "../../core/rules";
import type { GameState } from "../../core/types";
import { Board } from "../board/Board";
import { CardModal } from "../cards/CardModal";
import { Journal } from "../journal/Journal";
import { LoanModal } from "../loans/LoanModal";
import { ManageBar } from "../manage/ManageBar";
import { ManageModal } from "../manage/ManageModal";
import { TradeModal } from "../offers/TradeModal";
import { Others } from "../players/Others";
import { PlayerCard } from "../players/PlayerCard";
import { SharesModal } from "../shares/SharesModal";
import { SpaceSheet } from "../space/SpaceSheet";
import { ActionPanel } from "../turn/ActionPanel";
import { Centre } from "./Centre";
import type { Panel } from "./types";
import { type GameApi } from "./useGame";
import { Victory } from "./Victory";

export function Game({ api, state }: { api: GameApi; state: GameState }) {
  const [sheet, setSheet] = useState<number | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const seatToManage = manager(state);
  // Only a human manages assets: the computer's turn is played by the game itself.
  const who = seatToManage !== null && !state.players[seatToManage].ai ? seatToManage : null;

  // Keyboard: Space rolls, Enter ends the turn (§6.2).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest("input, select, textarea, [role=dialog]") ||
        panel ||
        sheet !== null ||
        api.card ||
        api.aiTurn
      )
        return;
      if (event.code === "Space" && state.phase.t === "roll" && !state.offer) {
        event.preventDefault();
        void api.dispatch({ t: "roll" });
      } else if (event.key === "Enter" && state.phase.t === "end" && !state.offer) {
        event.preventDefault();
        void api.dispatch({ t: "endTurn" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [api, state, panel, sheet]);

  const exportGame = () => {
    const blob = new Blob([JSON.stringify(state, null, 1)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `mercato-tour-${state.turn}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const close = () => setPanel(null);
  const dispatch = (action: Parameters<GameApi["dispatch"]>[0]) => void api.dispatch(action);

  return (
    <div className="flex min-h-full flex-col gap-4 p-3 lg:h-full lg:flex-row lg:overflow-hidden">
      <main className="flex min-w-0 flex-1 items-center justify-center">
        <div className="w-full max-w-[min(100%,calc(100vh-1.5rem))]">
          <Board
            state={state}
            view={api.view}
            onSpace={setSheet}
            centre={<Centre state={state} api={api} />}
          />
        </div>
      </main>

      <aside className="scroll-thin flex w-full shrink-0 flex-col gap-3 lg:w-[25rem] lg:overflow-y-auto">
        <header className="flex items-center justify-between rounded-2xl border border-edge bg-sheet px-4 py-2.5">
          <div>
            <p className="logo-small text-[28px] leading-none">MERCATO</p>
            <p className="text-xs text-ink-2">Tour {state.turn}</p>
          </div>
          <div className="flex items-center gap-1">
            <label
              className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-ink-2 hover:bg-ink/5"
              title="Coupe les animations"
            >
              <input
                type="checkbox"
                className="accent-[#d7263d]"
                checked={api.fast}
                onChange={(event) => api.setFast(event.target.checked)}
              />
              Vitesse rapide
            </label>
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-xs text-ink-2 hover:bg-ink/5 hover:text-ink"
              onClick={exportGame}
              title="Exporter la partie en JSON"
            >
              Exporter
            </button>
            <button
              type="button"
              className="rounded-lg px-2 py-1 text-xs text-ink-2 hover:bg-ink/5 hover:text-ink"
              onClick={() => setConfirmQuit(true)}
            >
              Menu
            </button>
          </div>
        </header>

        {confirmQuit && (
          <div className="rounded-2xl border border-edge bg-sheet p-4 text-sm">
            <p>La partie est sauvegardée : tu pourras la reprendre depuis l'accueil.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" className="btn btn-stamp" onClick={api.quit}>
                Retour à l'accueil
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmQuit(false)}>
                Rester
              </button>
            </div>
          </div>
        )}

        <ActionPanel state={state} api={api} onOpen={setPanel} />
        {who !== null && <ManageBar state={state} who={who} onOpen={setPanel} busy={api.busy} />}
        <PlayerCard state={state} player={state.players[seatToManage ?? state.active]} highlight />
        <Others state={state} except={seatToManage ?? state.active} />
        <Journal state={state} />
      </aside>

      {api.error && (
        <div
          role="alert"
          className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl border border-loss/50 bg-sheet px-5 py-3 text-sm text-loss shadow-2xl"
        >
          {api.error}
        </div>
      )}
      {sheet !== null && <SpaceSheet state={state} space={sheet} onClose={() => setSheet(null)} />}
      {who !== null && panel === "manage" && (
        <ManageModal state={state} who={who} dispatch={dispatch} onClose={close} />
      )}
      {who !== null && panel === "trade" && (
        <TradeModal state={state} who={who} dispatch={dispatch} onClose={close} />
      )}
      {who !== null && panel === "loan" && (
        <LoanModal state={state} who={who} dispatch={dispatch} onClose={close} />
      )}
      {who !== null && panel === "shares" && (
        <SharesModal state={state} who={who} dispatch={dispatch} onClose={close} />
      )}
      {api.card && (
        <CardModal state={state} card={api.card.id} player={api.card.player} onClose={api.closeCard} />
      )}
      {state.phase.t === "over" && !api.card && <Victory state={state} onNew={api.forget} />}
    </div>
  );
}
