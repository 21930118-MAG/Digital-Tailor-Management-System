import React from "react";
import { createRoot } from "react-dom/client";
import App from "./app/App.jsx";
import { migrateDemoStorage } from "./mocks/storageMigration.js";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "@fontsource/cormorant-garamond/latin-400-italic.css";
import "./styles/tokens.css";
import "./styles/globals.css";
import "./styles/components.css";
migrateDemoStorage();
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
