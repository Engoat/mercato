/**
 * The computer players. Each one has a level (how well it judges) and a character drawn at the start
 * (how bold, greedy or tight-fisted it is). Every threshold is shaken by chance at each decision, and
 * options are drawn with weights instead of always taking the best one: two identical situations do
 * not always get the same answer. It plays by the same rules as a human, proposes trades, loans and
 * share sales, and answers the proposals made to it.
 */
import { BOARD, CONFIG, GROUP_SPACES, isProperty } from "./data";
import { apply } from "./game";
import {
  actor,
  activePlayers,
  buildError,
  mortgageError,
  sellError,
  sharesTotal,
  unmortgageCost,
  unmortgageError,
} from "./rules";
import {
  GameError,
  type Action,
  type AiProfile,
  type Assets,
  type GameState,
  type Offer,
  type PlayerId,
  type Rng,
} from "./types";

interface LevelSettings {
  /** Relative noise on every threshold (0.3 = ±30 %). */
  noise: number;
  /** Chance of a deliberately wrong answer to a yes/no question. */
  blunder: number;
  /** Chance, each time it is asked to act at the end of a turn, of starting a proposal. */
  proposal: number;
  /** How much its character weighs (1 = fully, 0 = not at all). */
  character: number;
  /** How sharply it prefers the best option (higher = more predictable). */
  sharpness: number;
  /** Looks for the value of an offer in the leagues and the buildings, not only in the prices. */
  fineValue: boolean;
  /** Bids to stop an opponent who would complete a league. */
  blocks: boolean;
}

const LEVELS: Record<AiProfile["level"], LevelSettings> = {
  facile: {
    noise: 0.35,
    blunder: 0.25,
    proposal: 0.02,
    character: 1,
    sharpness: 0.4,
    fineValue: false,
    blocks: false,
  },
  moyen: {
    noise: 0.25,
    blunder: 0.08,
    proposal: 0.05,
    character: 0.8,
    sharpness: 1,
    fineValue: false,
    blocks: false,
  },
  difficile: {
    noise: 0.15,
    blunder: 0.02,
    proposal: 0.1,
    character: 0.5,
    sharpness: 2,
    fineValue: true,
    blocks: false,
  },
  expert: {
    noise: 0.08,
    blunder: 0,
    proposal: 0.15,
    character: 0.3,
    sharpness: 3,
    fineValue: true,
    blocks: true,
  },
};

/** Turns that must pass between two proposals of the same player. */
const PROPOSAL_GAP = 3;

// ----------------------------------------------------------------------------- chance and character

/** A factor around 1, as wide as the level's noise. */
/** An item by position, or undefined when there is none (the array types do not say so). */
const at = <T>(items: T[], index: number): T | undefined => items[index];

const shake = (rng: Rng, settings: LevelSettings) => 1 + (rng() * 2 - 1) * settings.noise;

/** A character trait, pulled towards the neutral 0.5 for the better levels. */
const trait = (value: number, settings: LevelSettings) => 0.5 + (value - 0.5) * settings.character;

/** One of the items, the better scores being likelier; the best one is not always the winner. */
function weighted<T>(
  items: T[],
  score: (item: T) => number,
  settings: LevelSettings,
  rng: Rng,
): T | undefined {
  if (!items.length) return undefined;
  const scores = items.map(score);
  const lowest = Math.min(...scores);
  const weights = scores.map((value) => (value - lowest + 1) ** settings.sharpness);
  let draw = rng() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let index = 0; index < items.length; index += 1) {
    draw -= weights[index];
    if (draw <= 0) return items[index];
  }
  return items[items.length - 1];
}

/** Cash it wants to keep after a purchase or a building. */
function reserve(profile: AiProfile, settings: LevelSettings, rng: Rng): number {
  return 220 * (1.5 - trait(profile.boldness, settings)) * shake(rng, settings);
}

// ----------------------------------------------------------------------------- reading the board

function owned(state: GameState, player: PlayerId): number[] {
  return state.holdings.flatMap((holding, space) => (holding.owner === player ? [space] : []));
}

/** True when `space` is the last club of its league that `player` still lacks. */
function completesGroup(state: GameState, player: PlayerId, space: number): boolean {
  const s = BOARD[space];
  if (s.kind !== "club") return false;
  return GROUP_SPACES[s.group].every((other) => other === space || state.holdings[other].owner === player);
}

