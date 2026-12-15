/** Turns: the start of a turn, the dice, passing to the next player, and what follows on its own. */
import { CARD_BY_ID, CONFIG } from "./data";
import { needPhase } from "./guards";
import { startAuction } from "./auction";
import { fail, log, money } from "./journal";
import { charge, drain, transfer } from "./money";
import { moveBy, sendToJail } from "./landing";
import { die } from "./rng";
import { activePlayers, amountPaid, netWorth } from "./rules";
import type { GameState, Rng } from "./types";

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
      moveBy(state, rng, state.active, total, { dice: total });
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
  moveBy(state, rng, state.active, total, { dice: total });
}

/** Runs everything that follows on its own: payments, the end of a debt, pending moves, turn passing. */
export function settle(state: GameState, rng: Rng) {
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
      moveBy(state, rng, state.active, steps, { dice });
      continue;
    }
    return;
  }
}

// ----------------------------------------------------------------------------- actions

export function rollAction(state: GameState, rng: Rng) {
  needPhase(state, "roll");
  roll(state, rng);
}

export function payJail(state: GameState) {
  const me = state.players[state.active];
  needPhase(state, "roll");
  if (!me.inJail) fail("Tu n'es pas en Relégation.");
  if (me.cash < CONFIG.jailFine) fail(`Il faut ${money(CONFIG.jailFine)} en liquide.`);
  transfer(state, state.active, "pot", CONFIG.jailFine);
  me.inJail = false;
  me.jailTurns = 0;
  log(state, `${me.name} paie ${money(CONFIG.jailFine)} et quitte la Relégation.`, "jail");
}

export function useKeepCard(state: GameState) {
  const me = state.players[state.active];
  needPhase(state, "roll");
  if (!me.inJail) fail("Tu n'es pas en Relégation.");
  const card = me.keepCards.shift();
  if (!card) fail("Tu n'as pas de carte Remontée directe.");
  state.decks[CARD_BY_ID[card].deck].push(card);
  me.inJail = false;
  me.jailTurns = 0;
  log(state, `${me.name} utilise sa carte Remontée directe et quitte la Relégation.`, "jail");
}

export function endTurn(state: GameState) {
  needPhase(state, "end");
  for (const loan of state.loans) if (loan.borrower === state.active) loan.turnsLeft -= 1;
  advance(state);
}
