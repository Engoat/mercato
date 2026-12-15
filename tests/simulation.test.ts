import { describe, expect, it } from "vitest";
import { botAction } from "../src/engine/bot";
import { CONFIG } from "../src/engine/data";
import { apply, newGame } from "../src/engine/game";
import { seeded } from "../src/engine/rng";
import { GameError, type GameState } from "../src/engine/types";
import { NAMES, moneyInPlay } from "./helpers";

/** Plain checks (an expect per action would dominate the run time); returns the broken rule. */
function brokenInvariant(state: GameState, players: number): string | null {
  if (moneyInPlay(state) - state.bankIssued !== players * CONFIG.startingCash) return "argent créé ou perdu";
  if (state.players.some((player) => player.cash < 0)) return "argent négatif";
  let centres = 0;
  let stadiums = 0;
  for (const holding of state.holdings) {
    if (holding.level === 5) stadiums += 1;
    else centres += holding.level;
    let total = 0;
    for (const pct of Object.values(holding.shares)) total += pct;
    if (total > CONFIG.maxSharesTotal) return "parts au-delà de 49 %";
    if (holding.owner !== null && Object.hasOwn(holding.shares, holding.owner))
      return "parts du propriétaire";
  }
  if (state.stock.centres < 0 || state.stock.stadiums < 0) return "stock négatif";
  if (state.stock.centres + centres !== CONFIG.stockTrainingCentres) return "Centres créés ou perdus";
  if (state.stock.stadiums + stadiums !== CONFIG.stockStadiums) return "Stades créés ou perdus";
  return null;
}

function playOut(seed: number) {
  const rng = seeded(seed);
  const players = 2 + (seed % 5);
  let state = newGame(
    NAMES.slice(0, players).map((name, index) => ({ name, colour: String(index) })),
    rng,
  );
  let actions = 0;
  let refused = 0;
  while (state.phase.t !== "over") {
    const action = botAction(state, rng);
    if (!action) throw new Error(`Bot bloqué en phase ${state.phase.t}`);
    try {
      state = apply(state, action, rng);
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      // A refused proposal is fine (the bot proposes at random); anything else is a bot bug.
      refused += 1;
      if (refused > 10_000) throw new Error(`Trop d'actions refusées : ${String(error)}`);
      continue;
    }
    actions += 1;
    const broken = brokenInvariant(state, players);
    if (broken) throw new Error(`Partie ${seed}, action ${actions} (${action.t}) : ${broken}`);
    if (actions > 400_000) throw new Error("Partie infinie");
  }
  return state;
}

// §7 asks for 200 games. They take about two minutes, so the everyday run (npm test) plays 20 of them
// and the full set runs with npm run test:long, in CI and before a release.
const GAMES = import.meta.env.MODE === "long" ? 200 : 20;

describe(`simulation : ${GAMES} parties automatiques (§7)`, () => {
  it("toutes se terminent, sans qu'aucun invariant ne casse", () => {
    const endings = { last: 0, turns: 0 };
    for (let seed = 1; seed <= GAMES; seed += 1) {
      const state = playOut(seed);
      if (state.phase.t === "over") endings[state.phase.reason] += 1;
      expect(state.turn).toBeLessThanOrEqual(CONFIG.maxTurns + 1);
    }
    expect(endings.last + endings.turns).toBe(GAMES);
  }, 600_000);
});
