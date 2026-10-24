import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { format } from "date-fns";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, MenuItem,
  Stack, Switch, Tab, Tabs, TextField, Typography
} from "@mui/material";
import AttachFile from "@mui/icons-material/AttachFile";
import api from "../services/api";
import toastError from "../errors/toastError";

const EDITABLE = ["INATIVA", "PROGRAMADA", "CANCELADA"];
const toLocalInput = d => (d ? format(new Date(d), "yyyy-MM-dd'T'HH:mm") : "");

const empty = {
  name: "", message1: "", message2: "", message3: "", message4: "", message5: "",
  confirmationMessage1: "", confirmationMessage2: "", confirmationMessage3: "", confirmationMessage4: "", confirmationMessage5: "",
  confirmation: false, contactListId: "", tagListId: "", whatsappId: "", queueId: "", scheduledAt: "",
  openTicket: "disabled", statusTicket: "closed",
  isRecurring: false, recurrenceType: "", recurrenceInterval: 1, maxExecutions: 0, recurrenceEndDate: "", nonBusinessDays: "normal"
};

// campaigns.dialog.* + recurrenceSection.*
const CampaignModal = ({ open, onClose, campaignId, onSaved }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(empty);
  const [status, setStatus] = useState("INATIVA");
  const [mediaName, setMediaName] = useState("");
  const [file, setFile] = useState(null);
  const [tab, setTab] = useState(0);
  const [msgTab, setMsgTab] = useState(1);
  const [lists, setLists] = useState([]);
  const [tags, setTags] = useState([]);
  const [whatsapps, setWhatsapps] = useState([]);
  const [queues, setQueues] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(Boolean(campaignId));
  const readonly = Boolean(campaignId) && !EDITABLE.includes(status);

  useEffect(() => {
    api.get("/contact-lists/list").then(({ data }) => setLists(data)).catch(() => undefined);
    api.get("/tags/list", { params: { kanban: 0 } }).then(({ data }) => setTags(data)).catch(() => undefined);
    api.get("/whatsapp/filter").then(({ data }) => setWhatsapps(data)).catch(() => undefined);
    api.get("/queue").then(({ data }) => setQueues(data)).catch(() => undefined);
    if (!campaignId) return;
    api.get(`/campaigns/${campaignId}`)
      .then(({ data }) => {
        const next = { ...empty };
        Object.keys(empty).forEach(k => { if (data[k] !== null && data[k] !== undefined) next[k] = data[k]; });
        next.scheduledAt = toLocalInput(data.scheduledAt);
        next.recurrenceEndDate = data.recurrenceEndDate ? format(new Date(data.recurrenceEndDate), "yyyy-MM-dd") : "";
        setForm(next);
        setStatus(data.status);
        setMediaName(data.mediaName ?? "");
      })
      .catch(toastError)
      .finally(() => setLoading(false));
  }, [campaignId]);

  const set = key => e => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm(f => ({ ...f, [key]: value }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        contactListId: form.contactListId || null,
        tagListId: form.contactListId ? null : form.tagListId || null,
        whatsappId: form.whatsappId || null,
        queueId: form.queueId || null,
        scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
        recurrenceType: form.isRecurring ? form.recurrenceType || null : null,
        recurrenceInterval: Number(form.recurrenceInterval) || 1,
        maxExecutions: Number(form.maxExecutions) || 0,
        recurrenceEndDate: form.isRecurring && form.recurrenceEndDate ? new Date(`${form.recurrenceEndDate}T23:59:59`).toISOString() : null
      };
      const { data } = campaignId ? await api.put(`/campaigns/${campaignId}`, payload) : await api.post("/campaigns", payload);
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        await api.post(`/campaigns/${data.id}/media-upload`, fd);
      }
      toast.success(t("campaigns.toasts.success"));
      onSaved?.();
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  const removeMedia = async () => {
    try {
      await api.delete(`/campaigns/${campaignId}/media-upload`);
      setMediaName("");
    } catch (err) {
      toastError(err);
    }
  };

  const activeTab = form.confirmation ? tab : 0;
  const prefix = activeTab === 0 ? "message" : "confirmationMessage";
  const title = readonly ? t("campaigns.dialog.readonly") : campaignId ? t("campaigns.dialog.update") : t("campaigns.dialog.new");

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        {loading ? (
          <Box sx={{ py: 6, display: "grid", placeItems: "center" }}><CircularProgress /></Box>
        ) : (
          <Stack spacing={2}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField fullWidth size="small" autoFocus label={t("campaigns.dialog.form.name")} value={form.name} onChange={set("name")} disabled={readonly} required />
              <TextField fullWidth select size="small" label={t("campaigns.dialog.form.confirmation")} value={form.confirmation ? "true" : "false"}
                onChange={e => setForm(f => ({ ...f, confirmation: e.target.value === "true" }))} disabled={readonly}>
                <MenuItem value="false">{t("campaigns.table.disabled")}</MenuItem>
                <MenuItem value="true">{t("campaigns.table.enabled")}</MenuItem>
              </TextField>
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField fullWidth select size="small" label={t("campaigns.dialog.form.contactList")} value={form.contactListId} onChange={set("contactListId")} disabled={readonly}>
                <MenuItem value="">{t("campaigns.dialog.form.noAudience")}</MenuItem>
                {lists.map(l => <MenuItem key={l.id} value={l.id}>{l.name} ({l.contactsCount ?? 0})</MenuItem>)}
              </TextField>
              <TextField fullWidth select size="small" label={t("campaigns.dialog.form.tagList")} value={form.tagListId} onChange={set("tagListId")} disabled={readonly || Boolean(form.contactListId)}>
                <MenuItem value="">{t("campaigns.dialog.form.noAudience")}</MenuItem>
                {tags.map(tag => <MenuItem key={tag.id} value={tag.id}>{tag.name}</MenuItem>)}
              </TextField>
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField fullWidth select size="small" label={t("campaigns.dialog.form.whatsapp")} value={form.whatsappId} onChange={set("whatsappId")} disabled={readonly}>
                <MenuItem value="">Padrão</MenuItem>
                {whatsapps.map(w => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
              </TextField>
              <TextField fullWidth type="datetime-local" size="small" label={t("campaigns.dialog.form.scheduledAt")} value={form.scheduledAt}
                onChange={set("scheduledAt")} InputLabelProps={{ shrink: true }} disabled={readonly} />
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField fullWidth select size="small" label={t("campaigns.dialog.form.openTicket")} value={form.openTicket} onChange={set("openTicket")} disabled={readonly}>
                <MenuItem value="enabled">{t("campaigns.dialog.form.enabledOpenTicket")}</MenuItem>
                <MenuItem value="disabled">{t("campaigns.dialog.form.disabledOpenTicket")}</MenuItem>
              </TextField>
              <TextField fullWidth select size="small" label={t("campaigns.dialog.form.statusTicket")} value={form.statusTicket} onChange={set("statusTicket")} disabled={readonly || form.openTicket !== "enabled"}>
                <MenuItem value="open">{t("campaigns.dialog.form.openTicketStatus")}</MenuItem>
                <MenuItem value="pending">{t("campaigns.dialog.form.pendingTicketStatus")}</MenuItem>
                <MenuItem value="closed">{t("campaigns.dialog.form.closedTicketStatus")}</MenuItem>
              </TextField>
              <TextField fullWidth select size="small" label={t("campaigns.dialog.form.queue")} value={form.queueId} onChange={set("queueId")} disabled={readonly || form.openTicket !== "enabled"}>
                <MenuItem value="">—</MenuItem>
                {queues.map(q => <MenuItem key={q.id} value={q.id}>{q.name}</MenuItem>)}
              </TextField>
            </Stack>

            <Box>
              <Tabs value={activeTab} onChange={(_e, v) => setTab(v)} sx={{ minHeight: 36 }}>
                <Tab label={t("campaigns.dialog.tabs.messages")} sx={{ minHeight: 36, textTransform: "none" }} />
                {form.confirmation && <Tab label={t("campaigns.dialog.tabs.confirmations")} sx={{ minHeight: 36, textTransform: "none" }} />}
              </Tabs>
              <Tabs value={msgTab} onChange={(_e, v) => setMsgTab(v)} variant="scrollable" sx={{ minHeight: 32, mt: 0.5 }}>
                {[1, 2, 3, 4, 5].map(i => (
                  <Tab key={i} value={i} sx={{ minHeight: 32, textTransform: "none", fontSize: 13 }}
                    label={`${i}${form[`${prefix}${i}`]?.trim() ? " •" : ""}`} />
                ))}
              </Tabs>
              <TextField
                fullWidth multiline minRows={5} size="small" sx={{ mt: 1 }}
                label={t(`campaigns.dialog.form.${prefix}${msgTab}`)}
                placeholder={t("campaigns.dialog.form.messagePlaceholder")}
                value={form[`${prefix}${msgTab}`]}
                onChange={set(`${prefix}${msgTab}`)}
                disabled={readonly}
              />
              <Typography variant="caption" color="text.secondary">{t("campaigns.dialog.help")}</Typography>
            </Box>

            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Button component="label" variant="outlined" size="small" startIcon={<AttachFile />} disabled={readonly}>
                {file ? file.name : mediaName || t("campaigns.dialog.buttons.attach")}
                <input type="file" hidden onChange={e => setFile(e.target.files[0] ?? null)} />
              </Button>
              {mediaName && !file && !readonly && (
                <Button size="small" color="error" onClick={removeMedia}>{t("campaigns.dialog.form.removeMedia")}</Button>
              )}
            </Stack>

            <Divider />
            <Typography variant="subtitle2">{t("recurrenceSection.title")}</Typography>
            <Typography variant="caption" color="text.secondary">{t("recurrenceSection.description")}</Typography>
            <FormControlLabel
              control={<Switch checked={form.isRecurring} onChange={set("isRecurring")} disabled={readonly} />}
              label={t("campaigns.dialog.form.recurring")}
            />
            {form.isRecurring && (
              <>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <TextField fullWidth select size="small" label={t("recurrenceSection.labelInterval")} value={form.recurrenceType} onChange={set("recurrenceType")} disabled={readonly}>
                    {["minutes", "days", "weeks", "months"].map(u => <MenuItem key={u} value={u}>{t(`recurrenceSection.options.${u}`)}</MenuItem>)}
                  </TextField>
                  <TextField fullWidth type="number" size="small" label={t("recurrenceSection.intervalFilterValue")} value={form.recurrenceInterval}
                    onChange={set("recurrenceInterval")} inputProps={{ min: 1 }} disabled={readonly} />
                  <TextField fullWidth type="number" size="small" label={t("recurrenceSection.sendAsManyTimes")} value={form.maxExecutions}
                    onChange={set("maxExecutions")} inputProps={{ min: 0 }} helperText="0 = sem limite" disabled={readonly} />
                </Stack>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <TextField fullWidth type="date" size="small" label={t("campaigns.dialog.form.endDate")} value={form.recurrenceEndDate}
                    onChange={set("recurrenceEndDate")} InputLabelProps={{ shrink: true }} disabled={readonly} />
                  <TextField fullWidth select size="small" label="Dias não úteis" value={form.nonBusinessDays} onChange={set("nonBusinessDays")} disabled={readonly}>
                    <MenuItem value="normal">{t("recurrenceSection.shipNormallyOnNonbusinessDays")}</MenuItem>
                    <MenuItem value="before">{t("recurrenceSection.sendOneBusinessDayBefore")}</MenuItem>
                    <MenuItem value="after">{t("recurrenceSection.sendOneBusinessDayLater")}</MenuItem>
                  </TextField>
                </Stack>
                {!form.scheduledAt && <Alert severity="info" variant="outlined">{t("campaigns.dialog.form.scheduledAt")}: obrigatório para campanhas recorrentes.</Alert>}
              </>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("campaigns.dialog.buttons.close")}</Button>
        {!readonly && (
          <Button variant="contained" onClick={save} disabled={saving || loading || !form.name.trim()}>
            {saving ? <CircularProgress size={20} color="inherit" /> : campaignId ? t("campaigns.dialog.buttons.edit") : t("campaigns.dialog.buttons.add")}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default CampaignModal;
