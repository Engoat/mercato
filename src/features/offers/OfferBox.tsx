import type { GameState, Offer } from "../../core/types";
import { Box } from "../../shared/ui/Box";
import { PlayerChip } from "../../shared/ui/Chip";
import { type GameApi } from "../game/useGame";
import { describeOffer } from "./describe";

export function OfferBox({
  state,
  offer,
  dispatch,
}: {
  state: GameState;
  offer: Offer;
  dispatch: (action: Parameters<GameApi["dispatch"]>[0]) => void;
}) {
  const to = state.players[offer.to];
  const fromAi = Boolean(state.players[offer.from].ai);
  const titles = {
    trade: "Proposition d'échange",
    loan: "Proposition de prêt",
    repay: "Demande de remise",
    renegotiate: "Renégociation",
    shares: "Vente de parts",
  };
  return (
    <Box accent>
      <p className="text-xs font-semibold uppercase tracking-widest text-stamp">{titles[offer.t]}</p>
      <p className="mt-1 text-sm">
        De <PlayerChip state={state} id={offer.from} /> à <PlayerChip state={state} id={offer.to} />
      </p>
      <div className="mt-3 rounded-xl bg-ink/5 p-3 text-sm">{describeOffer(state, offer)}</div>
      <p className="mt-3 text-sm text-ink-2">
        {fromAi
          ? `${state.players[offer.from].name} (ordinateur) attend la réponse de ${to.name}.`
          : `Passe l'écran à ${to.name} pour qu'il réponde.`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn btn-stamp" onClick={() => dispatch({ t: "accept" })}>
          {to.name} accepte
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => dispatch({ t: "refuse" })}>
          {to.name} refuse
        </button>
        {!fromAi && (
          <button
            type="button"
            className="btn btn-ghost text-ink-2"
            onClick={() => dispatch({ t: "cancelOffer" })}
          >
            Retirer
          </button>
        )}
      </div>
    </Box>
  );
}
