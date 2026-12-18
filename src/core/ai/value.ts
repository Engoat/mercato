/**
 * One valuation shared by every decision: what a player's whole position is worth, in M€, seen
 * through a lens (horizon, perception, character). Buying, bidding, building, mortgaging, trading,
 * lending and selling shares are all judged by how they change this value.
 *
 * The position counts:
 * - cash, dearer below the reserve the player needs to face the rents he risks;
 * - each property at a market base (what it would fetch), plus the rents it brings over the horizon;
 * - each whole league with what building it up would earn net of the cost, counted fully when the
 *   cash to build is there and only in part otherwise (the build would come later);
 * - each league one or two clubs short with a share of that same gain, as an option;
 * - shares in other players' clubs at the rents they should bring (the club's likely level, the
 *   number of players, the horizon, the owner's chances of staying in the game);
 * - loans: a debt at its full amount, plus a penalty when it cannot be repaid in time; a claim at
 *   what the borrower is likely to repay, a little less the longer it runs.
 */
import { BOARD, GROUP_SPACES, GROUPS, type GroupId, isProperty } from "../data";
import type { GameState, Loan, PlayerId } from "../types";
import {
  FREQ,
  clubRent,
  countOf,
  exposure,
  flow,
  liftCost,
  liquidity,
  missing,
  payers,
  setRent,
  sharesOut,
  solidity,
} from "./board";
import type { Lens } from "./mind";

/** Part of the market price a property is worth in itself, before its rents. */
const BASE = 0.9;
/** Weight of the gain promised by building up a league (it is never certain). */
const LEAGUE = 0.6;

const GROUP_IDS = Object.keys(GROUPS) as GroupId[];

/** Cash a player wants to keep to face the rents he risks and the loans falling due. */
export function reserve(state: GameState, player: PlayerId, lens: Lens): number {
  const risk = exposure(state, player);
  const dues = state.loans
    .filter((loan) => loan.borrower === player && loan.turnsLeft <= 2)
    .reduce((sum, loan) => sum + loan.due, 0);
  return (50 + 6 * risk.perTurn + 0.35 * risk.peak) * (0.6 + 0.8 * lens.caution) + dues;
}

/** Value of cash: each M€ under the reserve counts more, the more so for a tight-fisted player. */
function cashValue(cash: number, need: number, lens: Lens): number {
  // money owed beyond the cash (debt mode) will be raised by forced sales, at a loss
  if (cash < 0) return 1.6 * cash;
  return cash + (0.2 + 0.35 * lens.thrift) * Math.min(cash, need);
}

interface LeaguePlan {
  group: GroupId;
  /** Level it would be worth building every club up to (with what the stock allows). */
  target: number;
  /** Money still to spend to get there (mortgages to lift included). */
  cost: number;
  /** Rents gained over the horizon minus that cost. */
  surplus: number;
}

/** Centres a build up to `target` takes from the stock, and stadiums. */
function stockNeeds(levels: number[], target: number) {
  const centres = levels.reduce((sum, level) => sum + Math.max(0, Math.min(target, 4) - level), 0);
  const stadiums = target === 5 ? levels.filter((level) => level < 5).length : 0;
  return { centres, stadiums };
}

/**
 * The best level to build a whole league up to, for `owner`, with the stock as it is: what it costs
 * and what it earns. `levels` defaults to the clubs' levels now (all 0 for a league not yet owned).
 */
