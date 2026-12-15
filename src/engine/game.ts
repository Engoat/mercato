/**
 * The game: `newGame` sets a table up, `apply` plays one action and returns the next state.
 * The state is plain data (JSON), never mutated in place by callers, and every random draw goes
 * through the injected generator, so a game is replayable from its seed and its actions.
 */
import { BOARD, CARD_BY_ID, CARDS, CONFIG, type Deck, JAIL, STADIUMS, SUPPLIERS, isProperty } from "./data";
import { die, shuffle } from "./rng";
import {
  activePlayers,
  amountPaid,
  buildError,
  buildingsOf,
  freeOfBuildings,
  manager,
  mortgageError,
  netWorth,
  rentFor,
  sellError,
  sharesTotal,
  splitRent,
  transferFee,
  unmortgageCost,
  unmortgageError,
  type RentContext,
} from "./rules";
import {
  type Action,
  type Assets,
  GameError,
  type GameState,
  type LogEntry,
  type Obligation,
  type Offer,
  type Party,
  type PlayerId,
  type ResumePhase,
  type Rng,
} from "./types";

/** French format with a thin space between thousands ("1 500 M€"), without the cost of Intl. */
export const money = (amount: number) => `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} M€`;

/** The generator of the action being played (set by apply, never stored in the state). */
let currentRng: Rng = () => 0;

const LOG_LIMIT = 400;

function fail(message: string): never {
  throw new GameError(message);
}

function log(state: GameState, text: string, kind: LogEntry["kind"] = "info") {
  state.log.push({ turn: state.turn, text, kind });
}

const nameOf = (state: GameState, party: Party) =>
  party === "bank" ? "la banque" : party === "pot" ? "la cagnotte de la Trêve" : state.players[party].name;

// ----------------------------------------------------------------------------- setup

export interface Seat {
  name: string;
  colour: string;
}

export function newGame(seats: Seat[], rng: Rng): GameState {
  if (seats.length < CONFIG.minPlayers || seats.length > CONFIG.maxPlayers)
    fail(`Une partie se joue de ${CONFIG.minPlayers} à ${CONFIG.maxPlayers} joueurs.`);
  const names = seats.map((seat) => seat.name.trim());
  if (names.some((name) => !name)) fail("Chaque joueur doit avoir un nom.");
  if (new Set(names.map((name) => name.toLowerCase())).size !== names.length)
    fail("Deux joueurs ont le même nom.");
  if (new Set(seats.map((seat) => seat.colour)).size !== seats.length)
    fail("Deux joueurs ont la même couleur.");

  // Order of play: everyone rolls, the highest total starts; only those tied for first roll again.
  const opening: LogEntry[] = [];
  let contenders = seats.map((_, index) => index);
  let first = 0;
  for (;;) {
    const totals = contenders.map((index) => {
      const a = die(rng);
      const b = die(rng);
      opening.push({ turn: 0, text: `${names[index]} lance ${a} + ${b} = ${a + b}.`, kind: "dice" });
      return { index, total: a + b };
    });
    const best = Math.max(...totals.map((entry) => entry.total));
    const tied = totals.filter((entry) => entry.total === best).map((entry) => entry.index);
    if (tied.length === 1) {
      first = tied[0];
      break;
    }
    opening.push({
      turn: 0,
      text: `Égalité à ${best} : ${tied.map((index) => names[index]).join(", ")} relancent.`,
      kind: "info",
    });
    contenders = tied;
  }
  const order = seats.map((_, offset) => (first + offset) % seats.length);

  const state: GameState = {
    version: 2,
    players: order.map((seat, id) => ({
      id,
      name: names[seat],
      colour: seats[seat].colour,
      cash: CONFIG.startingCash,
      position: 0,
      inJail: false,
      jailTurns: 0,
      keepCards: [],
      bankrupt: false,
      eliminatedRank: null,
      stats: { maxCash: CONFIG.startingCash, rentReceived: 0, propertiesBought: 0 },
    })),
    holdings: BOARD.map(() => ({ owner: null, level: 0, mortgaged: false, shares: {} })),
    active: 0,
    phase: { t: "roll" },
    resume: null,
    doubles: 0,
    rollAgain: false,
    lastDice: null,
    pot: 0,
    decks: {
      mercato: shuffle(
        CARDS.filter((card) => card.deck === "mercato").map((card) => card.id),
        rng,
      ),
      fifa: shuffle(
        CARDS.filter((card) => card.deck === "fifa").map((card) => card.id),
        rng,
      ),
    },
    obligations: [],
    loans: [],
    nextLoanId: 1,
    offer: null,
    stock: { centres: CONFIG.stockTrainingCentres, stadiums: CONFIG.stockStadiums },
    turn: 1,
    log: opening,
    effects: [],
    bankIssued: 0,
    eliminated: 0,
  };
  log(state, `${state.players[0].name} commence. Chaque club démarre avec ${money(CONFIG.startingCash)}.`);
  return state;
}

