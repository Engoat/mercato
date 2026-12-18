// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Rng from "../../src/core/rng";
import { useGame } from "../../src/features/game/useGame";
import { stack, table } from "../helpers";

// The dice of the interface always show 1 + 2.
vi.mock("../../src/core/rng", async (importOriginal) => {
  const real = await importOriginal<typeof Rng>();
  return { ...real, randomRng: real.loadedDice(1, 2) };
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("mercato.rapide", "1");
});

describe("carte Chance", () => {
  it("s'affiche avant que son effet ne s'applique", async () => {
    const game = table(2);
    game.players[0].position = 4; // 1 + 2 lands on Mercato (7)
    stack(game, "M16"); // receives 150
    const { result } = renderHook(() => useGame());
    act(() => result.current.resume(game));
    act(() => {
      void result.current.dispatch({ t: "roll" });
    });
    await waitFor(() => expect(result.current.card?.id).toBe("M16"));
    expect(result.current.state?.players[0].cash).toBe(1500);
    act(() => result.current.closeCard());
    await waitFor(() => expect(result.current.state?.players[0].cash).toBe(1650));
  });
});
