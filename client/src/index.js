import React from "react";
import ReactDOM from "react-dom/client"; // ✅ Import `createRoot`
import "./index.css";
import App from "./App";
import { AuthProvider } from "./context/ContextAuth";

const root = ReactDOM.createRoot(document.getElementById("root")); // ✅ Use `createRoot`
root.render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>
);
