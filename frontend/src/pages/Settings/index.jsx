import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Grid, IconButton, List, ListItem, ListItemText, MenuItem, Stack, Tab, Tabs, TextField, Tooltip, Typography, CircularProgress
} from "@mui/material";
import Delete from "@mui/icons-material/DeleteOutline";
import Edit from "@mui/icons-material/EditOutlined";
import Add from "@mui/icons-material/Add";
import Save from "@mui/icons-material/SaveOutlined";
import { Page, Section } from "../../components/Page";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { useAuth } from "../../context/AuthContext";
import { useColorMode } from "../../context/ColorModeContext";

// Selects da aba OPÇÕES (§6.7) — salvam ao alterar
const OPTIONS = [
  ["userRating", "settings.options.evaluations"],
  ["scheduleType", "settings.options.officeScheduling", [["disabled", "settings.options.disabled"], ["queue", "settings.options.queueManagement"], ["company", "settings.options.companyManagement"], ["connection", "settings.options.connectionManagement"]]],
  ["sendGreetingAccepted", "settings.options.sendGreetingAccepted"],
  ["userRandom", "settings.options.userRandom"],
  ["sendMsgTransfTicket", "settings.options.sendMsgTransfTicket"],
  ["CheckMsgIsGroup", "settings.options.checkMsgIsGroup"],
  ["chatBotType", "settings.options.chatBotType", [["text", "bot.text"]]],
  ["acceptCallWhatsapp", "settings.options.acceptCallWhatsapp"],
  ["callBusyEnabled", "settings.options.callBusyEnabled"],
  ["leaveQueueEnabled", "settings.options.leaveQueueEnabled"],
  ["sendSignMessage", "settings.options.sendSignMessage"],
  ["sendGreetingMessageOneQueues", "settings.options.sendGreetingMessageOneQueues"],
  ["sendQueuePosition", "settings.options.sendQueuePosition"],
  ["sendFarewellWaitingTicket", "settings.options.sendFarewellWaitingTicket"],
  ["acceptAudioMessageContact", "settings.options.acceptAudioMessageContact"],
  ["enableLGPD", "settings.options.enableLGPD"],
  ["requiredTag", "settings.options.requiredTag"],
  ["closeTicketOnTransfer", "settings.options.closeTicketOnTransfer"],
  ["transferredTicketStatus", "settings.options.transferredTicketStatus", [["open", "settings.options.open"], ["pending", "settings.options.pending"]]],
  ["DirectTicketsToWallets", "settings.options.DirectTicketsToWallets"],
  ["showNotificationPending", "settings.options.showNotificationPending"]
];

const MESSAGES = [
  ["transferMessage", "settings.customMessages.transferMessage"],
  ["greetingAcceptedMessage", "settings.customMessages.greetingAcceptedMessage"],
  ["AcceptCallWhatsappMessage", "settings.customMessages.AcceptCallWhatsappMessage"],
  ["callBusyMessage", "settings.customMessages.callBusyMessage"],
  ["leaveQueueMessage", "settings.customMessages.leaveQueueMessage"],
  ["sendQueuePositionMessage", "settings.customMessages.sendQueuePositionMessage"]
];

const LGPD = [
  ["lgpdMessage", "settings.LGPD.welcome", "text"],
  ["lgpdLink", "settings.LGPD.linkLGPD", "text"],
  ["lgpdDeleteMessage", "settings.LGPD.obfuscateMessageDelete"],
  ["lgpdConsent", "settings.LGPD.alwaysConsent"],
  ["lgpdHideNumber", "settings.LGPD.obfuscatePhoneUser"]
];

// Campo de texto salvo ao clicar em Salvar
const TextSetting = ({ k, label, multiline = true, settings, onSave }) => {
  const { t } = useTranslation();
  const [value, setValue] = useState(settings?.[k] ?? "");
  return (
    <Stack direction="row" spacing={1} alignItems="flex-start">
      <TextField fullWidth size="small" multiline={multiline} minRows={multiline ? 3 : 1} label={t(label)} value={value} onChange={e => setValue(e.target.value)} />
      <Tooltip title={t("pages.common.save")}>
        <span><IconButton color="primary" onClick={() => onSave(k, value)} disabled={value === (settings?.[k] ?? "")} aria-label={t("pages.common.save")}><Save /></IconButton></span>
      </Tooltip>
    </Stack>
  );
};

