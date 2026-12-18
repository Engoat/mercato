/**
 * What a computer player is made of: its level (how deep and how clearly it reasons), its character
 * (drawn at the start of the game) and the chance that colours every decision.
 *
 * Levels differ by the quality of the reasoning, not by cheating: how far ahead it counts rents, how
 * well it perceives the value of each space, whether it reads its opponents (their leagues, their
 * cash, who leads), whether it watches the common stock of buildings, how hard it negotiates.
 */
import type { AiLevel, AiProfile, GameState, PlayerId, Rng } from "../types";

interface LevelSettings {
  /** Turns of future rents it counts when valuing a property. */
  horizon: number;
  /** Error on the perceived value of each space (0.3 = up to ±30 %), drawn again at each decision. */
  noise: number;
  /** 0 to 1: how much it reads the others (their gains in a deal, their leagues, the leader, the stock). */
  insight: number;
  /** How sharply it prefers the best option among several (higher = more predictable). */
  sharpness: number;
  /** Chance, at the end of a turn, of looking for a deal with someone. */
  initiative: number;
  /** Proposals it may make in one turn, each conceding more than the last. */
  rounds: number;
  /** Chance of a wrong answer on a close call, or of an absent-minded purchase or bid. */
  blunder: number;
  /** How much its character weighs (1 = fully, 0 = not at all). */
  character: number;
}

const LEVELS: Record<AiLevel, LevelSettings> = {
  facile: {
    horizon: 7,
    noise: 0.35,
    insight: 0.1,
    sharpness: 0.6,
    initiative: 0.12,
    rounds: 1,
    blunder: 0.12,
    character: 1,
  },
  moyen: {
    horizon: 11,
    noise: 0.2,
    insight: 0.45,
    sharpness: 1.3,
    initiative: 0.25,
    rounds: 2,
    blunder: 0.05,
    character: 0.8,
  },
  difficile: {
    horizon: 14,
    noise: 0.12,
    insight: 0.75,
    sharpness: 2.5,
    initiative: 0.4,
    rounds: 3,
    blunder: 0.015,
    character: 0.55,
  },
  expert: {
    horizon: 17,
    noise: 0.06,
    insight: 1,
    sharpness: 4,
    initiative: 0.55,
    rounds: 3,
    blunder: 0,
    character: 0.35,
  },
};

/** How a player sees values: what the computer uses for itself, or assumes for someone else. */
export interface Lens {
  /** Turns of future income counted. */
  horizon: number;
  /** Perception factor of each space for this decision. */
  eye: number[];
  /** 0 to 1: the cash it wants to keep aside (low for a bold player). */
  caution: number;
  /** 0 to 1: how dear cash is to it. */
  thrift: number;
  /** 0 to 1: appetite for leagues and buildings. */
  greed: number;
}

/** Everything one decision needs: who decides, with what level, character, eyes and luck. */
export interface Mind {
  state: GameState;
  me: PlayerId;
  profile: AiProfile;
  level: LevelSettings;
  rng: Rng;
  /** Its own way of valuing. */
  lens: Lens;
  /** The way it assumes the others value (neutral character, its own perception). */
  neutral: Lens;
  /** Positions already valued in the current state, by player and lens. */
  memo: Map<string, number>;
}

/** A character trait, pulled towards the neutral 0.5 for the better levels. */
const trait = (value: number, level: LevelSettings) => 0.5 + (value - 0.5) * level.character;

export function makeMind(state: GameState, me: PlayerId, profile: AiProfile, rng: Rng): Mind {
  const level = LEVELS[profile.level];
  const eye = state.holdings.map(() => 1 + (rng() * 2 - 1) * level.noise);
  const horizon = level.horizon * (0.9 + 0.2 * rng());
  return {
    state,
    me,
    profile,
    level,
    rng,
    lens: {
      horizon,
      eye,
      caution: 1 - trait(profile.boldness, level),
      thrift: trait(profile.thrift, level),
      greed: trait(profile.greed, level),
    },
    neutral: { horizon, eye, caution: 0.5, thrift: 0.5, greed: 0.5 },
    memo: new Map(),
  };
}

/** A factor around 1, as wide as the level's noise. */
export const shake = (mind: Mind) => 1 + (mind.rng() * 2 - 1) * mind.level.noise;

/** An item by position, or undefined when there is none (the array types do not say so). */
export const at = <T>(items: T[], index: number): T | undefined => items[index];

export const round10 = (amount: number) => Math.round(amount / 10) * 10;

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** One of the items, the better scores being likelier; the best one is not always the winner. */
export function weighted<T>(items: T[], score: (item: T) => number, mind: Mind): T | undefined {
  if (!items.length) return undefined;
  const scores = items.map(score);
  const lowest = Math.min(...scores);
  const spread = Math.max(...scores) - lowest || 1;
  const weights = scores.map((value) => (1 + (9 * (value - lowest)) / spread) ** mind.level.sharpness);
  let draw = mind.rng() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let index = 0; index < items.length; index += 1) {
    draw -= weights[index];
    if (draw <= 0) return items[index];
  }
  return at(items, items.length - 1);
}
