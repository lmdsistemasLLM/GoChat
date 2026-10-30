import React, { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Button, Link, Paper, Stack, Typography } from "@mui/material";
import Cookie from "@mui/icons-material/CookieOutlined";

const KEY = "cookieNoticeAccepted";

const read = () => {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
};

// Aviso de cookies: o sistema usa só cookies/armazenamento essenciais (sessão e preferências),
// então é um aviso informativo (sem opção de recusar o que é necessário para funcionar).
const CookieNotice = () => {
  const [accepted, setAccepted] = useState(read);
  if (accepted) return null;

  const accept = () => {
    try { localStorage.setItem(KEY, "1"); } catch { /* modo privado */ }
    setAccepted(true);
  };

  return (
    <Paper
      role="region"
      aria-label="Aviso de cookies"
      elevation={6}
      sx={{
        position: "fixed", zIndex: 1400, left: { xs: 16, sm: 24 }, right: { xs: 16, sm: "auto" }, bottom: { xs: 16, sm: 24 },
        maxWidth: 460, p: 2, borderRadius: 2
      }}
    >
      <Stack direction="row" spacing={1.5} alignItems="flex-start">
        <Cookie color="primary" sx={{ mt: 0.25 }} />
        <Stack spacing={1.25}>
          <Typography variant="body2">
            Usamos apenas cookies e armazenamento <b>essenciais</b> para manter você conectado e lembrar suas
            preferências. Não usamos cookies de publicidade ou rastreamento.{" "}
            <Link component={RouterLink} to="/privacidade">Saiba mais na Política de Privacidade</Link>.
          </Typography>
          <Stack direction="row" justifyContent="flex-end">
            <Button size="small" variant="contained" onClick={accept}>Entendi</Button>
          </Stack>
        </Stack>
      </Stack>
    </Paper>
  );
};

export default CookieNotice;
