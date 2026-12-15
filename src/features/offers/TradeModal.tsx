import { useState } from "react";
import type { Assets, GameState, PlayerId } from "../../core/types";
import { PlayerChip } from "../../shared/ui/Chip";
import { Modal } from "../../shared/ui/Modal";
import type { Dispatch } from "../game/types";
import { AssetsPicker, noAssets } from "./AssetsPicker";
import { otherPlayers, PartnerSelect } from "./PartnerSelect";

export function TradeModal({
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
  const [partner, setPartner] = useState<PlayerId>(otherPlayers(state, who)[0]);
  const [give, setGive] = useState<Assets>(noAssets);
  const [get, setGet] = useState<Assets>(noAssets);
  return (
    <Modal title="Proposer un échange" onClose={onClose} wide>
      <div className="mb-4 max-w-xs">
        <PartnerSelect
          state={state}
          who={who}
          value={partner}
          onChange={(id) => {
            setPartner(id);
            setGet(noAssets());
          }}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-edge p-4">
          <h3 className="mb-3 font-semibold">
            <PlayerChip state={state} id={who} /> donne
          </h3>
          <AssetsPicker state={state} who={who} assets={give} onChange={setGive} />
        </section>
        <section className="rounded-xl border border-edge p-4">
          <h3 className="mb-3 font-semibold">
            <PlayerChip state={state} id={partner} /> donne
          </h3>
          <AssetsPicker key={partner} state={state} who={partner} assets={get} onChange={setGet} />
        </section>
      </div>
      <p className="mt-3 text-xs text-ink-3">
        Un club change de mains sans ses parts : elles disparaissent. Recevoir une propriété hypothéquée coûte
        tout de suite 10 % de son hypothèque.
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Annuler
        </button>
        <button
          type="button"
          className="btn btn-stamp"
          onClick={() => {
            dispatch({ t: "propose", offer: { t: "trade", from: who, to: partner, give, get } });
            onClose();
          }}
        >
          Proposer à {state.players[partner].name}
        </button>
      </div>
    </Modal>
  );
}
