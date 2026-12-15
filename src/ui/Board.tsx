import type { CSSProperties, ReactNode } from "react";
import { BOARD, GROUPS, type Space } from "../engine/data";
import { money } from "../engine/game";
import { sharesStatus } from "../engine/rules";
import type { GameState } from "../engine/types";
import { IconBoot, IconGlobe, IconRedCard, IconRelegation, IconStadium, IconTax, IconTv } from "./icons";
import type { View } from "./useGame";

/** Grid row and column (1-based) of each space, clockwise from Droits TV in the bottom-right corner. */
function place(index: number): {
  row: number;
  col: number;
  side: "bottom" | "left" | "top" | "right" | "corner";
} {
  if (index === 0) return { row: 11, col: 11, side: "corner" };
  if (index < 10) return { row: 11, col: 11 - index, side: "bottom" };
  if (index === 10) return { row: 11, col: 1, side: "corner" };
  if (index < 20) return { row: 21 - index, col: 1, side: "left" };
  if (index === 20) return { row: 1, col: 1, side: "corner" };
  if (index < 30) return { row: 1, col: index - 19, side: "top" };
  if (index === 30) return { row: 1, col: 11, side: "corner" };
  return { row: index - 29, col: 11, side: "right" };
}

const CORNER_ICON: Record<number, ReactNode> = {
  0: <IconTv className="h-[3cqw] w-[3cqw] text-stamp" />,
  10: <IconRelegation className="h-[3cqw] w-[3cqw] text-ink-2" />,
  20: <IconGlobe className="h-[3cqw] w-[3cqw] text-cover" />,
  30: <IconRedCard className="h-[3.2cqw] w-[3.2cqw]" />,
};

function kindIcon(kind: Space["kind"]): ReactNode {
  const size = "h-[1.9cqw] w-[1.9cqw]";
  if (kind === "stadium") return <IconStadium className={size} />;
  if (kind === "supplier") return <IconBoot className={size} />;
  if (kind === "tax") return <IconTax className={`${size} text-loss`} />;
  return null;
}

/** White or ink, whichever reads best on a league colour. */
function onColour(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return light > 0.55 ? "#121a26" : "#ffffff";
}

/** Each sticker is stuck a little crooked, always the same way for the same place. */
const tilt = (index: number) => `${(((index * 37) % 7) - 3) * 0.55}deg`;

function Pips({ value }: { value: number }) {
  const layout: Partial<Record<number, number[]>> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  return (
    <>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} style={{ visibility: layout[value]?.includes(i) ? "visible" : "hidden" }} />
      ))}
    </>
  );
}

export function Dice({ dice, rolling }: { dice: [number, number] | null; rolling: boolean }) {
  const faces = dice ?? [5, 6];
  return (
    <div
      className={`flex gap-[1.6cqw] ${dice ? "" : "opacity-50"}`}
      aria-label={dice ? `Dés : ${faces[0]} et ${faces[1]}` : "Dés"}
    >
      {faces.map((face, i) => (
        <div key={`${i}-${rolling}-${face}`} className={`die ${rolling ? "die-rolling" : ""}`}>
          <Pips value={face} />
        </div>
      ))}
    </div>
  );
}

function Buildings({ level }: { level: number }) {
  if (level === 0) return null;
  if (level === 5)
    return (
      <span
        title="Stade nouvelle génération"
        className="rounded-[0.3cqw] bg-cover px-[0.35cqw] text-[0.9cqw] font-bold text-white"
      >
        SNG
      </span>
    );
  return (
    <span className="flex gap-[0.2cqw]" title={`${level} centre(s) d'entraînement`}>
      {Array.from({ length: level }, (_, i) => (
        <span
          key={i}
          className="h-[0.9cqw] w-[0.9cqw] rounded-[0.15cqw] border-[0.12cqw] border-white bg-cover"
        />
      ))}
    </span>
  );
}

