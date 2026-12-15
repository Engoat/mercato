import { useEffect, type ReactNode } from "react";
import { BOARD, GROUPS, type GroupId } from "../engine/data";
import type { GameState, PlayerId } from "../engine/types";

/**
 * The dimmed page behind a dialog. Escape closes the dialog, and so does a click on the dimmed part
 * itself (not inside the dialog).
 */
export function Backdrop({
  className,
  onClose,
  children,
}: {
  className: string;
  onClose?: (() => void) | undefined;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- a pointer shortcut only: Escape does the same from the keyboard
    <div
      className={className}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      {children}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Backdrop
      className="fixed inset-0 z-40 grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
      onClose={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-edge bg-sheet shadow-2xl ${wide ? "max-w-4xl" : "max-w-lg"}`}
      >
        <header className="flex items-center justify-between gap-4 border-b border-edge bg-sheet-2 px-5 py-3">
          <h2 className="display text-2xl font-semibold uppercase">{title}</h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-2 text-2xl leading-none text-ink-2 hover:text-ink"
              aria-label="Fermer"
            >
              ×
            </button>
          )}
        </header>
        <div className="scroll-thin overflow-y-auto p-5">{children}</div>
      </div>
    </Backdrop>
  );
}

export function Chip({ colour, name }: { colour: string; name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold">
      <span className="h-3 w-3 shrink-0 rounded-full ring-2 ring-ink/15" style={{ background: colour }} />
      {name}
    </span>
  );
}

export function PlayerChip({ state, id }: { state: GameState; id: PlayerId }) {
  const player = state.players[id];
  return <Chip colour={player.colour} name={player.name} />;
}

export function SpaceTag({ space }: { space: number }) {
  const s = BOARD[space];
  const colour = s.kind === "club" ? GROUPS[s.group].hex : s.kind === "stadium" ? "#9aa7b8" : "#7f8a99";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-1.5 shrink-0 rounded-sm" style={{ background: colour }} />
      {s.name}
    </span>
  );
}

/** Spaces grouped for display: each league in board order, then stadiums, then suppliers. */
export function groupSpaces(spaces: number[]): { label: string; colour: string; spaces: number[] }[] {
  const groups: { label: string; colour: string; spaces: number[] }[] = [];
  for (const id of Object.keys(GROUPS) as GroupId[]) {
    const mine = spaces.filter((space) => {
      const s = BOARD[space];
      return s.kind === "club" && s.group === id;
    });
    if (mine.length) groups.push({ label: GROUPS[id].league, colour: GROUPS[id].hex, spaces: mine });
  }
  const stadiums = spaces.filter((space) => BOARD[space].kind === "stadium");
  if (stadiums.length) groups.push({ label: "Stades", colour: "#9aa7b8", spaces: stadiums });
  const suppliers = spaces.filter((space) => BOARD[space].kind === "supplier");
  if (suppliers.length) groups.push({ label: "Équipementiers", colour: "#7f8a99", spaces: suppliers });
  return groups;
}

export function NumberField({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  suffix,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  label: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-2">{label}</span>
      <span className="relative block">
        <input
          type="number"
          className="field pr-12"
          value={Number.isFinite(value) ? value : 0}
          min={min}
          max={max}
          step={step}
          onChange={(event) => onChange(Math.max(min, Math.floor(Number(event.target.value) || 0)))}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-2">
            {suffix}
          </span>
        )}
      </span>
    </label>
  );
}
