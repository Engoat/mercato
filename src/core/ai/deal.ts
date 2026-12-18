/**
 * Judging a deal: the computer plays it on a light copy of the game, values both positions before
 * and after, and weighs its own gain against what the other side gains (a deal that makes a rival,
 * above all the leader, much stronger is a bad deal even when it pays a little). The same judgement
 * answers the offers it receives and shapes the ones it makes; `bargain` finds the terms both sides
 * should accept, and concedes more at each new attempt in the same turn.
 */
import { transferFee } from "../rules";
import type { Assets, GameState, Offer, PlayerId } from "../types";
import { opponents, standing } from "./board";
import { clamp, type Lens, type Mind } from "./mind";
import { positionValue } from "./value";

/** A light copy of what a deal or a move changes: cash, cards, owners, levels, shares, loans. */
export function sketch(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p, keepCards: [...p.keepCards] })),
    holdings: state.holdings.map((h) => ({ ...h, shares: { ...h.shares } })),
    loans: state.loans.map((loan) => ({ ...loan })),
    stock: { ...state.stock },
  };
}

function moveShare(next: GameState, space: number, from: PlayerId, to: PlayerId, pct: number) {
  const holding = next.holdings[space];
  if (from !== holding.owner) {
    const left = (holding.shares[from] ?? 0) - pct;
    const { [from]: _gone, ...others } = holding.shares;
    holding.shares = left > 0 ? { ...others, [from]: left } : others;
  }
  // shares that reach the owner disappear
  if (to !== holding.owner) holding.shares[to] = (holding.shares[to] ?? 0) + pct;
}

function hand(next: GameState, from: PlayerId, to: PlayerId, assets: Assets) {
  next.players[from].cash -= assets.cash;
  next.players[to].cash += assets.cash;
  for (const space of assets.spaces) {
    const holding = next.holdings[space];
    holding.owner = to;
    holding.shares = {};
    if (holding.mortgaged) next.players[to].cash -= transferFee(space);
  }
  for (const card of assets.keepCards) {
    const giver = next.players[from].keepCards;
    giver.splice(giver.indexOf(card), 1);
    next.players[to].keepCards.push(card);
  }
  for (const share of assets.shares) moveShare(next, share.space, from, to, share.pct);
}

/** The game as it would be once `offer` is accepted (checked by the rules elsewhere, not here). */
export function after(state: GameState, offer: Offer): GameState {
  const next = sketch(state);
  switch (offer.t) {
    case "trade":
      hand(next, offer.from, offer.to, offer.give);
      hand(next, offer.to, offer.from, offer.get);
      break;
    case "loan":
      next.players[offer.lender].cash -= offer.amount;
      next.players[offer.borrower].cash += offer.amount;
      next.loans.push({
        id: -1,
        lender: offer.lender,
        borrower: offer.borrower,
        principal: offer.amount,
        rate: offer.rate,
        due: Math.ceil((offer.amount * (100 + offer.rate)) / 100),
        turnsLeft: offer.turns,
      });
      break;
    case "repay":
      next.players[offer.from].cash -= offer.amount;
      next.players[offer.to].cash += offer.amount;
      next.loans = next.loans.filter((loan) => loan.id !== offer.loanId);
      break;
    case "renegotiate": {
      const loan = next.loans.find((l) => l.id === offer.loanId);
      if (loan) {
        loan.due = offer.due;
        loan.turnsLeft = offer.turnsLeft;
      }
      next.loans = next.loans.filter((l) => l.due > 0);
      break;
    }
    case "shares":
      next.players[offer.buyer].cash -= offer.price;
      next.players[offer.seller].cash += offer.price;
      moveShare(next, offer.space, offer.seller, offer.buyer, offer.pct);
      break;
  }
  return next;
}

