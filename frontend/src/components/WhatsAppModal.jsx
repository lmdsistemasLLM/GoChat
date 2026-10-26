import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid,
  InputAdornment, IconButton, ListItemText, MenuItem, Switch, Tab, Tabs, TextField, Tooltip, Typography
} from "@mui/material";
import ContentCopy from "@mui/icons-material/ContentCopy";
import Refresh from "@mui/icons-material/Refresh";
import SchedulesForm from "./SchedulesForm";
import api, { BACKEND_URL } from "../services/api";
import toastError from "../errors/toastError";

const EMPTY = {
  name: "", isDefault: false, allowGroup: false, groupAsTicket: false, channel: "whatsapp", isOficial: false,
  greetingMessage: "", complationMessage: "", outOfHoursMessage: "", ratingMessage: "", token: "",
  queueIds: [], sendIdQueue: "", timeSendQueue: 0, timeCreateNewTicket: 0, maxUseBotQueues: 3, timeUseBotQueues: 0,
  expiresTicket: 0, expiresTicketNPS: 0, maxUseBotQueuesNPS: 3, whenExpiresTicket: "1", expiresInactiveMessage: "",
  inactiveMessage: "", timeInactiveMessage: 0, maxUseInactiveTime: 1, timeToReturnQueue: 0,
  importOldMessagesEnable: false, importOldMessages: "", importRecentMessages: "", importOldMessagesGroups: false,
  closedTicketsPostImported: false, queueIdImportMessages: "", collectiveVacationStart: "", collectiveVacationEnd: "",
  collectiveVacationMessage: "", phone_number_id: "", waba_id: "", send_token: "", business_id: "", phone_number: "",
  triggerIntegrationOnClose: false, schedules: [], integrationId: "", promptId: "", flowIdWelcome: ""
};

const nullable = ["integrationId", "promptId", "flowIdWelcome", "sendIdQueue", "queueIdImportMessages", "importOldMessages", "importRecentMessages", "collectiveVacationStart", "collectiveVacationEnd"];

