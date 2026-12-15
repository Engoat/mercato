/**
 * Everything printed on the board and on the cards, exactly as validated in PROMPT_FOOTPOLOY.md
 * (§1 board, §1.4 constants, §2 cards). Amounts in M€, integers.
 */

export const CONFIG = {
  startingCash: 1500,
  tvRights: 200,
  stockTrainingCentres: 32,
  stockStadiums: 12,
  unmortgageRate: 0.1, // rounded up
  buildingResale: 0.5,
  jailFine: 50,
  maxJailTurns: 3,
  maxSharesTotal: 49,
  auctionMinBid: 10,
  auctionIncrement: 10,
  stadiumRents: [0, 25, 50, 100, 200],
  supplierFactor: { one: 4, both: 10 },
  minPlayers: 2,
  maxPlayers: 6,
  maxLoanRate: 100,
  maxLoanTurns: 20,
  /** Safety net for automatic games: after this many turns the richest player wins. */
  maxTurns: 1000,
} as const;

export type GroupId =
  "saudi" | "eredivisie" | "portugal" | "ligue1" | "bundesliga" | "seriea" | "premier" | "laliga";

export const GROUPS: Record<GroupId, { league: string; colour: string; hex: string }> = {
  saudi: { league: "Saudi Pro League", colour: "Marron", hex: "#8B5A2B" },
  eredivisie: { league: "Eredivisie", colour: "Bleu clair", hex: "#7EC8E3" },
  portugal: { league: "Liga Portugal", colour: "Rose", hex: "#E75480" },
  ligue1: { league: "Ligue 1", colour: "Orange", hex: "#F28C28" },
  bundesliga: { league: "Bundesliga", colour: "Rouge", hex: "#D62828" },
  seriea: { league: "Serie A", colour: "Jaune", hex: "#F5C518" },
  premier: { league: "Premier League", colour: "Vert", hex: "#2E8B57" },
  laliga: { league: "La Liga", colour: "Bleu foncé", hex: "#1D3557" },
};

export type Deck = "mercato" | "fifa";

export type Space =
  | { kind: "start"; name: string }
  | {
      kind: "club";
      name: string;
      group: GroupId;
      price: number;
      /** bare, 1, 2, 3, 4 training centres, new-generation stadium */
      rents: [number, number, number, number, number, number];
      build: number;
      mortgage: number;
    }
  | { kind: "stadium"; name: string; price: number; mortgage: number }
  | { kind: "supplier"; name: string; price: number; mortgage: number }
  | { kind: "card"; name: string; deck: Deck }
  | { kind: "tax"; name: string; amount: number }
  | { kind: "jail"; name: string }
  | { kind: "pot"; name: string }
  | { kind: "gotojail"; name: string };

export type PropertySpace = Extract<Space, { kind: "club" | "stadium" | "supplier" }>;

const club = (
  name: string,
  group: GroupId,
  price: number,
  rents: [number, number, number, number, number, number],
  build: number,
  mortgage: number,
): Space => ({ kind: "club", name, group, price, rents, build, mortgage });
const stadium = (name: string): Space => ({ kind: "stadium", name, price: 200, mortgage: 100 });
const supplier = (name: string): Space => ({ kind: "supplier", name, price: 150, mortgage: 75 });
const mercato: Space = { kind: "card", name: "Mercato", deck: "mercato" };
const fifa: Space = { kind: "card", name: "FIFA", deck: "fifa" };

export const BOARD: Space[] = [
  { kind: "start", name: "Droits TV" },
  club("Al Nassr", "saudi", 60, [2, 10, 30, 90, 160, 250], 50, 30),
  fifa,
  club("Al Hilal", "saudi", 60, [4, 20, 60, 180, 320, 450], 50, 30),
  { kind: "tax", name: "Fair-Play Financier", amount: 200 },
  stadium("Santiago Bernabéu"),
  club("PSV", "eredivisie", 100, [6, 30, 90, 270, 400, 550], 50, 50),
  mercato,
  club("Ajax", "eredivisie", 100, [6, 30, 90, 270, 400, 550], 50, 50),
  club("Feyenoord", "eredivisie", 120, [8, 40, 100, 300, 450, 600], 50, 60),
  { kind: "jail", name: "Relégation" },
  club("Sporting CP", "portugal", 140, [10, 50, 150, 450, 625, 750], 100, 70),
  supplier("Nike"),
  club("Benfica", "portugal", 140, [10, 50, 150, 450, 625, 750], 100, 70),
  club("Porto", "portugal", 160, [12, 60, 180, 500, 700, 900], 100, 80),
  stadium("Wembley"),
  club("Lyon", "ligue1", 180, [14, 70, 200, 550, 750, 950], 100, 90),
  fifa,
  club("Marseille", "ligue1", 180, [14, 70, 200, 550, 750, 950], 100, 90),
  club("PSG", "ligue1", 200, [16, 80, 220, 600, 800, 1000], 100, 100),
  { kind: "pot", name: "Trêve Internationale" },
  club("Dortmund", "bundesliga", 220, [18, 90, 250, 700, 875, 1050], 150, 110),
  mercato,
  club("Leverkusen", "bundesliga", 220, [18, 90, 250, 700, 875, 1050], 150, 110),
  club("Bayern Munich", "bundesliga", 240, [20, 100, 300, 750, 925, 1100], 150, 120),
  stadium("San Siro"),
  club("AC Milan", "seriea", 260, [22, 110, 330, 800, 975, 1150], 150, 130),
  club("Inter", "seriea", 260, [22, 110, 330, 800, 975, 1150], 150, 130),
  supplier("Adidas"),
  club("Juventus", "seriea", 280, [24, 120, 360, 850, 1025, 1200], 150, 140),
  { kind: "gotojail", name: "Relégué !" },
  club("Liverpool", "premier", 300, [26, 130, 390, 900, 1100, 1275], 200, 150),
  club("Manchester United", "premier", 300, [26, 130, 390, 900, 1100, 1275], 200, 150),
  fifa,
  club("Manchester City", "premier", 320, [28, 150, 450, 1000, 1200, 1400], 200, 160),
  stadium("Parc des Princes"),
  mercato,
  club("FC Barcelone", "laliga", 350, [35, 175, 500, 1100, 1300, 1500], 200, 175),
  { kind: "tax", name: "Salary Cap", amount: 100 },
  club("Real Madrid", "laliga", 400, [50, 200, 600, 1400, 1700, 2000], 200, 200),
];

