import type { GameState } from "./types";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Reads a saved or exported game. The text comes from outside the game (browser storage, a file
 * chosen by the player), so nothing in it is trusted before it is checked.
 */
export function parseSavedGame(text: string): GameState | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(data) || data.version !== 2) return null;
  if (!Array.isArray(data.players) || !Array.isArray(data.holdings) || !Array.isArray(data.log)) return null;
  return data as unknown as GameState;
}
