import { activePlayers } from "../../core/rules";
import type { GameState, PlayerId } from "../../core/types";
import { IconBuild, IconLoan, IconShares, IconTrade } from "../../shared/ui/icons";
import type { Panel } from "../game/types";

export function ManageBar({
  state,
  who,
  onOpen,
  busy,
}: {
  state: GameState;
  who: PlayerId;
  onOpen: (panel: Panel) => void;
  busy: boolean;
}) {
  const others = activePlayers(state).length > 1;
  const items: { id: Exclude<Panel, null>; label: string; icon: React.ReactNode }[] = [
    { id: "manage", label: "Propriétés", icon: <IconBuild className="h-5 w-5" /> },
    { id: "trade", label: "Échange", icon: <IconTrade className="h-5 w-5" /> },
    { id: "loan", label: "Prêts", icon: <IconLoan className="h-5 w-5" /> },
    { id: "shares", label: "Parts", icon: <IconShares className="h-5 w-5" /> },
  ];
  return (
    <nav className="grid grid-cols-4 gap-2" aria-label={`Gestion de ${state.players[who].name}`}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={busy || (item.id !== "manage" && !others)}
          onClick={() => onOpen(item.id)}
          className="flex flex-col items-center gap-1 rounded-xl border border-edge bg-sheet py-2.5 text-xs font-semibold hover:border-stamp/50 hover:bg-sheet-2"
        >
          <span className="text-cover">{item.icon}</span>
          {item.label}
        </button>
      ))}
    </nav>
  );
}