// whatsappModal — abas Geral, Mensagens, NPS, Integrações, Horário de expediente
const WhatsAppModal = ({ open, onClose, whatsappId, oficial = false }) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState("general");
  const [form, setForm] = useState({ ...EMPTY, isOficial: oficial, channel: oficial ? "whatsapp_oficial" : "whatsapp" });
  const [queues, setQueues] = useState([]);
  const [automation, setAutomation] = useState({ integrations: [], prompts: [], flows: [] });
  const [loading, setLoading] = useState(Boolean(whatsappId));
  const [saving, setSaving] = useState(false);
  const [scheduleType, setScheduleType] = useState("connection");

  useEffect(() => {
    api.get("/queue").then(({ data }) => setQueues(data)).catch(() => undefined);
    Promise.all([
      api.get("/queueIntegration").then(({ data }) => data.queueIntegrations).catch(() => []),
      api.get("/prompt").then(({ data }) => data.prompts).catch(() => []),
      api.get("/flowbuilder").then(({ data }) => data.flows).catch(() => [])
    ]).then(([integrations, prompts, flows]) => setAutomation({ integrations, prompts, flows }));
    api.get("/settings/scheduleType").then(({ data }) => setScheduleType(data?.value)).catch(() => undefined);
    if (!whatsappId) return;
    api.get(`/whatsapp/${whatsappId}`).then(({ data }) => {
      const values = { ...EMPTY };
      Object.keys(EMPTY).forEach(k => { if (data[k] !== null && data[k] !== undefined) values[k] = data[k]; });
      values.queueIds = (data.queues ?? []).map(q => q.id);
      values.importOldMessages = data.importOldMessages ? data.importOldMessages.slice(0, 10) : "";
      values.importRecentMessages = data.importRecentMessages ? data.importRecentMessages.slice(0, 10) : "";
      setForm(values);
    }).catch(toastError).finally(() => setLoading(false));
  }, [whatsappId]);

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const isOficial = form.isOficial || form.channel === "whatsapp_oficial";

  const save = async () => {
    if (!form.name.trim()) {
      toast.error(`${t("whatsappModal.form.name")}: obrigatório`);
      return;
    }
    if (Number(form.timeSendQueue) > 0 && !form.sendIdQueue) {
      toast.error(t("whatsappModal.errorSendQueue"));
      return;
    }
    if (form.ratingMessage && Number(form.expiresTicketNPS) <= 0) {
      toast.error(t("whatsappModal.errorExpiresNPS"));
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form };
      nullable.forEach(k => { if (payload[k] === "") payload[k] = null; });
      ["timeSendQueue", "timeCreateNewTicket", "maxUseBotQueues", "timeUseBotQueues", "expiresTicket", "expiresTicketNPS", "maxUseBotQueuesNPS", "timeInactiveMessage", "maxUseInactiveTime", "timeToReturnQueue"]
        .forEach(k => { payload[k] = Number(payload[k]) || 0; });
      if (whatsappId) await api.put(`/whatsapp/${whatsappId}`, payload);
      else await api.post("/whatsapp", payload);
      toast.success(t("whatsappModal.success"));
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  const text = (key, label, props = {}) => (
    <TextField fullWidth size="small" label={label} value={form[key] ?? ""} onChange={set(key)} {...props} />
  );
  const num = (key, label) => text(key, label, { type: "number", inputProps: { min: 0 } });
  const msg = (key, label, helper) => text(key, label, { multiline: true, minRows: 3, helperText: helper });
  const queueSelect = (key, label) => (
    <TextField fullWidth select size="small" label={label} value={form[key] ?? ""} onChange={set(key)}>
      <MenuItem value="">—</MenuItem>
      {queues.map(q => <MenuItem key={q.id} value={q.id}>{q.name}</MenuItem>)}
    </TextField>
  );
  const sw = (key, label) => <FormControlLabel control={<Switch checked={Boolean(form[key])} onChange={set(key)} />} label={label} />;

  const webhookUrl = form.token ? `${BACKEND_URL}/webhook/oficial/${form.token}` : "";
  const copy = v => navigator.clipboard.writeText(v).then(() => toast.success("Copiado!")).catch(() => undefined);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle>{whatsappId ? t("whatsappModal.title.edit") : t("whatsappModal.title.add")}{isOficial ? " — API Oficial" : ""}</DialogTitle>
      <Tabs value={tab} onChange={(_e, v) => setTab(v)} variant="scrollable" sx={{ px: 3, borderBottom: 1, borderColor: "divider" }}>
        <Tab value="general" label={t("whatsappModal.tabs.general")} />
        <Tab value="messages" label={t("whatsappModal.tabs.messages")} />
        <Tab value="nps" label={t("whatsappModal.tabs.assessments")} />
        <Tab value="integrations" label={t("whatsappModal.tabs.integrations")} />
        {scheduleType === "connection" && <Tab value="schedules" label={t("whatsappModal.tabs.schedules")} />}
      </Tabs>
      <DialogContent>
        {loading ? <Box sx={{ textAlign: "center", py: 4 }}><CircularProgress /></Box> : (
          <Grid container spacing={2} sx={{ mt: 0 }}>
            {tab === "general" && (
              <>
                <Grid item xs={12} sm={6}>{text("name", t("whatsappModal.form.name"), { autoFocus: true, required: true })}</Grid>
                <Grid item xs={12} sm={6} sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                  {sw("isDefault", t("whatsappModal.form.default"))}
                  {!isOficial && sw("allowGroup", t("whatsappModal.form.group"))}
                  {form.allowGroup && sw("groupAsTicket", t("whatsappModal.form.groupAsTicket"))}
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth select size="small" label={t("queueSelect.inputLabel")} value={form.queueIds}
                    SelectProps={{ multiple: true, renderValue: sel => queues.filter(q => sel.includes(q.id)).map(q => q.name).join(", ") }}
                    onChange={e => setForm(f => ({ ...f, queueIds: e.target.value }))}
                    helperText={form.queueIds.length > 1 ? "Com mais de uma fila, a mensagem de saudação é obrigatória (aba Mensagens)." : ""}
                  >
                    {queues.map(q => (
                      <MenuItem key={q.id} value={q.id} dense>
                        <Checkbox size="small" checked={form.queueIds.includes(q.id)} />
                        <ListItemText primary={q.name} />
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>

                {isOficial && (
                  <>
                    <Grid item xs={12}><Typography variant="subtitle2">WhatsApp API Oficial (Meta Cloud API)</Typography></Grid>
                    <Grid item xs={12} sm={6}>{text("phone_number_id", t("whatsappModal.form.phone_number_id"))}</Grid>
                    <Grid item xs={12} sm={6}>{text("waba_id", t("whatsappModal.form.waba_id"))}</Grid>
                    <Grid item xs={12} sm={6}>{text("business_id", t("whatsappModal.form.business_id"))}</Grid>
                    <Grid item xs={12} sm={6}>{text("phone_number", t("whatsappModal.form.phone_number"))}</Grid>
                    <Grid item xs={12}>{text("send_token", t("whatsappModal.form.send_token"), { type: "password", autoComplete: "off" })}</Grid>
                    {webhookUrl && (
                      <Grid item xs={12}>
                        <Alert severity="info">
                          {t("pages.connections.oficialWebhook")}: <b>{webhookUrl}</b>
                          <IconButton size="small" onClick={() => copy(webhookUrl)} aria-label="Copiar URL"><ContentCopy fontSize="inherit" /></IconButton>
                          <br />{t("pages.connections.verifyToken")}: <b>{form.token}</b>
                        </Alert>
                      </Grid>
                    )}
                  </>
                )}

                <Grid item xs={12}><Typography variant="subtitle2">{t("whatsappModal.form.queueRedirection")}</Typography>
                  <Typography variant="caption" color="text.secondary">{t("whatsappModal.form.queueRedirectionDesc")}</Typography>
                </Grid>
                <Grid item xs={12} sm={6}>{queueSelect("sendIdQueue", t("whatsappModal.form.sendIdQueue"))}</Grid>
                <Grid item xs={12} sm={6}>{num("timeSendQueue", t("whatsappModal.form.timeSendQueue"))}</Grid>
                <Grid item xs={12} sm={4}>{num("timeCreateNewTicket", t("whatsappModal.form.timeCreateNewTicket"))}</Grid>
                <Grid item xs={12} sm={4}>{num("maxUseBotQueues", t("whatsappModal.form.maxUseBotQueues"))}</Grid>
                <Grid item xs={12} sm={4}>{num("timeUseBotQueues", t("whatsappModal.form.timeUseBotQueues"))}</Grid>
                <Grid item xs={12} sm={4}>{num("expiresTicket", t("whatsappModal.form.expiresTicket"))}</Grid>
                <Grid item xs={12} sm={4}>
                  <TextField fullWidth select size="small" label={t("whatsappModal.form.whenExpiresTicket")} value={form.whenExpiresTicket} onChange={set("whenExpiresTicket")}>
                    <MenuItem value="1">{t("whatsappModal.form.closeLastMessageOptions1")}</MenuItem>
                    <MenuItem value="2">{t("whatsappModal.form.closeLastMessageOptions2")}</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}>{num("timeInactiveMessage", t("whatsappModal.form.timeInactiveMessage"))}</Grid>

                {!isOficial && (
                  <>
                    <Grid item xs={12}><Typography variant="subtitle2">{t("whatsappModal.form.importOldMessagesEnable")}</Typography></Grid>
                    <Grid item xs={12} sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                      {sw("importOldMessagesEnable", t("whatsappModal.form.importOldMessagesEnable"))}
                      {form.importOldMessagesEnable && sw("importOldMessagesGroups", t("whatsappModal.form.importOldMessagesGroups"))}
                      {form.importOldMessagesEnable && sw("closedTicketsPostImported", t("whatsappModal.form.closedTicketsPostImported"))}
                    </Grid>
                    {form.importOldMessagesEnable && (
                      <>
                        <Grid item xs={12} sm={4}>{text("importOldMessages", t("whatsappModal.form.importOldMessages"), { type: "date", InputLabelProps: { shrink: true } })}</Grid>
                        <Grid item xs={12} sm={4}>{text("importRecentMessages", t("whatsappModal.form.importRecentMessages"), { type: "date", InputLabelProps: { shrink: true } })}</Grid>
                        <Grid item xs={12} sm={4}>{queueSelect("queueIdImportMessages", t("whatsappModal.form.queueIdImportMessages"))}</Grid>
                        <Grid item xs={12}><Alert severity="warning">{t("whatsappModal.form.importAlert")}</Alert></Grid>
                      </>
                    )}
                  </>
                )}
              </>
            )}

            {tab === "messages" && (
              <>
                <Grid item xs={12}>{msg("greetingMessage", t("whatsappModal.form.greetingMessage"), "Enviada no primeiro contato, antes do menu de filas.")}</Grid>
                <Grid item xs={12}>{msg("complationMessage", t("whatsappModal.form.complationMessage"))}</Grid>
                <Grid item xs={12}>{msg("outOfHoursMessage", t("whatsappModal.form.outOfHoursMessage"))}</Grid>
                <Grid item xs={12}>{msg("inactiveMessage", t("whatsappModal.form.inactiveMessage"))}</Grid>
                <Grid item xs={12}>{msg("expiresInactiveMessage", t("whatsappModal.form.expiresInactiveMessage"))}</Grid>
                <Grid item xs={12}><Typography variant="subtitle2">{t("whatsappModal.form.collectiveVacationMessage")}</Typography></Grid>
                <Grid item xs={12} sm={6}>{text("collectiveVacationStart", t("whatsappModal.form.collectiveVacationStart"), { type: "date", InputLabelProps: { shrink: true } })}</Grid>
                <Grid item xs={12} sm={6}>{text("collectiveVacationEnd", t("whatsappModal.form.collectiveVacationEnd"), { type: "date", InputLabelProps: { shrink: true } })}</Grid>
                <Grid item xs={12}>{msg("collectiveVacationMessage", t("whatsappModal.form.collectiveVacationMessage"))}</Grid>
              </>
            )}

            {tab === "nps" && (
              <>
                <Grid item xs={12}>{msg("ratingMessage", t("whatsappModal.form.ratingMessage"), "Ex.: De 0 a 10, qual nota você dá para o nosso atendimento?")}</Grid>
                <Grid item xs={12} sm={6}>{num("expiresTicketNPS", t("whatsappModal.form.expiresTicketNPS"))}</Grid>
                <Grid item xs={12} sm={6}>{num("maxUseBotQueuesNPS", t("whatsappModal.form.maxUseBotQueuesNPS"))}</Grid>
              </>
            )}

            {tab === "integrations" && (
              <>
                <Grid item xs={12}>
                  {text("token", t("whatsappModal.form.token"), {
                    helperText: "Usado na API externa (POST /api/messages/send) como Bearer token.",
                    InputProps: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <Tooltip title="Gerar novo token">
                            <IconButton size="small" onClick={() => setForm(f => ({ ...f, token: crypto.randomUUID().replace(/-/g, "") }))} aria-label="Gerar token"><Refresh fontSize="small" /></IconButton>
                          </Tooltip>
                          <IconButton size="small" onClick={() => copy(form.token)} aria-label="Copiar token"><ContentCopy fontSize="small" /></IconButton>
                        </InputAdornment>
                      )
                    }
                  })}
                </Grid>
                <Grid item xs={12} sm={4}>
                  {text("flowIdWelcome", "Fluxo de boas-vindas", {
                    select: true, helperText: "Executado na primeira mensagem de um novo atendimento",
                    children: [<MenuItem key="none" value="">—</MenuItem>, ...automation.flows.map(f => <MenuItem key={f.id} value={f.id}>{f.name}</MenuItem>)]
                  })}
                </Grid>
                <Grid item xs={12} sm={4}>
                  {text("integrationId", t("queueModal.form.integrationId"), {
                    select: true,
                    children: [<MenuItem key="none" value="">—</MenuItem>, ...automation.integrations.map(i => <MenuItem key={i.id} value={i.id}>{i.name}</MenuItem>)]
                  })}
                </Grid>
                <Grid item xs={12} sm={4}>
                  {text("promptId", t("whatsappModal.form.prompt"), {
                    select: true,
                    children: [<MenuItem key="none" value="">—</MenuItem>, ...automation.prompts.map(p => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)]
                  })}
                </Grid>
                <Grid item xs={12}>{sw("triggerIntegrationOnClose", t("whatsappModal.form.triggerIntegrationOnClose"))}</Grid>
              </>
            )}

            {tab === "schedules" && (
              <Grid item xs={12}>
                <SchedulesForm value={form.schedules} onChange={schedules => setForm(f => ({ ...f, schedules }))} />
              </Grid>
            )}
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("whatsappModal.buttons.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={saving || loading}>
          {saving ? <CircularProgress size={20} color="inherit" /> : whatsappId ? t("whatsappModal.buttons.okEdit") : t("whatsappModal.buttons.okAdd")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default WhatsAppModal;
