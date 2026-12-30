import { createRoot } from "react-dom/client";
import raw from "game-input?raw";
import { App } from "./app/App";
import { openSlot } from "./app/saves";
import { gameSource } from "./gameData";
import "./generated/fonts.css";
import "./style.css";
import "./roster/sandbox/sandbox.css";
import "./roster/roster.css";
const source = gameSource(raw);
const root = createRoot(document.getElementById("root")!);
async function openGame() {
  root.render(<p role="status">Loading game…</p>);
  try {
    const initial = await openSlot(source);
    root.render(<App source={source} initial={initial} />);
  } catch {
    root.render(
      <p role="alert">
        Couldn’t download game data. <button onClick={openGame}>Retry</button>
      </p>,
    );
  }
}
void openGame();
