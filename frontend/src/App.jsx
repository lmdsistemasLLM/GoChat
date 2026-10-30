import React from "react";
import { BrowserRouter } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import { ColorModeProvider } from "./context/ColorModeContext";
import { AuthProvider } from "./context/AuthContext";
import AppRoutes from "./routes";
import CookieNotice from "./components/CookieNotice";

const App = () => (
  <ColorModeProvider>
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
        <CookieNotice />
        <ToastContainer position="top-right" autoClose={3500} newestOnTop pauseOnFocusLoss={false} />
      </AuthProvider>
    </BrowserRouter>
  </ColorModeProvider>
);

export default App;