export const JAIL = 10;
export const POT = 20;
export const START = 0;

export function isProperty(space: Space): space is PropertySpace {
  return space.kind === "club" || space.kind === "stadium" || space.kind === "supplier";
}

/** Spaces of each league, in board order. */
export const GROUP_SPACES: Record<GroupId, number[]> = Object.fromEntries(
  (Object.keys(GROUPS) as GroupId[]).map((group) => [
    group,
    BOARD.flatMap((space, index) => (space.kind === "club" && space.group === group ? [index] : [])),
  ]),
) as Record<GroupId, number[]>;

export const STADIUMS = BOARD.flatMap((space, index) => (space.kind === "stadium" ? [index] : []));
export const SUPPLIERS = BOARD.flatMap((space, index) => (space.kind === "supplier" ? [index] : []));

// ----------------------------------------------------------------------------- cards

export type CardEffect =
  | { t: "moveTo"; space: number }
  | { t: "nearestStadium" }
  | { t: "nearestSupplier" }
  | { t: "gain"; amount: number }
  | { t: "fine"; amount: number }
  | { t: "keep" }
  | { t: "back"; steps: number }
  | { t: "jail" }
  | { t: "repairs"; perCentre: number; perStadium: number }
  | { t: "payEach"; amount: number }
  | { t: "collectEach"; amount: number };

export type Card = { id: string; deck: Deck; text: string; effect: CardEffect };

