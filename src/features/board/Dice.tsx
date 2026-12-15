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