// ----------------------------------------------------------------------------- money

function transfer(state: GameState, from: Party, to: Party, amount: number) {
  if (amount <= 0 || from === to) return;
  if (from === "bank") state.bankIssued += amount;
  else if (from === "pot") state.pot -= amount;
  else state.players[from].cash -= amount;
  if (to === "bank") state.bankIssued -= amount;
  else if (to === "pot") state.pot += amount;
  else {
    const player = state.players[to];
    player.cash += amount;
    player.stats.maxCash = Math.max(player.stats.maxCash, player.cash);
  }
}

/** Something to pay: paid at once when the payer has the cash, otherwise it waits in debt mode. */
function charge(state: GameState, obligation: Obligation) {
  obligation.splits = obligation.splits.filter((split) => split.amount > 0 && split.to !== obligation.from);
  if (obligation.splits.length === 0) return;
  state.obligations.push(obligation);
  drain(state);
}

function settleObligation(state: GameState, obligation: Obligation) {
  for (const split of obligation.splits) {
    transfer(state, obligation.from, split.to, split.amount);
    if (obligation.rent && typeof split.to === "number")
      state.players[split.to].stats.rentReceived += split.amount;
  }
  if (obligation.loanId !== undefined) {
    state.loans = state.loans.filter((loan) => loan.id !== obligation.loanId);
  }
  const total = amountPaid(obligation.splits);
  const receivers = obligation.splits
    .map((split) => `${nameOf(state, split.to)} ${money(split.amount)}`)
    .join(", ");
  const detail =
    obligation.splits.length > 1 ? ` (${receivers})` : ` à ${nameOf(state, obligation.splits[0].to)}`;
  log(
    state,
    `${state.players[obligation.from].name} paie ${money(total)} : ${obligation.reason}${detail}.`,
    "money",
  );
}

/** Pays the waiting obligations in order, as long as each payer has the cash. */
function drain(state: GameState) {
  while (state.obligations.length > 0) {
    const next = state.obligations[0];
    if (state.players[next.from].cash < amountPaid(next.splits)) return;
    state.obligations.shift();
    settleObligation(state, next);
  }
}

// ----------------------------------------------------------------------------- moving

function afterLanding(state: GameState): ResumePhase {
  return state.rollAgain ? { t: "roll" } : { t: "end" };
}

function moveBy(state: GameState, player: PlayerId, steps: number, context: RentContext) {
  const p = state.players[player];
  const from = p.position;
  const to = (((from + steps) % 40) + 40) % 40;
  p.position = to;
  state.effects.push({ t: "move", player, from, to, direction: steps >= 0 ? 1 : -1, jump: false });
  if (steps > 0 && from + steps >= 40) {
    transfer(state, "bank", player, CONFIG.tvRights);
    log(state, `${p.name} touche les Droits TV : ${money(CONFIG.tvRights)}.`, "money");
  }
  land(state, player, context);
}

function moveTo(state: GameState, player: PlayerId, target: number, context: RentContext) {
  const steps = (target - state.players[player].position + 40) % 40;
  moveBy(state, player, steps === 0 ? 40 : steps, context);
}

function sendToJail(state: GameState, player: PlayerId, why: string) {
  const p = state.players[player];
  state.effects.push({ t: "move", player, from: p.position, to: JAIL, direction: 1, jump: true });
  p.position = JAIL;
  p.inJail = true;
  p.jailTurns = 0;
  state.doubles = 0;
  state.rollAgain = false;
  state.phase = { t: "end" };
  log(state, `${p.name} est relégué (${why}).`, "jail");
}

