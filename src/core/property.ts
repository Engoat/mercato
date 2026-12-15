/** Owners, shares and buildings changing hands. */
import { BOARD } from "./data";
import { log } from "./journal";
import { charge, transfer } from "./money";
import { transferFee } from "./rules";
import type { GameState, PlayerId } from "./types";

/** A change of owner wipes every share of the club (§5.4). */
export function giveProperty(state: GameState, space: number, to: PlayerId | null) {
  const holding = state.holdings[space];
  if (Object.keys(holding.shares).length > 0 && holding.owner !== to) {
    log(
      state,
      `Les parts de ${BOARD[space].name} disparaissent avec le changement de propriétaire.`,
      "shares",
    );
    holding.shares = {};
  }
  holding.owner = to;
}

export function addShares(state: GameState, space: number, holder: PlayerId, pct: number) {
  const holding = state.holdings[space];
  if (holding.owner === holder) return; // shares sold back to the owner disappear
  holding.shares[holder] = (holding.shares[holder] ?? 0) + pct;
}

export function removeShares(state: GameState, space: number, holder: PlayerId, pct: number) {
  const holding = state.holdings[space];
  const left = (holding.shares[holder] ?? 0) - pct;
  const { [holder]: _removed, ...others } = holding.shares;
  holding.shares = left > 0 ? { ...others, [holder]: left } : others;
}

export function sharesOf(state: GameState, player: PlayerId) {
  return state.holdings.flatMap((holding, space) =>
    holding.shares[player] ? [{ space, pct: holding.shares[player] }] : [],
  );
}

/** Receiving a mortgaged property costs its 10 % at once (§3.6). */
export function chargeTransferFee(state: GameState, space: number, receiver: PlayerId) {
  const fee = transferFee(space);
  charge(state, {
    from: receiver,
    splits: [{ to: "bank", amount: fee }],
    reason: `10 % de l'hypothèque de ${BOARD[space].name}`,
    creditor: "bank",
  });
}

/** Sells every building of a player back to the bank at half price (bankruptcy). */
export function liquidateBuildings(state: GameState, player: PlayerId, refund: boolean) {
  state.holdings.forEach((holding, space) => {
    const s = BOARD[space];
    if (holding.owner !== player || s.kind !== "club" || holding.level === 0) return;
    const count = holding.level === 5 ? 5 : holding.level;
    if (holding.level === 5) state.stock.stadiums += 1;
    else state.stock.centres += holding.level;
    if (refund) transfer(state, "bank", player, (count * s.build) / 2);
    holding.level = 0;
  });
}