/** Value of a player's position in the current game, computed once per decision. */
function valueNow(mind: Mind, player: PlayerId, lens: Lens): number {
  const key = `${player}:${lens === mind.lens ? "own" : "neutral"}`;
  const known = mind.memo.get(key);
  if (known !== undefined) return known;
  const value = positionValue(mind.state, player, lens);
  mind.memo.set(key, value);
  return value;
}

/** What the computer gains with the game turned into `next`. */
export const gainOf = (mind: Mind, next: GameState) =>
  positionValue(next, mind.me, mind.lens) - valueNow(mind, mind.me, mind.lens);

/** What another player gains, as the computer guesses he sees it. */
export const theirGain = (mind: Mind, next: GameState, other: PlayerId) =>
  positionValue(next, other, mind.neutral) - valueNow(mind, other, mind.neutral);

/** Weight of a rival's gain: none for a short-sighted player, heavier against the leader. */
export function rivalry(mind: Mind, other: PlayerId, insight = mind.level.insight): number {
  const rivals = opponents(mind.state, mind.me).length;
  const base = rivals <= 1 ? 0.85 : 0.75 / rivals;
  return insight * base * clamp(standing(mind.state, other), 0.6, 1.7);
}

interface Verdict {
  /** The computer's score: its gain minus the weighted gain of the other side. */
  mine: number;
  /** The score it expects the other side to give the deal. */
  theirs: number;
}

export function judge(mind: Mind, next: GameState, other: PlayerId): Verdict {
  const mine = gainOf(mind, next);
  const theirs = theirGain(mind, next, other);
  const reading =
    0.6 * (opponents(mind.state, other).length <= 1 ? 0.85 : 0.75 / opponents(mind.state, other).length);
  return {
    mine: mine - rivalry(mind, other) * theirs,
    theirs: theirs - reading * clamp(standing(mind.state, mind.me), 0.6, 1.7) * mine,
  };
}

/** A proposal and what the computer expects to gain from it. */
export interface Deal {
  offer: Offer;
  score: number;
}

/** The least a deal must bring the computer, by size of the deal and character. */
export const margin = (mind: Mind, size: number) => (6 + 0.04 * size) * (0.6 + 0.8 * mind.lens.thrift);

/** The least the computer thinks another player wants from a deal. */
const theirMargin = (size: number) => 6 + 0.04 * size;

/**
 * Terms for a deal whose one free amount `x` (cash, price, rate, total due) runs from `low` to
 * `high`. Every candidate is judged by both sides; of the terms both should accept, the computer
 * keeps the best for itself on a first attempt and gives more ground at each new attempt.
 */
export function bargain(
  mind: Mind,
  other: PlayerId,
  make: (x: number) => Offer,
  low: number,
  high: number,
  size: number,
): Deal | null {
  if (high < low) return null;
  const mid = make((low + high) / 2);
  const probe = judge(mind, after(mind.state, mid), other);
  // cash moves from one side to the other: if both together gain too little, no price will do
  if (probe.mine + probe.theirs < 0.5 * (margin(mind, size) + theirMargin(size))) return null;
  const points = 9;
  const rows: { offer: Offer; verdict: Verdict }[] = [];
  for (let i = 0; i < points; i += 1) {
    const offer = make(low + ((high - low) * i) / (points - 1));
    rows.push({ offer, verdict: judge(mind, after(mind.state, offer), other) });
  }
  const ok = rows
    .filter((row) => row.verdict.mine > margin(mind, size) && row.verdict.theirs > theirMargin(size))
    .sort((a, b) => b.verdict.mine - a.verdict.mine);
  if (!ok.length) return null;
  const used = mind.profile.lastProposal === mind.state.turn ? (mind.profile.proposals ?? 0) : 0;
  const give = clamp(0.1 + 0.3 * used + 0.2 * (1 - mind.lens.greed) + (mind.rng() - 0.5) * 0.2, 0, 1);
  const chosen = ok[Math.round(give * (ok.length - 1))];
  return { offer: chosen.offer, score: chosen.verdict.mine };
}
