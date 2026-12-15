import { CARD_BY_ID } from "../../core/data";
import type { GameState } from "../../core/types";
import { PlayerChip } from "../../shared/ui/Chip";
import { Backdrop } from "../../shared/ui/Modal";

// ----------------------------------------------------------------------------- card and victory

export function CardModal({
  state,
  card,
  player,
  onClose,
}: {
  state: GameState;
  card: string;
  player: number;
  onClose: () => void;
}) {
  const c = CARD_BY_ID[card];
  const mercato = c.deck === "mercato";
  return (
    <Backdrop className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClose={onClose}>
      <div
        className={`card-flip w-full max-w-sm rounded-3xl p-1.5 shadow-2xl ${mercato ? "bg-gradient-to-br from-sky-300 to-sky-600" : "bg-gradient-to-br from-amber-200 to-amber-500"}`}
        role="dialog"
        aria-label={`Carte ${mercato ? "Mercato" : "FIFA"}`}
      >
        <div className="rounded-[1.25rem] bg-page/95 p-6 text-center">
          <p
            className={`display text-3xl font-extrabold uppercase tracking-widest ${mercato ? "text-sky-300" : "text-amber-300"}`}
          >
            {mercato ? "Mercato" : "FIFA"}
          </p>
          <p className="mt-1 text-xs text-ink-2">
            tirée par <PlayerChip state={state} id={player} />
          </p>
          <p className="mt-6 text-lg leading-relaxed">« {c.text} »</p>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves the focus inside it (WAI-ARIA dialog pattern) */}
          <button type="button" className="btn btn-stamp mt-6 w-full" onClick={onClose} autoFocus>
            OK
          </button>
        </div>
      </div>
    </Backdrop>
  );
}
