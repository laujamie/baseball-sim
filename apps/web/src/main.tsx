import { createRoot } from "react-dom/client";
import raw from "game-input?raw";
import { App } from "./app/App";
import { peekSlot, saveKey } from "./app/saves";
import { gameSource } from "./gameData";
import "./generated/fonts.css";
import "./style.css";
const source = gameSource(raw);
const initial = peekSlot(source, () => localStorage.getItem(saveKey));
createRoot(document.getElementById("root")!).render(
  <App source={source} initial={initial} />,
);