const Settings = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { setPrimary } = useColorMode();
  const [tab, setTab] = useState("options");
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(null);
  const [reasons, setReasons] = useState([]);
  const [reasonText, setReasonText] = useState("");
  const [editingReason, setEditingReason] = useState(null);

  const load = useCallback(() => {
    api.get("/settings").then(({ data }) => setSettings(Object.fromEntries(data.map(s => [s.key, s.value])))).catch(toastError);
    api.get("/ticketFinalizationReasons").then(({ data }) => setReasons(data)).catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  const update = async (key, value, silent = false) => {
    setSaving(key);
    setSettings(s => ({ ...s, [key]: value }));
    try {
      await api.put(`/settings/${key}`, { value });
      if (!silent) toast.success(t("settings.success"), { toastId: "settings-saved" });
      if (key === "primaryColorLight") setPrimary(value);
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(null);
    }
  };

  const saveReason = async () => {
    if (!reasonText.trim()) return;
    try {
      if (editingReason) await api.put(`/ticketFinalizationReasons/${editingReason}`, { name: reasonText });
      else await api.post("/ticketFinalizationReasons", { name: reasonText });
      setReasonText("");
      setEditingReason(null);
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const removeReason = async id => {
    try {
      await api.delete(`/ticketFinalizationReasons/${id}`);
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const onOff = [["enabled", "settings.settings.options.enabled"], ["disabled", "settings.settings.options.disabled"]];

  const selectField = (key, label, options = onOff) => (
    <TextField
      select fullWidth size="small" label={t(label)} value={settings?.[key] ?? ""} onChange={e => update(key, e.target.value)}
      helperText={saving === key ? t("settings.settings.options.updating") : " "}
    >
      {options.map(([value, text]) => <MenuItem key={value} value={value}>{t(text.startsWith("bot.") ? `queueModal.${text}` : text)}</MenuItem>)}
    </TextField>
  );

  if (!settings) return <Box sx={{ p: 6, textAlign: "center" }}><CircularProgress /></Box>;

  return (
    <Page title={t("settings.title")}>
      <Section>
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} variant="scrollable" sx={{ px: 2, borderBottom: 1, borderColor: "divider" }}>
          <Tab value="options" label={t("settings.tabs.options").toUpperCase()} />
          <Tab value="messages" label="MENSAGENS" />
          <Tab value="reasons" label="MOTIVOS" />
          <Tab value="lgpd" label={t("settings.settings.LGPD.title")} />
          {user.super && <Tab value="whitelabel" label="WHITELABEL" />}
        </Tabs>
        <Box sx={{ p: 2.5 }}>
          {tab === "options" && (
            <Grid container spacing={2}>
              {OPTIONS.map(([key, label, options]) => (
                <Grid item xs={12} sm={6} lg={4} key={key}>{selectField(key, `settings.${label}`, options?.map(([v, l]) => [v, l.startsWith("bot.") ? l : `settings.${l}`]))}</Grid>
              ))}
              <Grid item xs={12} sm={6} lg={4}>
                <TextField fullWidth size="small" label={t("settings.settings.options.copyContactPrefix")} placeholder={t("settings.settings.options.copyContactPrefixPlaceholder")} defaultValue={settings.copyContactPrefix ?? ""} onBlur={e => e.target.value !== settings.copyContactPrefix && update("copyContactPrefix", e.target.value)} />
              </Grid>
              {user.super && (
                <Grid item xs={12} sm={6} lg={4}>{selectField("userCreation", "settings.settings.userCreation.name", [["enabled", "settings.settings.userCreation.options.enabled"], ["disabled", "settings.settings.userCreation.options.disabled"]])}</Grid>
              )}
            </Grid>
          )}

          {tab === "messages" && (
            <Stack spacing={2.5}>
              {MESSAGES.map(([key, label]) => <TextSetting key={key} k={key} label={`settings.${label}`} settings={settings} onSave={update} />)}
              <TextSetting k="leaveQueueKeyword" label="settings.settings.customMessages.leaveQueueKeyword" multiline={false} settings={settings} onSave={update} />
              <Typography variant="caption" color="text.secondary">
                Variáveis: {"{{name}}"}, {"{{firstName}}"}, {"{{user}}"}, {"{{greeting}}"}, {"{{protocol}}"}, {"{{position}}"} (posição na fila) e {"${queue.name}"} / {"${user.name}"} (fila e atendente de destino, na mensagem de transferência).
              </Typography>
            </Stack>
          )}

          {tab === "reasons" && (
            <Box sx={{ maxWidth: 560 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Motivos de finalização</Typography>
              <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                <TextField fullWidth size="small" label="Motivo" value={reasonText} onChange={e => setReasonText(e.target.value)} onKeyDown={e => e.key === "Enter" && saveReason()} />
                <Button variant="contained" startIcon={editingReason ? <Save /> : <Add />} onClick={saveReason}>{editingReason ? t("pages.common.save") : t("pages.common.add")}</Button>
              </Stack>
              <List dense>
                {reasons.map(r => (
                  <ListItem key={r.id} divider secondaryAction={
                    <>
                      <IconButton size="small" onClick={() => { setEditingReason(r.id); setReasonText(r.name); }} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={() => removeReason(r.id)} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton>
                    </>
                  }>
                    <ListItemText primary={r.name} />
                  </ListItem>
                ))}
                {reasons.length === 0 && <Typography variant="body2" color="text.secondary">{t("mainDrawer.appBar.notRegister")}</Typography>}
              </List>
            </Box>
          )}

          {tab === "lgpd" && (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>{selectField("enableLGPD", "settings.settings.options.enableLGPD")}</Grid>
              {LGPD.map(([key, label, type]) => (
                <Grid item xs={12} sm={type ? 12 : 6} key={key}>
                  {type ? <TextSetting k={key} label={`settings.${label}`} multiline={key === "lgpdMessage"} settings={settings} onSave={update} /> : selectField(key, `settings.${label}`, [["enabled", "settings.settings.LGPD.enabled"], ["disabled", "settings.settings.LGPD.disabled"]])}
                </Grid>
              ))}
            </Grid>
          )}

          {tab === "whitelabel" && user.super && (
            <Stack spacing={2} sx={{ maxWidth: 560 }}>
              <Typography variant="subtitle2">{t("whitelabel.sections.general")}</Typography>
              <TextSetting k="appName" label="whitelabel.appName" multiline={false} settings={settings} onSave={update} />
              <Typography variant="subtitle2">{t("whitelabel.sections.colors")}</Typography>
              <Stack direction="row" spacing={2}>
                <TextField type="color" size="small" label={t("whitelabel.primaryColorLight")} value={settings.primaryColorLight || "#065183"} onChange={e => update("primaryColorLight", e.target.value, true)} sx={{ width: 220 }} />
              </Stack>
            </Stack>
          )}
        </Box>
      </Section>
    </Page>
  );
};

export default Settings;
