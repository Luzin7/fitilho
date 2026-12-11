import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./ui/styles/global.css";
import { registerPwa } from "./ui/solo/pwa";
registerPwa();
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
