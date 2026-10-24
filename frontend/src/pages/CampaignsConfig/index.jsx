import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, MenuItem, Paper, Skeleton, Stack,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Delete from "@mui/icons-material/DeleteOutline";
import { Page, Section } from "../../components/Page";
import CampaignsNav from "../../components/CampaignsNav";
import api from "../../services/api";
import toastError from "../../errors/toastError";

const INTERVALS = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120];
const AFTER = [0, 5, 10, 15, 20, 30, 40, 50, 100];
const GREATER = [0, 20, 30, 40, 60, 90, 120, 180, 300, 600];

// /campaigns-config — campaigns.settings.* (intervalos e variáveis)
const CampaignsConfig = () => {
  const { t } = useTranslation();
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [varModal, setVarModal] = useState(false);
  const [variable, setVariable] = useState({ key: "", value: "" });

  useEffect(() => {
    api.get("/campaign-settings")
      .then(({ data }) => {
        const map = Object.fromEntries(data.map(s => [s.key, s.value]));
        let variables = [];
        try { variables = JSON.parse(map.variables || "[]"); } catch { variables = []; }
        setSettings({
          messageInterval: Number(map.messageInterval ?? 20),
          longerIntervalAfter: Number(map.longerIntervalAfter ?? 20),
          greaterInterval: Number(map.greaterInterval ?? 60),
          variables
        });
      })
      .catch(toastError);
  }, []);

  const set = key => e => setSettings(s => ({ ...s, [key]: Number(e.target.value) }));
  const options = (list, current) => (list.includes(current) ? list : [...list, current].sort((a, b) => a - b));

  const save = async (next = settings) => {
    setSaving(true);
    try {
      await api.post("/campaign-settings", { settings: next });
      toast.success(t("campaigns.toasts.success"));
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };

  const addVariable = () => {
    const key = variable.key.replace(/[{}\s]/g, "");
    if (!key) return;
    const next = { ...settings, variables: [...settings.variables.filter(v => v.key !== key), { key, value: variable.value }] };
    setSettings(next);
    setVarModal(false);
    setVariable({ key: "", value: "" });
    save(next);
  };

  const removeVariable = key => {
    const next = { ...settings, variables: settings.variables.filter(v => v.key !== key) };
    setSettings(next);
    save(next);
  };

  return (
    <Page title={t("campaignsConfig.title")} subtitle={t("campaignsConfig.help")}>
      <CampaignsNav />
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="subtitle2" sx={{ mb: 2 }}>{t("campaigns.settings.randomInterval")}</Typography>
        {!settings ? <Skeleton height={56} /> : (
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>
              <TextField select fullWidth size="small" label={t("campaigns.settings.randomInterval")} value={settings.messageInterval} onChange={set("messageInterval")}>
                {options(INTERVALS, settings.messageInterval).map(v => (
                  <MenuItem key={v} value={v}>{v === 0 ? t("campaigns.settings.noBreak") : `${v} ${t("campaignsConfig.seconds")}`}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField select fullWidth size="small" label={t("campaigns.settings.intervalGapAfter")} value={settings.longerIntervalAfter} onChange={set("longerIntervalAfter")}>
                {options(AFTER, settings.longerIntervalAfter).map(v => (
                  <MenuItem key={v} value={v}>{v === 0 ? t("campaigns.settings.undefined") : `${v} ${t("campaigns.settings.messages")}`}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField select fullWidth size="small" label={t("campaigns.settings.laggerTriggerRange")} value={settings.greaterInterval} onChange={set("greaterInterval")}
                disabled={!settings.longerIntervalAfter}>
                {options(GREATER, settings.greaterInterval).map(v => (
                  <MenuItem key={v} value={v}>{v === 0 ? t("campaigns.settings.noBreak") : `${v} ${t("campaignsConfig.seconds")}`}</MenuItem>
                ))}
              </TextField>
            </Grid>
          </Grid>
        )}
        <Stack direction="row" justifyContent="flex-end" sx={{ mt: 2 }}>
          <Button variant="contained" onClick={() => save()} disabled={!settings || saving}>
            {saving ? <CircularProgress size={20} color="inherit" /> : t("campaigns.settings.save")}
          </Button>
        </Stack>
      </Paper>

      <Section>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ p: 1.5 }}>
          <Typography variant="subtitle2">{t("campaignsConfig.variables")}</Typography>
          <Button size="small" variant="outlined" startIcon={<Add />} onClick={() => setVarModal(true)} disabled={!settings}>{t("campaigns.settings.addVar")}</Button>
        </Stack>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("campaigns.settings.shortcut")}</TableCell>
                <TableCell>{t("campaigns.settings.content")}</TableCell>
                <TableCell align="right">{t("pages.common.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {settings?.variables.map(v => (
                <TableRow key={v.key} hover>
                  <TableCell sx={{ fontFamily: "monospace" }}>{`{${v.key}}`}</TableCell>
                  <TableCell>{v.value}</TableCell>
                  <TableCell align="right">
                    <Tooltip title={t("pages.common.delete")}>
                      <IconButton size="small" aria-label={t("pages.common.delete")} onClick={() => removeVariable(v.key)}><Delete fontSize="small" /></IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
              {settings?.variables.length === 0 && (
                <TableRow><TableCell colSpan={3} align="center" sx={{ py: 3, color: "text.secondary" }}>{t("pages.common.noRecords")}</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </Box>
      </Section>

      <Dialog open={varModal} onClose={() => setVarModal(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{t("campaigns.settings.addVar")}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField size="small" autoFocus label={t("campaigns.settings.shortcut")} value={variable.key}
              onChange={e => setVariable(v => ({ ...v, key: e.target.value }))} helperText={variable.key ? `{${variable.key.replace(/[{}\s]/g, "")}}` : " "} />
            <TextField size="small" multiline minRows={2} label={t("campaigns.settings.content")} value={variable.value}
              onChange={e => setVariable(v => ({ ...v, value: e.target.value }))} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setVarModal(false)}>{t("campaigns.settings.close")}</Button>
          <Button variant="contained" onClick={addVariable} disabled={!variable.key.replace(/[{}\s]/g, "")}>{t("campaigns.settings.add")}</Button>
        </DialogActions>
      </Dialog>
    </Page>
  );
};

export default CampaignsConfig;
