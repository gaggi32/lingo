import React from "react";
import ReactDOM from "react-dom/client";
import Pop from "./pop/Pop";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "./index.css";
import "./motion.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Pop />
  </React.StrictMode>,
);
