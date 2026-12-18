/** Proposals between players: trades, loans, loan discounts and renegotiations, shares. */
import { BOARD, CONFIG } from "./data";
import { fail, log, money } from "./journal";
import { transfer } from "./money";
import { addShares, chargeTransferFee, giveProperty, removeShares } from "./property";
import { activePlayers, freeOfBuildings, manager, sharesTotal } from "./rules";
import { needManager } from "./guards";
import type { Action, Assets, GameState, Offer, PlayerId } from "./types";

function emptyAssets(assets: Assets) {
  return (
    assets.cash === 0 &&
    assets.spaces.length === 0 &&
    assets.keepCards.length === 0 &&
    assets.shares.length === 0
  );
}

function checkAssets(state: GameState, who: PlayerId, assets: Assets) {
  const p = state.players[who];
  if (!Number.isInteger(assets.cash) || assets.cash < 0) fail("Montant invalide.");
  if (assets.cash > p.cash) fail(`${p.name} n'a pas ${money(assets.cash)}.`);
  for (const space of assets.spaces) {
    if (state.holdings[space]?.owner !== who) fail(`${BOARD[space].name} n'appartient pas à ${p.name}.`);
    if (!freeOfBuildings(state, space))
      fail(`On n'échange pas ${BOARD[space].name} : son championnat a des constructions.`);
  }
  for (const card of assets.keepCards)
    if (!p.keepCards.includes(card)) fail(`${p.name} n'a pas cette carte.`);
  for (const share of assets.shares) {
    if (!Number.isInteger(share.pct) || share.pct < 1) fail("Pourcentage de parts invalide.");
    if ((state.holdings[share.space].shares[who] ?? 0) < share.pct)
      fail(`${p.name} n'a pas ${share.pct} % de ${BOARD[share.space].name}.`);
  }
}

function checkOffer(state: GameState, offer: Offer) {
  const ids = activePlayers(state);
  if (offer.from === offer.to || !ids.includes(offer.from) || !ids.includes(offer.to))
    fail("Choisis un autre joueur encore en jeu.");
  if (manager(state) !== offer.from) fail("Ce n'est pas à toi de proposer maintenant.");
  switch (offer.t) {
    case "trade": {
      if (emptyAssets(offer.give) && emptyAssets(offer.get)) fail("L'échange est vide.");
      checkAssets(state, offer.from, offer.give);
      checkAssets(state, offer.to, offer.get);
      for (const share of [...offer.give.shares, ...offer.get.shares]) {
        if ([...offer.give.spaces, ...offer.get.spaces].includes(share.space))
          fail("On ne cède pas un club et ses parts dans le même échange.");
      }
      return;
    }
    case "loan": {
      const pair = [offer.lender, offer.borrower].sort().join();
      if (pair !== [offer.from, offer.to].sort().join())
        fail("Le prêt se fait entre les deux joueurs de la proposition.");
      if (!Number.isInteger(offer.amount) || offer.amount <= 0)
        fail("Le montant doit être un entier positif.");
      if (offer.amount > state.players[offer.lender].cash)
        fail(`${state.players[offer.lender].name} n'a pas ${money(offer.amount)}.`);
      if (!Number.isInteger(offer.rate) || offer.rate < 0 || offer.rate > CONFIG.maxLoanRate)
        fail("Le taux va de 0 à 100 %.");
      if (!Number.isInteger(offer.turns) || offer.turns < 1 || offer.turns > CONFIG.maxLoanTurns)
        fail("La durée va de 1 à 20 tours.");
      if (state.phase.t === "debt" && offer.borrower !== offer.from)
        fail("En mode dette, c'est le débiteur qui demande un prêt.");
      return;
    }
    case "repay": {
      const loan = state.loans.find((l) => l.id === offer.loanId);
      if (loan?.borrower !== offer.from || loan.lender !== offer.to) fail("Ce prêt n'existe pas.");
      if (!Number.isInteger(offer.amount) || offer.amount < 0 || offer.amount >= loan.due)
        fail("La remise doit être inférieure au total dû.");
      if (offer.amount > state.players[offer.from].cash) fail("Pas assez de liquide.");
      return;
    }
    case "renegotiate": {
      const loan = state.loans.find((l) => l.id === offer.loanId);
      if (
        !loan ||
        ![loan.borrower, loan.lender].includes(offer.from) ||
        ![loan.borrower, loan.lender].includes(offer.to)
      )
        fail("Ce prêt n'existe pas.");
      if (!Number.isInteger(offer.due) || offer.due < 0) fail("Montant dû invalide.");
      if (!Number.isInteger(offer.turnsLeft) || offer.turnsLeft < 1 || offer.turnsLeft > CONFIG.maxLoanTurns)
        fail("La durée va de 1 à 20 tours.");
      return;
    }
    case "shares": {
      const s = BOARD[offer.space];
      const holding = state.holdings[offer.space];
      if (s.kind !== "club") fail("Les parts ne concernent que les clubs.");
      if (holding.owner === null) fail("Ce club n'a pas de propriétaire.");
      if (
        ![offer.seller, offer.buyer].includes(offer.from) ||
        ![offer.seller, offer.buyer].includes(offer.to)
      )
        fail("La vente se fait entre les deux joueurs de la proposition.");
      if (!Number.isInteger(offer.pct) || offer.pct < 1) fail("Le pourcentage est un entier d'au moins 1 %.");
      if (!Number.isInteger(offer.price) || offer.price < 0) fail("Prix invalide.");
      if (offer.price > state.players[offer.buyer].cash)
        fail(`${state.players[offer.buyer].name} n'a pas ${money(offer.price)}.`);
      if (offer.seller === holding.owner) {
        if (sharesTotal(holding) + offer.pct > CONFIG.maxSharesTotal)
          fail(
            `Les actionnaires ne peuvent pas dépasser ${CONFIG.maxSharesTotal} % (déjà ${sharesTotal(holding)} %).`,
          );
      } else {
        if ((holding.shares[offer.seller] ?? 0) < offer.pct)
          fail(`${state.players[offer.seller].name} n'a pas ${offer.pct} % de ${s.name}.`);
      }
      return;
    }
  }
}

