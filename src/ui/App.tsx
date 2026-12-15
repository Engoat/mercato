import { Game } from "./Game";
import { Setup } from "./Setup";
import { useGame } from "./useGame";

/** The whole game: the setup screen until a game starts, then the board. */
export function App() {
  const api = useGame();
  if (!api.state) return <Setup onStart={api.start} onResume={api.resume} error={api.error} />;
  return <Game api={api} state={api.state} />;
}
