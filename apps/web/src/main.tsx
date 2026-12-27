import { createRoot } from "react-dom/client";
import raw from "game-input?raw";
import { App } from "./App";
import type { Data } from "@eras/game";
import "./generated/fonts.css";
import "./style.css";
import "./sandbox/sandbox.css";
const data: Data = JSON.parse(raw);
createRoot(document.getElementById("root")!).render(<App data={data} />);
