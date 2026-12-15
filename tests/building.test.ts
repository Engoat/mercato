import { describe, expect, it } from "vitest";
import { buildError, mortgageError, unmortgageCost } from "../src/core/rules";
import { act, own, table } from "./helpers";

const ready = () => {
  const s = table();
  own(s, 0, 37, 39); // La Liga, construction 200
  s.phase = { t: "roll" };
  return s;
};

describe("constructions (§3.5)", () => {
  it("refusée sans tout le championnat", () => {
    const s = table();
    own(s, 0, 39);
    expect(buildError(s, 0, 39)).toMatch(/tous les clubs/);
    expect(() => act(s, { t: "build", space: 39 })).toThrow(/tous les clubs/);
  });

  it("refusée si un club du championnat est hypothéqué", () => {
    const s = ready();
    s.holdings[37].mortgaged = true;
    expect(buildError(s, 0, 39)).toMatch(/hypothéqué/);
  });

  it("construction équilibrée, à la construction comme à la revente", () => {
    let s = ready();
    s = act(s, { t: "build", space: 39 });
    expect(() => act(s, { t: "build", space: 39 })).toThrow(/équilibrée/);
    s = act(s, { t: "build", space: 37 });
    s = act(s, { t: "build", space: 39 });
    expect(() => act(s, { t: "sell", space: 37 })).toThrow(/équilibrée/);
    expect(s.players[0].cash).toBe(1500 - 600);
    expect(s.stock.centres).toBe(29);
  });

  it("Stade nouvelle génération : remplace 4 Centres qui retournent au stock", () => {
    let s = ready();
    s.players[0].cash = 5000;
    for (let i = 0; i < 4; i += 1) {
      s = act(s, { t: "build", space: 37 });
      s = act(s, { t: "build", space: 39 });
    }
    expect(s.stock.centres).toBe(24);
    s = act(s, { t: "build", space: 39 });
    expect(s.holdings[39].level).toBe(5);
    expect(s.stock).toEqual({ centres: 28, stadiums: 11 });
    expect(() => act(s, { t: "build", space: 39 })).toThrow(/déjà/);
  });

  it("stock limité : plus de Centre quand il est épuisé", () => {
    const s = ready();
    s.stock.centres = 0;
    expect(buildError(s, 0, 39)).toMatch(/stock/);
    s.stock.centres = 5;
    s.holdings[37].level = 4;
    s.holdings[39].level = 4;
    s.stock.stadiums = 0;
    expect(buildError(s, 0, 39)).toMatch(/Stade nouvelle génération en stock/);
  });

  it("revente à 50 % du coût", () => {
    let s = ready();
    s = act(s, { t: "build", space: 39 });
    s = act(s, { t: "sell", space: 39 });
    expect(s.players[0].cash).toBe(1500 - 200 + 100);
    expect(s.stock.centres).toBe(32);
  });

  it("revendre un SNG le remplace par 4 CE, ou par ce que le stock permet", () => {
    let s = ready();
    s.holdings[37].level = 5;
    s.holdings[39].level = 5;
    s.stock = { centres: 32, stadiums: 10 };
    s = act(s, { t: "sell", space: 39 });
    expect(s.holdings[39].level).toBe(4);
    expect(s.stock).toEqual({ centres: 28, stadiums: 11 });
    expect(s.players[0].cash).toBe(1600);

    s.stock.centres = 2;
    s = act(s, { t: "sell", space: 37 });
    expect(s.holdings[37].level).toBe(2);
    expect(s.stock).toEqual({ centres: 0, stadiums: 12 });
    expect(s.players[0].cash).toBe(1600 + 300);
  });

  it("pas de construction sur un stade ni un équipementier", () => {
    const s = table();
    own(s, 0, 5, 15, 25, 35, 12, 28);
    expect(buildError(s, 0, 5)).toMatch(/club/);
    expect(buildError(s, 0, 12)).toMatch(/club/);
  });
});

describe("hypothèques (§3.6)", () => {
  it("seulement sans construction dans le championnat, levée à + 10 % arrondi au supérieur", () => {
    let s = ready();
    s = act(s, { t: "build", space: 39 });
    expect(mortgageError(s, 0, 37)).toMatch(/constructions/);
    s = act(s, { t: "sell", space: 39 });
    s = act(s, { t: "mortgage", space: 37 });
    expect(s.players[0].cash).toBe(1400 + 175);
    expect(unmortgageCost(37)).toBe(175 + 18);
    s = act(s, { t: "unmortgage", space: 37 });
    expect(s.players[0].cash).toBe(1400 + 175 - 193);
    expect(s.holdings[37].mortgaged).toBe(false);
  });
});
