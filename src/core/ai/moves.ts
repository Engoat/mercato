/**
 * The computer's own moves: buying, bidding, building, mortgaging and lifting mortgages, leaving
 * Relegation, raising money in debt mode. Each one is judged with the shared valuation (value.ts).
 */
import { minimumBid } from "../auction";
import { BOARD, CONFIG, GROUP_SPACES, isProperty } from "../data";
import { buildError, mortgageError, sellError, unmortgageCost, unmortgageError } from "../rules";
import type { Action, GameState, PlayerId } from "../types";
import { builders, exposure, flow, groupOf, openness, opponents, owned } from "./board";
import { gainOf, rivalry, sketch, theirGain } from "./deal";
import { clamp, shake, weighted, type Mind } from "./mind";
import { reserve, wholeLeagues } from "./value";

/** The game with `player` owning `space` for `price`. */
function acquired(state: GameState, space: number, player: PlayerId, price: number): GameState {
  const next = sketch(state);
  next.holdings[space].owner = player;
  next.players[player].cash -= price;
  return next;
}

/**
 * What keeping a space away from the others is worth: the gain of the rival who would profit most
 * from it (a league completed, a set of stadiums), weighed by how much the computer reads its rivals.
 */
function denial(mind: Mind, space: number, price: number, rivals: PlayerId[]): number {
  let worst = 0;
  for (const rival of rivals) {
    if (mind.state.players[rival].cash < price) continue;
    const gain = theirGain(mind, acquired(mind.state, space, rival, price), rival);
    worst = Math.max(worst, gain * rivalry(mind, rival) * 0.7);
  }
  return worst;
}

export function buyAction(mind: Mind, space: number): Action {
  const s = BOARD[space];
  const me = mind.me;
  if (!isProperty(s) || mind.state.players[me].cash < s.price) return { t: "decline" };
  const gain = gainOf(mind, acquired(mind.state, space, me, s.price));
  // declining sends it to auction, where a rival may get it cheap; early on, every property counts
  const block = denial(mind, space, s.price * 0.6, opponents(mind.state, me));
  const early = openness(mind.state) * (0.1 + 0.25 * (1 - mind.lens.caution)) * s.price;
  const yes = (gain + block + early) * shake(mind) > 0;
  return yes !== mind.rng() < mind.level.blunder ? { t: "buy" } : { t: "decline" };
}

export function bidAction(mind: Mind): Action {
  const phase = mind.state.phase;
  const me = mind.me;
  const pass: Action = { t: "pass", player: me };
  if (phase.t !== "auction" || phase.leader === me) return pass;
  const min = minimumBid(phase.high, phase.leader);
  const cash = mind.state.players[me].cash;
  if (cash < min) return pass;
  const rivals = [...new Set([...phase.bidders, ...(phase.leader === null ? [] : [phase.leader])])].filter(
    (id) => id !== me,
  );
  const worth = (amount: number) =>
    gainOf(mind, acquired(mind.state, phase.space, me, amount)) + denial(mind, phase.space, amount, rivals);
  const atMin = worth(min) * shake(mind);
  if (atMin <= 0) {
    // now and then it pushes a rival who wants the space to pay a little more
    const push =
      phase.leader !== null &&
      atMin > -0.15 * min &&
      cash - min > reserve(mind.state, me, mind.lens) &&
      mind.rng() < 0.12 * (1 - mind.lens.caution) * (0.5 + mind.level.insight);
    return push ? { t: "bid", player: me, amount: min } : pass;
  }
  if (mind.rng() < mind.level.blunder) return pass;
  // a bold player sometimes jumps to discourage the others
  const jump = CONFIG.auctionIncrement * (1 + Math.floor(mind.rng() * 4));
  if (mind.rng() < 0.35 * (1 - mind.lens.caution) && min + jump <= cash && worth(min + jump) > 0)
    return { t: "bid", player: me, amount: min + jump };
  return { t: "bid", player: me, amount: min };
}

// ----------------------------------------------------------------------------- managing assets

/**
 * How short the common stock of centres is, from 0 to 1, when rivals could build too: the computer
 * then builds faster, and keeps four centres rather than a stadium (which would free them for others).
 */
function scarcity(mind: Mind): number {
  if (!builders(mind.state, mind.me).length) return 0;
  return mind.level.insight * clamp((14 - mind.state.stock.centres) / 10, 0, 1);
}