/** What a space is worth to `player`: its price, more when it completes a league. */
function worth(state: GameState, player: PlayerId, space: number, settings: LevelSettings): number {
  const s = BOARD[space];
  if (!isProperty(s)) return 0;
  if (settings.fineValue && completesGroup(state, player, space)) return s.price * 1.7;
  return completesGroup(state, player, space) ? s.price * 1.3 : s.price;
}

/** True when an opponent owns every other club of the league and `space` would complete it. */
function opponentWouldComplete(state: GameState, me: PlayerId, space: number): boolean {
  const s = BOARD[space];
  if (s.kind !== "club") return false;
  return activePlayers(state).some((id) => id !== me && completesGroup(state, id, space));
}

function assetsValue(
  state: GameState,
  player: PlayerId,
  assets: Assets,
  receiving: boolean,
  settings: LevelSettings,
): number {
  let total = assets.cash;
  for (const space of assets.spaces) {
    const s = BOARD[space];
    if (!isProperty(s)) continue;
    const base = receiving ? worth(state, player, space, settings) : s.price;
    const holding = state.holdings[space];
    total += holding.mortgaged ? base * 0.6 : base;
    if (s.kind === "club") total += holding.level * s.build * 0.5;
  }
  for (const { space, pct } of assets.shares) {
    const s = BOARD[space];
    if (isProperty(s)) total += (s.price * pct) / 100;
  }
  total += assets.keepCards.length * 25;
  return total;
}

// ----------------------------------------------------------------------------- answering offers

function answerOffer(state: GameState, profile: AiProfile, settings: LevelSettings, rng: Rng): Action {
  const offer = state.offer;
  if (!offer) return { t: "refuse" };
  const me = offer.to;
  const cash = state.players[me].cash;
  const keep = reserve(profile, settings, rng);
  const hard = 1 + 0.2 * trait(profile.thrift, settings);
  const yes: Action = { t: "accept" };
  const no: Action = { t: "refuse" };
  switch (offer.t) {
    case "trade": {
      // `give` is what the proposer hands over, `get` what he asks from the computer.
      const received = assetsValue(state, me, offer.give, true, settings);
      const given = assetsValue(state, me, offer.get, false, settings);
      const wantsOurLeague = offer.get.spaces.some((space) => completesGroup(state, offer.from, space));
      const margin = hard * (settings.fineValue && wantsOurLeague ? 1.6 : 1.05) * shake(rng, settings);
      return received >= given * margin ? yes : no;
    }
    case "loan":
      if (offer.lender === me) {
        const wanted = 6 + 14 * trait(profile.thrift, settings);
        return offer.rate >= wanted * shake(rng, settings) && offer.amount <= cash - 2 * keep ? yes : no;
      }
      return offer.rate <= 14 * shake(rng, settings) ? yes : no;
    case "repay": {
      const loan = state.loans.find((l) => l.id === offer.loanId);
      return loan && offer.amount >= loan.due * 0.9 * shake(rng, settings) ? yes : no;
    }
    case "renegotiate": {
      const loan = state.loans.find((l) => l.id === offer.loanId);
      if (!loan) return no;
      return loan.lender === me
        ? offer.due >= loan.due * 0.95 * shake(rng, settings)
          ? yes
          : no
        : offer.due <= loan.due
          ? yes
          : no;
    }
    case "shares": {
      const s = BOARD[offer.space];
      const fair = isProperty(s) ? (s.price * offer.pct) / 100 : 0;
      if (offer.buyer === me)
        return offer.price <= fair * 0.9 * shake(rng, settings) && offer.price <= cash - keep ? yes : no;
      return offer.price >= fair * 1.2 * hard * shake(rng, settings) ? yes : no;
    }
  }
}

// ----------------------------------------------------------------------------- bidding and buying

function bidAction(
  state: GameState,
  who: PlayerId,
  profile: AiProfile,
  settings: LevelSettings,
  rng: Rng,
): Action {
  const phase = state.phase;
  const pass: Action = { t: "pass", player: who };
  if (phase.t !== "auction" || phase.leader === who) return pass;
  const min = phase.leader === null ? CONFIG.auctionMinBid : phase.high + CONFIG.auctionIncrement;
  const cash = state.players[who].cash;
  let appetite = 0.75 + 0.35 * trait(profile.greed, settings) - 0.2 * trait(profile.thrift, settings);
  if (settings.blocks && opponentWouldComplete(state, who, phase.space)) appetite += 0.35;
  const limit = Math.min(
    worth(state, who, phase.space, settings) * appetite * shake(rng, settings),
    cash - reserve(profile, settings, rng) / 2,
  );
  if (min > limit) {
    // now and then it pushes a little further to make a rival pay more
    const bluff = rng() < 0.08 && min <= cash - 50 && min <= limit * 1.15;
    return bluff ? { t: "bid", player: who, amount: min } : pass;
  }
  const jump =
    trait(profile.boldness, settings) > 0.6 && rng() < 0.3
      ? CONFIG.auctionIncrement * (1 + Math.floor(rng() * 3))
      : 0;
  const amount = Math.min(min + jump, Math.floor(limit));
  return { t: "bid", player: who, amount: Math.max(amount, min) };
}

