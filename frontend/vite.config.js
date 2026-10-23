import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 3000, strictPort: true },
  preview: { port: 3000 },
  // Mantém compatibilidade com o nome de variáveis do CRA original (REACT_APP_*)
  envPrefix: ["VITE_", "REACT_APP_"]
});
