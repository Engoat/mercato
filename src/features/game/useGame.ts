import { useCallback, useEffect, useRef, useState } from "react";
import { aiAction } from "../../core/ai";
import { apply, newGame, type Seat } from "../../core/game";
import { randomRng } from "../../core/rng";
import { actor } from "../../core/rules";
import { parseSavedGame } from "../../core/save";
import { GameError, type Action, type Effect, type GameState } from "../../core/types";

const SAVE_KEY = "mercato.partie";

const FAST_KEY = "mercato.rapide";

// The game was called FootPoloy before: a game saved under that name is picked up once.
const OLD_SAVE_KEY = "footpoloy.partie";

export function loadSave(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(OLD_SAVE_KEY);
    return raw ? parseSavedGame(raw) : null;
  } catch {
    return null;
  }
}

function writeSave(state: GameState | null) {
  try {
    if (state) localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    else localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(OLD_SAVE_KEY);
  } catch {
    // private browsing or full storage: the game goes on without saving
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface View {
  /** Pawn positions shown while a move is animated; null once it is over. */
  positions: number[] | null;
  dice: [number, number] | null;
  rolling: boolean;
}

export function useGame() {
  const [state, setState] = useState<GameState | null>(null);
  const [view, setView] = useState<View>({ positions: null, dice: null, rolling: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [card, setCard] = useState<{ id: string; player: number } | null>(null);
  const [fast, setFastState] = useState(() => {
    try {
      return localStorage.getItem(FAST_KEY) === "1";
    } catch {
      return false;
    }
  });
  // The latest state, read by dispatch. It is written together with every setState, not during
  // render: two quick actions must chain on each other, never both start from the same state.
  const stateRef = useRef(state);
  const commit = useCallback((next: GameState | null) => {
    stateRef.current = next;
    setState(next);
  }, []);
  const busyRef = useRef(false);

  const setFast = (value: boolean) => {
    setFastState(value);
    try {
      localStorage.setItem(FAST_KEY, value ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  // A drawn card waits on screen until it is closed; this resolves the wait.
  const cardClosed = useRef<(() => void) | null>(null);
  // Bumped whenever the game on screen is replaced: an animation still running for the old one stops.
  const epoch = useRef(0);

  const closeCard = useCallback(() => {
    setCard(null);
    const resolve = cardClosed.current;
    cardClosed.current = null;
    resolve?.();
  }, []);

  /**
   * Plays the effects of an action in order. A card is shown as soon as it is drawn, before what it
   * does: the pawn waits on the card's space and the money has not moved yet; the rest (a move, a
   * rent, a payment) follows once the card is closed.
   */
  const animate = useCallback(
    async (before: GameState, effects: Effect[], quick: boolean, still: () => boolean) => {
      const positions = before.players.map((player) => player.position);
      for (const effect of effects) {
        if (!still()) return;
        if (effect.t === "dice") {
          if (quick) {
            setView((v) => ({ ...v, dice: effect.dice }));
            continue;
          }
          setView((v) => ({ ...v, rolling: true, dice: effect.dice }));
          await sleep(600);
          setView((v) => ({ ...v, rolling: false }));
        } else if (effect.t === "move") {
          if (quick || effect.jump) {
            positions[effect.player] = effect.to;
            setView((v) => ({ ...v, positions: [...positions] }));
            if (!quick) await sleep(250);
            continue;
          }
          let at = effect.from;
          while (at !== effect.to) {
            at = (at + effect.direction + 40) % 40;
            positions[effect.player] = at;
            setView((v) => ({ ...v, positions: [...positions] }));
            await sleep(110);
          }
          await sleep(120);
        } else if (effect.t === "card") {
          await new Promise<void>((resolve) => {
            cardClosed.current = resolve;
            setCard({ id: effect.card, player: effect.player });
          });
        }
      }
    },
    [],
  );

  const dispatch = useCallback(
    async (action: Action) => {
      const current = stateRef.current;
      if (!current || busyRef.current) return;
      let next: GameState;
      try {
        next = apply(current, action, randomRng);
      } catch (caught) {
        if (caught instanceof GameError) {
          setError(caught.message);
          return;
        }
        throw caught;
      }
      writeSave(next);
      stateRef.current = next;
      const shown = next.effects.some(
        (effect) => effect.t === "card" || (!fast && (effect.t === "dice" || effect.t === "move")),
      );
      if (shown) {
        const run = epoch.current;
        busyRef.current = true;
        setBusy(true);
        await animate(current, next.effects, fast, () => epoch.current === run);
        // the game was left or replaced meanwhile: nothing of this action is shown any more
        if (epoch.current !== run) return;
        busyRef.current = false;
        setBusy(false);
      } else {
        const dice = [...next.effects].reverse().find((effect) => effect.t === "dice");
        if (dice?.t === "dice") setView((v) => ({ ...v, dice: dice.dice }));
      }
      setView((v) => ({ ...v, positions: null, rolling: false }));
      commit(next);
    },
    [animate, commit, fast],
  );

  /** A new game on screen: whatever was still showing for the previous one is dropped. */
  const replace = useCallback(
    (game: GameState | null) => {
      epoch.current += 1;
      busyRef.current = false;
      setBusy(false);
      closeCard();
      commit(game);
    },
    [closeCard, commit],
  );

  // The computer plays whenever the game waits for one of its players, at a pace a human can follow.
  const waitingFor = state && state.phase.t !== "over" ? actor(state) : null;
  const aiTurn = state !== null && waitingFor !== null && Boolean(state.players[waitingFor].ai);
  useEffect(() => {
    if (!aiTurn || busy || card) return;
    const timer = setTimeout(
      () => {
        const current = stateRef.current;
        const action = current && aiAction(current, randomRng);
        if (action) void dispatch(action);
      },
      fast ? 120 : 500 + Math.random() * 900,
    );
    return () => clearTimeout(timer);
  }, [state, aiTurn, busy, card, fast, dispatch]);

  // A card drawn by the computer closes by itself once the table has had time to read it.
  const cardOfAi = card !== null && Boolean(state?.players[card.player].ai);
  useEffect(() => {
    if (!cardOfAi) return;
    const timer = setTimeout(closeCard, fast ? 700 : 2600);
    return () => clearTimeout(timer);
  }, [cardOfAi, card, fast, closeCard]);

  const start = useCallback(
    (seats: Seat[]) => {
      try {
        const game = newGame(seats, randomRng);
        writeSave(game);
        setView({ positions: null, dice: null, rolling: false });
        replace(game);
      } catch (caught) {
        if (caught instanceof GameError) setError(caught.message);
        else throw caught;
      }
    },
    [replace],
  );

  const resume = useCallback(
    (game: GameState) => {
      writeSave(game);
      setView({ positions: null, dice: game.lastDice, rolling: false });
      replace(game);
    },
    [replace],
  );

  const quit = useCallback(() => {
    replace(null);
  }, [replace]);

  const forget = useCallback(() => {
    writeSave(null);
    replace(null);
  }, [replace]);

  return {
    state,
    view,
    busy,
    aiTurn,
    error,
    setError,
    card,
    closeCard,
    fast,
    setFast,
    dispatch,
    start,
    resume,
    quit,
    forget,
  };
}

export type GameApi = ReturnType<typeof useGame>;
