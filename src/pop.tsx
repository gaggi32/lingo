import React from "react";
import ReactDOM from "react-dom/client";
import Pop from "./pop/Pop";
import "./index.css";
import "./motion.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Pop />
  </React.StrictMode>,
);
