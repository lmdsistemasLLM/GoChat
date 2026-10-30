import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Avatar, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Grid, ListItemText, MenuItem, Switch, Tab, Tabs, TextField
} from "@mui/material";
import api, { BACKEND_URL } from "../services/api";
import toastError from "../errors/toastError";
import { useAuth } from "../context/AuthContext";

const PERMISSIONS = [
  "allTicket", "allHistoric", "allUserChat", "userClosePendingTicket", "allowSeeMessagesInPendingTickets",
  "showReturnQueueButton", "showTransferTicketButton", "showDashboard", "allowRealTime", "allowConnections",
  "showContacts", "showCampaign", "showFlow"
];

const EMPTY = {
  name: "", email: "", password: "", profile: "user", startWork: "00:00", endWork: "23:59", farewellMessage: "",
  whatsappId: "", queueIds: [], allowGroup: false, defaultTheme: "light", defaultMenu: "open",
  allTicket: "disabled", allHistoric: "disabled", allUserChat: "disabled", userClosePendingTicket: "enabled",
  allowSeeMessagesInPendingTickets: "enabled", showReturnQueueButton: "enabled", showTransferTicketButton: "enabled",
  showDashboard: "disabled", allowRealTime: "disabled", allowConnections: "disabled", showContacts: "enabled",
  showCampaign: "disabled", showFlow: "disabled"
};

