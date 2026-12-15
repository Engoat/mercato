import { activePlayers } from "../../core/rules";
import type { GameState, PlayerId } from "../../core/types";

export function otherPlayers(state: GameState, who: PlayerId) {
  return activePlayers(state).filter((id) => id !== who);
}

export function PartnerSelect({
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