function moveAssets(state: GameState, from: PlayerId, to: PlayerId, assets: Assets) {
  transfer(state, from, to, assets.cash);
  for (const space of assets.spaces) giveProperty(state, space, to);
  for (const card of assets.keepCards) {
    const giver = state.players[from];
    giver.keepCards.splice(giver.keepCards.indexOf(card), 1);
    state.players[to].keepCards.push(card);
  }
  for (const share of assets.shares) {
    removeShares(state, share.space, from, share.pct);
    addShares(state, share.space, to, share.pct);
  }
}

function describeAssets(assets: Assets): string {
  const parts = [
    assets.cash ? money(assets.cash) : "",
    ...assets.spaces.map((space) => BOARD[space].name),
    ...assets.keepCards.map(() => "carte Remontée directe"),
    ...assets.shares.map((share) => `${share.pct} % de ${BOARD[share.space].name}`),
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "rien";
}

function acceptOffer(state: GameState, offer: Offer) {
  const from = state.players[offer.from];
  const to = state.players[offer.to];
  switch (offer.t) {
    case "trade": {
      moveAssets(state, offer.from, offer.to, offer.give);
      moveAssets(state, offer.to, offer.from, offer.get);
      log(
        state,
        `Échange : ${from.name} cède ${describeAssets(offer.give)} ; ${to.name} cède ${describeAssets(offer.get)}.`,
        "trade",
      );
      for (const space of offer.give.spaces)
        if (state.holdings[space].mortgaged) chargeTransferFee(state, space, offer.to);
      for (const space of offer.get.spaces)
        if (state.holdings[space].mortgaged) chargeTransferFee(state, space, offer.from);
      return;
    }
    case "loan": {
      const due = Math.ceil((offer.amount * (100 + offer.rate)) / 100);
      transfer(state, offer.lender, offer.borrower, offer.amount);
      state.loans.push({
        id: state.nextLoanId,
        lender: offer.lender,
        borrower: offer.borrower,
        principal: offer.amount,
        rate: offer.rate,
        due,
        turnsLeft: offer.turns,
      });
      log(
        state,
        `Prêt n° ${state.nextLoanId} : ${state.players[offer.lender].name} prête ${money(offer.amount)} à ${state.players[offer.borrower].name} à ${offer.rate} % sur ${offer.turns} tour(s) ; ${money(due)} à rembourser.`,
        "loan",
      );
      state.nextLoanId += 1;
      return;
    }
    case "repay": {
      transfer(state, offer.from, offer.to, offer.amount);
      state.loans = state.loans.filter((loan) => loan.id !== offer.loanId);
      log(
        state,
        `Prêt n° ${offer.loanId} soldé avec remise : ${from.name} paie ${money(offer.amount)} à ${to.name}.`,
        "loan",
      );
      return;
    }
    case "renegotiate": {
      const loan = state.loans.find((l) => l.id === offer.loanId);
      if (!loan) fail("Ce prêt n'existe plus.");
      loan.due = offer.due;
      loan.turnsLeft = offer.turnsLeft;
      log(
        state,
        `Prêt n° ${loan.id} renégocié : ${money(offer.due)} dus dans ${offer.turnsLeft} tour(s).`,
        "loan",
      );
      if (offer.due === 0) state.loans = state.loans.filter((l) => l.id !== loan.id);
      return;
    }
    case "shares": {
      const holding = state.holdings[offer.space];
      const name = BOARD[offer.space].name;
      transfer(state, offer.buyer, offer.seller, offer.price);
      if (offer.seller === holding.owner) addShares(state, offer.space, offer.buyer, offer.pct);
      else {
        removeShares(state, offer.space, offer.seller, offer.pct);
        addShares(state, offer.space, offer.buyer, offer.pct);
      }
      const what =
        offer.buyer === holding.owner
          ? `rachète ${offer.pct} % de ${name} : ces parts disparaissent`
          : `achète ${offer.pct} % de ${name}`;
      log(
        state,
        `${state.players[offer.buyer].name} ${what} (${money(offer.price)} à ${state.players[offer.seller].name}).`,
        "shares",
      );
      return;
    }
  }
}

// ----------------------------------------------------------------------------- actions

type ActionOf<T extends Action["t"]> = Extract<Action, { t: T }>;

export function propose(state: GameState, action: ActionOf<"propose">) {
  if (state.offer) fail("Une proposition attend déjà une réponse.");
  checkOffer(state, action.offer);
  state.offer = structuredClone(action.offer);
  const ai = state.players[action.offer.from].ai;
  if (ai) {
    ai.proposals = ai.lastProposal === state.turn ? (ai.proposals ?? 0) + 1 : 1;
    ai.lastProposal = state.turn;
  }
  return;
}

export function accept(state: GameState) {
  const offer = state.offer;
  if (!offer) fail("Aucune proposition.");
  state.offer = null;
  checkOffer(state, offer);
  acceptOffer(state, offer);
  return;
}

export function withdrawOrRefuse(state: GameState, action: ActionOf<"refuse" | "cancelOffer">) {
  const offer = state.offer;
  if (!offer) fail("Aucune proposition.");
  state.offer = null;
  log(
    state,
    action.t === "refuse"
      ? `${state.players[offer.to].name} refuse la proposition de ${state.players[offer.from].name}.`
      : `${state.players[offer.from].name} retire sa proposition.`,
    "trade",
  );
  return;
}

export function repayLoan(state: GameState, action: ActionOf<"repayLoan">) {
  const who = needManager(state);
  if (state.phase.t === "debt") fail("Règle d'abord ta dette.");
  const loan = state.loans.find((l) => l.id === action.loanId);
  if (loan?.borrower !== who) fail("Ce prêt n'est pas le tien.");
  if (state.players[who].cash < loan.due) fail(`Il faut ${money(loan.due)}.`);
  transfer(state, who, loan.lender, loan.due);
  state.loans = state.loans.filter((l) => l.id !== loan.id);
  log(
    state,
    `${state.players[who].name} rembourse par anticipation le prêt n° ${loan.id} : ${money(loan.due)} à ${state.players[loan.lender].name}.`,
    "loan",
  );
  return;
}
