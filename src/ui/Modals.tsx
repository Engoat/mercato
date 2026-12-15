import { IconTrophy } from "./icons";
import { useMemo, useState } from "react";
import { BOARD, CARD_BY_ID, CONFIG, GROUPS, isProperty } from "../engine/data";
import { money } from "../engine/game";
import {
  activePlayers,
  buildError,
  freeOfBuildings,
  mortgageError,
  netWorth,
  propertiesOf,
  rentFor,
  sellError,
  sharesStatus,
  sharesTotal,
  splitRent,
  transferFee,
  unmortgageCost,
  unmortgageError,
} from "../engine/rules";
import type { Action, Assets, GameState, Loan, PlayerId } from "../engine/types";
import { Backdrop, Modal, NumberField, PlayerChip, SpaceTag, groupSpaces } from "./kit";

type Dispatch = (action: Action) => void;

const STATUS_LABEL = {
  active: "actives",
  inactive: "inactives (aucune construction)",
  suspended: "suspendues (hypothèque)",
} as const;

// ----------------------------------------------------------------------------- space sheet

export function SpaceSheet({
  state,
  space,
  onClose,
}: {
  state: GameState;
  space: number;
  onClose: () => void;
}) {
  const s = BOARD[space];
  const holding = state.holdings[space];
  const band = s.kind === "club" ? GROUPS[s.group] : null;
  return (
    <Modal
      title={
        <span className="flex items-center gap-3">
          {band && <span className="h-6 w-2 rounded" style={{ background: band.hex }} />}
          {s.name}
        </span>
      }
      onClose={onClose}
    >
      {band && (
        <p className="-mt-1 mb-3 text-sm text-ink-2">
          {band.league} · {band.colour}
        </p>
      )}
      {s.kind === "club" && (
        <table className="w-full text-sm">
          <tbody>
            {[
              "Loyer nu",
              "1 Centre d'entraînement",
              "2 Centres",
              "3 Centres",
              "4 Centres",
              "Stade nouvelle génération",
            ].map((label, level) => (
              <tr
                key={label}
                className={`border-b border-edge ${holding.level === level && holding.owner !== null ? "font-bold text-stamp" : ""}`}
              >
                <td className="py-1.5">{label}</td>
                <td className="py-1.5 text-right">{money(s.rents[level])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {s.kind === "club" && (
        <p className="mt-2 text-xs text-ink-2">
          Loyer nu doublé quand un président possède tout le championnat sans hypothèque.
        </p>
      )}
      {s.kind === "stadium" && (
        <ul className="space-y-1 text-sm">
          {[1, 2, 3, 4].map((n) => (
            <li key={n} className="flex justify-between border-b border-edge py-1">
              <span>
                {n} stade{n > 1 ? "s" : ""} possédé{n > 1 ? "s" : ""}
              </span>
              <span>{money(CONFIG.stadiumRents[n])}</span>
            </li>
          ))}
        </ul>
      )}
      {s.kind === "supplier" && (
        <p className="text-sm">
          Loyer : total des dés × 4, ou × 10 si le même président possède Nike et Adidas.
        </p>
      )}
      {s.kind === "card" && (
        <p className="text-sm">Tirez une carte {s.deck === "mercato" ? "Mercato" : "FIFA"}.</p>
      )}
      {s.kind === "tax" && (
        <p className="text-sm">
          Payez {money(s.amount)}, versés dans la cagnotte de la Trêve Internationale.
        </p>
      )}
      {s.kind === "pot" && (
        <p className="text-sm">S'arrêter ici rapporte toute la cagnotte : {money(state.pot)} en ce moment.</p>
      )}
      {s.kind === "start" && (
        <p className="text-sm">Passer ou s'arrêter ici rapporte {money(CONFIG.tvRights)}.</p>
      )}
      {s.kind === "jail" && (
        <p className="text-sm">
          Simple visite, sauf pour les relégués. Pour sortir : un double, {money(CONFIG.jailFine)} ou une
          carte Remontée directe.
        </p>
      )}
      {s.kind === "gotojail" && (
        <p className="text-sm">Direction la Relégation, sans toucher les Droits TV.</p>
      )}

      {isProperty(s) && (
        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <Fact label="Prix" value={money(s.price)} />
          <Fact label="Hypothèque" value={money(s.mortgage)} />
          {s.kind === "club" && <Fact label="Construction" value={money(s.build)} />}
          <Fact label="Levée d'hypothèque" value={money(unmortgageCost(space))} />
          <Fact
            label="Propriétaire"
            value={holding.owner === null ? "La banque" : <PlayerChip state={state} id={holding.owner} />}
          />
          {holding.mortgaged && <Fact label="État" value={<span className="text-loss">Hypothéqué</span>} />}
        </dl>
      )}
      {Object.keys(holding.shares).length > 0 && (
        <div className="mt-4 rounded-xl bg-ink/5 p-3 text-sm">
          <p className="mb-1 font-semibold">Parts {STATUS_LABEL[sharesStatus(state, space)]}</p>
          {Object.entries(holding.shares).map(([id, pct]) => (
            <p key={id} className="flex justify-between">
              <PlayerChip state={state} id={Number(id)} />
              <span>{pct} %</span>
            </p>
          ))}
        </div>
      )}
    </Modal>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-ink/5 px-3 py-2">
      <dt className="text-xs uppercase tracking-wide text-ink-2">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

// ----------------------------------------------------------------------------- my properties

export function ManageModal({
  state,
  who,
  dispatch,
  onClose,
}: {
  state: GameState;
  who: PlayerId;
  dispatch: Dispatch;
  onClose: () => void;
}) {
  const spaces = propertiesOf(state, who);
  const debt = state.phase.t === "debt";
  return (
    <Modal title="Mes propriétés" onClose={onClose} wide>
      <p className="mb-4 text-sm text-ink-2">
        Stock de la banque : <b className="text-ink">{state.stock.centres}</b> Centres d'entraînement,{" "}
        <b className="text-ink">{state.stock.stadiums}</b> Stades nouvelle génération. Revente à 50 % du coût.
        {debt && (
          <span className="text-stamp"> En mode dette, on peut vendre et hypothéquer, pas construire.</span>
        )}
      </p>
      {spaces.length === 0 && <p className="text-ink-2">Aucune propriété pour l'instant.</p>}
      <div className="space-y-4">
        {groupSpaces(spaces).map((group) => (
          <section key={group.label} className="rounded-xl border border-edge bg-white/[0.03]">
            <h3 className="flex items-center gap-2 border-b border-edge px-4 py-2 text-sm font-semibold">
              <span className="h-3 w-3 rounded-sm" style={{ background: group.colour }} />
              {group.label}
            </h3>
            <ul>
              {group.spaces.map((space) => {
                const s = BOARD[space];
                const holding = state.holdings[space];
                const build = buildError(state, who, space);
                const sell = sellError(state, who, space);
                const mortgage = mortgageError(state, who, space);
                const unmortgage = unmortgageError(state, who, space);
                const isClub = s.kind === "club";
                return (
                  <li
                    key={space}
                    className="flex flex-wrap items-center gap-2 border-b border-edge/60 px-4 py-2.5 last:border-0"
                  >
                    <span className="min-w-36 flex-1 font-medium">
                      {s.name}
                      <span className="ml-2 text-xs text-ink-2">
                        {holding.mortgaged
                          ? "hypothéqué"
                          : isClub
                            ? holding.level === 5
                              ? "Stade NG"
                              : `${holding.level} Centre${holding.level > 1 ? "s" : ""}`
                            : ""}
                      </span>
                    </span>
                    {isClub && (
                      <>
                        <button
                          type="button"
                          className="btn btn-ghost py-1.5"
                          disabled={!!build}
                          title={build ?? undefined}
                          onClick={() => dispatch({ t: "build", space })}
                        >
                          + {holding.level === 4 ? "Stade NG" : "Centre"} ({s.build})
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost py-1.5"
                          disabled={!!sell}
                          title={sell ?? undefined}
                          onClick={() => dispatch({ t: "sell", space })}
                        >
                          − Revendre (+{s.build / 2})
                        </button>
                      </>
                    )}
                    {holding.mortgaged ? (
                      <button
                        type="button"
                        className="btn btn-ghost py-1.5"
                        disabled={!!unmortgage}
                        title={unmortgage ?? undefined}
                        onClick={() => dispatch({ t: "unmortgage", space })}
                      >
                        Lever l'hypothèque (−{unmortgageCost(space)})
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost py-1.5"
                        disabled={!!mortgage}
                        title={mortgage ?? undefined}
                        onClick={() => dispatch({ t: "mortgage", space })}
                      >
                        Hypothéquer (+{isProperty(s) ? s.mortgage : 0})
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-4 text-xs text-ink-3">
        Survole un bouton grisé pour savoir pourquoi l'action n'est pas possible.
      </p>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- trade

const noAssets = (): Assets => ({ cash: 0, spaces: [], keepCards: [], shares: [] });

function AssetsPicker({
  state,
  who,
  assets,
  onChange,
}: {
  state: GameState;
  who: PlayerId;
  assets: Assets;
  onChange: (assets: Assets) => void;
}) {
  const player = state.players[who];
  const spaces = propertiesOf(state, who);
  const held = state.holdings.flatMap((holding, space) =>
    holding.shares[who] ? [{ space, pct: holding.shares[who] }] : [],
  );
  const toggle = (space: number) =>
    onChange({
      ...assets,
      spaces: assets.spaces.includes(space)
        ? assets.spaces.filter((s) => s !== space)
        : [...assets.spaces, space],
    });
  return (
    <div className="space-y-3">
      <NumberField
        label={`Argent (sur ${money(player.cash)})`}
        value={assets.cash}
        max={player.cash}
        suffix="M€"
        onChange={(cash) => onChange({ ...assets, cash: Math.min(cash, player.cash) })}
      />
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-2">Propriétés</p>
        {spaces.length === 0 && <p className="text-sm text-ink-3">Aucune.</p>}
        <ul className="space-y-1">
          {spaces.map((space) => {
            const free = freeOfBuildings(state, space);
            return (
              <li key={space}>
                <label
                  className={`flex items-center gap-2 text-sm ${free ? "" : "opacity-40"}`}
                  title={free ? undefined : "Son championnat a des constructions"}
                >
                  <input
                    type="checkbox"
                    disabled={!free}
                    checked={assets.spaces.includes(space)}
                    onChange={() => toggle(space)}
                    className="accent-[#d7263d]"
                  />
                  <SpaceTag space={space} />
                  {state.holdings[space].mortgaged && (
                    <span className="text-xs text-loss">hyp. (+{transferFee(space)} à payer)</span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      {player.keepCards.length > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-[#d7263d]"
            checked={assets.keepCards.length > 0}
            onChange={(event) =>
              onChange({ ...assets, keepCards: event.target.checked ? [player.keepCards[0]] : [] })
            }
          />
          Carte Remontée directe
        </label>
      )}
      {held.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-2">Parts détenues</p>
          {held.map(({ space, pct }) => {
            const chosen = assets.shares.find((share) => share.space === space)?.pct ?? 0;
            return (
              <div key={space} className="flex items-center justify-between gap-2 text-sm">
                <SpaceTag space={space} />
                <input
                  type="number"
                  className="field w-20"
                  min={0}
                  max={pct}
                  value={chosen}
                  aria-label={`Pourcentage de ${BOARD[space].name}`}
                  onChange={(event) => {
                    const value = Math.max(0, Math.min(pct, Math.floor(Number(event.target.value) || 0)));
                    const others = assets.shares.filter((share) => share.space !== space);
                    onChange({ ...assets, shares: value ? [...others, { space, pct: value }] : others });
                  }}
                />
                <span className="text-xs text-ink-2">/ {pct} %</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function otherPlayers(state: GameState, who: PlayerId) {
  return activePlayers(state).filter((id) => id !== who);
}

function PartnerSelect({
  state,
  who,
  value,
  onChange,
  label = "Avec",
}: {
  state: GameState;
  who: PlayerId;
  value: PlayerId;
  onChange: (id: PlayerId) => void;
  label?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-2">{label}</span>
      <select className="field" value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {otherPlayers(state, who).map((id) => (
          <option key={id} value={id}>
            {state.players[id].name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TradeModal({
  state,
  who,
  dispatch,
  onClose,
}: {
  state: GameState;
  who: PlayerId;
  dispatch: Dispatch;
  onClose: () => void;
}) {
  const [partner, setPartner] = useState<PlayerId>(otherPlayers(state, who)[0]);
  const [give, setGive] = useState<Assets>(noAssets);
  const [get, setGet] = useState<Assets>(noAssets);
  return (
    <Modal title="Proposer un échange" onClose={onClose} wide>
      <div className="mb-4 max-w-xs">
        <PartnerSelect
          state={state}
          who={who}
          value={partner}
          onChange={(id) => {
            setPartner(id);
            setGet(noAssets());
          }}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-edge p-4">
          <h3 className="mb-3 font-semibold">
            <PlayerChip state={state} id={who} /> donne
          </h3>
          <AssetsPicker state={state} who={who} assets={give} onChange={setGive} />
        </section>
        <section className="rounded-xl border border-edge p-4">
          <h3 className="mb-3 font-semibold">
            <PlayerChip state={state} id={partner} /> donne
          </h3>
          <AssetsPicker key={partner} state={state} who={partner} assets={get} onChange={setGet} />
        </section>
      </div>
      <p className="mt-3 text-xs text-ink-3">
        Un club change de mains sans ses parts : elles disparaissent. Recevoir une propriété hypothéquée coûte
        tout de suite 10 % de son hypothèque.
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Annuler
        </button>
        <button
          type="button"
          className="btn btn-stamp"
          onClick={() => {
            dispatch({ t: "propose", offer: { t: "trade", from: who, to: partner, give, get } });
            onClose();
          }}
        >
          Proposer à {state.players[partner].name}
        </button>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- loans

export function LoanModal({
  state,
  who,
  dispatch,
  onClose,
}: {
  state: GameState;
  who: PlayerId;
  dispatch: Dispatch;
  onClose: () => void;
}) {
  const debt = state.phase.t === "debt";
  const [partner, setPartner] = useState<PlayerId>(otherPlayers(state, who)[0]);
  const [borrowing, setBorrowing] = useState(debt);
  const [amount, setAmount] = useState(100);
  const [rate, setRate] = useState(10);
  const [turns, setTurns] = useState(5);
  const lender = borrowing ? partner : who;
  const borrower = borrowing ? who : partner;
  const due = Math.ceil((amount * (100 + rate)) / 100);
  const mine = state.loans.filter((loan) => loan.lender === who || loan.borrower === who);

  return (
    <Modal title="Prêts entre présidents" onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-ink/5 p-1">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              disabled={debt && !value}
              onClick={() => setBorrowing(value)}
              className={`rounded-lg py-2 text-sm font-semibold ${borrowing === value ? "bg-stamp text-white" : "text-ink-2"}`}
            >
              {value ? "J'emprunte" : "Je prête"}
            </button>
          ))}
        </div>
        <PartnerSelect
          state={state}
          who={who}
          value={partner}
          onChange={setPartner}
          label={borrowing ? "Prêteur" : "Emprunteur"}
        />
        <div className="grid grid-cols-3 gap-2">
          <NumberField
            label="Montant"
            value={amount}
            min={1}
            max={state.players[lender].cash}
            suffix="M€"
            onChange={setAmount}
          />
          <NumberField
            label="Taux"
            value={rate}
            max={100}
            suffix="%"
            onChange={(value) => setRate(Math.min(100, value))}
          />
          <NumberField
            label="Durée"
            value={turns}
            min={1}
            max={20}
            suffix="tours"
            onChange={(value) => setTurns(Math.min(20, Math.max(1, value)))}
          />
        </div>
        <div className="rounded-xl border border-stamp/30 bg-stamp/10 p-3 text-sm">
          <b>{state.players[borrower].name}</b> reçoit {money(amount)} tout de suite et rembourse{" "}
          <b className="text-stamp">{money(due)}</b> au début de son{" "}
          {turns === 1 ? "prochain tour" : `${turns + 1}e tour`} (le décompte baisse à la fin de chacun de ses
          tours).
          <p className="mt-1 text-xs text-ink-2">
            Le prêteur prend tout le risque : si l'emprunteur fait faillite, le prêt est annulé.{" "}
            {state.players[lender].name} a {money(state.players[lender].cash)}.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn btn-stamp"
            onClick={() => {
              dispatch({
                t: "propose",
                offer: { t: "loan", from: who, to: partner, lender, borrower, amount, rate, turns },
              });
              onClose();
            }}
          >
            Proposer à {state.players[partner].name}
          </button>
        </div>
      </div>

      {mine.length > 0 && (
        <div className="mt-6">
          <h3 className="display mb-2 text-xl uppercase">Prêts en cours</h3>
          <ul className="space-y-2">
            {mine.map((loan) => (
              <LoanRow
                key={loan.id}
                state={state}
                who={who}
                loanId={loan.id}
                dispatch={dispatch}
                onDone={onClose}
              />
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

function LoanRow({
  state,
  who,
  loanId,
  dispatch,
  onDone,
}: {
  state: GameState;
  who: PlayerId;
  loanId: number;
  dispatch: Dispatch;
  onDone: () => void;
}) {
  const loan = state.loans.find((l) => l.id === loanId);
  return loan ? <LoanItem state={state} who={who} loan={loan} dispatch={dispatch} onDone={onDone} /> : null;
}

function LoanItem({
  state,
  who,
  loan,
  dispatch,
  onDone,
}: {
  state: GameState;
  who: PlayerId;
  loan: Loan;
  dispatch: Dispatch;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"none" | "discount" | "renegotiate">("none");
  const [amount, setAmount] = useState(Math.max(0, loan.due - 10));
  const [turnsLeft, setTurnsLeft] = useState(Math.max(1, loan.turnsLeft + 2));
  const iBorrow = loan.borrower === who;
  const other = iBorrow ? loan.lender : loan.borrower;
  const debt = state.phase.t === "debt";
  return (
    <li className="rounded-xl border border-edge p-3 text-sm">
      <p>
        N° {loan.id} · {iBorrow ? "je dois" : "on me doit"} <b>{money(loan.due)}</b>{" "}
        {iBorrow ? "à" : "de la part de"} <PlayerChip state={state} id={other} />
      </p>
      <p className="text-xs text-ink-2">
        Prêté : {money(loan.principal)} à {loan.rate} % ·{" "}
        {loan.turnsLeft <= 0 ? "échu" : `${loan.turnsLeft} tour(s) restant(s)`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {iBorrow && (
          <button
            type="button"
            className="btn btn-ghost py-1"
            disabled={debt || state.players[who].cash < loan.due}
            onClick={() => {
              dispatch({ t: "repayLoan", loanId: loan.id });
              onDone();
            }}
          >
            Rembourser {money(loan.due)}
          </button>
        )}
        {iBorrow && (
          <button
            type="button"
            className="btn btn-ghost py-1"
            onClick={() => setMode(mode === "discount" ? "none" : "discount")}
          >
            Demander une remise
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost py-1"
          onClick={() => setMode(mode === "renegotiate" ? "none" : "renegotiate")}
        >
          Renégocier
        </button>
      </div>
      {mode === "discount" && (
        <div className="mt-2 flex items-end gap-2">
          <NumberField
            label="Je paie"
            value={amount}
            max={loan.due - 1}
            suffix="M€"
            onChange={(value) => setAmount(Math.min(loan.due - 1, value))}
          />
          <button
            type="button"
            className="btn btn-stamp"
            onClick={() => {
              dispatch({
                t: "propose",
                offer: { t: "repay", from: who, to: other, loanId: loan.id, amount },
              });
              onDone();
            }}
          >
            Proposer
          </button>
        </div>
      )}
      {mode === "renegotiate" && (
        <div className="mt-2 flex items-end gap-2">
          <NumberField label="Nouveau total dû" value={amount} suffix="M€" onChange={setAmount} />
          <NumberField
            label="Tours restants"
            value={turnsLeft}
            min={1}
            max={20}
            onChange={(value) => setTurnsLeft(Math.min(20, Math.max(1, value)))}
          />
          <button
            type="button"
            className="btn btn-stamp"
            onClick={() => {
              dispatch({
                t: "propose",
                offer: { t: "renegotiate", from: who, to: other, loanId: loan.id, due: amount, turnsLeft },
              });
              onDone();
            }}
          >
            Proposer
          </button>
        </div>
      )}
    </li>
  );
}

// ----------------------------------------------------------------------------- shares

export function SharesModal({
  state,
  who,
  dispatch,
  onClose,
}: {
  state: GameState;
  who: PlayerId;
  dispatch: Dispatch;
  onClose: () => void;
}) {
  const clubs = state.holdings.flatMap((holding, space) =>
    BOARD[space].kind === "club" && holding.owner !== null ? [space] : [],
  );
  const [space, setSpace] = useState<number | null>(clubs[0] ?? null);
  const holding = space === null ? null : state.holdings[space];
  const owner = holding?.owner ?? null;
  // Possible sellers: the owner (new shares) and every shareholder.
  const sellers = useMemo(() => {
    if (!holding || owner === null) return [];
    return [owner, ...Object.keys(holding.shares).map(Number)].filter((id) => !state.players[id].bankrupt);
  }, [holding, owner, state.players]);
  const [seller, setSeller] = useState<PlayerId>(sellers.includes(who) ? who : (sellers[0] ?? who));
  const buyers = activePlayers(state).filter((id) => id !== seller && !(seller === owner && id === owner));
  const [buyer, setBuyer] = useState<PlayerId>(buyers.find((id) => id === who) ?? buyers[0]);
  const [pct, setPct] = useState(10);
  const [price, setPrice] = useState(50);

  if (space === null || holding === null || owner === null)
    return (
      <Modal title="Parts de clubs" onClose={onClose}>
        <p className="text-ink-2">Aucun club n'a encore de propriétaire.</p>
      </Modal>
    );

  const validBuyer = buyers.includes(buyer) ? buyer : buyers[0];
  const involved = seller === who || validBuyer === who;
  const room =
    seller === owner ? CONFIG.maxSharesTotal - sharesTotal(holding) : (holding.shares[seller] ?? 0);
  const partner = seller === who ? validBuyer : seller;
  const s = BOARD[space];
  const sample =
    s.kind === "club" ? (holding.level > 0 ? rentFor(state, space, { dice: 7 }) : s.rents[1]) : 0;
  const previewState: GameState = {
    ...state,
    holdings: state.holdings.map((h, i) =>
      i === space ? { ...h, level: Math.max(1, h.level), mortgaged: false, shares: { ...h.shares } } : h,
    ),
  };
  if (validBuyer !== owner)
    previewState.holdings[space].shares[validBuyer] =
      (previewState.holdings[space].shares[validBuyer] ?? 0) + Math.min(pct, room);
  const thirdParty =
    activePlayers(state).find((id) => id !== owner && !(id in previewState.holdings[space].shares)) ?? -1;

  return (
    <Modal title="Parts de clubs" onClose={onClose}>
      <p className="mb-4 text-sm text-ink-2">
        Acheter des parts d'un club, c'est toucher une partie de ses loyers dès qu'il a au moins une
        construction. Les actionnaires ne dépassent jamais 49 % à eux tous.
      </p>
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-2">Club</span>
          <select
            className="field"
            value={space}
            onChange={(event) => {
              const next = Number(event.target.value);
              setSpace(next);
              const nextOwner = state.holdings[next].owner as PlayerId;
              const holders = Object.keys(state.holdings[next].shares).map(Number);
              setSeller(holders.includes(who) || nextOwner === who ? who : nextOwner);
            }}
          >
            {clubs.map((club) => (
              <option key={club} value={club}>
                {BOARD[club].name} — {state.players[state.holdings[club].owner as PlayerId].name} (
                {sharesTotal(state.holdings[club])} % vendus)
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-2">
              Vendeur
            </span>
            <select
              className="field"
              value={seller}
              onChange={(event) => setSeller(Number(event.target.value))}
            >
              {sellers.map((id) => (
                <option key={id} value={id}>
                  {state.players[id].name} {id === owner ? "(propriétaire)" : `(${holding.shares[id]} %)`}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-2">
              Acheteur
            </span>
            <select
              className="field"
              value={validBuyer}
              onChange={(event) => setBuyer(Number(event.target.value))}
            >
              {buyers.map((id) => (
                <option key={id} value={id}>
                  {state.players[id].name} {id === owner ? "(rachat : les parts disparaissent)" : ""}
                </option>
              ))}
            </select>
          </label>
          <NumberField
            label={`Pourcentage (max ${room})`}
            value={pct}
            min={1}
            max={room}
            suffix="%"
            onChange={(value) => setPct(Math.min(Math.max(1, value), Math.max(1, room)))}
          />
          <NumberField label="Prix" value={price} suffix="M€" onChange={setPrice} />
        </div>
        {validBuyer !== owner && sample > 0 && thirdParty >= 0 && (
          <div className="rounded-xl border border-stamp/30 bg-stamp/10 p-3 text-sm">
            <p className="font-semibold">Aperçu sur un loyer de {money(sample)}</p>
            <ul className="mt-1 space-y-0.5">
              {splitRent(previewState, space, thirdParty, sample).map((split) => (
                <li key={String(split.to)} className="flex justify-between">
                  <span>{typeof split.to === "number" ? state.players[split.to].name : split.to}</span>
                  <span>{money(split.amount)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-ink-2">
              Rien n'est versé tant que le club n'a aucune construction, ni pendant une hypothèque.
            </p>
          </div>
        )}
        {!involved && <p className="text-sm text-loss">Tu dois être le vendeur ou l'acheteur.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn btn-stamp"
            disabled={!involved || room < 1}
            onClick={() => {
              dispatch({
                t: "propose",
                offer: { t: "shares", from: who, to: partner, seller, buyer: validBuyer, space, pct, price },
              });
              onClose();
            }}
          >
            Proposer à {state.players[partner].name}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ----------------------------------------------------------------------------- card and victory

export function CardModal({
  state,
  card,
  player,
  onClose,
}: {
  state: GameState;
  card: string;
  player: number;
  onClose: () => void;
}) {
  const c = CARD_BY_ID[card];
  const mercato = c.deck === "mercato";
  return (
    <Backdrop className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClose={onClose}>
      <div
        className={`card-flip w-full max-w-sm rounded-3xl p-1.5 shadow-2xl ${mercato ? "bg-gradient-to-br from-sky-300 to-sky-600" : "bg-gradient-to-br from-amber-200 to-amber-500"}`}
        role="dialog"
        aria-label={`Carte ${mercato ? "Mercato" : "FIFA"}`}
      >
        <div className="rounded-[1.25rem] bg-page/95 p-6 text-center">
          <p
            className={`display text-3xl font-extrabold uppercase tracking-widest ${mercato ? "text-sky-300" : "text-amber-300"}`}
          >
            {mercato ? "Mercato" : "FIFA"}
          </p>
          <p className="mt-1 text-xs text-ink-2">
            tirée par <PlayerChip state={state} id={player} />
          </p>
          <p className="mt-6 text-lg leading-relaxed">« {c.text} »</p>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves the focus inside it (WAI-ARIA dialog pattern) */}
          <button type="button" className="btn btn-stamp mt-6 w-full" onClick={onClose} autoFocus>
            OK
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

export function Victory({ state, onNew }: { state: GameState; onNew: () => void }) {
  if (state.phase.t !== "over") return null;
  const winner = state.phase.winner;
  const ranking = [...state.players].sort((a, b) => {
    if (a.id === winner) return -1;
    if (b.id === winner) return 1;
    if (!a.bankrupt && !b.bankrupt) return netWorth(state, b.id) - netWorth(state, a.id);
    if (!a.bankrupt) return -1;
    if (!b.bankrupt) return 1;
    return (b.eliminatedRank ?? 0) - (a.eliminatedRank ?? 0);
  });
  return (
    <Modal title="Fin de la partie" wide>
      <div className="text-center">
        <IconTrophy className="mx-auto h-16 w-16 text-stamp" />
        <p className="logo-sticker mt-4 text-5xl">{state.players[winner].name}</p>
        <p className="mt-1 text-ink-2">
          {state.phase.reason === "last"
            ? "dernier président en jeu"
            : `le plus riche après ${CONFIG.maxTurns} tours`}
        </p>
      </div>
      <table className="mt-6 w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-ink-2">
          <tr>
            <th className="py-2">#</th>
            <th>Président</th>
            <th className="text-right">Argent max</th>
            <th className="text-right">Loyers perçus</th>
            <th className="text-right">Propriétés achetées</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((player, index) => (
            <tr key={player.id} className="border-t border-edge">
              <td className="py-2 font-bold">{index + 1}</td>
              <td>
                <PlayerChip state={state} id={player.id} />
                {player.bankrupt && (
                  <span className="ml-2 text-xs text-loss">faillite n° {player.eliminatedRank}</span>
                )}
              </td>
              <td className="text-right">{money(player.stats.maxCash)}</td>
              <td className="text-right">{money(player.stats.rentReceived)}</td>
              <td className="text-right">{player.stats.propertiesBought}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-6 text-center">
        <button type="button" className="btn btn-stamp px-6 py-3" onClick={onNew}>
          Nouvelle partie
        </button>
      </div>
    </Modal>
  );
}
