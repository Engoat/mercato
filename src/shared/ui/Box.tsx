// ----------------------------------------------------------------------------- actions

export function Box({ children, accent = false }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <section
      className={`rounded-2xl border p-4 ${accent ? "border-stamp/50 bg-gradient-to-b from-sheet-2 to-sheet shadow-[0_8px_24px_rgb(215_38_61_/_0.12)]" : "border-edge bg-sheet"}`}
    >
      {children}
    </section>
  );
}
