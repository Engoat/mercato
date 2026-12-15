/** Pawns moving round the board, and what each space does to whoever stops on it (cards included). */
import { BOARD, CARD_BY_ID, CONFIG, type Deck, JAIL, STADIUMS, SUPPLIERS, isProperty } from "./data";
import { startAuction } from "./auction";
import { log, money } from "./journal";
import { charge, transfer } from "./money";
import { die } from "./rng";
import { activePlayers, buildingsOf, rentFor, splitRent, type RentContext } from "./rules";
import type { GameState, PlayerId, ResumePhase, Rng } from "./types";

export function afterLanding(state: GameState): ResumePhase {
  return state.rollAgain ? { t: "roll" } : { t: "end" };
}

export function moveBy(state: GameState, rng: Rng, player: PlayerId, steps: number, context: RentContext) {
  const p = state.players[player];
  const from = p.position;
  const to = (((from + steps) % 40) + 40) % 40;
  p.position = to;
  state.effects.push({ t: "move", player, from, to, direction: steps >= 0 ? 1 : -1, jump: false });
  if (steps > 0 && from + steps >= 40) {
    transfer(state, "bank", player, CONFIG.tvRights);
    log(state, `${p.name} touche les Droits TV : ${money(CONFIG.tvRights)}.`, "money");
  }
  land(state, rng, player, context);
}

function moveTo(state: GameState, rng: Rng, player: PlayerId, target: number, context: RentContext) {
  const steps = (target - state.players[player].position + 40) % 40;
  moveBy(state, rng, player, steps === 0 ? 40 : steps, context);
}

export function sendToJail(state: GameState, player: PlayerId, why: string) {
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

function land(state: GameState, rng: Rng, player: PlayerId, context: RentContext) {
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
      const a = die(rng);
      const b = die(rng);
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
      drawCard(state, rng, player, space.deck);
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

function drawCard(state: GameState, rng: Rng, player: PlayerId, deck: Deck) {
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
      moveTo(state, rng, player, effect.space, { dice: null });
      return;
    case "nearestStadium":
      moveTo(state, rng, player, nextOf(STADIUMS, p.position), { dice: null, stadiumDouble: true });
      return;
    case "nearestSupplier":
      moveTo(state, rng, player, nextOf(SUPPLIERS, p.position), { dice: null, supplierTen: true });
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
      moveBy(state, rng, player, -effect.steps, {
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
