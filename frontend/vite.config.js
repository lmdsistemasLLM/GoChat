import fs from "fs";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// HTTPS quando existe o certificado da rede local (scripts/generate-https-cert.ps1): sem conexão
// segura o navegador bloqueia o microfone para quem acessa pelo IP
const certDir = fileURLToPath(new URL("../certs/", import.meta.url));
const https = fs.existsSync(`${certDir}server.key`) && fs.existsSync(`${certDir}server.crt`)
  ? { key: fs.readFileSync(`${certDir}server.key`), cert: fs.readFileSync(`${certDir}server.crt`) }
  : undefined;

export default defineConfig({
  plugins: [react()],
  // host: true -> aceita acesso de outros computadores da rede (https://IP-desta-maquina:3000)
  server: { port: 3000, strictPort: true, host: true, https },
  preview: { port: 3000, host: true, https },
  // Mantém compatibilidade com o nome de variáveis do CRA original (REACT_APP_*)
  envPrefix: ["VITE_", "REACT_APP_"]
});
