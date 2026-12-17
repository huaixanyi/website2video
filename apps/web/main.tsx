import { createRoot } from "react-dom/client";
import "./style.css";
import { prepare } from "../../packages/renderer/film";

import { App } from "./App";
if (location.search === "?render") window.prepare = prepare;
else createRoot(document.getElementById("root")!).render(<App />);