export function Board({
  state,
  view,
  onSpace,
  centre,
}: {
  state: GameState;
  view: View;
  onSpace: (space: number) => void;
  centre: React.ReactNode;
}) {
  const positions = view.positions ?? state.players.map((player) => player.position);

  return (
    <div className="board aspect-square w-full">
      {BOARD.map((space, index) => {
        const { row, col, side } = place(index);
        const holding = state.holdings[index];
        const owner = holding.owner === null ? null : state.players[holding.owner];
        const league = space.kind === "club" ? GROUPS[space.group].hex : null;
        const shiny = space.kind === "stadium" || space.kind === "supplier";
        const collectable = league !== null || shiny;
        const here = state.players.filter((player) => !player.bankrupt && positions[player.id] === index);
        const shares = Object.entries(holding.shares);
        const price = "price" in space ? space.price : null;

        // An owned club or stadium is a sticker stuck in its place; the rest are printed on the page.
        const stuck = collectable && owner !== null;
        const look =
          side === "corner" || !collectable
            ? "slot slot-plain"
            : stuck
              ? `slot sticker ${shiny ? "foil" : ""}`
              : "slot";
        const style: CSSProperties & Record<string, string> = {
          gridRow: String(row),
          gridColumn: String(col),
        };
        if (league) {
          style["--league"] = league;
          style["--on-league"] = onColour(league);
        }
        if (shiny && !stuck) style["--league"] = "#9aa7b8";
        if (stuck) style["--tilt"] = tilt(index);

        return (
          <button
            key={stuck ? `${index}-${owner.id}` : index}
            type="button"
            onClick={() => onSpace(index)}
            className={`${look} flex-col text-left`}
            style={style}
            aria-label={`${space.name}${owner ? `, à ${owner.name}` : ""}`}
          >
            <span className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-[0.3cqw] p-[0.35cqw] text-center">
              {side === "corner" ? (
                <>
                  {CORNER_ICON[index]}
                  <span className="display text-[1.55cqw] font-bold uppercase leading-none">
                    {space.name}
                  </span>
                  {index === 0 && <span className="text-[1cqw] font-semibold text-stamp">+{money(200)}</span>}
                </>
              ) : (
                <>
                  {kindIcon(space.kind)}
                  {space.kind === "card" && (
                    <span
                      className={`display -rotate-6 rounded-[0.3cqw] px-[0.5cqw] py-[0.15cqw] text-[1.35cqw] font-black text-white shadow ${
                        space.deck === "mercato" ? "bg-cover" : "bg-stamp"
                      }`}
                    >
                      {space.deck === "mercato" ? "MERCATO" : "FIFA"}
                    </span>
                  )}
                  {space.kind !== "card" && (
                    <span
                      className={`display line-clamp-2 font-bold uppercase leading-[1.02] ${stuck ? "text-[1.2cqw]" : "text-[1.1cqw]"}`}
                    >
                      {space.name}
                    </span>
                  )}
                  {price !== null && !owner && (
                    <span className="text-[0.95cqw] font-semibold opacity-75">{price}</span>
                  )}
                  {space.kind === "tax" && (
                    <span className="text-[0.95cqw] font-semibold text-loss">−{space.amount}</span>
                  )}
                  <Buildings level={holding.level} />
                  {shares.length > 0 && (
                    <span
                      className={`text-[0.8cqw] font-semibold ${sharesStatus(state, index) === "active" ? "" : "opacity-60"}`}
                    >
                      {shares
                        .map(([id, pct]) => `${pct}% ${state.players[Number(id)].name.slice(0, 1)}`)
                        .join(" · ")}
                    </span>
                  )}
                </>
              )}
              {here.length > 0 && (
                <span className="absolute inset-x-0 bottom-[0.3cqw] z-10 flex flex-wrap justify-center gap-[0.2cqw]">
                  {here.map((player) => (
                    <span
                      key={player.id}
                      className={`pawn ${player.id === state.active ? "pawn-active" : ""}`}
                      style={{ background: player.colour }}
                      title={player.name}
                    />
                  ))}
                </span>
              )}
            </span>
            {collectable && <span className="slot-number">{index}</span>}
            {owner && (
              <span
                className="owner-tab"
                style={{ background: owner.colour }}
                title={`Propriétaire : ${owner.name}`}
              />
            )}
            {holding.mortgaged && (
              <span className="absolute inset-0 grid place-items-center rounded-[0.4cqw] bg-ink/60 text-[1cqw] font-bold uppercase tracking-wide text-white">
                Hypothéqué
              </span>
            )}
          </button>
        );
      })}
      <div className="board-centre album">{centre}</div>
    </div>
  );
}
