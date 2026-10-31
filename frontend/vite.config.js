import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // host: true -> aceita acesso de outros computadores da rede (http://IP-desta-maquina:3000)
  server: { port: 3000, strictPort: true, host: true },
  preview: { port: 3000, host: true },
  // Mantém compatibilidade com o nome de variáveis do CRA original (REACT_APP_*)
  envPrefix: ["VITE_", "REACT_APP_"]
});
