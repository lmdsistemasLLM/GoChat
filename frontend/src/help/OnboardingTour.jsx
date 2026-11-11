import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Box, Button, Paper, Portal, Stack, Typography } from "@mui/material";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { TOUR } from "./helpContent";

// Tour de boas-vindas: aparece no primeiro acesso do usuário (User.tourCompletedAt vazio) e pode ser
// revisto pelo botão ? ("Rever o tour"), que dispara o evento abaixo.
export const START_TOUR_EVENT = "connexa:start-tour";
export const startTour = () => window.dispatchEvent(new Event(START_TOUR_EVENT));

const CARD_W = 340;

// Reserva local: se o servidor não gravar (ex.: backend ainda sem atualizar), não insiste a cada acesso
const localKey = userId => `tourDone:${userId}`;
const readLocal = userId => { try { return localStorage.getItem(localKey(userId)) === "1"; } catch { return false; } };
const writeLocal = userId => { try { localStorage.setItem(localKey(userId), "1"); } catch { /* modo privado */ } };
const GAP = 14;

const findTarget = target => {
  if (!target) return null;
  const el = document.querySelector(`[data-tour="${CSS.escape(target)}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  // Item fora da tela (menu fechado no celular) conta como ausente
  return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth ? el : null;
};

const OnboardingTour = () => {
  const { user, setUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);

  // Só os passos cujo item aparece para este usuário (permissões e plano)
  const [steps, setSteps] = useState([]);
  const buildSteps = useCallback(() => TOUR.filter(s => !s.target || findTarget(s.target)), []);

  const begin = useCallback(() => {
    setSteps(buildSteps());
    setIndex(0);
    setOpen(true);
  }, [buildSteps]);

  // Primeiro acesso: começa sozinho depois que o menu terminou de montar
  useEffect(() => {
    if (!user?.id || user.tourCompletedAt || readLocal(user.id)) return undefined;
    const timer = setTimeout(begin, 900);
    return () => clearTimeout(timer);
  }, [user?.id, user?.tourCompletedAt, begin]);

  useEffect(() => {
    window.addEventListener(START_TOUR_EVENT, begin);
    return () => window.removeEventListener(START_TOUR_EVENT, begin);
  }, [begin]);

  const step = steps[index];

  const measure = useCallback(() => {
    const el = step ? findTarget(step.target) : null;
    if (!el) {
      setRect(null);
      return;
    }
    el.scrollIntoView({ block: "nearest" });
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step]);

  useLayoutEffect(() => {
    if (open) measure();
  }, [open, measure]);

  useEffect(() => {
    if (!open) return undefined;
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, measure]);

  const finish = useCallback(async () => {
    setOpen(false);
    if (user?.id) writeLocal(user.id);
    if (user?.tourCompletedAt) return;
    try {
      const { data } = await api.post("/users/me/tour", { completed: true });
      setUser(prev => (prev ? { ...prev, tourCompletedAt: data.tourCompletedAt } : prev));
    } catch {
      /* se falhar, o tour aparece de novo no próximo acesso */
    }
  }, [user?.id, user?.tourCompletedAt, setUser]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight") setIndex(i => Math.min(i + 1, steps.length - 1));
      if (e.key === "ArrowLeft") setIndex(i => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finish, steps.length]);

  // Cartão ao lado do item destacado (à direita no menu, abaixo no topo), sempre dentro da tela
  const cardPos = useMemo(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(CARD_W, vw - 32);
    if (!rect) return { top: Math.max(16, vh / 2 - 110), left: (vw - width) / 2, width };
    let left = rect.left + rect.width + GAP;
    let top = rect.top + rect.height / 2 - 90;
    if (left + width > vw - 16) {
      left = Math.min(Math.max(16, rect.left + rect.width - width), vw - width - 16);
      top = rect.top + rect.height + GAP;
    }
    top = Math.min(Math.max(16, top), vh - 220);
    return { top, left, width };
  }, [rect]);

  if (!open || !step) return null;
  const last = index === steps.length - 1;
  const pad = 6;

  return (
    <Portal>
      {/* Fundo escurecido com recorte sobre o item (box-shadow gigante); clique fora não fecha */}
      <Box
        aria-hidden
        sx={rect ? {
          position: "fixed", zIndex: 1500, pointerEvents: "none", borderRadius: 2,
          top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2,
          boxShadow: "0 0 0 9999px rgba(0,0,0,.55)", outline: "2px solid", outlineColor: "primary.main",
          transition: "all .2s ease"
        } : { position: "fixed", inset: 0, zIndex: 1500, bgcolor: "rgba(0,0,0,.55)", pointerEvents: "none" }}
      />
      <Box sx={{ position: "fixed", inset: 0, zIndex: 1500 }} />
      <Paper
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        elevation={8}
        sx={{ position: "fixed", zIndex: 1501, p: 2.25, borderRadius: 2, ...cardPos, transition: "top .2s, left .2s" }}
      >
        <Typography variant="caption" color="text.secondary">{index + 1} de {steps.length}</Typography>
        <Typography id="tour-title" variant="subtitle1" sx={{ fontWeight: 700, mt: 0.25 }}>{step.title}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, mb: 2 }}>{step.text}</Typography>
        <Stack direction="row" alignItems="center" spacing={1}>
          <Button size="small" color="inherit" onClick={finish} sx={{ mr: "auto" }}>Pular tour</Button>
          {index > 0 && <Button size="small" color="inherit" onClick={() => setIndex(i => i - 1)}>Anterior</Button>}
          <Button size="small" variant="contained" autoFocus onClick={() => (last ? finish() : setIndex(i => i + 1))}>
            {last ? "Concluir" : "Próximo"}
          </Button>
        </Stack>
      </Paper>
    </Portal>
  );
};

export default OnboardingTour;