export const CARDS: Card[] = [
  {
    id: "M1",
    deck: "mercato",
    text: "Signature d'un contrat TV record ! Avance jusqu'aux Droits TV.",
    effect: { t: "moveTo", space: 0 },
  },
  {
    id: "M2",
    deck: "mercato",
    text: "Le Real Madrid t'invite au Bernabéu pour négocier : avance jusqu'au Real Madrid.",
    effect: { t: "moveTo", space: 39 },
  },
  {
    id: "M3",
    deck: "mercato",
    text: "Match de gala en Bavière : avance jusqu'au Bayern Munich.",
    effect: { t: "moveTo", space: 24 },
  },
  {
    id: "M4",
    deck: "mercato",
    text: "Tournée au Portugal : avance jusqu'au Sporting CP.",
    effect: { t: "moveTo", space: 11 },
  },
  {
    id: "M5",
    deck: "mercato",
    text: "Déplacement de supporters : avance jusqu'au stade le plus proche. Si un joueur le possède, paie-lui le double du loyer. Sinon tu peux l'acheter.",
    effect: { t: "nearestStadium" },
  },
  {
    id: "M6",
    deck: "mercato",
    text: "Déplacement de supporters : avance jusqu'au stade le plus proche. Si un joueur le possède, paie-lui le double du loyer. Sinon tu peux l'acheter.",
    effect: { t: "nearestStadium" },
  },
  {
    id: "M7",
    deck: "mercato",
    text: "Contrat d'équipementier : avance jusqu'à l'équipementier le plus proche. S'il appartient à un joueur, lance les dés et paie-lui 10 fois le résultat.",
    effect: { t: "nearestSupplier" },
  },
  {
    id: "M8",
    deck: "mercato",
    text: "Prime de qualification européenne : la banque te verse 50.",
    effect: { t: "gain", amount: 50 },
  },
  {
    id: "M9",
    deck: "mercato",
    text: "Remontée directe — Tu peux quitter la Relégation gratuitement. Conserve cette carte.",
    effect: { t: "keep" },
  },
  {
    id: "M10",
    deck: "mercato",
    text: "Contre-attaque ratée : recule de 3 cases.",
    effect: { t: "back", steps: 3 },
  },
  {
    id: "M11",
    deck: "mercato",
    text: "Scandale de matchs truqués : Relégué ! Va directement en Relégation sans passer par les Droits TV.",
    effect: { t: "jail" },
  },
  {
    id: "M12",
    deck: "mercato",
    text: "Mise aux normes UEFA de tes infrastructures : paie 25 par Centre d'entraînement et 100 par Stade nouvelle génération.",
    effect: { t: "repairs", perCentre: 25, perStadium: 100 },
  },
  {
    id: "M13",
    deck: "mercato",
    text: "Carton jaune pour contestation : amende de 15.",
    effect: { t: "fine", amount: 15 },
  },
  {
    id: "M14",
    deck: "mercato",
    text: "Match au sommet à Wembley : avance jusqu'à Wembley.",
    effect: { t: "moveTo", space: 15 },
  },
  {
    id: "M15",
    deck: "mercato",
    text: "Élu président de la Ligue : verse 50 à chaque joueur.",
    effect: { t: "payEach", amount: 50 },
  },
  {
    id: "M16",
    deck: "mercato",
    text: "Vente d'un jeune talent au prix fort : reçois 150.",
    effect: { t: "gain", amount: 150 },
  },
  {
    id: "F1",
    deck: "fifa",
    text: "Le calendrier FIFA te favorise : avance jusqu'aux Droits TV.",
    effect: { t: "moveTo", space: 0 },
  },
  {
    id: "F2",
    deck: "fifa",
    text: "Erreur de la FIFA dans le calcul des primes, en ta faveur : reçois 200.",
    effect: { t: "gain", amount: 200 },
  },
  {
    id: "F3",
    deck: "fifa",
    text: "Blessure de ton capitaine, frais médicaux : paie 50.",
    effect: { t: "fine", amount: 50 },
  },
  {
    id: "F4",
    deck: "fifa",
    text: "Vente de maillots collectors : reçois 50.",
    effect: { t: "gain", amount: 50 },
  },
  {
    id: "F5",
    deck: "fifa",
    text: "Remontée directe — Tu peux quitter la Relégation gratuitement. Conserve cette carte.",
    effect: { t: "keep" },
  },
  {
    id: "F6",
    deck: "fifa",
    text: "Contrôle antidopage positif : Relégué ! Va directement en Relégation sans passer par les Droits TV.",
    effect: { t: "jail" },
  },
  {
    id: "F7",
    deck: "fifa",
    text: "Prime de Coupe du Monde des clubs : reçois 100.",
    effect: { t: "gain", amount: 100 },
  },
  {
    id: "F8",
    deck: "fifa",
    text: "Remboursement de la FIFA : reçois 20.",
    effect: { t: "gain", amount: 20 },
  },
  {
    id: "F9",
    deck: "fifa",
    text: "Jubilé de ta légende : chaque joueur te verse 10.",
    effect: { t: "collectEach", amount: 10 },
  },
  {
    id: "F10",
    deck: "fifa",
    text: "Fonds de solidarité FIFA : reçois 100.",
    effect: { t: "gain", amount: 100 },
  },
  {
    id: "F11",
    deck: "fifa",
    text: "Rénovation d'urgence du centre médical : paie 100.",
    effect: { t: "fine", amount: 100 },
  },
  {
    id: "F12",
    deck: "fifa",
    text: "Formation des jeunes, cotisation au centre de formation : paie 50.",
    effect: { t: "fine", amount: 50 },
  },
  {
    id: "F13",
    deck: "fifa",
    text: "Consultant sur une chaîne sportive : reçois 25.",
    effect: { t: "gain", amount: 25 },
  },
  {
    id: "F14",
    deck: "fifa",
    text: "Audit FIFA des infrastructures : paie 40 par Centre d'entraînement et 115 par Stade nouvelle génération.",
    effect: { t: "repairs", perCentre: 40, perStadium: 115 },
  },
  {
    id: "F15",
    deck: "fifa",
    text: "Trophée du fair-play, 2e place : reçois 10.",
    effect: { t: "gain", amount: 10 },
  },
  {
    id: "F16",
    deck: "fifa",
    text: "Droits d'image d'un ancien joueur : reçois 100.",
    effect: { t: "gain", amount: 100 },
  },
];

export const CARD_BY_ID: Record<string, Card> = Object.fromEntries(CARDS.map((card) => [card.id, card]));

export const PAWN_COLOURS = [
  { id: "rouge", label: "Rouge", hex: "#ef4444" },
  { id: "bleu", label: "Bleu", hex: "#3b82f6" },
  { id: "jaune", label: "Jaune", hex: "#facc15" },
  { id: "violet", label: "Violet", hex: "#a855f7" },
  { id: "orange", label: "Orange", hex: "#f97316" },
  { id: "cyan", label: "Cyan", hex: "#22d3ee" },
  { id: "rose", label: "Rose", hex: "#f472b6" },
  { id: "blanc", label: "Blanc", hex: "#f8fafc" },
] as const;
