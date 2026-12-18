import type { Deck } from "./data";

export type PlayerId = number;
/** Who money goes to or comes from: a player, the bank, or the Trêve Internationale pot. */
export type Party = PlayerId | "bank" | "pot";

export type AiLevel = "facile" | "moyen" | "difficile" | "expert";

/** A computer player: its level, the character drawn for it at the start, and when it last proposed. */
export interface AiProfile {
  level: AiLevel;
  /** Characters between 0 and 1: risk taking, hunger for leagues and buildings, closeness with money. */
  boldness: number;
  greed: number;
  thrift: number;
  /** Turn of its last proposal, so that it never floods the table. */
  lastProposal: number;
  /** Proposals made during that turn: each new one concedes a little more (absent in older saves). */
  proposals?: number;
}

export interface Player {
  id: PlayerId;
  name: string;
  colour: string;
  cash: number;
  position: number;
  inJail: boolean;
  /** Turns already spent in Relégation without getting out (0, 1, 2). */
  jailTurns: number;
  /** "Remontée directe" cards held (card ids). */
  keepCards: string[];
  bankrupt: boolean;
  /** Played by the computer (absent for a human, and in games saved before the computer players). */
  ai?: AiProfile;
  /** Order of elimination: 1 for the first player out. */
  eliminatedRank: number | null;
  stats: { maxCash: number; rentReceived: number; propertiesBought: number };
}

export interface Holding {
  owner: PlayerId | null;
  /** 0 bare, 1–4 training centres, 5 new-generation stadium (clubs only). */
  level: number;
  mortgaged: boolean;
  /** Shareholder → percentage (clubs only). */
  shares: Record<PlayerId, number>;
}

export interface Loan {
  id: number;
  lender: PlayerId;
  borrower: PlayerId;
  principal: number;
  rate: number;
  /** Total to repay, interest included. */
  due: number;
  turnsLeft: number;
}

/** One payment to make: the payer, and how the amount is split between the receivers. */
export interface Obligation {
  from: PlayerId;
  splits: { to: Party; amount: number }[];
  reason: string;
  /** When paying a matured loan, the loan it settles. */
  loanId?: number;
  /** Creditor of a bankruptcy caused by this payment. */
  creditor: Party;
  /** A rent: counted in the receivers' statistics once paid. */
  rent?: boolean;
}

type Phase =
  | { t: "roll" }
  | { t: "buy"; space: number }
  | {
      t: "auction";
      space: number;
      /** Still bidding, in turn order. */
      bidders: PlayerId[];
      /** Index in bidders of the one whose turn it is. */
      turn: number;
      high: number;
      leader: PlayerId | null;
      /** Properties still to auction after this one (bankruptcy towards the bank). */
      queue: number[];
      /** Phase once the auctions are over. */
      then: ResumePhase;
    }
  /** A move still to make once a debt is paid (forced exit from Relégation). */
  | { t: "move"; steps: number; dice: number }
  | { t: "end" }
  | { t: "debt" }
  | { t: "over"; winner: PlayerId; reason: "last" | "turns" };

export type ResumePhase = Exclude<Phase, { t: "debt" } | { t: "over" }>;

export class GameError extends Error {}

export interface Assets {
  cash: number;
  spaces: number[];
  keepCards: string[];
  /** Shares in clubs: space → percentage. */
  shares: { space: number; pct: number }[];
}

export type Offer =
  | { t: "trade"; from: PlayerId; to: PlayerId; give: Assets; get: Assets }
  | {
      t: "loan";
      from: PlayerId;
      to: PlayerId;
      lender: PlayerId;
      borrower: PlayerId;
      amount: number;
      rate: number;
      turns: number;
    }
  | { t: "repay"; from: PlayerId; to: PlayerId; loanId: number; amount: number }
  | { t: "renegotiate"; from: PlayerId; to: PlayerId; loanId: number; due: number; turnsLeft: number }
  | {
      t: "shares";
      from: PlayerId;
      to: PlayerId;
      seller: PlayerId;
      buyer: PlayerId;
      space: number;
      pct: number;
      price: number;
    };

export interface LogEntry {
  turn: number;
  text: string;
  kind:
    | "dice"
    | "move"
    | "money"
    | "property"
    | "card"
    | "jail"
    | "build"
    | "loan"
    | "shares"
    | "trade"
    | "bankrupt"
    | "info";
}

/** What happened during the last action, for the interface to animate (never read by the rules). */
export type Effect =
  | { t: "dice"; player: PlayerId; dice: [number, number] }
  | { t: "move"; player: PlayerId; from: number; to: number; direction: 1 | -1; jump: boolean }
  | { t: "card"; player: PlayerId; card: string }
  | { t: "pot"; player: PlayerId; amount: number };

export interface GameState {
  version: 2;
  players: Player[];
  holdings: Holding[];
  /** Index of the player whose turn it is. */
  active: PlayerId;
  phase: Phase;
  /** Phase to come back to once the debt is paid. */
  resume: ResumePhase | null;
  doubles: number;
  rollAgain: boolean;
  lastDice: [number, number] | null;
  pot: number;
  decks: Record<Deck, string[]>;
  obligations: Obligation[];
  loans: Loan[];
  nextLoanId: number;
  offer: Offer | null;
  stock: { centres: number; stadiums: number };
  turn: number;
  log: LogEntry[];
  effects: Effect[];
  /** Money issued by the bank minus money returned to it: checks that nothing is created or lost. */
  bankIssued: number;
  eliminated: number;
  /** Properties of a player bankrupt towards the bank, auctioned once every payment is settled. */
  pendingAuction?: { queue: number[]; then: ResumePhase };
}

export type Action =
  | { t: "roll" }
  | { t: "payJail" }
  | { t: "useCard" }
  | { t: "buy" }
  | { t: "decline" }
  | { t: "bid"; player: PlayerId; amount: number }
  | { t: "pass"; player: PlayerId }
  | { t: "endTurn" }
  | { t: "build"; space: number }
  | { t: "sell"; space: number }
  | { t: "mortgage"; space: number }
  | { t: "unmortgage"; space: number }
  | { t: "bankrupt" }
  | { t: "propose"; offer: Offer }
  | { t: "accept" }
  | { t: "refuse" }
  | { t: "cancelOffer" }
  | { t: "repayLoan"; loanId: number };

export type Rng = () => number;
