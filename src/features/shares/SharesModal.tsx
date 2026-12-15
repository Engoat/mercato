import { useMemo, useState } from "react";
import { BOARD, CONFIG } from "../../core/data";
import { money } from "../../core/game";
import { activePlayers, rentFor, sharesTotal, splitRent } from "../../core/rules";
import type { GameState, PlayerId } from "../../core/types";
import { Modal } from "../../shared/ui/Modal";
import { NumberField } from "../../shared/ui/NumberField";
import type { Dispatch } from "../game/types";

// ----------------------------------------------------------------------------- shares

export function SharesModal({
  state,
  who,
  dispatch,
  onClose,
}: {
  state: GameState;
  who: PlayerId;
  dispatch: Dispatch;
  onClose: () => void;
}) {
  const clubs = state.holdings.flatMap((holding, space) =>
    BOARD[space].kind === "club" && holding.owner !== null ? [space] : [],
  );
  const [space, setSpace] = useState<number | null>(clubs[0] ?? null);
  const holding = space === null ? null : state.holdings[space];
  const owner = holding?.owner ?? null;
  // Possible sellers: the owner (new shares) and every shareholder.
  const sellers = useMemo(() => {
    if (!holding || owner === null) return [];
    return [owner, ...Object.keys(holding.shares).map(Number)].filter((id) => !state.players[id].bankrupt);
  }, [holding, owner, state.players]);
  const [seller, setSeller] = useState<PlayerId>(sellers.includes(who) ? who : (sellers[0] ?? who));
  const buyers = activePlayers(state).filter((id) => id !== seller && !(seller === owner && id === owner));
  const [buyer, setBuyer] = useState<PlayerId>(buyers.find((id) => id === who) ?? buyers[0]);
  const [pct, setPct] = useState(10);
  const [price, setPrice] = useState(50);

  if (space === null || holding === null || owner === null)
    return (
      <Modal title="Parts de clubs" onClose={onClose}>
        <p className="text-ink-2">Aucun club n'a encore de propriétaire.</p>
      </Modal>
    );

  const validBuyer = buyers.includes(buyer) ? buyer : buyers[0];
  const involved = seller === who || validBuyer === who;
  const room =
    seller === owner ? CONFIG.maxSharesTotal - sharesTotal(holding) : (holding.shares[seller] ?? 0);
  const partner = seller === who ? validBuyer : seller;
  const s = BOARD[space];
  const sample =
    s.kind === "club" ? (holding.level > 0 ? rentFor(state, space, { dice: 7 }) : s.rents[1]) : 0;
  const previewState: GameState = {
    ...state,
    holdings: state.holdings.map((h, i) =>
      i === space ? { ...h, level: Math.max(1, h.level), mortgaged: false, shares: { ...h.shares } } : h,
    ),
  };
  if (validBuyer !== owner)
    previewState.holdings[space].shares[validBuyer] =
      (previewState.holdings[space].shares[validBuyer] ?? 0) + Math.min(pct, room);
  const thirdParty =
    activePlayers(state).find((id) => id !== owner && !(id in previewState.holdings[space].shares)) ?? -1;

  return (
    <Modal title="Parts de clubs" onClose={onClose}>
      <p className="mb-4 text-sm text-ink-2">
        Acheter des parts d'un club, c'est toucher une partie de ses loyers dès qu'il a au moins une
        construction. Les actionnaires ne dépassent jamais 49 % à eux tous.
      </p>
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-2">Club</span>
          <select
            className="field"
            value={space}
            onChange={(event) => {
              const next = Number(event.target.value);
              setSpace(next);
              const nextOwner = state.holdings[next].owner as PlayerId;
              const holders = Object.keys(state.holdings[next].shares).map(Number);
              setSeller(holders.includes(who) || nextOwner === who ? who : nextOwner);
            }}
          >
            {clubs.map((club) => (
              <option key={club} value={club}>
                {BOARD[club].name} — {state.players[state.holdings[club].owner as PlayerId].name} (
                {sharesTotal(state.holdings[club])} % vendus)
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-2">
              Vendeur
            </span>
            <select
              className="field"
              value={seller}
              onChange={(event) => setSeller(Number(event.target.value))}
            >
              {sellers.map((id) => (
                <option key={id} value={id}>
                  {state.players[id].name} {id === owner ? "(propriétaire)" : `(${holding.shares[id]} %)`}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-2">
              Acheteur
            </span>
            <select
              className="field"
              value={validBuyer}
              onChange={(event) => setBuyer(Number(event.target.value))}
            >
              {buyers.map((id) => (
                <option key={id} value={id}>
                  {state.players[id].name} {id === owner ? "(rachat : les parts disparaissent)" : ""}
                </option>
              ))}
            </select>
          </label>
          <NumberField
            label={`Pourcentage (max ${room})`}
            value={pct}
            min={1}
            max={room}
            suffix="%"
            onChange={(value) => setPct(Math.min(Math.max(1, value), Math.max(1, room)))}
          />
          <NumberField label="Prix" value={price} suffix="M€" onChange={setPrice} />
        </div>
        {validBuyer !== owner && sample > 0 && thirdParty >= 0 && (
          <div className="rounded-xl border border-stamp/30 bg-stamp/10 p-3 text-sm">
            <p className="font-semibold">Aperçu sur un loyer de {money(sample)}</p>
            <ul className="mt-1 space-y-0.5">
              {splitRent(previewState, space, thirdParty, sample).map((split) => (
                <li key={String(split.to)} className="flex justify-between">
                  <span>{typeof split.to === "number" ? state.players[split.to].name : split.to}</span>
                  <span>{money(split.amount)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-ink-2">
              Rien n'est versé tant que le club n'a aucune construction, ni pendant une hypothèque.
            </p>
          </div>
        )}
        {!involved && <p className="text-sm text-loss">Tu dois être le vendeur ou l'acheteur.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn btn-stamp"
            disabled={!involved || room < 1}
            onClick={() => {
              dispatch({
                t: "propose",
                offer: { t: "shares", from: who, to: partner, seller, buyer: validBuyer, space, pct, price },
              });
              onClose();
            }}
          >
            Proposer à {state.players[partner].name}
          </button>
        </div>
      </div>
    </Modal>
  );
}
