/** Bankruptcy: everything goes to the creditor, or back to the bank and to auction. */
import { CARD_BY_ID } from "./data";
import { fail, log, money, nameOf } from "./journal";
import { transfer } from "./money";
import {
  addShares,
  chargeTransferFee,
  giveProperty,
  liquidateBuildings,
  removeShares,
  sharesOf,
} from "./property";
import { activePlayers } from "./rules";
import type { GameState, PlayerId, ResumePhase } from "./types";

function bankrupt(state: GameState, debtor: PlayerId) {
  const obligation = state.obligations.find((o) => o.from === debtor);
  if (!obligation) fail("Aucune dette à déclarer.");
  const creditor = obligation.creditor;
  const p = state.players[debtor];
  state.obligations = state.obligations.filter((o) => o.from !== debtor);
  log(state, `${p.name} déclare faillite envers ${nameOf(state, creditor)}.`, "bankrupt");

  const properties = state.holdings.flatMap((holding, space) => (holding.owner === debtor ? [space] : []));
  const held = sharesOf(state, debtor);
  // Loans owed by the debtor are cancelled: the lender bears the whole risk (§4.5).
  for (const loan of state.loans.filter((l) => l.borrower === debtor)) {
    log(
      state,
      `Le prêt n° ${loan.id} de ${state.players[loan.lender].name} est annulé (${money(loan.due)} perdus).`,
      "loan",
    );
  }
  state.loans = state.loans.filter((loan) => loan.borrower !== debtor);

  if (typeof creditor === "number") {
    const c = state.players[creditor];
    liquidateBuildings(state, debtor, true);
    transfer(state, debtor, creditor, p.cash);
    for (const space of properties) giveProperty(state, space, creditor);
    for (const card of p.keepCards) c.keepCards.push(card);
    for (const { space, pct } of held) {
      removeShares(state, space, debtor, pct);
      addShares(state, space, creditor, pct);
    }
    for (const loan of state.loans.filter((l) => l.lender === debtor)) {
      if (loan.borrower === creditor) {
        log(state, `Le prêt n° ${loan.id} revient à son propre emprunteur : il est annulé.`, "loan");
        state.loans = state.loans.filter((l) => l.id !== loan.id);
      } else loan.lender = creditor;
    }
    eliminate(state, debtor);
    log(
      state,
      `${c.name} récupère tout : liquide, ${properties.length} propriété(s), cartes et parts.`,
      "bankrupt",
    );
    for (const space of properties)
      if (state.holdings[space].mortgaged) chargeTransferFee(state, space, creditor);
  } else {
    liquidateBuildings(state, debtor, false);
    transfer(state, debtor, creditor, p.cash);
    for (const card of p.keepCards) state.decks[CARD_BY_ID[card].deck].push(card);
    for (const { space, pct } of held) removeShares(state, space, debtor, pct);
    for (const space of properties) {
      const holding = state.holdings[space];
      holding.mortgaged = false;
      giveProperty(state, space, null);
    }
    state.loans = state.loans.filter((loan) => loan.lender !== debtor);
    eliminate(state, debtor);
    const then: ResumePhase = debtor === state.active ? { t: "end" } : (state.resume ?? { t: "end" });
    if (properties.length > 0 && activePlayers(state).length > 1) {
      state.resume = null;
      state.phase = { t: "debt" };
      // the auctions run once every pending payment is settled (see settle)
      state.pendingAuction = { queue: properties, then };
    }
  }
  p.keepCards = [];
}

function eliminate(state: GameState, player: PlayerId) {
  const p = state.players[player];
  p.bankrupt = true;
  p.cash = 0;
  state.eliminated += 1;
  p.eliminatedRank = state.eliminated;
  for (const obligation of state.obligations) {
    for (const split of obligation.splits) if (split.to === player) split.to = "bank";
  }
  if (state.offer && (state.offer.from === player || state.offer.to === player)) state.offer = null;
  if (state.phase.t === "auction") {
    const phase = state.phase;
    phase.bidders = phase.bidders.filter((id) => id !== player);
  }
}

// ----------------------------------------------------------------------------- action

export function declareBankruptcy(state: GameState) {
  if (state.phase.t !== "debt" || state.offer) fail("Ce n'est pas le moment.");
  bankrupt(state, state.obligations[0].from);
  return;
}