function land(state: GameState, player: PlayerId, context: RentContext) {
  const p = state.players[player];
  const space = BOARD[p.position];
  state.phase = afterLanding(state);
  log(state, `${p.name} arrive sur ${space.name}.`, "move");

  if (isProperty(space)) {
    const holding = state.holdings[p.position];
    if (holding.owner === null) {
      if (p.cash >= space.price) state.phase = { t: "buy", space: p.position };
      else {
        log(
          state,
          `${p.name} n'a pas les ${money(space.price)} : ${space.name} part aux enchères.`,
          "property",
        );
        startAuction(state, [p.position], afterLanding(state));
      }
      return;
    }
    if (holding.owner === player) return;
    if (holding.mortgaged) {
      log(state, `${space.name} est hypothéqué : aucun loyer.`, "money");
      return;
    }
    let dice = context.dice;
    if (space.kind === "supplier" && dice === null) {
      const a = die(currentRng);
      const b = die(currentRng);
      dice = a + b;
      state.effects.push({ t: "dice", player, dice: [a, b] });
      log(state, `${p.name} lance les dés pour le loyer : ${a} + ${b} = ${dice}.`, "dice");
    }
    const rent = rentFor(state, p.position, { ...context, dice });
    if (rent <= 0) return;
    const splits = splitRent(state, p.position, player, rent);
    charge(state, {
      from: player,
      splits,
      reason: `loyer de ${space.name} (${money(rent)})`,
      creditor: holding.owner,
      rent: true,
    });
    return;
  }

  switch (space.kind) {
    case "card":
      drawCard(state, player, space.deck);
      return;
    case "tax":
      charge(state, {
        from: player,
        splits: [{ to: "pot", amount: space.amount }],
        reason: space.name,
        creditor: "pot",
      });
      return;
    case "pot": {
      const amount = state.pot;
      if (amount > 0) {
        transfer(state, "pot", player, amount);
        state.effects.push({ t: "pot", player, amount });
        log(state, `${p.name} remporte la cagnotte de la Trêve : ${money(amount)} !`, "money");
      } else log(state, "La cagnotte de la Trêve est vide.", "money");
      return;
    }
    case "gotojail":
      sendToJail(state, player, "case Relégué !");
      return;
    case "jail":
      if (!p.inJail) log(state, `${p.name} est en simple visite.`, "move");
      return;
    case "start":
      return;
  }
}

// ----------------------------------------------------------------------------- cards

function drawCard(state: GameState, player: PlayerId, deck: Deck) {
  const id = state.decks[deck].shift() as string;
  const card = CARD_BY_ID[id];
  const p = state.players[player];
  state.effects.push({ t: "card", player, card: id });
  log(
    state,
    `${p.name} tire une carte ${deck === "mercato" ? "Mercato" : "FIFA"} : « ${card.text} »`,
    "card",
  );
  const effect = card.effect;
  if (effect.t === "keep") p.keepCards.push(id);
  else state.decks[deck].push(id);

  switch (effect.t) {
    case "moveTo":
      moveTo(state, player, effect.space, { dice: null });
      return;
    case "nearestStadium":
      moveTo(state, player, nextOf(STADIUMS, p.position), { dice: null, stadiumDouble: true });
      return;
    case "nearestSupplier":
      moveTo(state, player, nextOf(SUPPLIERS, p.position), { dice: null, supplierTen: true });
      return;
    case "gain":
      transfer(state, "bank", player, effect.amount);
      log(state, `${p.name} reçoit ${money(effect.amount)}.`, "money");
      return;
    case "fine":
      charge(state, {
        from: player,
        splits: [{ to: "pot", amount: effect.amount }],
        reason: `carte ${id}`,
        creditor: "pot",
      });
      return;
    case "keep":
      return;
    case "back":
      moveBy(state, player, -effect.steps, {
        dice: state.lastDice ? state.lastDice[0] + state.lastDice[1] : null,
      });
      return;
    case "jail":
      sendToJail(state, player, `carte ${id}`);
      return;
    case "repairs": {
      const built = buildingsOf(state, player);
      const amount = built.centres * effect.perCentre + built.stadiums * effect.perStadium;
      if (amount === 0) {
        log(state, `${p.name} n'a aucune construction : rien à payer.`, "money");
        return;
      }
      charge(state, {
        from: player,
        splits: [{ to: "pot", amount }],
        reason: `carte ${id} (travaux)`,
        creditor: "pot",
      });
      return;
    }
    case "payEach": {
      const others = activePlayers(state).filter((id2) => id2 !== player);
      // Owed to several players at once: a bankruptcy here is treated as towards the bank (DECISIONS D-004).
      charge(state, {
        from: player,
        splits: others.map((to) => ({ to, amount: effect.amount })),
        reason: `carte ${id}`,
        creditor: "bank",
      });
      return;
    }
    case "collectEach":
      for (const other of activePlayers(state)) {
        if (other !== player)
          charge(state, {
            from: other,
            splits: [{ to: player, amount: effect.amount }],
            reason: `carte ${id}`,
            creditor: player,
          });
      }
      return;
  }
}