function buyAction(
  state: GameState,
  who: PlayerId,
  space: number,
  profile: AiProfile,
  settings: LevelSettings,
  rng: Rng,
): Action {
  const s = BOARD[space];
  const cash = state.players[who].cash;
  if (!isProperty(s) || cash < s.price) return { t: "decline" };
  if (completesGroup(state, who, space)) return { t: "buy" };
  const hunger = 0.85 + 0.3 * trait(profile.greed, settings);
  const keep = reserve(profile, settings, rng) / hunger;
  return cash - s.price >= keep || activePlayers(state).length <= 2 ? { t: "buy" } : { t: "decline" };
}

// ----------------------------------------------------------------------------- managing assets

function debtAction(state: GameState, who: PlayerId, settings: LevelSettings, rng: Rng): Action {
  const spaces = owned(state, who);
  const sellable = spaces.filter((space) => sellError(state, who, space) === null);
  const sale = weighted(sellable, (space) => state.holdings[space].level, settings, rng);
  if (sale !== undefined) return { t: "sell", space: sale };
  const mortgageable = spaces.filter((space) => mortgageError(state, who, space) === null);
  const pledge = weighted(
    mortgageable,
    (space) => {
      const s = BOARD[space];
      return isProperty(s) ? s.mortgage - (completesGroup(state, who, space) ? 200 : 0) : 0;
    },
    settings,
    rng,
  );
  if (pledge !== undefined) return { t: "mortgage", space: pledge };
  return { t: "bankrupt" };
}

/** A repayment, a building or a mortgage lifted, when it is worth doing now. */
function managementAction(
  state: GameState,
  who: PlayerId,
  profile: AiProfile,
  settings: LevelSettings,
  rng: Rng,
  appetite: number,
): Action | null {
  const cash = state.players[who].cash;
  const loan = state.loans.find((l) => l.borrower === who && l.turnsLeft <= 2 && cash >= l.due);
  if (loan) return { t: "repayLoan", loanId: loan.id };
  const keep = reserve(profile, settings, rng);
  const spaces = owned(state, who);
  const buildable = spaces.filter((space) => {
    const s = BOARD[space];
    return buildError(state, who, space) === null && s.kind === "club" && cash - s.build >= keep;
  });
  const drive = appetite * (0.6 + 0.8 * trait(profile.greed, settings));
  const site =
    rng() < drive
      ? weighted(
          buildable,
          (space) => {
            const s = BOARD[space];
            if (s.kind !== "club") return 0;
            const level = state.holdings[space].level;
            return ((s.rents[level + 1] - s.rents[level]) / s.build) * 10;
          },
          settings,
          rng,
        )
      : undefined;
  if (site !== undefined) return { t: "build", space: site };
  const lifted = spaces.find(
    (space) => unmortgageError(state, who, space) === null && cash - unmortgageCost(space) >= keep * 2,
  );
  return lifted !== undefined && rng() < 0.6 ? { t: "unmortgage", space: lifted } : null;
}

// ----------------------------------------------------------------------------- proposals

const round10 = (amount: number) => Math.max(10, Math.round(amount / 10) * 10);

const empty = (): Assets => ({ cash: 0, spaces: [], keepCards: [], shares: [] });

