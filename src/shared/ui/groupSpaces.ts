import { BOARD, GROUPS, type GroupId } from "../../core/data";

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