function nextOf(spaces: number[], position: number): number {
  return spaces.find((space) => space > position) ?? spaces[0];
}

// ----------------------------------------------------------------------------- auctions

function startAuction(state: GameState, queue: number[], then: ResumePhase) {
  const [space, ...rest] = queue;
  const players = activePlayers(state);
  if (players.length < 2) {
    state.phase = then;
    return;
  }
  // Bidding starts with the player whose turn it is (or the next one still in the game).
  const start = players.find((id) => id >= state.active) ?? players[0];
  const startIndex = players.indexOf(start);
  const bidders = [...players.slice(startIndex), ...players.slice(0, startIndex)];
  state.phase = { t: "auction", space, bidders, turn: 0, high: 0, leader: null, queue: rest, then };
  log(
    state,
    `Enchères ouvertes pour ${BOARD[space].name} (mise de départ ${money(CONFIG.auctionMinBid)}).`,
    "property",
  );
}

export function minimumBid(high: number, leader: PlayerId | null): number {
  return leader === null ? CONFIG.auctionMinBid : high + CONFIG.auctionIncrement;
}

function closeAuctionIfDone(state: GameState) {
  const phase = state.phase;
  if (phase.t !== "auction") return;
  const onlyLeader = phase.leader !== null && phase.bidders.length === 1 && phase.bidders[0] === phase.leader;
  if (!onlyLeader && phase.bidders.length > 0) return;
  const space = BOARD[phase.space];
  if (phase.leader !== null) {
    transfer(state, phase.leader, "bank", phase.high);
    giveProperty(state, phase.space, phase.leader);
    state.players[phase.leader].stats.propertiesBought += 1;
    log(
      state,
      `${state.players[phase.leader].name} remporte ${space.name} pour ${money(phase.high)}.`,
      "property",
    );
  } else log(state, `Personne n'a misé : ${space.name} reste à la banque.`, "property");
  if (phase.queue.length > 0) startAuction(state, phase.queue, phase.then);
  else state.phase = phase.then;
}

// ----------------------------------------------------------------------------- property changes