/** A league one club short, with the missing club in another player's hands: offer to buy it. */
function leagueTrade(
  state: GameState,
  who: PlayerId,
  profile: AiProfile,
  settings: LevelSettings,
  rng: Rng,
): Offer | null {
  const cash = state.players[who].cash;
  const keep = reserve(profile, settings, rng);
  for (let space = 0; space < BOARD.length; space += 1) {
    const s = BOARD[space];
    if (s.kind !== "club" || state.holdings[space].owner === who) continue;
    const holding = state.holdings[space];
    if (holding.owner === null || holding.level > 0) continue;
    if (!completesGroup(state, who, space)) continue;
    const price = round10(
      s.price * (1.2 + 0.4 * (1 - trait(profile.thrift, settings))) * shake(rng, settings),
    );
    const give = empty();
    if (cash - price >= keep) give.cash = price;
    else {
      const swap = owned(state, who).find((own) => {
        const o = BOARD[own];
        return isProperty(o) && state.holdings[own].level === 0 && !completesGroup(state, who, own);
      });
      if (swap === undefined) continue;
      const swapPrice = BOARD[swap];
      give.spaces = [swap];
      give.cash = isProperty(swapPrice) ? Math.max(0, round10(price - swapPrice.price)) : price;
      if (cash - give.cash < keep) continue;
    }
    const get = empty();
    get.spaces = [space];
    return { t: "trade", from: who, to: holding.owner, give, get };
  }
  return null;
}

/** Sells a slice of one of its clubs when it is short of money. */
function sharesSale(state: GameState, who: PlayerId, settings: LevelSettings, rng: Rng): Offer | null {
  if (state.players[who].cash > 300) return null;
  const club = owned(state, who).find(
    (space) => BOARD[space].kind === "club" && sharesTotal(state.holdings[space]) < CONFIG.maxSharesTotal,
  );
  const buyer = at(
    activePlayers(state)
      .filter((id) => id !== who && state.players[id].cash > 200)
      .sort((a, b) => state.players[b].cash - state.players[a].cash),
    0,
  );
  const s = club === undefined ? null : BOARD[club];
  if (club === undefined || buyer === undefined || !s || !isProperty(s)) return null;
  const room = CONFIG.maxSharesTotal - sharesTotal(state.holdings[club]);
  const pct = Math.min(room, 10 + Math.floor(rng() * 20));
  const fair = (s.price * pct) / 100;
  const price = Math.min(state.players[buyer].cash, round10(fair * 1.15 * shake(rng, settings)));
  return { t: "shares", from: who, to: buyer, seller: who, buyer, space: club, pct, price };
}

/** A rich computer buys a slice of a club owned by someone else. */
function sharesPurchase(state: GameState, who: PlayerId, settings: LevelSettings, rng: Rng): Offer | null {
  if (state.players[who].cash < 900) return null;
  const clubs = state.holdings.flatMap((holding, space) =>
    holding.owner !== null &&
    holding.owner !== who &&
    BOARD[space].kind === "club" &&
    holding.level > 0 &&
    sharesTotal(holding) < CONFIG.maxSharesTotal
      ? [space]
      : [],
  );
  const club = weighted(clubs, (space) => state.holdings[space].level, settings, rng);
  const s = club === undefined ? null : BOARD[club];
  if (club === undefined || !s || !isProperty(s)) return null;
  const owner = state.holdings[club].owner;
  if (owner === null) return null;
  const pct = Math.min(
    CONFIG.maxSharesTotal - sharesTotal(state.holdings[club]),
    10 + Math.floor(rng() * 15),
  );
  const price = round10(((s.price * pct) / 100) * 1.1 * shake(rng, settings));
  return { t: "shares", from: who, to: owner, seller: owner, buyer: who, space: club, pct, price };
}

/** A rich computer lends to a player running dry, at a rate that suits its character. */
function loanOffer(
  state: GameState,
  who: PlayerId,
  profile: AiProfile,
  settings: LevelSettings,
  rng: Rng,
): Offer | null {
  const cash = state.players[who].cash;
  if (cash < 1100) return null;
  const poor = at(
    activePlayers(state)
      .filter((id) => id !== who && state.players[id].cash < 250)
      .sort((a, b) => state.players[a].cash - state.players[b].cash),
    0,
  );
  if (poor === undefined) return null;
  return {
    t: "loan",
    from: who,
    to: poor,
    lender: who,
    borrower: poor,
    amount: round10(Math.min(300, cash / 5)),
    rate: Math.round(10 + 20 * trait(profile.thrift, settings) * shake(rng, settings)),
    turns: 4 + Math.floor(rng() * 5),
  };
}

