/** Money moving between players, the bank and the pot, and the payments that wait in debt mode. */
import { amountPaid } from "./rules";
import { log, money, nameOf } from "./journal";
import type { GameState, Obligation, Party } from "./types";

export function transfer(state: GameState, from: Party, to: Party, amount: number) {
  if (amount <= 0 || from === to) return;
  if (from === "bank") state.bankIssued += amount;
  else if (from === "pot") state.pot -= amount;
  else state.players[from].cash -= amount;
  if (to === "bank") state.bankIssued -= amount;
  else if (to === "pot") state.pot += amount;
  else {
    const player = state.players[to];
    player.cash += amount;
    player.stats.maxCash = Math.max(player.stats.maxCash, player.cash);
  }
}

/** Something to pay: paid at once when the payer has the cash, otherwise it waits in debt mode. */
export function charge(state: GameState, obligation: Obligation) {
  obligation.splits = obligation.splits.filter((split) => split.amount > 0 && split.to !== obligation.from);
  if (obligation.splits.length === 0) return;
  state.obligations.push(obligation);
  drain(state);
}

function settleObligation(state: GameState, obligation: Obligation) {
  for (const split of obligation.splits) {
    transfer(state, obligation.from, split.to, split.amount);
    if (obligation.rent && typeof split.to === "number")
      state.players[split.to].stats.rentReceived += split.amount;
  }
  if (obligation.loanId !== undefined) {
    state.loans = state.loans.filter((loan) => loan.id !== obligation.loanId);
  }
  const total = amountPaid(obligation.splits);
  const receivers = obligation.splits
    .map((split) => `${nameOf(state, split.to)} ${money(split.amount)}`)
    .join(", ");
  const detail =
    obligation.splits.length > 1 ? ` (${receivers})` : ` à ${nameOf(state, obligation.splits[0].to)}`;
  log(
    state,
    `${state.players[obligation.from].name} paie ${money(total)} : ${obligation.reason}${detail}.`,
    "money",
  );
}

/** Pays the waiting obligations in order, as long as each payer has the cash. */
export function drain(state: GameState) {
  while (state.obligations.length > 0) {
    const next = state.obligations[0];
    if (state.players[next.from].cash < amountPaid(next.splits)) return;
    state.obligations.shift();
    settleObligation(state, next);
  }
}
