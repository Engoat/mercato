import { useEffect, type ReactNode } from "react";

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
