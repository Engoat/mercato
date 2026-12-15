import { describe, expect, it } from "vitest";
import { loadedDice } from "../src/core/rng";
import type { GameState } from "../src/core/types";
import { act, landOn, table } from "./helpers";

const jailed = (): GameState => {
  const s = table();
  s.players[0].position = 10;
  s.players[0].inJail = true;
  s.phase = { t: "roll" };
  return s;
};

describe("Relégation (§3.8)", () => {
  it("case Relégué ! : direction la case 10 sans toucher les Droits TV", () => {
    const s = landOn(table(), 0, 30);
    expect(s.players[0]).toMatchObject({ position: 10, inJail: true, cash: 1500 });
    expect(s.phase.t).toBe("end");
  });

  it("trois doubles de suite : relégué sans résoudre la troisième case", () => {
    let s = table();
    s.doubles = 2; // two doubles already this turn
    s = act(s, { t: "roll" }, loadedDice(2, 2));
    expect(s.players[0]).toMatchObject({ position: 10, inJail: true });
    expect(s.phase.t).toBe("end");
    expect(s.rollAgain).toBe(false);
  });

  it("un double rejoue, hors Relégation", () => {
    const s = landOn(table(), 0, 9, [3, 3]);
    expect(s.rollAgain).toBe(true);
    expect(s.phase).toMatchObject({ t: "buy" });
    const after = act(s, { t: "buy" });
    expect(after.phase.t).toBe("roll");
  });

  it("simple visite sur la case 10", () => {
    const s = landOn(table(), 0, 10);
    expect(s.players[0].inJail).toBe(false);
  });

  it("sortie par un double : on avance du total, sans rejouer", () => {
    const s = act(jailed(), { t: "roll" }, loadedDice(4, 4));
    expect(s.players[0]).toMatchObject({ inJail: false, position: 18 });
    expect(s.rollAgain).toBe(false);
    expect(s.phase).toMatchObject({ t: "buy", space: 18 });
    expect(act(s, { t: "buy" }).phase.t).toBe("end");
  });

  it("payer 50 avant de lancer, vers la cagnotte, puis jouer normalement", () => {
    let s = act(jailed(), { t: "payJail" });
    expect(s.players[0]).toMatchObject({ inJail: false, cash: 1450 });
    expect(s.pot).toBe(50);
    s = act(s, { t: "roll" }, loadedDice(1, 2));
    expect(s.players[0].position).toBe(13);
  });

  it("sortie forcée au troisième tour sans double : paie 50 et avance du total", () => {
    let s = jailed();
    s = act(s, { t: "roll" }, loadedDice(1, 2));
    expect(s.players[0]).toMatchObject({ inJail: true, jailTurns: 1, position: 10 });
    s.phase = { t: "roll" };
    s = act(s, { t: "roll" }, loadedDice(1, 2));
    s.phase = { t: "roll" };
    s = act(s, { t: "roll" }, loadedDice(1, 3));
    expect(s.players[0]).toMatchObject({ inJail: false, position: 14, cash: 1450 });
    expect(s.pot).toBe(50);
  });

  it("sortie forcée sans liquide : mode dette, puis le pion avance", () => {
    let s = jailed();
    s.players[0].jailTurns = 2;
    s.players[0].cash = 20;
    s.holdings[39].owner = 0;
    s = act(s, { t: "roll" }, loadedDice(1, 3));
    expect(s.phase.t).toBe("debt");
    expect(s.players[0].position).toBe(10);
    s = act(s, { t: "mortgage", space: 39 });
    expect(s.players[0].position).toBe(14);
    expect(s.players[0].cash).toBe(170);
  });

  it("carte Remontée directe : sortie gratuite, la carte retourne sous son paquet", () => {
    let s = jailed();
    s.players[0].keepCards = ["F5"];
    s.decks.fifa = s.decks.fifa.filter((id) => id !== "F5");
    s = act(s, { t: "useCard" });
    expect(s.players[0]).toMatchObject({ inJail: false, keepCards: [] });
    expect(s.decks.fifa.at(-1)).toBe("F5");
  });
});
