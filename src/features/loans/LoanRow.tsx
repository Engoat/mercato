import { useState } from "react";
import { money } from "../../core/game";
import type { GameState, Loan, PlayerId } from "../../core/types";
import { PlayerChip } from "../../shared/ui/Chip";
import { NumberField } from "../../shared/ui/NumberField";
import type { Dispatch } from "../game/types";

export function LoanRow({
  state,
  who,
  loanId,
  dispatch,
  onDone,
}: {
  state: GameState;
  who: PlayerId;
  loanId: number;
  dispatch: Dispatch;
  onDone: () => void;
}) {
  const loan = state.loans.find((l) => l.id === loanId);
  return loan ? <LoanItem state={state} who={who} loan={loan} dispatch={dispatch} onDone={onDone} /> : null;
}

function LoanItem({
  state,
  who,
  loan,
  dispatch,
  onDone,
}: {
  state: GameState;
  who: PlayerId;
  loan: Loan;
  dispatch: Dispatch;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"none" | "discount" | "renegotiate">("none");
  const [amount, setAmount] = useState(Math.max(0, loan.due - 10));
  const [turnsLeft, setTurnsLeft] = useState(Math.max(1, loan.turnsLeft + 2));
  const iBorrow = loan.borrower === who;
  const other = iBorrow ? loan.lender : loan.borrower;
  const debt = state.phase.t === "debt";
  return (
    <li className="rounded-xl border border-edge p-3 text-sm">
      <p>
        N° {loan.id} · {iBorrow ? "je dois" : "on me doit"} <b>{money(loan.due)}</b>{" "}
        {iBorrow ? "à" : "de la part de"} <PlayerChip state={state} id={other} />
      </p>
      <p className="text-xs text-ink-2">
        Prêté : {money(loan.principal)} à {loan.rate} % ·{" "}
        {loan.turnsLeft <= 0 ? "échu" : `${loan.turnsLeft} tour(s) restant(s)`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {iBorrow && (
          <button
            type="button"
            className="btn btn-ghost py-1"
            disabled={debt || state.players[who].cash < loan.due}
            onClick={() => {
              dispatch({ t: "repayLoan", loanId: loan.id });
              onDone();
            }}
          >
            Rembourser {money(loan.due)}
          </button>
        )}
        {iBorrow && (
          <button
            type="button"
            className="btn btn-ghost py-1"
            onClick={() => setMode(mode === "discount" ? "none" : "discount")}
          >
            Demander une remise
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost py-1"
          onClick={() => setMode(mode === "renegotiate" ? "none" : "renegotiate")}
        >
          Renégocier
        </button>
      </div>
      {mode === "discount" && (
        <div className="mt-2 flex items-end gap-2">
          <NumberField
            label="Je paie"
            value={amount}
            max={loan.due - 1}
            suffix="M€"
            onChange={(value) => setAmount(Math.min(loan.due - 1, value))}
          />
          <button
            type="button"
            className="btn btn-stamp"
            onClick={() => {
              dispatch({
                t: "propose",
                offer: { t: "repay", from: who, to: other, loanId: loan.id, amount },
              });
              onDone();
            }}
          >
            Proposer
          </button>
        </div>
      )}
      {mode === "renegotiate" && (
        <div className="mt-2 flex items-end gap-2">
          <NumberField label="Nouveau total dû" value={amount} suffix="M€" onChange={setAmount} />
          <NumberField
            label="Tours restants"
            value={turnsLeft}
            min={1}
            max={20}
            onChange={(value) => setTurnsLeft(Math.min(20, Math.max(1, value)))}
          />
          <button
            type="button"
            className="btn btn-stamp"
            onClick={() => {
              dispatch({
                t: "propose",
                offer: { t: "renegotiate", from: who, to: other, loanId: loan.id, due: amount, turnsLeft },
              });
              onDone();
            }}
          >
            Proposer
          </button>
        </div>
      )}
    </li>
  );
}
