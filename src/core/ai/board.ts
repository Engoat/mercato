/**
 * Facts read on the board, the same for every computer player: how often each space is visited,
 * the rents it brings, what a player risks paying, what he could raise, how solid he is.
 */
import { BOARD, CONFIG, GROUP_SPACES, type GroupId, STADIUMS, SUPPLIERS, isProperty } from "../data";
import { activePlayers, netWorth, rentFor, unmortgageCost } from "../rules";
import type { GameState, PlayerId } from "../types";

/** Mean dice total, used for the rents of the suppliers. */
const MEAN_DICE = 7;

/**
 * Chance that one player stops on each space during one of his turns. About 3 % on average; more for
 * the spaces after Relegation (players leave it with the most common totals) and for the spaces the
 * cards send to (stadiums, Bayern, Sporting, Wembley, Real Madrid).
 */
export const FREQ: number[] = BOARD.map((_, space) => {
  let chance = 0.028;
  if (space >= 11 && space <= 24) chance *= 1.12;
  if (STADIUMS.includes(space)) chance *= 1.12;
  if ([11, 15, 24, 39].includes(space)) chance *= 1.08;
  return chance;
});

/** Turns between two passages on the Droits TV, and what they bring per turn. */
const TV_PER_TURN = CONFIG.tvRights / 5.5;

export function owned(state: GameState, player: PlayerId): number[] {
  return state.holdings.flatMap((holding, space) => (holding.owner === player ? [space] : []));
}

export function opponents(state: GameState, player: PlayerId): PlayerId[] {
  return activePlayers(state).filter((id) => id !== player);
}

/** Players who would pay a rent to `owner`. */
export const payers = (state: GameState) => Math.max(1, activePlayers(state).length - 1);

export function groupOf(space: number): GroupId | null {
  const s = BOARD[space];
  return s.kind === "club" ? s.group : null;
}

/** Rent of a club at a level (0 bare, 1–4 centres, 5 stadium); a full league doubles the bare rent. */
export function clubRent(space: number, level: number, full: boolean): number {
  const s = BOARD[space];
  if (s.kind !== "club") return 0;
  if (level > 0) return s.rents[Math.min(5, level)];
  return full ? s.rents[0] * 2 : s.rents[0];
}

/** Rent a property would earn its owner now (mean dice for the suppliers). */
function rentNow(state: GameState, space: number): number {
  return rentFor(state, space, { dice: MEAN_DICE });
}

/** Rent of a stadium or supplier when its owner holds `count` of the kind. */
export function setRent(space: number, count: number): number {
  const s = BOARD[space];
  if (s.kind === "stadium") return CONFIG.stadiumRents[Math.min(4, count)];
  if (s.kind === "supplier")
    return MEAN_DICE * (count >= 2 ? CONFIG.supplierFactor.both : CONFIG.supplierFactor.one);
  return 0;
}

export function countOf(state: GameState, owner: PlayerId, kind: "stadium" | "supplier"): number {
  return (kind === "stadium" ? STADIUMS : SUPPLIERS).filter((space) => state.holdings[space].owner === owner)
    .length;
}

/** Percentage of a club held by shareholders. */
export function sharesOut(state: GameState, space: number): number {
  return Object.values(state.holdings[space].shares).reduce((sum, pct) => sum + pct, 0);
}

/** What `player` should expect to pay per turn in rents, and the worst single rent he may meet. */
export function exposure(state: GameState, player: PlayerId): { perTurn: number; peak: number } {
  let perTurn = 0;
  let peak = 0;
  state.holdings.forEach((holding, space) => {
    if (holding.owner === null || holding.owner === player || holding.mortgaged) return;
    const own = holding.level > 0 ? (holding.shares[player] ?? 0) / 100 : 0;
    const rent = rentNow(state, space) * (1 - own);
    perTurn += rent * FREQ[space];
    peak = Math.max(peak, rent);
  });
  return { perTurn, peak };
}

/** Rents `player` should collect per turn, as owner and as shareholder. */
function income(state: GameState, player: PlayerId): number {
  let total = 0;
  state.holdings.forEach((holding, space) => {
    if (holding.owner === null || holding.mortgaged) return;
    const rent = rentNow(state, space) * FREQ[space];
    const active = BOARD[space].kind === "club" && holding.level > 0;
    if (holding.owner === player)
      total += rent * payers(state) * (active ? 1 - sharesOut(state, space) / 100 : 1);
    else if (active && holding.shares[player]) total += (rent * payers(state) * holding.shares[player]) / 100;
  });
  return total;
}

/** Money expected to come in minus money expected to go out, per turn. */
export function flow(state: GameState, player: PlayerId): number {
  return TV_PER_TURN + income(state, player) - exposure(state, player).perTurn;
}

/** Cash a player could raise at once by selling his buildings and mortgaging everything. */
export function liquidity(state: GameState, player: PlayerId): number {
  let total = state.players[player].cash;
  state.holdings.forEach((holding, space) => {
    const s = BOARD[space];
    if (holding.owner !== player || !isProperty(s)) return;
    if (!holding.mortgaged) total += s.mortgage;
    if (s.kind === "club") total += (holding.level === 5 ? 5 : holding.level) * (s.build / 2);
  });
  return total;
}

/** Total a player still owes on his loans. */
function debts(state: GameState, player: PlayerId): number {
  return state.loans.filter((loan) => loan.borrower === player).reduce((sum, loan) => sum + loan.due, 0);
}

/**
 * How solid a player is, from 0 (about to go bankrupt) to 1: what he could raise and what he will
 * earn, against what he owes and the rents he risks.
 */
export function solidity(state: GameState, player: PlayerId, turns = 5): number {
  const p = state.players[player];
  if (p.bankrupt) return 0;
  const risk = exposure(state, player);
  const means = liquidity(state, player) + Math.max(0, flow(state, player)) * turns;
  const burden = debts(state, player) + risk.perTurn * turns + 0.5 * risk.peak + 50;
  return Math.max(0, Math.min(1, (means / burden - 0.3) / 1.7));
}

/** Who leads the game, and how far ahead: net worth of each player against the average. */
export function standing(state: GameState, player: PlayerId): number {
  const ids = activePlayers(state);
  const mean = ids.reduce((sum, id) => sum + netWorth(state, id), 0) / ids.length;
  return mean > 0 ? netWorth(state, player) / mean : 1;
}

/** Share of the properties still in the bank's hands: 1 at the start, 0 once all are sold. */
export function openness(state: GameState): number {
  const props = BOARD.filter(isProperty).length;
  const free = state.holdings.filter(
    (holding, space) => isProperty(BOARD[space]) && holding.owner === null,
  ).length;
  return free / props;
}

/** Spaces of a league that `player` does not own yet. */
export function missing(state: GameState, player: PlayerId, group: GroupId): number[] {
  return GROUP_SPACES[group].filter((space) => state.holdings[space].owner !== player);
}

/** Cost of lifting every mortgage of a league. */
export function liftCost(state: GameState, group: GroupId): number {
  return GROUP_SPACES[group].reduce(
    (sum, space) => sum + (state.holdings[space].mortgaged ? unmortgageCost(space) : 0),
    0,
  );
}

/** Players (other than `player`) who own a whole league they can build on. */
export function builders(state: GameState, player: PlayerId): PlayerId[] {
  return opponents(state, player).filter((id) =>
    (Object.keys(GROUP_SPACES) as GroupId[]).some(
      (group) =>
        missing(state, id, group).length === 0 &&
        GROUP_SPACES[group].some((s) => state.holdings[s].level < 5),
    ),
  );
}
