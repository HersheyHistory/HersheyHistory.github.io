import React from "react";
import { createRoot } from "react-dom/client";
import "leaflet/dist/leaflet.css";
import "../index.css";
import Editor from "./Editor.jsx";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Editor />
  </React.StrictMode>,
);