/** A change of owner wipes every share of the club (§5.4). */
function giveProperty(state: GameState, space: number, to: PlayerId | null) {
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

function addShares(state: GameState, space: number, holder: PlayerId, pct: number) {
  const holding = state.holdings[space];
  if (holding.owner === holder) return; // shares sold back to the owner disappear
  holding.shares[holder] = (holding.shares[holder] ?? 0) + pct;
}

function removeShares(state: GameState, space: number, holder: PlayerId, pct: number) {
  const holding = state.holdings[space];
  const left = (holding.shares[holder] ?? 0) - pct;
  const { [holder]: _removed, ...others } = holding.shares;
  holding.shares = left > 0 ? { ...others, [holder]: left } : others;
}

function sharesOf(state: GameState, player: PlayerId) {
  return state.holdings.flatMap((holding, space) =>
    holding.shares[player] ? [{ space, pct: holding.shares[player] }] : [],
  );
}

/** Receiving a mortgaged property costs its 10 % at once (§3.6). */
function chargeTransferFee(state: GameState, space: number, receiver: PlayerId) {
  const fee = transferFee(space);
  charge(state, {
    from: receiver,
    splits: [{ to: "bank", amount: fee }],
    reason: `10 % de l'hypothèque de ${BOARD[space].name}`,
    creditor: "bank",
  });
}

/** Sells every building of a player back to the bank at half price (bankruptcy). */
function liquidateBuildings(state: GameState, player: PlayerId, refund: boolean) {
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

// ----------------------------------------------------------------------------- turns

function beginTurn(state: GameState) {
  state.phase = { t: "roll" };
  state.doubles = 0;
  state.rollAgain = false;
  state.lastDice = null;
  const player = state.active;
  for (const loan of state.loans.filter((l) => l.borrower === player && l.turnsLeft <= 0)) {
    log(
      state,
      `Échéance du prêt de ${state.players[loan.lender].name} : ${money(loan.due)} à rembourser.`,
      "loan",
    );
    charge(state, {
      from: player,
      splits: [{ to: loan.lender, amount: loan.due }],
      reason: `remboursement du prêt n° ${loan.id}`,
      loanId: loan.id,
      creditor: loan.lender,
    });
  }
}

function advance(state: GameState) {
  const ids = activePlayers(state);
  const next = ids.find((id) => id > state.active) ?? ids[0];
  if (next <= state.active) state.turn += 1;
  state.active = next;
  if (state.turn > CONFIG.maxTurns) {
    const winner = [...ids].sort((a, b) => netWorth(state, b) - netWorth(state, a))[0];
    state.phase = { t: "over", winner, reason: "turns" };
    log(
      state,
      `Limite de ${CONFIG.maxTurns} tours atteinte : ${state.players[winner].name}, le plus riche, l'emporte.`,
      "info",
    );
    return;
  }
  log(state, `Au tour de ${state.players[next].name}.`, "info");
  beginTurn(state);
}

function rollDice(state: GameState, rng: Rng): [number, number] {
  const dice: [number, number] = [die(rng), die(rng)];
  state.lastDice = dice;
  state.effects.push({ t: "dice", player: state.active, dice });
  return dice;
}

function roll(state: GameState, rng: Rng) {
  const p = state.players[state.active];
  const [a, b] = rollDice(state, rng);
  const total = a + b;
  const double = a === b;
  log(state, `${p.name} lance ${a} + ${b} = ${total}${double ? " (double !)" : ""}.`, "dice");

  if (p.inJail) {
    if (double) {
      p.inJail = false;
      p.jailTurns = 0;
      log(state, `${p.name} sort de la Relégation grâce au double, sans rejouer.`, "jail");
      state.rollAgain = false;
      moveBy(state, state.active, total, { dice: total });
      return;
    }
    p.jailTurns += 1;
    if (p.jailTurns >= CONFIG.maxJailTurns) {
      p.inJail = false;
      p.jailTurns = 0;
      log(
        state,
        `${p.name} a passé ${CONFIG.maxJailTurns} tours en Relégation : il paie ${money(CONFIG.jailFine)} et avance.`,
        "jail",
      );
      state.rollAgain = false;
      state.phase = { t: "move", steps: total, dice: total };
      charge(state, {
        from: state.active,
        splits: [{ to: "pot", amount: CONFIG.jailFine }],
        reason: "sortie de Relégation",
        creditor: "pot",
      });
      return;
    }
    log(
      state,
      `Pas de double : ${p.name} reste en Relégation (${p.jailTurns}/${CONFIG.maxJailTurns}).`,
      "jail",
    );
    state.phase = { t: "end" };
    return;
  }

  if (double) {
    state.doubles += 1;
    if (state.doubles === 3) {
      sendToJail(state, state.active, "trois doubles de suite");
      return;
    }
  }
  state.rollAgain = double;
  moveBy(state, state.active, total, { dice: total });
}

// ----------------------------------------------------------------------------- bankruptcy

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

// ----------------------------------------------------------------------------- offers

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

// ----------------------------------------------------------------------------- the reducer

function needManager(state: GameState): PlayerId {
  const who = manager(state);
  if (who === null) fail("Ce n'est pas le moment.");
  return who;
}

function needPhase(state: GameState, t: GameState["phase"]["t"]) {
  if (state.offer) fail("Une proposition attend une réponse.");
  if (state.phase.t !== t) fail("Ce n'est pas le moment.");
}

export function apply(previous: GameState, action: Action, rng: Rng): GameState {
  if (previous.phase.t === "over") fail("La partie est terminée.");
  // Log entries are never modified once written: the new state shares them instead of copying them.
  const { log: entries, ...rest } = previous;
  const state: GameState = { ...structuredClone(rest), log: entries.slice() };
  state.effects = [];
  currentRng = rng;
  play(state, action, rng);
  settle(state);
  // The journal keeps the latest entries: enough to read back a game, light enough to save often.
  if (state.log.length > LOG_LIMIT) state.log = state.log.slice(-LOG_LIMIT);
  return state;
}

function play(state: GameState, action: Action, rng: Rng) {
  const me = state.players[state.active];
  switch (action.t) {
    case "roll":
      needPhase(state, "roll");
      roll(state, rng);
      return;

    case "payJail":
      needPhase(state, "roll");
      if (!me.inJail) fail("Tu n'es pas en Relégation.");
      if (me.cash < CONFIG.jailFine) fail(`Il faut ${money(CONFIG.jailFine)} en liquide.`);
      transfer(state, state.active, "pot", CONFIG.jailFine);
      me.inJail = false;
      me.jailTurns = 0;
      log(state, `${me.name} paie ${money(CONFIG.jailFine)} et quitte la Relégation.`, "jail");
      return;

    case "useCard": {
      needPhase(state, "roll");
      if (!me.inJail) fail("Tu n'es pas en Relégation.");
      const card = me.keepCards.shift();
      if (!card) fail("Tu n'as pas de carte Remontée directe.");
      state.decks[CARD_BY_ID[card].deck].push(card);
      me.inJail = false;
      me.jailTurns = 0;
      log(state, `${me.name} utilise sa carte Remontée directe et quitte la Relégation.`, "jail");
      return;
    }

    case "buy": {
      needPhase(state, "buy");
      const space = (state.phase as { space: number }).space;
      const s = BOARD[space];
      if (!isProperty(s)) fail("Rien à acheter.");
      if (me.cash < s.price) fail(`Il faut ${money(s.price)}.`);
      transfer(state, state.active, "bank", s.price);
      giveProperty(state, space, state.active);
      me.stats.propertiesBought += 1;
      log(state, `${me.name} achète ${s.name} pour ${money(s.price)}.`, "property");
      state.phase = afterLanding(state);
      return;
    }

    case "decline": {
      needPhase(state, "buy");
      const space = (state.phase as { space: number }).space;
      log(state, `${me.name} ne l'achète pas : ${BOARD[space].name} part aux enchères.`, "property");
      startAuction(state, [space], afterLanding(state));
      return;
    }

    case "bid": {
      needPhase(state, "auction");
      const phase = state.phase as Extract<GameState["phase"], { t: "auction" }>;
      if (phase.bidders[phase.turn] !== action.player) fail("Ce n'est pas ton tour d'enchérir.");
      const min = minimumBid(phase.high, phase.leader);
      if (!Number.isInteger(action.amount) || action.amount < min)
        fail(`La mise minimale est de ${money(min)}.`);
      if (action.amount > state.players[action.player].cash) fail("On ne mise pas plus que son liquide.");
      phase.high = action.amount;
      phase.leader = action.player;
      phase.turn = (phase.turn + 1) % phase.bidders.length;
      log(state, `${state.players[action.player].name} mise ${money(action.amount)}.`, "property");
      closeAuctionIfDone(state);
      return;
    }

    case "pass": {
      needPhase(state, "auction");
      const phase = state.phase as Extract<GameState["phase"], { t: "auction" }>;
      if (phase.bidders[phase.turn] !== action.player) fail("Ce n'est pas ton tour d'enchérir.");
      phase.bidders.splice(phase.turn, 1);
      if (phase.bidders.length > 0) phase.turn %= phase.bidders.length;
      log(state, `${state.players[action.player].name} passe.`, "property");
      closeAuctionIfDone(state);
      return;
    }

    case "endTurn":
      needPhase(state, "end");
      for (const loan of state.loans) if (loan.borrower === state.active) loan.turnsLeft -= 1;
      advance(state);
      return;

    case "build": {
      const who = needManager(state);
      const error = buildError(state, who, action.space);
      if (error) fail(error);
      const s = BOARD[action.space] as Extract<(typeof BOARD)[number], { kind: "club" }>;
      const holding = state.holdings[action.space];
      transfer(state, who, "bank", s.build);
      if (holding.level === 4) {
        state.stock.centres += 4;
        state.stock.stadiums -= 1;
        holding.level = 5;
        log(
          state,
          `${state.players[who].name} construit un Stade nouvelle génération à ${s.name} (${money(s.build)}).`,
          "build",
        );
      } else {
        state.stock.centres -= 1;
        holding.level += 1;
        log(
          state,
          `${state.players[who].name} construit un Centre d'entraînement à ${s.name} (${money(s.build)}).`,
          "build",
        );
      }
      return;
    }

    case "sell": {
      const who = needManager(state);
      const error = sellError(state, who, action.space);
      if (error) fail(error);
      const s = BOARD[action.space] as Extract<(typeof BOARD)[number], { kind: "club" }>;
      const holding = state.holdings[action.space];
      const half = s.build / 2;
      if (holding.level === 5) {
        // The stadium becomes 4 centres if the stock allows it, otherwise only what the stock allows.
        const back = Math.min(4, state.stock.centres);
        state.stock.stadiums += 1;
        state.stock.centres -= back;
        holding.level = back;
        const refund = half * (1 + (4 - back));
        transfer(state, "bank", who, refund);
        log(
          state,
          `${state.players[who].name} revend le Stade nouvelle génération de ${s.name}${back < 4 ? ` (stock : ${back} Centre(s) seulement)` : ""} : +${money(refund)}.`,
          "build",
        );
      } else {
        holding.level -= 1;
        state.stock.centres += 1;
        transfer(state, "bank", who, half);
        log(
          state,
          `${state.players[who].name} revend un Centre d'entraînement de ${s.name} : +${money(half)}.`,
          "build",
        );
      }
      return;
    }

    case "mortgage": {
      const who = needManager(state);
      const error = mortgageError(state, who, action.space);
      if (error) fail(error);
      const s = BOARD[action.space];
      if (!isProperty(s)) fail("Impossible.");
      state.holdings[action.space].mortgaged = true;
      transfer(state, "bank", who, s.mortgage);
      log(state, `${state.players[who].name} hypothèque ${s.name} : +${money(s.mortgage)}.`, "property");
      return;
    }

    case "unmortgage": {
      const who = needManager(state);
      const error = unmortgageError(state, who, action.space);
      if (error) fail(error);
      const cost = unmortgageCost(action.space);
      state.holdings[action.space].mortgaged = false;
      transfer(state, who, "bank", cost);
      log(
        state,
        `${state.players[who].name} lève l'hypothèque de ${BOARD[action.space].name} : −${money(cost)}.`,
        "property",
      );
      return;
    }

    case "bankrupt": {
      if (state.phase.t !== "debt" || state.offer) fail("Ce n'est pas le moment.");
      bankrupt(state, state.obligations[0].from);
      return;
    }

    case "propose":
      if (state.offer) fail("Une proposition attend déjà une réponse.");
      checkOffer(state, action.offer);
      state.offer = structuredClone(action.offer);
      return;

    case "accept": {
      const offer = state.offer;
      if (!offer) fail("Aucune proposition.");
      state.offer = null;
      checkOffer(state, offer);
      acceptOffer(state, offer);
      return;
    }

    case "refuse":
    case "cancelOffer": {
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

    case "repayLoan": {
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
  }
}

/** Runs everything that follows on its own: payments, the end of a debt, pending moves, turn passing. */
function settle(state: GameState) {
  for (let guard = 0; guard < 100; guard += 1) {
    drain(state);
    if (activePlayers(state).length <= 1) {
      const winner = activePlayers(state)[0];
      state.phase = { t: "over", winner, reason: "last" };
      state.obligations = [];
      state.offer = null;
      log(state, `${state.players[winner].name} remporte la partie !`, "info");
      return;
    }
    if (state.obligations.length > 0) {
      if (state.phase.t !== "debt") {
        state.resume = state.phase.t === "over" ? null : state.phase;
        state.phase = { t: "debt" };
        const next = state.obligations[0];
        log(
          state,
          `${state.players[next.from].name} doit ${money(amountPaid(next.splits))} et n'a que ${money(state.players[next.from].cash)} : mode dette.`,
          "bankrupt",
        );
      }
      return;
    }
    if (state.phase.t === "debt") {
      if (state.pendingAuction) {
        const { queue, then } = state.pendingAuction;
        delete state.pendingAuction;
        startAuction(state, queue, then);
      } else {
        state.phase = state.resume ?? { t: "end" };
      }
      state.resume = null;
      continue;
    }
    if (state.offer) return;
    if (state.players[state.active].bankrupt && state.phase.t !== "auction") {
      advance(state);
      continue;
    }
    if (state.phase.t === "move") {
      const { steps, dice } = state.phase;
      moveBy(state, state.active, steps, { dice });
      continue;
    }
    return;
  }
}
