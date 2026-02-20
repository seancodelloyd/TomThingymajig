import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import QueueSimulator from "../queue-sim.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <QueueSimulator />
  </StrictMode>
);
