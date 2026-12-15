import { BOARD, isProperty } from "../../core/data";
import {
  buildError,
  mortgageError,
  propertiesOf,
  sellError,
  unmortgageCost,
  unmortgageError,
} from "../../core/rules";
import type { GameState, PlayerId } from "../../core/types";
import { groupSpaces } from "../../shared/ui/groupSpaces";
import { Modal } from "../../shared/ui/Modal";
import type { Dispatch } from "../game/types";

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
