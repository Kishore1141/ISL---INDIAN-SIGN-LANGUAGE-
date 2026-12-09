import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router-dom";
import App from "./App.jsx";
import { SettingsProvider } from "./lib/settings.jsx";
import "./index.css";

// The standalone single-file build opens from disk, so it uses hash routes (#/translator).
const Router = import.meta.env.VITE_STANDALONE ? HashRouter : BrowserRouter;

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Router>
      <SettingsProvider>
        <App />
      </SettingsProvider>
    </Router>
  </React.StrictMode>,
);