/** When a payment cannot be met, a loan asked of the richest other player comes before any sale. */
function debtLoan(state: GameState, who: PlayerId, settings: LevelSettings, rng: Rng): Offer | null {
  const owed = at(state.obligations, 0);
  if (!owed) return null;
  const missing = owed.splits.reduce((sum, split) => sum + split.amount, 0) - state.players[who].cash;
  const lender = at(
    activePlayers(state)
      .filter((id) => id !== who)
      .sort((a, b) => state.players[b].cash - state.players[a].cash),
    0,
  );
  if (lender === undefined || missing <= 0 || state.players[lender].cash < missing + 100) return null;
  return {
    t: "loan",
    from: who,
    to: lender,
    lender,
    borrower: who,
    amount: round10(missing),
    rate: Math.round(12 + 10 * rng() * shake(rng, settings)),
    turns: 5,
  };
}

function maybePropose(
  state: GameState,
  who: PlayerId,
  profile: AiProfile,
  settings: LevelSettings,
  rng: Rng,
): Action | null {
  if (state.turn - profile.lastProposal < PROPOSAL_GAP) return null;
  if (rng() >= settings.proposal * (0.6 + trait(profile.boldness, settings))) return null;
  const options = [
    leagueTrade(state, who, profile, settings, rng),
    sharesSale(state, who, settings, rng),
    sharesPurchase(state, who, settings, rng),
    loanOffer(state, who, profile, settings, rng),
  ].filter((offer): offer is Offer => offer !== null);
  const offer = at(options, Math.floor(rng() * options.length));
  return offer ? { t: "propose", offer } : null;
}

// ----------------------------------------------------------------------------- the decision

/** A wrong answer to a yes/no question, now and then, as a distracted player would give. */
function blunder(action: Action, who: PlayerId): Action {
  const flipped: Partial<Record<Action["t"], Action>> = {
    buy: { t: "decline" },
    decline: { t: "buy" },
    accept: { t: "refuse" },
    refuse: { t: "accept" },
    bid: { t: "pass", player: who },
  };
  return flipped[action.t] ?? action;
}

/** The move the computer wants to make now; null when the game waits for a human. */
function aiWant(state: GameState, rng: Rng): Action | null {
  const who = actor(state);
  const profile = who === null ? undefined : state.players[who].ai;
  if (who === null || !profile) return null;
  const settings = LEVELS[profile.level];
  const wanted = decide(state, who, profile, settings, rng);
  return wanted && rng() < settings.blunder ? blunder(wanted, who) : wanted;
}

function decide(
  state: GameState,
  who: PlayerId,
  profile: AiProfile,
  settings: LevelSettings,
  rng: Rng,
): Action | null {
  if (state.offer) return answerOffer(state, profile, settings, rng);
  const phase = state.phase;
  switch (phase.t) {
    case "auction":
      return bidAction(state, who, profile, settings, rng);
    case "debt": {
      const ask =
        state.turn - profile.lastProposal >= 1 && settings.proposal > 0.02
          ? debtLoan(state, who, settings, rng)
          : null;
      return ask ? { t: "propose", offer: ask } : debtAction(state, who, settings, rng);
    }
    case "buy":
      return buyAction(state, who, phase.space, profile, settings, rng);
    case "roll": {
      const me = state.players[who];
      if (me.inJail && me.keepCards.length) return { t: "useCard" };
      if (me.inJail && me.cash >= 600 && me.jailTurns >= 1 && rng() < 0.6) return { t: "payJail" };
      return managementAction(state, who, profile, settings, rng, 0.35) ?? { t: "roll" };
    }
    case "end":
      return (
        managementAction(state, who, profile, settings, rng, 0.8) ??
        maybePropose(state, who, profile, settings, rng) ?? { t: "endTurn" }
      );
    case "move":
    case "over":
      return null;
  }
}

/** What to do when a wanted move is refused: always legal, and always moves the game on. */
function fallback(state: GameState, who: PlayerId): Action | null {
  if (state.offer) return { t: "refuse" };
  switch (state.phase.t) {
    case "roll":
      return { t: "roll" };
    case "buy":
      return { t: "decline" };
    case "end":
      return { t: "endTurn" };
    case "auction":
      return { t: "pass", player: who };
    case "debt":
      return { t: "bankrupt" };
    case "move":
    case "over":
      return null;
  }
}

/** The computer's next action, checked against the rules before it is returned. */
export function aiAction(state: GameState, rng: Rng): Action | null {
  const who = actor(state);
  const wanted = aiWant(state, rng);
  if (wanted === null || who === null) return null;
  try {
    apply(state, wanted, () => 0.5);
    return wanted;
  } catch (caught) {
    if (!(caught instanceof GameError)) throw caught;
    return fallback(state, who);
  }
}