// userModal — abas Geral e Permissões
const UserModal = ({ open, onClose, userId, selfEdit = false }) => {
  const { t } = useTranslation();
  const { user: me, setUser } = useAuth();
  const isAdmin = me.profile === "admin" || me.super;
  const [tab, setTab] = useState("general");
  const [form, setForm] = useState(EMPTY);
  const [queues, setQueues] = useState([]);
  const [whatsapps, setWhatsapps] = useState([]);
  const [loading, setLoading] = useState(Boolean(userId));
  const [saving, setSaving] = useState(false);
  const [image, setImage] = useState(null);

  useEffect(() => {
    if (isAdmin) {
      api.get("/queue").then(({ data }) => setQueues(data)).catch(() => undefined);
      api.get("/whatsapp/filter").then(({ data }) => setWhatsapps(data)).catch(() => undefined);
    }
    if (!userId) return;
    api.get(`/users/${userId}`)
      .then(({ data }) => setForm({ ...EMPTY, ...data, password: "", whatsappId: data.whatsappId ?? "", farewellMessage: data.farewellMessage ?? "", queueIds: (data.queues ?? []).map(q => q.id) }))
      .catch(toastError)
      .finally(() => setLoading(false));
  }, [userId, isAdmin]);

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const save = async () => {
    if (!form.name || !form.email || (!userId && !form.password)) {
      toast.error("Preencha nome, email e senha.");
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, whatsappId: form.whatsappId || null };
      if (!payload.password) delete payload.password;
      const { data } = userId ? await api.put(`/users/${userId}`, payload) : await api.post("/users", payload);
      if (image) {
        const fd = new FormData();
        fd.append("profileImage", image);
        await api.post(`/users/${data.id}/media-upload`, fd);
      }
      if (data.id === me.id) setUser(prev => ({ ...prev, ...data }));
      toast.success(t("userModal.success"));
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  const select = (key, label, options) => (
    <TextField fullWidth select size="small" label={label} value={form[key]} onChange={set(key)}>
      {options.map(([value, text]) => <MenuItem key={value} value={value}>{text}</MenuItem>)}
    </TextField>
  );
  const onOff = [["enabled", t("userModal.form.allHistoricEnabled")], ["disabled", t("userModal.form.allHistoricDisabled")]];
  const showPermissions = isAdmin && !selfEdit;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{userId ? t("userModal.title.edit") : t("userModal.title.add")}</DialogTitle>
      {showPermissions && (
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 3, borderBottom: 1, borderColor: "divider" }}>
          <Tab value="general" label={t("userModal.tabs.general")} />
          <Tab value="permissions" label={t("userModal.tabs.permissions")} />
        </Tabs>
      )}
      <DialogContent>
        {loading ? (
          <Box sx={{ textAlign: "center", py: 4 }}><CircularProgress /></Box>
        ) : tab === "general" ? (
          <Grid container spacing={2} sx={{ mt: 0 }}>
            <Grid item xs={12} sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <Avatar src={image ? URL.createObjectURL(image) : form.profileImage ? `${BACKEND_URL}/public/${form.profileImage}` : undefined} sx={{ width: 64, height: 64 }}>{form.name?.charAt(0)}</Avatar>
              <Button component="label" variant="outlined" size="small">
                {form.profileImage ? t("userModal.buttons.editImage") : t("userModal.buttons.addImage")}
                <input type="file" accept="image/*" hidden onChange={e => setImage(e.target.files[0])} />
              </Button>
            </Grid>
            <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={t("userModal.form.name")} value={form.name} onChange={set("name")} autoFocus /></Grid>
            <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={t("userModal.form.email")} type="email" value={form.email} onChange={set("email")} disabled={selfEdit && !isAdmin} /></Grid>
            <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={t("userModal.form.password")} type="password" autoComplete="new-password" value={form.password} onChange={set("password")} helperText={userId ? "Deixe em branco para manter (nova senha: 8+ caracteres, letras e números)" : "8+ caracteres, com letras e números"} /></Grid>
            {isAdmin && !selfEdit && (
              <Grid item xs={12} sm={6}>{select("profile", t("userModal.form.profile"), [["admin", "Admin"], ["supervisor", "Supervisor"], ["user", "User"]])}</Grid>
            )}
            {isAdmin && !selfEdit && (
              <>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth select size="small" label={t("queueSelect.inputLabel")}
                    SelectProps={{ multiple: true, renderValue: sel => queues.filter(q => sel.includes(q.id)).map(q => q.name).join(", ") }}
                    value={form.queueIds} onChange={e => setForm(f => ({ ...f, queueIds: e.target.value }))}
                  >
                    {queues.map(q => (
                      <MenuItem key={q.id} value={q.id} dense>
                        <Checkbox size="small" checked={form.queueIds.includes(q.id)} />
                        <ListItemText primary={q.name} />
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField fullWidth select size="small" label={t("userModal.form.whatsapp")} value={form.whatsappId} onChange={set("whatsappId")}>
                    <MenuItem value="">—</MenuItem>
                    {whatsapps.map(w => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={6} sm={3}><TextField fullWidth type="time" size="small" label={t("userModal.form.startWork")} value={form.startWork} onChange={set("startWork")} InputLabelProps={{ shrink: true }} /></Grid>
                <Grid item xs={6} sm={3}><TextField fullWidth type="time" size="small" label={t("userModal.form.endWork")} value={form.endWork} onChange={set("endWork")} InputLabelProps={{ shrink: true }} /></Grid>
              </>
            )}
            <Grid item xs={12} sm={6}>{select("defaultTheme", t("userModal.form.defaultTheme"), [["light", t("userModal.form.defaultThemeLight")], ["dark", t("userModal.form.defaultThemeDark")]])}</Grid>
            <Grid item xs={12} sm={6}>{select("defaultMenu", t("userModal.form.defaultMenu"), [["open", t("userModal.form.defaultMenuOpen")], ["closed", t("userModal.form.defaultMenuClosed")]])}</Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline minRows={2} size="small" label={t("userModal.form.farewellMessage")} value={form.farewellMessage} onChange={set("farewellMessage")} />
            </Grid>
          </Grid>
        ) : (
          <Grid container spacing={2} sx={{ mt: 0 }}>
            <Grid item xs={12} sm={6}>
              <FormControlLabel control={<Switch checked={Boolean(form.allowGroup)} onChange={set("allowGroup")} />} label={t("userModal.form.allowGroup")} />
            </Grid>
            {PERMISSIONS.map(key => (
              <Grid item xs={12} sm={6} key={key}>
                {select(key, t(`userModal.form.${key}`), onOff)}
              </Grid>
            ))}
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("userModal.buttons.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={saving || loading}>
          {saving ? <CircularProgress size={20} color="inherit" /> : userId ? t("userModal.buttons.okEdit") : t("userModal.buttons.okAdd")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default UserModal;
