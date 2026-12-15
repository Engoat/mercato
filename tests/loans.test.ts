import { describe, expect, it } from "vitest";
import type { GameState, Offer } from "../src/engine/types";
import { act, landOn, own, table } from "./helpers";

const loan = (
  s: GameState,
  amount: number,
  rate: number,
  turns: number,
  lender = 0,
  borrower = 1,
): GameState => {
  s.active = lender;
  s.phase = { t: "roll" };
  const offer: Offer = { t: "loan", from: lender, to: borrower, lender, borrower, amount, rate, turns };
  return act(act(s, { t: "propose", offer }), { t: "accept" });
};

/** Plays a full turn of the active player without moving anywhere costly. */
const pass = (s: GameState): GameState => {
  s.phase = { t: "end" };
  return act(s, { t: "endTurn" });
};

describe("prêts entre joueurs (§4)", () => {
  it("total dû = montant × (1 + taux), arrondi au supérieur, versé tout de suite", () => {
    const s = loan(table(), 333, 15, 3);
    expect(s.loans[0]).toMatchObject({ principal: 333, rate: 15, due: 383, turnsLeft: 3 });
    expect(s.players[0].cash).toBe(1167);
    expect(s.players[1].cash).toBe(1833);
  });

  it("paramètres bornés : taux 0 à 100, durée 1 à 20, montant au plus le liquide du prêteur", () => {
    const s = table();
    s.phase = { t: "roll" };
    const offer = (amount: number, rate: number, turns: number): Offer => ({
      t: "loan",
      from: 0,
      to: 1,
      lender: 0,
      borrower: 1,
      amount,
      rate,
      turns,
    });
    expect(() => act(s, { t: "propose", offer: offer(100, 101, 3) })).toThrow(/taux/);
    expect(() => act(s, { t: "propose", offer: offer(100, 10, 21) })).toThrow(/durée/);
    expect(() => act(s, { t: "propose", offer: offer(1600, 10, 3) })).toThrow(/n'a pas/);
    expect(() => act(s, { t: "propose", offer: offer(0, 10, 3) })).toThrow(/positif/);
  });

  it("décompte à la fin de chaque tour de l'emprunteur, prélèvement au début du tour suivant", () => {
    let s = loan(table(), 100, 10, 2); // due 110
    s = pass(s); // player 0 ends → player 1
    expect(s.active).toBe(1);
    s = pass(s); // end of the borrower's turn: 1 left
    expect(s.loans[0].turnsLeft).toBe(1);
    s = pass(s); // player 2
    s = pass(s); // player 0 → player 1 again
    s = pass(s); // end of borrower's turn: 0 left
    expect(s.loans[0].turnsLeft).toBe(0);
    expect(s.players[1].cash).toBe(1600);
    s = pass(s);
    s = pass(s); // player 1's turn begins: the loan is collected
    expect(s.active).toBe(1);
    expect(s.loans).toHaveLength(0);
    expect(s.players[1].cash).toBe(1490);
    expect(s.players[0].cash).toBe(1510);
  });

  it("échéance sans liquide : mode dette pour rembourser", () => {
    let s = loan(table(), 100, 0, 1);
    s.players[1].cash = 20;
    own(s, 1, 39);
    s = pass(s); // → player 1
    s = pass(s); // end of his turn: 0 left
    s = pass(s);
    s = pass(s);
    expect(s.active).toBe(1);
    expect(s.phase.t).toBe("debt");
    s = act(s, { t: "mortgage", space: 39 });
    expect(s.phase.t).toBe("roll");
    expect(s.players[1].cash).toBe(20 + 200 - 100);
    expect(s.loans).toHaveLength(0);
  });

  it("remboursement anticipé : toujours le total, sauf remise acceptée", () => {
    let s = loan(table(), 200, 50, 5); // due 300
    s.active = 1;
    s.phase = { t: "end" };
    s = act(s, { t: "repayLoan", loanId: 1 });
    expect(s.players[1].cash).toBe(1700 - 300);
    expect(s.players[0].cash).toBe(1300 + 300);

    s = loan(s, 200, 50, 5);
    s.active = 1;
    s.phase = { t: "end" };
    s = act(s, { t: "propose", offer: { t: "repay", from: 1, to: 0, loanId: 2, amount: 220 } });
    s = act(s, { t: "accept" });
    expect(s.loans).toHaveLength(0);
    expect(s.players[0].cash).toBe(1600 - 200 + 220);
  });

  it("renégociation d'un commun accord", () => {
    let s = loan(table(), 200, 10, 2);
    s = act(s, {
      t: "propose",
      offer: { t: "renegotiate", from: 0, to: 1, loanId: 1, due: 250, turnsLeft: 6 },
    });
    s = act(s, { t: "accept" });
    expect(s.loans[0]).toMatchObject({ due: 250, turnsLeft: 6 });
  });

  it("faillite de l'emprunteur : tous ses prêts sont annulés, le prêteur ne récupère rien", () => {
    let s = loan(table(), 300, 20, 5, 0, 1);
    s = loan(s, 100, 0, 5, 2, 1);
    own(s, 2, 37, 39);
    s.holdings[39].level = 5;
    s.players[1].cash = 50;
    s = landOn(s, 1, 39);
    s = act(s, { t: "bankrupt" });
    expect(s.loans).toHaveLength(0);
    expect(s.players[0].cash).toBe(1200);
  });

  it("échéance qui provoque la faillite : le prêteur est le créancier et récupère les actifs", () => {
    let s = loan(table(), 300, 0, 1, 0, 1);
    own(s, 1, 5);
    s.players[1].cash = 10;
    s = pass(s);
    s = pass(s);
    s = pass(s);
    s = pass(s);
    expect(s.phase.t).toBe("debt");
    s = act(s, { t: "bankrupt" });
    expect(s.holdings[5].owner).toBe(0);
    expect(s.players[0].cash).toBe(1200 + 10);
  });

  it("faillite du prêteur : ses créances passent à son créancier (ou s'annulent envers la banque)", () => {
    let s = loan(table(), 300, 0, 5, 1, 2); // player 1 lends to 2
    own(s, 0, 37, 39);
    s.holdings[39].level = 5;
    s.players[1].cash = 10;
    s = landOn(s, 1, 39);
    s = act(s, { t: "bankrupt" });
    expect(s.loans[0]).toMatchObject({ lender: 0, borrower: 2, due: 300 });

    let t = loan(table(), 300, 0, 5, 1, 2);
    t.players[1].cash = 10;
    t = landOn(t, 1, 38); // Salary Cap, 100 to the pot: bankruptcy towards the bank
    t = act(t, { t: "bankrupt" });
    expect(t.loans).toHaveLength(0);
  });
});
