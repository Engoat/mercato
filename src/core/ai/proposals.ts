/**
 * The proposals a computer makes, to humans and computers alike: buying the club that completes a
 * league, swapping clubs so that both sides complete one, selling a club it has no use for, buying
 * or selling shares at the rents they should bring, borrowing to fund a profitable building or to
 * pay a debt, lending its idle cash to a solid player, putting off a loan it cannot repay in time.
 * Every candidate is priced by `bargain`, so that both sides should gain from it; the computer then
 * draws one, the most profitable being the likeliest.
 */
import { BOARD, CONFIG, GROUP_SPACES, isProperty } from "../data";
import { freeOfBuildings } from "../rules";
import type { Assets, Offer, PlayerId } from "../types";
import { FREQ, clubRent, flow, groupOf, opponents, owned, payers, sharesOut } from "./board";
import { bargain, type Deal } from "./deal";
import { at, clamp, round10, weighted, type Mind } from "./mind";
import { reserve, wholeLeagues } from "./value";

const assets = (cash = 0, spaces: number[] = []): Assets => ({ cash, spaces, keepCards: [], shares: [] });

/** Rounded to 10 towards zero, so that a price never exceeds the cash it was drawn from. */
const trunc10 = (amount: number) => Math.trunc(amount / 10) * 10;

const price = (space: number) => {
  const s = BOARD[space];
  return isProperty(s) ? s.price : 0;
};