function leaguePlan(
  state: GameState,
  owner: PlayerId,
  group: GroupId,
  lens: Lens,
  levels = GROUP_SPACES[group].map((space) => state.holdings[space].level),
): LeaguePlan {
  const spaces = GROUP_SPACES[group];
  const keep = spaces.map((space) => 1 - sharesOut(state, space) / 100);
  const reach = payers(state) * lens.horizon;
  const earn = (target: number) =>
    spaces.reduce(
      (sum, space, i) => sum + clubRent(space, Math.max(levels[i], target), true) * FREQ[space] * keep[i],
      0,
    ) * reach;
  const first = BOARD[spaces[0]];
  const build = first.kind === "club" ? first.build : 0;
  const now = earn(0);
  const lift = state.holdings[spaces[0]].owner === owner ? liftCost(state, group) : 0;
  let best: LeaguePlan = { group, target: Math.max(...levels), cost: 0, surplus: 0 };
  for (let target = Math.max(...levels) + 1; target <= 5; target += 1) {
    const needs = stockNeeds(levels, target);
    const fits =
      target === 5
        ? needs.stadiums <= state.stock.stadiums && needs.centres <= state.stock.centres + 4
        : needs.centres <= state.stock.centres;
    if (!fits) break;
    const cost = levels.reduce((sum, level) => sum + Math.max(0, target - level), 0) * build + lift;
    const surplus = earn(target) - now - cost;
    if (surplus > best.surplus) best = { group, target, cost, surplus };
  }
  return best;
}

/** The leagues `player` owns whole, each with its plan. */
export function wholeLeagues(state: GameState, player: PlayerId, lens: Lens): LeaguePlan[] {
  return GROUP_IDS.filter((group) => missing(state, player, group).length === 0).map((group) =>
    leaguePlan(state, player, group, lens),
  );
}

/** Market base of a property: most of its price, less what lifting its mortgage would cost. */
function base(state: GameState, space: number): number {
  const s = BOARD[space];
  if (!isProperty(s)) return 0;
  return state.holdings[space].mortgaged ? BASE * s.price - 1.1 * s.mortgage : BASE * s.price;
}

/** Chance that a league short of some clubs ends up complete in the hands of `player`. */
function completionOdds(state: GameState, player: PlayerId, group: GroupId): number {
  const spaces = GROUP_SPACES[group];
  const lacking = missing(state, player, group);
  let odds = 0.4 * ((spaces.length - lacking.length) / spaces.length);
  for (const space of lacking) {
    const holder = state.holdings[space].owner;
    if (holder === null) odds *= 0.5;
    else {
      // a rival collecting the same league will not sell it; a lone club may be traded
      const rival = spaces.filter((other) => state.holdings[other].owner === holder).length;
      odds *= rival >= 2 ? 0.08 : 0.3;
    }
  }
  return odds;
}

/** Leagues and single clubs of `player`; returns the whole leagues too, for the funding step. */
function clubsValue(state: GameState, player: PlayerId, lens: Lens): { value: number; plans: LeaguePlan[] } {
  let value = 0;
  const plans: LeaguePlan[] = [];
  const reach = payers(state) * lens.horizon;
  for (const group of GROUP_IDS) {
    const spaces = GROUP_SPACES[group];
    const mine = spaces.filter((space) => state.holdings[space].owner === player);
    if (!mine.length) continue;
    const eye = spaces.reduce((sum, space) => sum + lens.eye[space], 0) / spaces.length;
    const whole = mine.length === spaces.length;
    for (const space of mine) {
      const holding = state.holdings[space];
      const keep = holding.level > 0 ? 1 - sharesOut(state, space) / 100 : 1;
      const rent = holding.mortgaged ? 0 : clubRent(space, holding.level, whole) * FREQ[space] * keep * reach;
      value += (base(state, space) + rent) * lens.eye[space];
    }
    if (whole) {
      const plan = leaguePlan(state, player, group, lens);
      plans.push({ ...plan, surplus: plan.surplus * eye });
    } else {
      const full = leaguePlan(
        state,
        player,
        group,
        lens,
        spaces.map(() => 0),
      );
      value += completionOdds(state, player, group) * full.surplus * LEAGUE * eye * (0.7 + 0.6 * lens.greed);
    }
  }
  return { value, plans };
}

