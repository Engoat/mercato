import { BOARD } from "../../core/data";
import { money } from "../../core/game";
import type { Assets, GameState, Offer, PlayerId } from "../../core/types";

function describeAssets(state: GameState, assets: Assets): string {
  const parts = [
    assets.cash ? money(assets.cash) : "",
    ...assets.spaces.map((space) => BOARD[space].name + (state.holdings[space].mortgaged ? " (hyp.)" : "")),
    ...assets.keepCards.map(() => "carte Remontée directe"),
    ...assets.shares.map((share) => `${share.pct} % de ${BOARD[share.space].name}`),
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "rien";
}

export function describeOffer(state: GameState, offer: Offer): React.ReactNode {
  const name = (id: PlayerId) => state.players[id].name;
  switch (offer.t) {
    case "trade":
      return (
        <ul className="space-y-1">
          <li>
            <b>{name(offer.from)}</b> donne : {describeAssets(state, offer.give)}
          </li>
          <li>
            <b>{name(offer.to)}</b> donne : {describeAssets(state, offer.get)}
          </li>
        </ul>
      );
    case "loan": {
      const due = Math.ceil((offer.amount * (100 + offer.rate)) / 100);
      return (
        <p>
          <b>{name(offer.lender)}</b> prête {money(offer.amount)} à <b>{name(offer.borrower)}</b>, à{" "}
          {offer.rate} % sur {offer.turns} tour(s) : {money(due)} à rembourser.
        </p>
      );
    }
    case "repay": {
      const loan = state.loans.find((l) => l.id === offer.loanId);
      return (
        <p>
          Solder le prêt n° {offer.loanId} pour {money(offer.amount)} au lieu de {money(loan?.due ?? 0)}.
        </p>
      );
    }
    case "renegotiate":
      return (
        <p>
          Prêt n° {offer.loanId} : {money(offer.due)} dus dans {offer.turnsLeft} tour(s).
        </p>
      );
    case "shares":
      return (
        <p>
          <b>{name(offer.buyer)}</b> achète {offer.pct} % de {BOARD[offer.space].name} à{" "}
          <b>{name(offer.seller)}</b> pour {money(offer.price)}.
        </p>
      );
  }
}
