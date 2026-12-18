/** A new table: seats checked, order of play rolled, decks shuffled. */
import { BOARD, CARDS, CONFIG } from "./data";
import { fail, log, money } from "./journal";
import { die, shuffle } from "./rng";
import type { AiLevel, GameState, LogEntry, Rng } from "./types";

export interface Seat {
  name: string;
  colour: string;
  /** A computer player. */
  ai?: AiLevel;
}

/** The character of a computer player, drawn once; nothing for a human. */
function aiFields(level: AiLevel | undefined, rng: Rng) {
  if (!level) return {};
  return { ai: { level, boldness: rng(), greed: rng(), thrift: rng(), lastProposal: 0 } };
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
      ...aiFields(seats[seat].ai, rng),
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