/** A random handful of the items, so that the search stays quick and varies from turn to turn. */
function sample<T>(items: T[], count: number, mind: Mind): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(mind.rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

/** A property that matters to `player`: a club of a league he has started, a stadium or supplier like his. */
function mattersTo(mind: Mind, player: PlayerId, space: number): boolean {
  const s = BOARD[space];
  const group = groupOf(space);
  if (group !== null)
    return GROUP_SPACES[group].some(
      (other) => other !== space && mind.state.holdings[other].owner === player,
    );
  return owned(mind.state, player).some((other) => BOARD[other].kind === s.kind);
}

/** Properties that may change hands (nothing built in their league). */
const tradable = (mind: Mind, player: PlayerId) =>
  owned(mind.state, player).filter((space) => freeOfBuildings(mind.state, space));

// ----------------------------------------------------------------------------- clubs

function clubDeals(mind: Mind, other: PlayerId): Deal[] {
  const me = mind.me;
  const myCash = mind.state.players[me].cash;
  const theirCash = mind.state.players[other].cash;
  const deals: (Deal | null)[] = [];
  const wanted = sample(
    tradable(mind, other).filter((space) => mattersTo(mind, me, space)),
    4,
    mind,
  );
  const offered = sample(
    tradable(mind, me).filter((space) => mattersTo(mind, other, space) || !mattersTo(mind, me, space)),
    4,
    mind,
  );
  const trade = (give: Assets, get: Assets): Offer => ({ t: "trade", from: me, to: other, give, get });
  for (const space of wanted) {
    const top = Math.min(myCash, price(space) * 4);
    deals.push(
      bargain(mind, other, (x) => trade(assets(trunc10(x)), assets(0, [space])), 0, top, price(space)),
    );
  }
  for (const space of offered) {
    const top = Math.min(theirCash, price(space) * 4);
    deals.push(
      bargain(mind, other, (x) => trade(assets(0, [space]), assets(trunc10(x))), 0, top, price(space)),
    );
  }
  for (const mine of offered)
    for (const theirs of wanted) {
      const span = price(mine) + price(theirs);
      deals.push(
        bargain(
          mind,
          other,
          (x) => {
            const cash = trunc10(x);
            return trade(assets(Math.max(0, cash), [mine]), assets(Math.max(0, -cash), [theirs]));
          },
          -Math.min(theirCash, span),
          Math.min(myCash, span),
          span,
        ),
      );
    }
  return deals.filter((deal): deal is Deal => deal !== null);
}

// ----------------------------------------------------------------------------- shares

/** The most a slice of a club could ever bring over the horizon: the top of a price range. */
function sharesCeiling(mind: Mind, space: number, pct: number): number {
  return ((clubRent(space, 5, true) * FREQ[space] * payers(mind.state) * pct) / 100) * mind.lens.horizon;
}

function sharesDeals(mind: Mind, other: PlayerId): Deal[] {
  const me = mind.me;
  const st = mind.state;
  const deals: (Deal | null)[] = [];
  const pick = () => [10, 15, 20, 25, 30][Math.floor(mind.rng() * 5)];
  const promising = (space: number, owner: PlayerId) => {
    const group = groupOf(space);
    return (
      group !== null &&
      !st.holdings[space].mortgaged &&
      GROUP_SPACES[group].every((s) => st.holdings[s].owner === owner) &&
      sharesOut(st, space) < CONFIG.maxSharesTotal
    );
  };
  const make =
    (seller: PlayerId, buyer: PlayerId, space: number, pct: number) =>
    (x: number): Offer => ({
      t: "shares",
      from: me,
      to: other,
      seller,
      buyer,
      space,
      pct,
      price: Math.max(0, trunc10(x)),
    });
  // buying a slice of the other's best leagues
  for (const space of sample(
    owned(st, other).filter((s) => promising(s, other)),
    3,
    mind,
  )) {
    const pct = Math.min(pick(), CONFIG.maxSharesTotal - sharesOut(st, space));
    const top = Math.min(st.players[me].cash, sharesCeiling(mind, space, pct));
    deals.push(bargain(mind, other, make(other, me, space, pct), 0, top, top / 2));
  }
  // selling a slice of its own leagues, to fund the building or to get through a hard time
  for (const space of sample(
    owned(st, me).filter((s) => promising(s, me)),
    3,
    mind,
  )) {
    const pct = Math.min(pick(), CONFIG.maxSharesTotal - sharesOut(st, space));
    const top = Math.min(st.players[other].cash, sharesCeiling(mind, space, pct));
    deals.push(bargain(mind, other, make(me, other, space, pct), 0, top, top / 2));
  }
  // selling the shares it holds, to the owner or to anyone else
  st.holdings.forEach((holding, space) => {
    const held = holding.shares[me];
    if (!held || holding.owner === null || (holding.owner !== other && mind.rng() < 0.5)) return;
    const top = Math.min(st.players[other].cash, sharesCeiling(mind, space, held));
    deals.push(bargain(mind, other, make(me, other, space, held), 0, top, top / 2));
  });
  return deals.filter((deal): deal is Deal => deal !== null);
}

// ----------------------------------------------------------------------------- loans

/** Turns needed to pay `due` back from the money the borrower should make, with some slack. */
function payback(mind: Mind, borrower: PlayerId, due: number, extra: number): number {
  const rate = Math.max(25, flow(mind.state, borrower) + extra);
  return clamp(Math.round(due / rate + 1 + mind.rng() * 3), 2, CONFIG.maxLoanTurns - 5);
}

function loanOffer(mind: Mind, other: PlayerId, lender: PlayerId, amount: number, turns: number) {
  return (rate: number): Offer => ({
    t: "loan",
    from: mind.me,
    to: other,
    lender,
    borrower: lender === mind.me ? other : mind.me,
    amount,
    rate: clamp(Math.round(rate), 0, CONFIG.maxLoanRate),
    turns,
  });
}

/** Money the computer lacks for its plan: the next buildings of its leagues, or its reserve. */
function shortfall(mind: Mind): { amount: number; earns: number } {
  const st = mind.state;
  const cash = st.players[mind.me].cash;
  const need = reserve(st, mind.me, mind.lens);
  const plans = wholeLeagues(st, mind.me, mind.lens)
    .filter((p) => p.surplus > 0 && p.cost > 0)
    .sort((a, b) => b.surplus / b.cost - a.surplus / a.cost);
  const plan = at(plans, 0);
  if (plan) {
    const gap = plan.cost - Math.max(0, cash - need);
    // what the buildings should bring per turn, to repay with
    return { amount: gap, earns: (plan.surplus + plan.cost) / mind.lens.horizon };
  }
  return { amount: need - cash, earns: 0 };
}

function loanDeals(mind: Mind, other: PlayerId, debt: number): Deal[] {
  const st = mind.state;
  const me = mind.me;
  const deals: (Deal | null)[] = [];
  const theirCash = st.players[other].cash;
  // borrowing: to pay a debt, to fund buildings, or to rebuild a reserve; never money it has no use for
  const want = debt > 0 ? { amount: debt, earns: 0 } : shortfall(mind);
  if (want.amount >= 30) {
    const options = [want.amount * (1 + 0.2 * mind.rng()), want.amount * (0.5 + 0.2 * mind.rng())];
    for (const raw of options) {
      const amount = Math.min(Math.ceil(raw / 10) * 10, round10(theirCash - 50));
      if (amount < 20) continue;
      const turns = payback(mind, me, amount * 1.15, want.earns);
      deals.push(
        bargain(mind, other, loanOffer(mind, other, other, amount, turns), 0, debt > 0 ? 60 : 40, amount),
      );
    }
  }
  // lending: idle money, to a player who has a use for it and should repay
  const idle = st.players[me].cash - reserve(st, me, mind.lens) * 1.3 - Math.max(0, shortfall(mind).amount);
  if (debt === 0 && idle >= 100) {
    const amount = round10(Math.min(idle * (0.4 + 0.4 * mind.rng()), 600));
    const turns = 2 + Math.floor(mind.rng() * 9);
    deals.push(bargain(mind, other, loanOffer(mind, other, me, amount, turns), 0, 50, amount));
  }
  // putting off a loan that falls due before the money is there
  for (const loan of st.loans) {
    if (loan.borrower !== me || loan.lender !== other || loan.turnsLeft > 1) continue;
    if (st.players[me].cash - loan.due >= reserve(st, me, mind.lens) * 0.5) continue;
    const turns = 2 + Math.floor(mind.rng() * 5);
    deals.push(
      bargain(
        mind,
        other,
        (x): Offer => ({
          t: "renegotiate",
          from: me,
          to: other,
          loanId: loan.id,
          due: Math.round(x),
          turnsLeft: turns,
        }),
        loan.due,
        loan.due * (1 + 0.06 * turns),
        loan.due,
      ),
    );
  }
  return deals.filter((deal): deal is Deal => deal !== null);
}

// ----------------------------------------------------------------------------- the choice

/** A proposal worth making now, or null. `debt` is the money still missing in debt mode. */
export function proposal(mind: Mind, debt: number): Offer | null {
  const deals: Deal[] = [];
  for (const other of opponents(mind.state, mind.me)) {
    deals.push(...loanDeals(mind, other, debt));
    deals.push(...sharesDeals(mind, other));
    // in debt mode, clubs are only sold (a club bought would need cash it does not have)
    deals.push(
      ...clubDeals(mind, other).filter(
        (deal) => debt === 0 || (deal.offer.t === "trade" && deal.offer.give.cash === 0),
      ),
    );
  }
  return weighted(deals, (deal) => deal.score, mind)?.offer ?? null;
}
