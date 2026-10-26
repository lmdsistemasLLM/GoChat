import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, MenuItem,
  Switch, Tab, Tabs, TextField
} from "@mui/material";
import SchedulesForm from "./SchedulesForm";
import QueueOptions from "./QueueOptions";
import api from "../services/api";
import toastError from "../errors/toastError";

const EMPTY = {
  name: "", color: "#2196F3", orderQueue: "", greetingMessage: "", complationMessage: "", outOfHoursMessage: "",
  ativarRoteador: false, tempoRoteador: 0, typeRandomMode: "RANDOM", randomizeImmediate: false, closeTicket: false, schedules: [],
  integrationId: "", promptId: ""
};

// queueModal — Dados da fila, Horários de atendimento e Opções (chatbot)
const QueueModal = ({ open, onClose, queueId: initialId }) => {
  const { t } = useTranslation();
  const [queueId, setQueueId] = useState(initialId);
  const [tab, setTab] = useState("data");
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(Boolean(initialId));
  const [saving, setSaving] = useState(false);
  const [scheduleType, setScheduleType] = useState("connection");
  const [integrations, setIntegrations] = useState([]);
  const [prompts, setPrompts] = useState([]);

  useEffect(() => {
    api.get("/settings/scheduleType").then(({ data }) => setScheduleType(data?.value)).catch(() => undefined);
    api.get("/queueIntegration").then(({ data }) => setIntegrations(data.queueIntegrations)).catch(() => undefined);
    api.get("/prompt").then(({ data }) => setPrompts(data.prompts)).catch(() => undefined);
    if (!initialId) return;
    api.get(`/queue/${initialId}`).then(({ data }) => {
      const values = { ...EMPTY };
      Object.keys(EMPTY).forEach(k => { if (data[k] !== null && data[k] !== undefined) values[k] = data[k]; });
      setForm(values);
    }).catch(toastError).finally(() => setLoading(false));
  }, [initialId]);

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const save = async (close = true) => {
    if (!form.name.trim()) {
      toast.error(`${t("queueModal.form.name")}: obrigatório`);
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, orderQueue: form.orderQueue === "" ? 0 : Number(form.orderQueue), tempoRoteador: Number(form.tempoRoteador) || 0, integrationId: form.integrationId || null, promptId: form.promptId || null };
      const { data } = queueId ? await api.put(`/queue/${queueId}`, payload) : await api.post("/queue", payload);
      toast.success(t("queues.toasts.success"));
      if (close) onClose();
      else {
        setQueueId(data.id);
        setTab("options");
      }
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle>{queueId ? t("queueModal.title.edit") : t("queueModal.title.add")}</DialogTitle>
      <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 3, borderBottom: 1, borderColor: "divider" }}>
        <Tab value="data" label={t("queueModal.title.queueData")} />
        {scheduleType === "queue" && <Tab value="schedules" label={t("queueModal.title.text")} />}
        <Tab value="options" label={t("queueModal.bot.title")} />
      </Tabs>
      <DialogContent>
        {loading ? <Box sx={{ textAlign: "center", py: 4 }}><CircularProgress /></Box> : (
          <>
            {tab === "data" && (
              <Grid container spacing={2} sx={{ mt: 0 }}>
                <Grid item xs={12} sm={6}><TextField fullWidth size="small" autoFocus label={t("queueModal.form.name")} value={form.name} onChange={set("name")} /></Grid>
                <Grid item xs={6} sm={3}>
                  <TextField fullWidth size="small" type="color" label={t("queueModal.form.color")} value={form.color} onChange={set("color")} />
                </Grid>
                <Grid item xs={6} sm={3}><TextField fullWidth size="small" type="number" label={t("queueModal.form.orderQueue")} value={form.orderQueue} onChange={set("orderQueue")} /></Grid>
                <Grid item xs={12} sm={4}>
                  <FormControlLabel control={<Switch checked={form.ativarRoteador} onChange={set("ativarRoteador")} />} label={t("queueModal.form.rotate")} />
                </Grid>
                {form.ativarRoteador && (
                  <>
                    <Grid item xs={6} sm={4}><TextField fullWidth size="small" type="number" label={`${t("queueModal.form.timeRotate")} (min)`} value={form.tempoRoteador} onChange={set("tempoRoteador")} /></Grid>
                    <Grid item xs={6} sm={4}>
                      <TextField fullWidth select size="small" label={t("queueModal.form.typeRandomMode")} value={form.typeRandomMode} onChange={set("typeRandomMode")}>
                        <MenuItem value="RANDOM">Aleatório</MenuItem>
                        <MenuItem value="BALANCED">Balanceado</MenuItem>
                      </TextField>
                    </Grid>
                    <Grid item xs={12}>
                      <FormControlLabel control={<Switch checked={form.randomizeImmediate} onChange={set("randomizeImmediate")} />} label={t("queueModal.form.randomizeImmediate")} />
                    </Grid>
                  </>
                )}
                <Grid item xs={12} sm={6}>
                  <TextField fullWidth select size="small" label={t("queueModal.form.integrationId")} value={form.integrationId} onChange={set("integrationId")} helperText="O contato que entrar na fila é atendido pela integração">
                    <MenuItem value="">—</MenuItem>
                    {integrations.map(i => <MenuItem key={i.id} value={i.id}>{i.name}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField fullWidth select size="small" label="Talk.Ai (Prompt)" value={form.promptId} onChange={set("promptId")} helperText="Respostas automáticas por IA nesta fila">
                    <MenuItem value="">—</MenuItem>
                    {prompts.map(p => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12}><TextField fullWidth multiline minRows={3} size="small" label={t("queueModal.form.greetingMessage")} value={form.greetingMessage} onChange={set("greetingMessage")} /></Grid>
                <Grid item xs={12}><TextField fullWidth multiline minRows={2} size="small" label={t("queueModal.form.complationMessage")} value={form.complationMessage} onChange={set("complationMessage")} /></Grid>
                {scheduleType === "queue" && (
                  <Grid item xs={12}><TextField fullWidth multiline minRows={2} size="small" label={t("queueModal.form.outOfHoursMessage")} value={form.outOfHoursMessage} onChange={set("outOfHoursMessage")} /></Grid>
                )}
              </Grid>
            )}
            {tab === "schedules" && <SchedulesForm value={form.schedules} onChange={schedules => setForm(f => ({ ...f, schedules }))} />}
            {tab === "options" && (
              queueId ? <QueueOptions queueId={queueId} /> : (
                <Alert severity="info" action={<Button onClick={() => save(false)} disabled={saving}>{t("pages.common.save")}</Button>}>
                  Salve a fila para começar a montar as opções do chatbot.
                </Alert>
              )
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("queueModal.buttons.cancel")}</Button>
        {tab !== "options" && (
          <Button variant="contained" onClick={() => save(true)} disabled={saving || loading}>
            {saving ? <CircularProgress size={20} color="inherit" /> : queueId ? t("queueModal.buttons.okEdit") : t("queueModal.buttons.okAdd")}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default QueueModal;
