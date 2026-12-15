import { useState } from "react";
import { money } from "../../core/game";
import type { GameState, PlayerId } from "../../core/types";
import { Modal } from "../../shared/ui/Modal";
import { NumberField } from "../../shared/ui/NumberField";
import type { Dispatch } from "../game/types";
import { otherPlayers, PartnerSelect } from "../offers/PartnerSelect";
import { LoanRow } from "./LoanRow";

// ----------------------------------------------------------------------------- loans

export function LoanModal({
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
  const debt = state.phase.t === "debt";
  const [partner, setPartner] = useState<PlayerId>(otherPlayers(state, who)[0]);
  const [borrowing, setBorrowing] = useState(debt);
  const [amount, setAmount] = useState(100);
  const [rate, setRate] = useState(10);
  const [turns, setTurns] = useState(5);
  const lender = borrowing ? partner : who;
  const borrower = borrowing ? who : partner;
  const due = Math.ceil((amount * (100 + rate)) / 100);
  const mine = state.loans.filter((loan) => loan.lender === who || loan.borrower === who);

  return (
    <Modal title="Prêts entre présidents" onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-ink/5 p-1">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              disabled={debt && !value}
              onClick={() => setBorrowing(value)}
              className={`rounded-lg py-2 text-sm font-semibold ${borrowing === value ? "bg-stamp text-white" : "text-ink-2"}`}
            >
              {value ? "J'emprunte" : "Je prête"}
            </button>
          ))}
        </div>
        <PartnerSelect
          state={state}
          who={who}
          value={partner}
          onChange={setPartner}
          label={borrowing ? "Prêteur" : "Emprunteur"}
        />
        <div className="grid grid-cols-3 gap-2">
          <NumberField
            label="Montant"
            value={amount}
            min={1}
            max={state.players[lender].cash}
            suffix="M€"
            onChange={setAmount}
          />
          <NumberField
            label="Taux"
            value={rate}
            max={100}
            suffix="%"
            onChange={(value) => setRate(Math.min(100, value))}
          />
          <NumberField
            label="Durée"
            value={turns}
            min={1}
            max={20}
            suffix="tours"
            onChange={(value) => setTurns(Math.min(20, Math.max(1, value)))}
          />
        </div>
        <div className="rounded-xl border border-stamp/30 bg-stamp/10 p-3 text-sm">
          <b>{state.players[borrower].name}</b> reçoit {money(amount)} tout de suite et rembourse{" "}
          <b className="text-stamp">{money(due)}</b> au début de son{" "}
          {turns === 1 ? "prochain tour" : `${turns + 1}e tour`} (le décompte baisse à la fin de chacun de ses
          tours).
          <p className="mt-1 text-xs text-ink-2">
            Le prêteur prend tout le risque : si l'emprunteur fait faillite, le prêt est annulé.{" "}
            {state.players[lender].name} a {money(state.players[lender].cash)}.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn btn-stamp"
            onClick={() => {
              dispatch({
                t: "propose",
                offer: { t: "loan", from: who, to: partner, lender, borrower, amount, rate, turns },
              });
              onClose();
            }}
          >
            Proposer à {state.players[partner].name}
          </button>
        </div>
      </div>

      {mine.length > 0 && (
        <div className="mt-6">
          <h3 className="display mb-2 text-xl uppercase">Prêts en cours</h3>
          <ul className="space-y-2">
            {mine.map((loan) => (
              <LoanRow
                key={loan.id}
                state={state}
                who={who}
                loanId={loan.id}
                dispatch={dispatch}
                onDone={onClose}
              />
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
