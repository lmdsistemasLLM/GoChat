import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, InputAdornment, MenuItem, TextField
} from "@mui/material";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import api from "../services/api";
import toastError from "../errors/toastError";

const MODELS = ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1", "gpt-3.5-turbo"];
const VOICES = [["texto", "Texto"], ["pt-BR-FranciscaNeural", "Francisca"], ["pt-BR-AntonioNeural", "Antônio"], ["pt-BR-BrendaNeural", "Brenda"], ["pt-BR-DonatoNeural", "Donato"]];

const EMPTY = {
  name: "", prompt: "", apiKey: "", model: "gpt-4o-mini", maxTokens: 100, temperature: 1, maxMessages: 10, queueId: "",
  voice: "texto", voiceKey: "", voiceRegion: ""
};

// promptModal — Talk.Ai
const PromptModal = ({ open, onClose, promptId }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [queues, setQueues] = useState([]);
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(Boolean(promptId));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/queue").then(({ data }) => setQueues(data)).catch(() => undefined);
    if (!promptId) return;
    api.get(`/prompt/${promptId}`).then(({ data }) => {
      const values = { ...EMPTY };
      Object.keys(EMPTY).forEach(k => { if (data[k] !== null && data[k] !== undefined) values[k] = data[k]; });
      setForm(values);
    }).catch(toastError).finally(() => setLoading(false));
  }, [promptId]);

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));
  const field = (key, props = {}) => (
    <TextField fullWidth size="small" label={t(`promptModal.form.${key}`)} value={form[key] ?? ""} onChange={set(key)} {...props} />
  );

  const save = async () => {
    if (!form.name.trim() || !form.prompt.trim() || !form.apiKey.trim()) {
      toast.error(`${t("promptModal.form.name")}, ${t("promptModal.form.prompt")} e ${t("promptModal.form.apikey")}: obrigatórios`);
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, queueId: form.queueId || null };
      if (promptId) await api.put(`/prompt/${promptId}`, payload);
      else await api.post("/prompt", payload);
      toast.success(t("promptModal.success"));
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle>{promptId ? t("promptModal.title.edit") : t("promptModal.title.add")}</DialogTitle>
      <DialogContent dividers>
        {loading ? <Box sx={{ textAlign: "center", py: 4 }}><CircularProgress /></Box> : (
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>{field("name", { autoFocus: true })}</Grid>
            <Grid item xs={12} sm={6}>
              {field("apiKey", {
                label: t("promptModal.form.apikey"),
                type: showKey ? "text" : "password",
                InputProps: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton size="small" onClick={() => setShowKey(s => !s)} aria-label={showKey ? "Ocultar chave" : "Mostrar chave"}>
                        {showKey ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                      </IconButton>
                    </InputAdornment>
                  )
                }
              })}
            </Grid>
            <Grid item xs={12}>
              {field("prompt", { multiline: true, minRows: 6, helperText: "Descreva como a IA deve atender. Para transferir ao setor, a IA responde começando com \"Ação: Transferir para o setor de atendimento\"." })}
            </Grid>
            <Grid item xs={12} sm={6}>
              {field("queueId", {
                select: true, label: t("prompts.table.queue"),
                helperText: "Fila para onde a IA transfere o atendimento",
                children: [<MenuItem key="none" value="">—</MenuItem>, ...queues.map(q => <MenuItem key={q.id} value={q.id}>{q.name}</MenuItem>)]
              })}
            </Grid>
            <Grid item xs={12} sm={6}>
              {field("model", { select: true, label: "Modelo", children: MODELS.map(m => <MenuItem key={m} value={m}>{m}</MenuItem>) })}
            </Grid>
            <Grid item xs={12} sm={4}>{field("maxTokens", { label: t("promptModal.form.max_tokens"), type: "number" })}</Grid>
            <Grid item xs={12} sm={4}>{field("temperature", { type: "number", inputProps: { step: 0.1, min: 0, max: 2 } })}</Grid>
            <Grid item xs={12} sm={4}>{field("maxMessages", { label: t("promptModal.form.max_messages"), type: "number" })}</Grid>
            <Grid item xs={12} sm={4}>
              {field("voice", { select: true, children: VOICES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>) })}
            </Grid>
            <Grid item xs={12} sm={4}>{field("voiceKey", { disabled: form.voice === "texto" })}</Grid>
            <Grid item xs={12} sm={4}>{field("voiceRegion", { disabled: form.voice === "texto" })}</Grid>
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("promptModal.buttons.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={saving || loading}>
          {saving ? <CircularProgress size={20} color="inherit" /> : promptId ? t("promptModal.buttons.okEdit") : t("promptModal.buttons.okAdd")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default PromptModal;
