import { BOARD } from "../../core/data";
import { money } from "../../core/game";
import { netWorth, propertiesOf, sharesStatus } from "../../core/rules";
import type { GameState, Player } from "../../core/types";
import { Chip } from "../../shared/ui/Chip";
import { groupSpaces } from "../../shared/ui/groupSpaces";
import { IconLoan, IconShares, IconTicket, IconWarning } from "../../shared/ui/icons";
import { Money } from "../../shared/ui/Money";

export function PlayerCard({
  state,
  player,
  highlight = false,
}: {
  state: GameState;
  player: Player;
  highlight?: boolean;
}) {
  const spaces = propertiesOf(state, player.id);
  const shares = state.holdings.flatMap((holding, space) =>
    holding.shares[player.id] ? [{ space, pct: holding.shares[player.id] }] : [],
  );
  const lent = state.loans.filter((loan) => loan.lender === player.id);
  const borrowed = state.loans.filter((loan) => loan.borrower === player.id);
  return (
    <section className={`rounded-2xl border bg-sheet p-4 ${highlight ? "border-edge" : "border-edge/60"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <Chip colour={player.colour} name={player.name} />
          <p className="text-xs text-ink-2">
            Valeur nette {money(netWorth(state, player.id))}
            {player.inJail && <span className="text-loss"> · relégué</span>}
          </p>
        </div>
        <p className="display text-3xl font-black text-cover">
          <Money value={player.cash} />
        </p>
      </div>

      {spaces.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {groupSpaces(spaces).map((group) => (
            <div key={group.label} className="flex items-start gap-2 text-xs">
              <span className="mt-0.5 h-3 w-1.5 shrink-0 rounded-sm" style={{ background: group.colour }} />
              <span className="flex flex-wrap gap-x-2 gap-y-0.5">
                {group.spaces.map((space) => {
                  const holding = state.holdings[space];
                  return (
                    <span key={space} className={holding.mortgaged ? "text-loss line-through" : ""}>
                      {BOARD[space].name}
                      {holding.level > 0 && (
                        <span className="text-gain">
                          {" "}
                          {holding.level === 5 ? "★" : "▪".repeat(holding.level)}
                        </span>
                      )}
                    </span>
                  );
                })}
              </span>
            </div>
          ))}
        </div>
      )}
      {spaces.length === 0 && <p className="mt-2 text-xs text-ink-3">Aucune propriété.</p>}

      {(shares.length > 0 || lent.length > 0 || borrowed.length > 0 || player.keepCards.length > 0) && (
        <ul className="mt-3 space-y-1 border-t border-edge pt-2 text-xs">
          {shares.map(({ space, pct }) => {
            const status = sharesStatus(state, space);
            return (
              <li key={`s${space}`} className="flex justify-between">
                <span>
                  <IconShares className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
                  {pct} % de {BOARD[space].name}
                </span>
                <span className={status === "active" ? "text-gain" : "text-ink-3"}>
                  {status === "active" ? "active" : status === "inactive" ? "inactive" : "suspendue"}
                </span>
              </li>
            );
          })}
          {lent.map((loan) => (
            <li key={`l${loan.id}`} className="flex justify-between">
              <span>
                <IconLoan className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
                Prêté à {state.players[loan.borrower].name} : {money(loan.principal)}
              </span>
              <span className="text-ink-2">
                {money(loan.due)} · {loan.turnsLeft} t.
              </span>
            </li>
          ))}
          {borrowed.map((loan) => (
            <li
              key={`b${loan.id}`}
              className={`flex justify-between ${loan.turnsLeft <= 1 ? "font-semibold text-loss" : ""}`}
            >
              <span>
                <IconLoan className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
                Dû à {state.players[loan.lender].name}{" "}
                {loan.turnsLeft <= 1 && <IconWarning className="inline h-3.5 w-3.5 align-[-2px]" />}
              </span>
              <span>
                {money(loan.due)} · {loan.turnsLeft} t.
              </span>
            </li>
          ))}
          {player.keepCards.length > 0 && (
            <li>
              <IconTicket className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
              {player.keepCards.length} carte(s) Remontée directe
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
