import React, { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Box, Button, CircularProgress, IconButton, InputAdornment, Link, MenuItem, Paper, Stack, TextField, Typography
} from "@mui/material";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import { useAuth } from "../../context/AuthContext";
import { i18n } from "../../translate/i18n";
import { SHOW_LANGUAGE } from "../../config/features";

const APP_NAME = import.meta.env.REACT_APP_NAME_SYSTEM || "ConnexaChat";

export const AuthShell = ({ children }) => (
  <Box sx={{ minHeight: "100vh", display: "grid", gridTemplateColumns: { xs: "1fr", md: "1.1fr 1fr" }, bgcolor: "background.default" }}>
    <Box sx={{ display: { xs: "none", md: "flex" }, flexDirection: "column", justifyContent: "space-between", p: 6, bgcolor: "primary.main", color: "primary.contrastText" }}>
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Box component="img" src="/favicon.svg" alt="" sx={{ width: 40, height: 40, filter: "brightness(0) invert(1)" }} />
        <Typography variant="h6" sx={{ fontWeight: 700 }}>{APP_NAME}</Typography>
      </Stack>
      <Box>
        <Typography variant="h4" sx={{ fontWeight: 700, mb: 2, maxWidth: 440, lineHeight: 1.2 }}>
          Atendimento por WhatsApp para o seu suporte.
        </Typography>
        <Typography sx={{ opacity: 0.85, maxWidth: 440 }}>
          Tickets, filas, chatbot, respostas rápidas e relatórios em uma única tela, com vários atendentes no mesmo número.
        </Typography>
      </Box>
      <Typography variant="caption" sx={{ opacity: 0.7 }}>v5.1</Typography>
    </Box>
    <Box sx={{ display: "grid", placeItems: "center", p: 2 }}>{children}</Box>
  </Box>
);

export const LanguageSelect = () => {
  const { t } = useTranslation();
  return (
    <TextField
      select
      size="small"
      label={t("languages.undefined")}
      value={["pt-BR", "en", "es"].includes(i18n.language) ? i18n.language : "pt-BR"}
      onChange={e => { i18n.changeLanguage(e.target.value); try { localStorage.setItem("language", e.target.value); } catch { /* */ } }}
      sx={{ width: 160 }}
    >
      {["pt-BR", "en", "es"].map(l => <MenuItem key={l} value={l}>{t(`languages.${l}`)}</MenuItem>)}
    </TextField>
  );
};

const Login = () => {
  const { t } = useTranslation();
  const { handleLogin, loading } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const [show, setShow] = useState(false);

  const submit = e => {
    e.preventDefault();
    handleLogin({ email: form.email.trim(), password: form.password });
  };

  return (
    <AuthShell>
      <Paper variant="outlined" sx={{ width: "100%", maxWidth: 400, p: { xs: 3, sm: 4 } }}>
        <Stack spacing={0.5} sx={{ mb: 3 }}>
          <Typography component="h1" variant="h5">{t("login.welcome")}</Typography>
          <Typography variant="body2" color="text.secondary">{t("login.loginInstruction")}</Typography>
        </Stack>
        <Box component="form" onSubmit={submit} noValidate>
          <Stack spacing={2}>
            <TextField
              label={t("login.form.email")}
              type="email"
              autoComplete="email"
              autoFocus
              required
              fullWidth
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            />
            <TextField
              label={t("login.form.password")}
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              fullWidth
              value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShow(s => !s)} edge="end" aria-label={show ? "Ocultar senha" : "Mostrar senha"}>
                      {show ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                )
              }}
            />
            <Button type="submit" variant="contained" size="large" disabled={loading || !form.email || !form.password}>
              {loading ? <CircularProgress size={22} color="inherit" /> : t("login.buttons.submit")}
            </Button>
            <Link component={RouterLink} to="/signup" variant="body2" textAlign="center">
              {t("login.buttons.register")}
            </Link>
            <Link component={RouterLink} to="/privacidade" variant="caption" color="text.secondary" textAlign="center">
              Política de Privacidade
            </Link>
          </Stack>
        </Box>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 3 }}>
          {SHOW_LANGUAGE ? <LanguageSelect /> : <span />}
          <Typography variant="caption" color="text.secondary">v5.1</Typography>
        </Stack>
      </Paper>
    </AuthShell>
  );
};

export default Login;
