import { describe, expect, it } from "vitest";
import { aiAction } from "../src/core/ai";
import { CONFIG } from "../src/core/data";
import { apply, newGame } from "../src/core/game";
import { seeded } from "../src/core/rng";
import type { AiLevel } from "../src/core/types";
import { NAMES, moneyInPlay } from "./helpers";

const LEVELS: AiLevel[] = ["facile", "moyen", "difficile", "expert"];

describe("joueurs IA", () => {
  it("des IA de tous niveaux terminent leurs parties sans bloquer ni créer d'argent", () => {
    for (let seed = 1; seed <= 4; seed += 1) {
      const rng = seeded(seed);
      const seats = LEVELS.slice(0, 2 + (seed % 3)).map((ai, index) => ({
        name: NAMES[index],
        colour: String(index),
        ai,
      }));
      let state = newGame(seats, rng);
      let actions = 0;
      while (state.phase.t !== "over") {
        const action = aiAction(state, rng);
        if (!action) throw new Error(`IA bloquée en phase ${state.phase.t} (partie ${seed})`);
        state = apply(state, action, rng);
        actions += 1;
        if (actions > 200_000) throw new Error(`Partie ${seed} interminable`);
      }
      expect(moneyInPlay(state) - state.bankIssued).toBe(seats.length * CONFIG.startingCash);
    }
  }, 300_000);
});
