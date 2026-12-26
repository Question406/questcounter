import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { connect } from "./state/connection";
import "./styles/index.css";
import "./pickers.css";

createRoot(document.getElementById("root")!).render(<App />);
connect();
