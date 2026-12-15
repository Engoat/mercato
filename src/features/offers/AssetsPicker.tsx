import { BOARD } from "../../core/data";
import { money } from "../../core/game";
import { freeOfBuildings, propertiesOf, transferFee } from "../../core/rules";
import type { Assets, GameState, PlayerId } from "../../core/types";
import { SpaceTag } from "../../shared/ui/Chip";
import { NumberField } from "../../shared/ui/NumberField";

// ----------------------------------------------------------------------------- trade

export const noAssets = (): Assets => ({ cash: 0, spaces: [], keepCards: [], shares: [] });

export function AssetsPicker({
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
