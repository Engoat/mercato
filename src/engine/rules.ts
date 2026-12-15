/**
 * Pure rules: they read the state and answer, they never change it. The game reducer (game.ts)
 * and the interface both use them, so what the screen allows is exactly what the rules allow.
 */
import { BOARD, CONFIG, GROUP_SPACES, type GroupId, SUPPLIERS, STADIUMS, isProperty } from "./data";
import type { GameState, Holding, Party, PlayerId } from "./types";

export function spaceName(space: number): string {
  return BOARD[space].name;
}

export function groupOf(space: number): GroupId | null {
  const s = BOARD[space];
  return s.kind === "club" ? s.group : null;
}

export function ownsGroup(state: GameState, player: PlayerId, group: GroupId): boolean {
  return GROUP_SPACES[group].every((index) => state.holdings[index].owner === player);
}

export function groupHasMortgage(state: GameState, group: GroupId): boolean {
  return GROUP_SPACES[group].some((index) => state.holdings[index].mortgaged);
}

export function groupHasBuildings(state: GameState, group: GroupId): boolean {
  return GROUP_SPACES[group].some((index) => state.holdings[index].level > 0);
}

/** A property can change hands or be mortgaged only with no building anywhere in its league. */
export function freeOfBuildings(state: GameState, space: number): boolean {
  const group = groupOf(space);
  return group === null || !groupHasBuildings(state, group);
}

export function sharesTotal(holding: Holding): number {
  return Object.values(holding.shares).reduce((sum, pct) => sum + pct, 0);
}

/** Shares pay only on a club with at least one building, and are suspended while it is mortgaged. */
export function sharesActive(state: GameState, space: number): boolean {
  const holding = state.holdings[space];
  return BOARD[space].kind === "club" && holding.level > 0 && !holding.mortgaged;
}

export type SharesStatus = "active" | "inactive" | "suspended";
export function sharesStatus(state: GameState, space: number): SharesStatus {
  const holding = state.holdings[space];
  if (holding.mortgaged) return "suspended";
  return holding.level > 0 ? "active" : "inactive";
}

export interface RentContext {
  /** Dice total of the move, when the player rolled; null when he came by a card. */
  dice: number | null;
  /** Card M5/M6: twice the stadium rent. */
  stadiumDouble?: boolean;
  /** Card M7: dice × 10 whatever the number of suppliers owned. */
  supplierTen?: boolean;
}

/** Rent owed on a property (0 when unowned or mortgaged). `dice` must be known for suppliers. */
export function rentFor(state: GameState, space: number, context: RentContext): number {
  const s = BOARD[space];
  const holding = state.holdings[space];
  if (holding.owner === null || holding.mortgaged) return 0;
  const owner = holding.owner;
  if (s.kind === "club") {
    if (holding.level > 0) return s.rents[holding.level];
    const doubled = ownsGroup(state, owner, s.group) && !groupHasMortgage(state, s.group);
    return doubled ? s.rents[0] * 2 : s.rents[0];
  }
  if (s.kind === "stadium") {
    const owned = STADIUMS.filter((index) => state.holdings[index].owner === owner).length;
    const rent = CONFIG.stadiumRents[owned];
    return context.stadiumDouble ? rent * 2 : rent;
  }
  if (s.kind === "supplier") {
    const dice = context.dice ?? 0;
    if (context.supplierTen) return dice * CONFIG.supplierFactor.both;
    const owned = SUPPLIERS.filter((index) => state.holdings[index].owner === owner).length;
    return dice * (owned >= 2 ? CONFIG.supplierFactor.both : CONFIG.supplierFactor.one);
  }
  return 0;
}

/**
 * How a rent R is split (§5.3). A third party pays R: each shareholder gets floor(R × p / 100), the
 * owner the rest. A shareholder with p % pays R − floor(R × p / 100), shared between the owner and
 * the other shareholders pro rata: each other gets floor(paid × q / (100 − p)), the owner the rest.
 */
export function splitRent(
  state: GameState,
  space: number,
  payer: PlayerId,
  rent: number,
): { to: Party; amount: number }[] {
  const holding = state.holdings[space];
  const owner = holding.owner as PlayerId;
  const holders = Object.entries(holding.shares)
    .map(([id, pct]) => ({ id: Number(id), pct }))
    .filter((share) => share.pct > 0);
  if (!sharesActive(state, space) || holders.length === 0) return [{ to: owner, amount: rent }];
  const own = holders.find((share) => share.id === payer);
  const splits: { to: Party; amount: number }[] = [];
  let paid = rent;
  let base = 100;
  if (own) {
    paid = rent - Math.floor((rent * own.pct) / 100);
    base = 100 - own.pct;
  }
  let given = 0;
  for (const share of holders) {
    if (share.id === payer) continue;
    const amount = own ? Math.floor((paid * share.pct) / base) : Math.floor((rent * share.pct) / 100);
    if (amount > 0) splits.push({ to: share.id, amount });
    given += amount;
  }
  splits.unshift({ to: owner, amount: paid - given });
  return splits.filter((split) => split.amount > 0);
}

/** What the payer actually pays after his own shares are taken into account. */
export function amountPaid(splits: { amount: number }[]): number {
  return splits.reduce((sum, split) => sum + split.amount, 0);
}

export function unmortgageCost(space: number): number {
  const s = BOARD[space];
  if (!isProperty(s)) return 0;
  return s.mortgage + Math.ceil(s.mortgage * CONFIG.unmortgageRate);
}

