import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, TextField
} from "@mui/material";
import api from "../services/api";
import toastError from "../errors/toastError";

export const INTEGRATION_TYPES = ["chatbot", "flowbuilder", "openai", "dialogflow", "n8n", "webhook", "typebot"];
export const INTEGRATION_LABELS = {
  chatbot: "ChatBot", flowbuilder: "Flowbuilder", openai: "OpenAI", dialogflow: "DialogFlow", n8n: "N8N", webhook: "WebHooks", typebot: "Typebot"
};
const TESTABLE = ["dialogflow", "typebot", "n8n", "webhook", "openai"];

const EMPTY = {
  type: "typebot", name: "", projectName: "", language: "pt-BR", jsonContent: "", flowId: "", promptId: "", urlN8N: "",
  typebotSlug: "", typebotExpires: 0, typebotKeywordFinish: "", typebotKeywordRestart: "", typebotRestartMessage: "",
  typebotUnknownMessage: "", typebotDelayMessage: 1000
};

// queueIntegrationModal — campos variam conforme o tipo
const QueueIntegrationModal = ({ open, onClose, integrationId }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [flows, setFlows] = useState([]);
  const [prompts, setPrompts] = useState([]);
  const [loading, setLoading] = useState(Boolean(integrationId));
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    api.get("/flowbuilder").then(({ data }) => setFlows(data.flows)).catch(() => undefined);
    api.get("/prompt").then(({ data }) => setPrompts(data.prompts)).catch(() => undefined);
    if (!integrationId) return;
    api.get(`/queueIntegration/${integrationId}`).then(({ data }) => {
      const values = { ...EMPTY };
      Object.keys(EMPTY).forEach(k => { if (data[k] !== null && data[k] !== undefined) values[k] = data[k]; });
      setForm(values);
    }).catch(toastError).finally(() => setLoading(false));
  }, [integrationId]);

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));
  const field = (key, props = {}) => (
    <TextField fullWidth size="small" label={t(`queueIntegrationModal.form.${key}`)} value={form[key] ?? ""} onChange={set(key)} {...props} />
  );

  const payload = () => ({
    ...form,
    flowId: form.flowId || null,
    promptId: form.promptId || null,
    typebotExpires: Number(form.typebotExpires) || 0,
    typebotDelayMessage: Number(form.typebotDelayMessage) || 0
  });

  const save = async () => {
    if (!form.name.trim()) {
      toast.error(`${t("queueIntegrationModal.form.name")}: obrigatório`);
      return;
    }
    setSaving(true);
    try {
      if (integrationId) await api.put(`/queueIntegration/${integrationId}`, payload());
      else await api.post("/queueIntegration", payload());
      toast.success(integrationId ? t("queueIntegrationModal.messages.editSuccess") : t("queueIntegrationModal.messages.addSuccess"));
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      await api.post("/queueIntegration/testSession", payload());
      toast.success(t("queueIntegrationModal.messages.testSuccess"));
    } catch (err) {
      toastError(err);
    } finally {
      setTesting(false);
    }
  };

  const type = form.type;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle>{integrationId ? t("queueIntegrationModal.title.edit") : t("queueIntegrationModal.title.add")}</DialogTitle>
      <DialogContent dividers>
        {loading ? <Box sx={{ textAlign: "center", py: 4 }}><CircularProgress /></Box> : (
          <Grid container spacing={2}>
            <Grid item xs={12} sm={4}>
              {field("type", {
                select: true,
                children: INTEGRATION_TYPES.map(v => <MenuItem key={v} value={v}>{INTEGRATION_LABELS[v]}</MenuItem>)
              })}
            </Grid>
            <Grid item xs={12} sm={8}>{field("name", { autoFocus: true })}</Grid>

            {type === "dialogflow" && (
              <>
                <Grid item xs={12} sm={8}>{field("projectName")}</Grid>
                <Grid item xs={12} sm={4}>
                  {field("language", {
                    select: true,
                    children: [["pt-BR", "Português"], ["en", "Inglês"], ["es", "Espanhol"]].map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)
                  })}
                </Grid>
                <Grid item xs={12}>
                  {field("jsonContent", { multiline: true, minRows: 6, helperText: "Cole o JSON da conta de serviço do Google Cloud (client_email, private_key, project_id)." })}
                </Grid>
              </>
            )}

            {type === "flowbuilder" && (
              <Grid item xs={12}>
                {field("flowId", {
                  select: true, label: t("queueIntegrationModal.form.flow"),
                  children: flows.map(f => <MenuItem key={f.id} value={f.id}>{f.name}{f.active ? "" : " (inativo)"}</MenuItem>)
                })}
              </Grid>
            )}

            {type === "openai" && (
              <Grid item xs={12}>
                {field("promptId", {
                  select: true, label: t("whatsappModal.form.prompt"),
                  helperText: prompts.length ? "" : "Cadastre um prompt em Talk.Ai.",
                  children: prompts.map(p => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)
                })}
              </Grid>
            )}

            {(type === "n8n" || type === "webhook") && (
              <Grid item xs={12}>
                {field("urlN8N", {
                  helperText: "Cada mensagem do contato é enviada via POST. Responda { \"reply\": \"texto\" } para o bot responder ou { \"end\": true } para encerrar."
                })}
              </Grid>
            )}

            {type === "typebot" && (
              <>
                <Grid item xs={12} sm={8}>{field("urlN8N", { helperText: "URL do viewer do Typebot (ex.: https://typebot.io)" })}</Grid>
                <Grid item xs={12} sm={4}>{field("typebotSlug")}</Grid>
                <Grid item xs={12} sm={6}>{field("typebotExpires", { type: "number" })}</Grid>
                <Grid item xs={12} sm={6}>{field("typebotDelayMessage", { type: "number" })}</Grid>
                <Grid item xs={12} sm={6}>{field("typebotKeywordFinish")}</Grid>
                <Grid item xs={12} sm={6}>{field("typebotKeywordRestart")}</Grid>
                <Grid item xs={12} sm={6}>{field("typebotRestartMessage", { multiline: true, minRows: 2 })}</Grid>
                <Grid item xs={12} sm={6}>{field("typebotUnknownMessage", { multiline: true, minRows: 2 })}</Grid>
              </>
            )}
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        {TESTABLE.includes(type) && (
          <Button onClick={test} disabled={testing || loading} sx={{ mr: "auto" }}>
            {testing ? <CircularProgress size={20} /> : t("queueIntegrationModal.buttons.test")}
          </Button>
        )}
        <Button color="inherit" onClick={onClose}>{t("queueIntegrationModal.buttons.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={saving || loading}>
          {saving ? <CircularProgress size={20} color="inherit" /> : integrationId ? t("queueIntegrationModal.buttons.okEdit") : t("queueIntegrationModal.buttons.okAdd")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default QueueIntegrationModal;
