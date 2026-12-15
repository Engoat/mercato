import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { Game } from "./ui/Game";
import { Setup } from "./ui/Setup";
import { useGame } from "./ui/useGame";

function App() {
  const api = useGame();
  if (!api.state) return <Setup onStart={api.start} onResume={api.resume} error={api.error} />;
  return <Game api={api} state={api.state} />;
}

const root = document.getElementById("root");
if (!root) throw new Error("index.html must contain #root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