/** The 10 % paid by whoever receives a mortgaged property (§3.6). */
export function transferFee(space: number): number {
  const s = BOARD[space];
  return isProperty(s) ? Math.ceil(s.mortgage * CONFIG.unmortgageRate) : 0;
}

// ----------------------------------------------------------------------------- who may act

/** The player who manages his assets now: the active one on his turn, the debtor in debt mode. */
export function manager(state: GameState): PlayerId | null {
  if (state.offer) return null;
  const t = state.phase.t;
  if (t === "roll" || t === "end" || t === "buy") return state.active;
  if (t === "debt") return state.obligations[0]?.from ?? null;
  return null;
}

/** Whoever the game waits for. */
export function actor(state: GameState): PlayerId | null {
  if (state.offer) return state.offer.to;
  const phase = state.phase;
  if (phase.t === "auction") return phase.bidders[phase.turn] ?? null;
  if (phase.t === "debt") return state.obligations[0]?.from ?? null;
  if (phase.t === "over") return null;
  return state.active;
}

// ----------------------------------------------------------------------------- building

function levels(state: GameState, group: GroupId): number[] {
  return GROUP_SPACES[group].map((index) => state.holdings[index].level);
}

/** Why `player` may not build on `space` now, or null when he may. */
export function buildError(state: GameState, player: PlayerId, space: number): string | null {
  const s = BOARD[space];
  if (s.kind !== "club") return "On ne construit que sur un club.";
  if (state.phase.t === "debt") return "Impossible de construire en mode dette.";
  const holding = state.holdings[space];
  if (holding.owner !== player) return "Ce club ne t'appartient pas.";
  if (!ownsGroup(state, player, s.group)) return "Il faut posséder tous les clubs du championnat.";
  if (groupHasMortgage(state, s.group)) return "Un club du championnat est hypothéqué.";
  if (holding.level >= 5) return "Ce club a déjà un Stade nouvelle génération.";
  if (holding.level > Math.min(...levels(state, s.group)))
    return "Construction équilibrée : construis d'abord sur les autres clubs du championnat.";
  if (holding.level < 4 && state.stock.centres < 1) return "Plus aucun Centre d'entraînement en stock.";
  if (holding.level === 4 && state.stock.stadiums < 1)
    return "Plus aucun Stade nouvelle génération en stock.";
  if (state.players[player].cash < s.build) return `Il faut ${s.build} M€ pour construire.`;
  return null;
}

export function sellError(state: GameState, player: PlayerId, space: number): string | null {
  const s = BOARD[space];
  if (s.kind !== "club") return "Aucune construction ici.";
  const holding = state.holdings[space];
  if (holding.owner !== player) return "Ce club ne t'appartient pas.";
  if (holding.level === 0) return "Aucune construction à revendre.";
  if (holding.level < 5 && holding.level < Math.max(...levels(state, s.group)))
    return "Construction équilibrée : revends d'abord sur les clubs les plus construits.";
  return null;
}

export function mortgageError(state: GameState, player: PlayerId, space: number): string | null {
  const s = BOARD[space];
  if (!isProperty(s)) return "Cette case ne s'hypothèque pas.";
  const holding = state.holdings[space];
  if (holding.owner !== player) return "Cette propriété ne t'appartient pas.";
  if (holding.mortgaged) return "Déjà hypothéquée.";
  if (!freeOfBuildings(state, space)) return "Revends d'abord toutes les constructions du championnat.";
  return null;
}

export function unmortgageError(state: GameState, player: PlayerId, space: number): string | null {
  const holding = state.holdings[space];
  if (holding.owner !== player) return "Cette propriété ne t'appartient pas.";
  if (!holding.mortgaged) return "Elle n'est pas hypothéquée.";
  if (state.phase.t === "debt") return "Impossible de lever une hypothèque en mode dette.";
  if (state.players[player].cash < unmortgageCost(space)) return `Il faut ${unmortgageCost(space)} M€.`;
  return null;
}

// ----------------------------------------------------------------------------- counts and worth

export function buildingsOf(state: GameState, player: PlayerId): { centres: number; stadiums: number } {
  let centres = 0;
  let stadiums = 0;
  state.holdings.forEach((holding) => {
    if (holding.owner !== player) return;
    if (holding.level === 5) stadiums += 1;
    else centres += holding.level;
  });
  return { centres, stadiums };
}

export function propertiesOf(state: GameState, player: PlayerId): number[] {
  return state.holdings.flatMap((holding, index) => (holding.owner === player ? [index] : []));
}

/** Cash plus what the player owns: properties at price (half when mortgaged), buildings at cost. */
export function netWorth(state: GameState, player: PlayerId): number {
  let worth = state.players[player].cash;
  state.holdings.forEach((holding, index) => {
    const s = BOARD[index];
    if (holding.owner !== player || !isProperty(s)) return;
    worth += holding.mortgaged ? s.price - s.mortgage : s.price;
    if (s.kind === "club") worth += (holding.level === 5 ? 5 : holding.level) * s.build;
  });
  return worth;
}

export function activePlayers(state: GameState): PlayerId[] {
  return state.players.filter((player) => !player.bankrupt).map((player) => player.id);
}

/** Loans whose term falls at the borrower's next turn. */
export function loansDueSoon(state: GameState, player: PlayerId) {
  return state.loans.filter((loan) => loan.borrower === player && loan.turnsLeft <= 1);
}