/** A building, a mortgage lifted or a mortgage taken to fund a building, when the plan calls for it. */
export function manageAction(mind: Mind): Action | null {
  const st = mind.state;
  const me = mind.me;
  const cash = st.players[me].cash;
  const need = reserve(st, me, mind.lens);
  const plans = wholeLeagues(st, me, mind.lens).filter((plan) => plan.surplus > 0);
  const scarce = scarcity(mind);

  // 1. Lift the mortgages that stop a profitable league from being built.
  for (const plan of plans) {
    const pledged = GROUP_SPACES[plan.group].find((space) => unmortgageError(st, me, space) === null);
    if (pledged !== undefined && cash - unmortgageCost(pledged) >= need * 0.7 * shake(mind))
      return { t: "unmortgage", space: pledged };
  }

  // 2. Build towards each league's target, the best return first, keeping the reserve.
  const keep = need * (1 - 0.5 * scarce) * shake(mind);
  const sites = plans.flatMap((plan) =>
    GROUP_SPACES[plan.group].filter((space) => {
      const level = st.holdings[space].level;
      const s = BOARD[space];
      if (s.kind !== "club" || buildError(st, me, space) !== null || level >= plan.target) return false;
      if (level === 4 && scarce > 0.3) return false;
      return cash - s.build >= keep;
    }),
  );
  const site = weighted(
    sites,
    (space) => {
      const s = BOARD[space];
      const level = st.holdings[space].level;
      return s.kind === "club" ? (s.rents[level + 1] - s.rents[level]) / s.build : 0;
    },
    mind,
  );
  if (site !== undefined) return { t: "build", space: site };

  // 3. A good player mortgages a lone club to pay for a building that earns far more.
  if (mind.level.insight >= 0.4) {
    const wanted = plans.find((plan) => plan.surplus / Math.max(1, plan.cost) > 0.4);
    const first = wanted && GROUP_SPACES[wanted.group].find((space) => buildError(st, me, space) === null);
    const firstSpace = first === undefined ? undefined : BOARD[first];
    if (wanted && firstSpace?.kind === "club" && cash - firstSpace.build < keep) {
      const lone = owned(st, me).filter((space) => {
        const group = groupOf(space);
        return (
          mortgageError(st, me, space) === null &&
          (group === null || group !== wanted.group) &&
          !plans.some((plan) => plan.group === group)
        );
      });
      const options = lone.flatMap((space) => {
        const s = BOARD[space];
        if (!isProperty(s) || cash + s.mortgage - firstSpace.build < keep * 1.1) return [];
        const next = sketch(st);
        next.holdings[space].mortgaged = true;
        next.players[me].cash += s.mortgage;
        return [{ space, loss: -gainOf(mind, next) / s.mortgage }];
      });
      const pledge = weighted(options, (option) => -option.loss, mind);
      if (pledge && pledge.loss < 0.6) return { t: "mortgage", space: pledge.space };
    }
  }

  // 4. With money to spare and nothing left to build, lift the mortgage worth the most.
  const pending = plans.some((plan) =>
    GROUP_SPACES[plan.group].some((space) => st.holdings[space].level < plan.target),
  );
  if (!pending) {
    const lifts = owned(st, me).flatMap((space) => {
      if (unmortgageError(st, me, space) !== null || cash - unmortgageCost(space) < need * 1.6) return [];
      const next = sketch(st);
      next.holdings[space].mortgaged = false;
      next.players[me].cash -= unmortgageCost(space);
      const gain = gainOf(mind, next);
      return gain > 0 ? [{ space, gain }] : [];
    });
    const lift = weighted(lifts, (option) => option.gain, mind);
    if (lift && mind.rng() < 0.7) return { t: "unmortgage", space: lift.space };
  }
  return null;
}

/**
 * Leaving Relegation early pays while there are properties to buy; once the board is built up, a
 * stay keeps the pawn away from the rents.
 */
export function jailAction(mind: Mind): Action | null {
  const me = mind.state.players[mind.me];
  if (!me.inJail) return null;
  const risk = exposure(mind.state, mind.me).perTurn;
  const leave = openness(mind.state) * 160 + Math.max(0, flow(mind.state, mind.me)) * 0.3;
  const stay = risk * 1.6 * (0.5 + mind.level.insight);
  if (leave * shake(mind) <= stay) return null;
  if (me.keepCards.length) return { t: "useCard" };
  const need = reserve(mind.state, mind.me, mind.lens);
  return me.cash - CONFIG.jailFine >= need * 0.5 ? { t: "payJail" } : null;
}

/** Raising money in debt mode, by what costs the position the least per M€ raised. */
export function liquidateAction(mind: Mind): Action {
  const st = mind.state;
  const me = mind.me;
  const options = owned(st, me).flatMap((space) => {
    const s = BOARD[space];
    const found: { action: Action; pain: number }[] = [];
    if (s.kind === "club" && sellError(st, me, space) === null) {
      const next = sketch(st);
      const holding = next.holdings[space];
      holding.level = holding.level === 5 ? Math.min(4, st.stock.centres) : holding.level - 1;
      next.players[me].cash += s.build / 2;
      found.push({ action: { t: "sell", space }, pain: -gainOf(mind, next) / (s.build / 2) });
    }
    if (isProperty(s) && mortgageError(st, me, space) === null) {
      const next = sketch(st);
      next.holdings[space].mortgaged = true;
      next.players[me].cash += s.mortgage;
      found.push({ action: { t: "mortgage", space }, pain: -gainOf(mind, next) / s.mortgage });
    }
    return found;
  });
  const choice = weighted(options, (option) => -option.pain, mind);
  return choice ? choice.action : { t: "bankrupt" };
}