/** Stadiums and suppliers: the more of a kind, the higher each rent. */
function setsValue(state: GameState, player: PlayerId, lens: Lens): number {
  const reach = payers(state) * lens.horizon;
  let value = 0;
  state.holdings.forEach((holding, space) => {
    const s = BOARD[space];
    if (holding.owner !== player || (s.kind !== "stadium" && s.kind !== "supplier")) return;
    const rent = holding.mortgaged ? 0 : setRent(space, countOf(state, player, s.kind)) * FREQ[space] * reach;
    value += (base(state, space) + rent) * lens.eye[space];
  });
  return value;
}

/** Shares held by `player` in other players' clubs, at the rents they should bring. */
function sharesValue(state: GameState, player: PlayerId, lens: Lens): number {
  let value = 0;
  state.holdings.forEach((holding, space) => {
    const pct = holding.shares[player];
    const s = BOARD[space];
    if (!pct || holding.owner === null || s.kind !== "club") return;
    const owner = holding.owner;
    // the level the club should reach: what its owner can afford to build, halfway through the horizon
    let level = holding.level;
    if (missing(state, owner, s.group).length === 0) {
      const plan = leaguePlan(state, owner, s.group, lens);
      const means = Math.max(0, state.players[owner].cash - 150) / Math.max(1, plan.cost);
      level += (plan.target - level) * Math.min(1, 0.35 + means) * 0.6;
    }
    // shares pay nothing on a bare club: between two levels, the rent is taken in proportion
    const low = Math.floor(level);
    const rentAt = (at: number) => (at === 0 ? 0 : clubRent(space, at, true));
    const mixed = rentAt(low) + (rentAt(Math.min(5, low + 1)) - rentAt(low)) * (level - low);
    const suspended = holding.mortgaged ? 0.3 : 1;
    const survival = 0.45 + 0.5 * solidity(state, owner);
    value +=
      ((mixed * FREQ[space] * payers(state) * pct) / 100) *
      lens.horizon *
      suspended *
      survival *
      lens.eye[space];
  });
  return value;
}

/** What a loan claim is worth to its lender: what will likely come back, a little less the longer. */
function claimValue(state: GameState, loan: Loan): number {
  const chance = 0.1 + 0.88 * solidity(state, loan.borrower, Math.max(2, loan.turnsLeft));
  return loan.due * chance * (1 - 0.01 * Math.max(0, loan.turnsLeft));
}

/** What a debt costs its borrower: the amount, plus the price of forced sales if he cannot pay in time. */
function debtCost(state: GameState, loan: Loan): number {
  const p = state.players[loan.borrower];
  const means =
    0.5 * p.cash +
    0.6 * (liquidity(state, loan.borrower) - p.cash) +
    Math.max(0, flow(state, loan.borrower)) * Math.max(1, loan.turnsLeft);
  return loan.due + 0.4 * Math.max(0, loan.due - means);
}

/** The whole position of `player`, in M€, as `lens` sees it. */
export function positionValue(state: GameState, player: PlayerId, lens: Lens): number {
  const p = state.players[player];
  if (p.bankrupt) return 0;
  const need = reserve(state, player, lens);
  const clubs = clubsValue(state, player, lens);
  let value = cashValue(p.cash, need, lens) + clubs.value + setsValue(state, player, lens);
  value += sharesValue(state, player, lens);
  for (const loan of state.loans) {
    if (loan.borrower === player) value -= debtCost(state, loan);
    if (loan.lender === player) value += claimValue(state, loan);
  }
  value += p.keepCards.length * (p.inJail ? 45 : 20);
  // Building up the whole leagues: fully counted when the cash is there, in part otherwise.
  let spare = Math.max(0, p.cash - need);
  const plans = clubs.plans
    .filter((plan) => plan.surplus > 0)
    .sort((a, b) => b.surplus / (b.cost || 1) - a.surplus / (a.cost || 1));
  for (const plan of plans) {
    const funded = plan.cost > 0 ? Math.min(1, spare / plan.cost) : 1;
    spare -= funded * plan.cost;
    value += plan.surplus * LEAGUE * (0.7 + 0.6 * lens.greed) * (0.45 + 0.55 * funded);
  }
  return value;
}
