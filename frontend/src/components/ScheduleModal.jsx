import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { format } from "date-fns";
import {
  Autocomplete, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem,
  Stack, Switch, TextField, Typography, Divider
} from "@mui/material";
import api from "../services/api";
import toastError from "../errors/toastError";
import useDebounce from "../hooks/useDebounce";

const empty = {
  body: "", contactId: null, sendAt: format(new Date(Date.now() + 3600000), "yyyy-MM-dd'T'HH:mm"), whatsappId: "", assinar: false,
  openTicket: false, statusTicket: "closed", intervalUnit: "", intervalValue: 1, repeatCount: 0, nonBusinessDays: "normal"
};

// scheduleModal + recurrenceSection
const ScheduleModal = ({ open, onClose, scheduleId, contactId, defaultDate, onSaved }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ ...empty, contactId: contactId ?? null, ...(defaultDate ? { sendAt: defaultDate } : {}) });
  const [contact, setContact] = useState(null);
  const [options, setOptions] = useState([]);
  const [search, setSearch] = useState("");
  const [whatsapps, setWhatsapps] = useState([]);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const debounced = useDebounce(search, 350);

  useEffect(() => {
    api.get("/whatsapp/filter").then(({ data }) => setWhatsapps(data)).catch(() => undefined);
    if (contactId) api.get(`/contacts/${contactId}`).then(({ data }) => setContact(data)).catch(() => undefined);
    if (scheduleId) {
      api.get(`/schedules/${scheduleId}`).then(({ data }) => {
        setForm({ ...empty, ...data, sendAt: format(new Date(data.sendAt), "yyyy-MM-dd'T'HH:mm"), whatsappId: data.whatsappId ?? "", intervalUnit: data.intervalUnit ?? "" });
        setContact(data.contact);
      }).catch(toastError);
    }
  }, [scheduleId, contactId]);

  useEffect(() => {
    api.get("/contacts/list", { params: { searchParam: debounced } }).then(({ data }) => setOptions(data)).catch(() => undefined);
  }, [debounced]);

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const save = async () => {
    if (!form.body.trim() || !contact) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        contactId: contact.id,
        sendAt: new Date(form.sendAt).toISOString(),
        whatsappId: form.whatsappId || null,
        intervalUnit: form.intervalUnit || null,
        repeatCount: form.intervalUnit ? Number(form.repeatCount) : 0
      };
      const { data } = scheduleId ? await api.put(`/schedules/${scheduleId}`, payload) : await api.post("/schedules", payload);
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        await api.post(`/schedules/${data.id}/media-upload`, fd);
      }
      toast.success(t("scheduleModal.success"));
      onSaved?.();
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{scheduleId ? t("scheduleModal.title.edit") : t("scheduleModal.title.add")}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Autocomplete
            options={options}
            value={contact}
            disabled={Boolean(contactId)}
            onChange={(_e, v) => setContact(v)}
            onInputChange={(_e, v) => setSearch(v)}
            filterOptions={x => x}
            getOptionLabel={o => `${o.name} - ${o.number}`}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            renderInput={params => <TextField {...params} size="small" label={t("scheduleModal.form.contact")} />}
          />
          <TextField multiline minRows={4} size="small" label={t("scheduleModal.form.body")} value={form.body} onChange={set("body")} helperText="Variáveis: {{name}}, {{firstName}}, {{greeting}}, {{date}}, {{hour}}" />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField fullWidth type="datetime-local" size="small" label={t("scheduleModal.form.sendAt")} value={form.sendAt} onChange={set("sendAt")} InputLabelProps={{ shrink: true }} />
            <TextField fullWidth select size="small" label={t("campaigns.dialog.form.whatsapp")} value={form.whatsappId} onChange={set("whatsappId")}>
              <MenuItem value="">Padrão</MenuItem>
              {whatsapps.map(w => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
            </TextField>
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }}>
            <FormControlLabel control={<Switch checked={form.assinar} onChange={set("assinar")} />} label={t("scheduleModal.form.assinar")} />
            <FormControlLabel control={<Switch checked={form.openTicket} onChange={set("openTicket")} />} label={t("campaigns.dialog.form.openTicket")} />
            {form.openTicket && (
              <TextField select size="small" label={t("campaigns.dialog.form.statusTicket")} value={form.statusTicket} onChange={set("statusTicket")} sx={{ minWidth: 160 }}>
                <MenuItem value="open">{t("campaigns.dialog.form.openTicketStatus")}</MenuItem>
                <MenuItem value="pending">{t("campaigns.dialog.form.pendingTicketStatus")}</MenuItem>
                <MenuItem value="closed">{t("campaigns.dialog.form.closedTicketStatus")}</MenuItem>
              </TextField>
            )}
          </Stack>
          <Button component="label" variant="outlined" size="small" sx={{ alignSelf: "flex-start" }}>
            {file ? file.name : form.mediaName || t("campaigns.dialog.buttons.attach")}
            <input type="file" hidden onChange={e => setFile(e.target.files[0])} />
          </Button>

          <Divider />
          <Typography variant="subtitle2">{t("recurrenceSection.title")}</Typography>
          <Typography variant="caption" color="text.secondary">{t("recurrenceSection.description")}</Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField fullWidth select size="small" label={t("recurrenceSection.labelInterval")} value={form.intervalUnit} onChange={set("intervalUnit")}>
              <MenuItem value="">—</MenuItem>
              {["minutes", "days", "weeks", "months"].map(u => <MenuItem key={u} value={u}>{t(`recurrenceSection.options.${u}`)}</MenuItem>)}
            </TextField>
            <TextField fullWidth type="number" size="small" label={t("recurrenceSection.intervalFilterValue")} value={form.intervalValue} onChange={set("intervalValue")} disabled={!form.intervalUnit} inputProps={{ min: 1 }} />
            <TextField fullWidth type="number" size="small" label={t("recurrenceSection.sendAsManyTimes")} value={form.repeatCount} onChange={set("repeatCount")} disabled={!form.intervalUnit} inputProps={{ min: 0 }} />
          </Stack>
          {form.intervalUnit && (
            <TextField select size="small" label="Dias não úteis" value={form.nonBusinessDays} onChange={set("nonBusinessDays")}>
              <MenuItem value="normal">{t("recurrenceSection.shipNormallyOnNonbusinessDays")}</MenuItem>
              <MenuItem value="before">{t("recurrenceSection.sendOneBusinessDayBefore")}</MenuItem>
              <MenuItem value="after">{t("recurrenceSection.sendOneBusinessDayLater")}</MenuItem>
            </TextField>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("scheduleModal.buttons.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={saving || !form.body.trim() || !contact}>
          {saving ? <CircularProgress size={20} color="inherit" /> : scheduleId ? t("scheduleModal.buttons.okEdit") : t("scheduleModal.buttons.okAdd")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ScheduleModal;
