import React, { createContext, useContext, useMemo, useState } from "react";
import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
import { ptBR } from "@mui/material/locale";

const ColorModeContext = createContext({ mode: "light", toggle: () => {}, setMode: () => {} });

const readMode = () => {
  try {
    return localStorage.getItem("preferredTheme") || "light";
  } catch {
    return "light";
  }
};

// Paleta: azul do Whaticket SaaS (cor primária configurável no Whitelabel)
const buildTheme = (mode, primary) =>
  createTheme(
    {
      palette: {
        mode,
        primary: { main: primary || (mode === "light" ? "#065183" : "#3b9ae1") },
        secondary: { main: "#25D366" },
        background: mode === "light" ? { default: "#f2f4f7", paper: "#ffffff" } : { default: "#0f1720", paper: "#18222d" },
        chat: mode === "light"
          ? { bg: "#efeae2", sent: "#d9fdd3", received: "#ffffff", private: "#fff3c4" }
          : { bg: "#0b141a", sent: "#005c4b", received: "#202c33", private: "#5c4a00" }
      },
      shape: { borderRadius: 8 },
      typography: {
        fontFamily: "Inter, Roboto, 'Helvetica Neue', Arial, sans-serif",
        fontSize: 13,
        h5: { fontWeight: 700 },
        h6: { fontWeight: 600 },
        button: { textTransform: "none", fontWeight: 600 }
      },
      components: {
        MuiButton: { defaultProps: { disableElevation: true } },
        MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
        MuiTableCell: { styleOverrides: { head: { fontWeight: 600 } } },
        MuiTooltip: { defaultProps: { arrow: true } }
      }
    },
    ptBR
  );

export const ColorModeProvider = ({ children }) => {
  const [mode, setModeState] = useState(readMode);
  const [primary, setPrimary] = useState(null);

  const setMode = next => {
    setModeState(next);
    try {
      localStorage.setItem("preferredTheme", next);
    } catch {
      /* ignora */
    }
  };

  const theme = useMemo(() => buildTheme(mode, primary), [mode, primary]);
  const value = useMemo(() => ({ mode, setMode, setPrimary, toggle: () => setMode(mode === "light" ? "dark" : "light") }), [mode]);

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
};

export const useColorMode = () => useContext(ColorModeContext);
