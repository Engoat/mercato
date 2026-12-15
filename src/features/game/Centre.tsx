import { money } from "../../core/game";
import type { GameState } from "../../core/types";
import { Dice } from "../board/Dice";
import { Collection } from "../players/Collection";
import { type GameApi } from "./useGame";

// ----------------------------------------------------------------------------- centre of the board

export function Centre({ state, api }: { state: GameState; api: GameApi }) {
  const packet = (label: string, colour: string, turn: string) => (
    <div className={`packet-shadow ${turn}`}>
      <div className="packet" style={{ background: colour }}>
        <span className="relative text-center">
          <span className="display block text-[2.1cqw] font-black uppercase leading-none">{label}</span>
          <span className="mt-[0.6cqw] block text-[0.85cqw] font-semibold uppercase tracking-[0.2em] text-white/80">
            cartes
          </span>
        </span>
      </div>
    </div>
  );
  return (
    <div className="relative z-10 flex h-full flex-col items-center justify-center gap-[2.4cqw]">
      <div className="text-center">
        <p className="logo-sticker text-[8cqw]">MERCATO</p>
        <p className="mt-[1.4cqw] text-[1.25cqw] font-semibold text-ink-2">L'album des présidents de club</p>
      </div>
      <div className="flex items-center gap-[4cqw]">
        {packet("Mercato", "#14213d", "-rotate-6")}
        <div className="flex flex-col items-center gap-[1cqw]">
          <Dice dice={api.view.dice} rolling={api.view.rolling} />
          {state.lastDice && !api.view.rolling && (
            <span className="text-[1.4cqw] text-ink-2">{state.lastDice[0] + state.lastDice[1]}</span>
          )}
        </div>
        {packet("FIFA", "#d7263d", "rotate-6")}
      </div>
      <div className="rounded-[1.2cqw] border border-edge bg-sheet px-[2.4cqw] py-[1cqw] text-center shadow-[0_0.6cqw_1.4cqw_rgb(18_26_38_/_0.15)]">
        <p className="text-[1.2cqw] uppercase tracking-widest text-ink-2">Cagnotte de la Trêve</p>
        <p className="display text-[3.6cqw] font-black leading-none text-cover">{money(state.pot)}</p>
      </div>
      <Collection state={state} />
    </div>
  );
}
