import { BOARD, CONFIG, isProperty } from "../../core/data";
import { money } from "../../core/game";
import { amountPaid, loansDueSoon } from "../../core/rules";
import type { GameState } from "../../core/types";
import { Box } from "../../shared/ui/Box";
import { Chip, SpaceTag } from "../../shared/ui/Chip";
import { IconDice, IconWarning } from "../../shared/ui/icons";
import type { Panel } from "../game/types";
import { type GameApi } from "../game/useGame";
import { OfferBox } from "../offers/OfferBox";
import { AuctionBox } from "./AuctionBox";
import { AiBox } from "./AiBox";
import { BankruptButton } from "./BankruptButton";

export function ActionPanel({
  state,
  api,
  onOpen,
}: {
  state: GameState;
  api: GameApi;
  onOpen: (panel: Panel) => void;
}) {
  const phase = state.phase;
  const me = state.players[state.active];
  const busy = api.busy;
  const dispatch = (action: Parameters<GameApi["dispatch"]>[0]) => void api.dispatch(action);

  if (api.aiTurn) return <AiBox state={state} />;

  if (state.offer) return <OfferBox state={state} offer={state.offer} dispatch={dispatch} />;

  if (phase.t === "over") return null;

  if (phase.t === "auction") {
    const bidder = phase.bidders[phase.turn];
    return <AuctionBox key={`${phase.space}-${bidder}-${phase.high}`} state={state} dispatch={dispatch} />;
  }

  if (phase.t === "debt") {
    const owed = state.obligations[0];
    const debtor = state.players[owed.from];
    const total = amountPaid(owed.splits);
    return (
      <Box accent>
        <p className="text-xs font-semibold uppercase tracking-widest text-loss">Mode dette</p>
        <p className="mt-1 text-lg">
          <Chip colour={debtor.colour} name={debtor.name} /> doit <b>{money(total)}</b>
        </p>
        <p className="text-sm text-ink-2">({owed.reason})</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center text-sm">
          <div className="rounded-lg bg-ink/5 p-2">
            <p className="text-xs text-ink-2">Liquide</p>
            <p className="font-bold">{money(debtor.cash)}</p>
          </div>
          <div className="rounded-lg bg-loss/10 p-2">
            <p className="text-xs text-ink-2">Il manque</p>
            <p className="font-bold text-loss">{money(total - debtor.cash)}</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-ink-2">
          Revends des constructions, hypothèque, vends des parts ou emprunte. La dette se paie toute seule dès
          que le liquide suffit.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn btn-stamp" onClick={() => onOpen("manage")}>
            Mes propriétés
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onOpen("loan")}>
            Emprunter
          </button>
          <BankruptButton
            onConfirm={() => dispatch({ t: "bankrupt" })}
            creditor={typeof owed.creditor === "number" ? state.players[owed.creditor].name : "la banque"}
          />
        </div>
      </Box>
    );
  }

  if (phase.t === "buy") {
    const space = BOARD[phase.space];
    if (!isProperty(space)) return null;
    return (
      <Box accent>
        <p className="text-xs font-semibold uppercase tracking-widest text-stamp">À vendre</p>
        <p className="display mt-1 text-3xl font-semibold uppercase">
          <SpaceTag space={phase.space} />
        </p>
        <p className="text-sm text-ink-2">
          {me.name} a {money(me.cash)}. S'il refuse, tout le monde peut enchérir, lui compris.
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            className="btn btn-stamp flex-1"
            disabled={busy || me.cash < space.price}
            onClick={() => dispatch({ t: "buy" })}
          >
            Acheter {money(space.price)}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={busy}
            onClick={() => dispatch({ t: "decline" })}
          >
            Enchères
          </button>
        </div>
      </Box>
    );
  }

  const loansSoon = loansDueSoon(state, me.id);
  return (
    <Box accent>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-widest text-stamp">À toi de jouer</p>
        {me.inJail && (
          <span className="rounded-full bg-loss/20 px-2 py-0.5 text-xs font-semibold text-loss">
            Relégué · tour {me.jailTurns + 1}/3
          </span>
        )}
      </div>
      <p className="mt-1 text-2xl">
        <Chip colour={me.colour} name={me.name} />
      </p>
      {loansSoon.length > 0 && phase.t === "end" && (
        <p className="mt-2 rounded-lg bg-loss/15 px-3 py-2 text-sm text-loss">
          <IconWarning className="mr-1 inline h-4 w-4 align-[-3px]" />
          Échéance au prochain tour : {money(loansSoon.reduce((sum, loan) => sum + loan.due, 0))} à
          rembourser.
        </p>
      )}
      {phase.t === "roll" && (
        <div className="mt-3 space-y-2">
          <button
            type="button"
            className="btn btn-stamp w-full py-3 text-base"
            disabled={busy}
            onClick={() => dispatch({ t: "roll" })}
          >
            <IconDice className="h-5 w-5" />{" "}
            {state.rollAgain || state.doubles > 0 ? "Double ! Relancer" : "Lancer les dés"}{" "}
            <kbd className="ml-1 rounded bg-white/20 px-1.5 text-xs">Espace</kbd>
          </button>
          {me.inJail && (
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-ghost flex-1"
                disabled={busy || me.cash < CONFIG.jailFine}
                onClick={() => dispatch({ t: "payJail" })}
              >
                Payer {money(CONFIG.jailFine)}
              </button>
              <button
                type="button"
                className="btn btn-ghost flex-1"
                disabled={busy || me.keepCards.length === 0}
                onClick={() => dispatch({ t: "useCard" })}
              >
                Remontée directe
              </button>
            </div>
          )}
          {me.inJail && (
            <p className="text-xs text-ink-2">
              Un double te libère (sans rejouer). Au 3e tour sans double, tu paies {CONFIG.jailFine} M€ et tu
              avances.
            </p>
          )}
        </div>
      )}
      {phase.t === "end" && (
        <button
          type="button"
          className="btn btn-stamp mt-3 w-full py-3 text-base"
          disabled={busy}
          onClick={() => dispatch({ t: "endTurn" })}
        >
          Fin de tour <kbd className="ml-1 rounded bg-white/20 px-1.5 text-xs">Entrée</kbd>
        </button>
      )}
    </Box>
  );
}
