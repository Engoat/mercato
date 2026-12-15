import type { GameState } from "../../core/types";
import {
  IconArrow,
  IconBuild,
  IconBurst,
  IconDice,
  IconDot,
  IconLoan,
  IconRelegation,
  IconShares,
  IconTag,
  IconTicket,
  IconTrade,
} from "../../shared/ui/icons";

const LOG_ICON: Record<string, React.ReactNode> = {
  dice: <IconDice className="h-3.5 w-3.5" />,
  move: <IconArrow className="h-3.5 w-3.5" />,
  money: "€",
  property: <IconTag className="h-3.5 w-3.5" />,
  card: <IconTicket className="h-3.5 w-3.5" />,
  jail: <IconRelegation className="h-3.5 w-3.5" />,
  build: <IconBuild className="h-3.5 w-3.5" />,
  loan: <IconLoan className="h-3.5 w-3.5" />,
  shares: <IconShares className="h-3.5 w-3.5" />,
  trade: <IconTrade className="h-3.5 w-3.5" />,
  bankrupt: <IconBurst className="h-3.5 w-3.5 text-loss" />,
  info: <IconDot className="h-3.5 w-3.5" />,
};

export function Journal({ state }: { state: GameState }) {
  const entries = state.log.slice(-80).reverse();
  return (
    <section className="flex min-h-48 flex-1 flex-col rounded-2xl border border-edge bg-sheet">
      <h3 className="border-b border-edge px-4 py-2 text-xs font-semibold uppercase tracking-widest text-ink-2">
        Journal
      </h3>
      <ol
        className="scroll-thin max-h-72 flex-1 space-y-1 overflow-y-auto px-4 py-2 text-xs lg:max-h-none"
        aria-live="polite"
      >
        {entries.map((entry, index) => (
          <li
            key={state.log.length - index}
            className={`flex gap-2 ${index === 0 ? "text-ink" : "text-ink-2"}`}
          >
            <span className="w-7 shrink-0 text-ink-3">T{entry.turn}</span>
            <span className="flex w-4 shrink-0 justify-center pt-px text-ink-3">{LOG_ICON[entry.kind]}</span>
            <span>{entry.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
