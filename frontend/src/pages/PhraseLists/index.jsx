import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Skeleton, Stack,
  Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import Campaign from "@mui/icons-material/CampaignOutlined";
import { Page, Section, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";

// campaignsPhrase — campanha que dispara um fluxo quando o contato envia a frase
const PhraseCampaignDialog = ({ open, onClose, record }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: record?.name ?? "", phrase: record?.phrase ?? "", flowId: record?.flowId ?? "", whatsappId: record?.whatsappId ?? "",
    status: record?.status ?? true
  });
  const [flows, setFlows] = useState([]);
  const [whatsapps, setWhatsapps] = useState([]);

  useEffect(() => {
    api.get("/flowbuilder").then(({ data }) => setFlows(data.flows)).catch(toastError);
    api.get("/whatsapp").then(({ data }) => setWhatsapps(data)).catch(toastError);
  }, []);

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const save = async () => {
    try {
      if (record) await api.put("/flowcampaign", { ...form, id: record.id });
      else await api.post("/flowcampaign", form);
      toast.success(t("campaignsPhrase.saveCampaign"));
      onClose();
    } catch (err) {
      toastError(err);
    }
  };

  const valid = form.name.trim() && form.phrase.trim() && form.flowId && form.whatsappId;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{record ? t("campaignsPhrase.editCampaignWithFlowByPhrase") : t("campaignsPhrase.newCampaignWithFlowByPhrase")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField size="small" autoFocus label={t("campaignsPhrase.phraseTriggerName")} value={form.name} onChange={set("name")} />
          <TextField select size="small" label={t("campaignsPhrase.chooseAStream")} value={form.flowId} onChange={set("flowId")}>
            {flows.map(f => <MenuItem key={f.id} value={f.id}>{f.name}{f.active ? "" : " (inativo)"}</MenuItem>)}
          </TextField>
          <TextField size="small" label={t("campaignsPhrase.whichPhraseTriggersTheFlow")} value={form.phrase} onChange={set("phrase")} helperText="A mensagem do contato precisa ser igual à frase (maiúsculas/minúsculas são ignoradas)." />
          <TextField select size="small" label={t("campaignsPhrase.selectAConnection")} value={form.whatsappId} onChange={set("whatsappId")}>
            {whatsapps.map(w => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
          </TextField>
          <FormControlLabel control={<Switch checked={Boolean(form.status)} onChange={set("status")} />} label={t("campaignsPhrase.status")} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("campaignsPhrase.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={!valid}>{record ? t("campaignsPhrase.saveCampaign") : t("campaignsPhrase.createCampaign")}</Button>
      </DialogActions>
    </Dialog>
  );
};

const PhraseLists = () => {
  const { t } = useTranslation();
  const [records, setRecords] = useState(null);
  const [modal, setModal] = useState(null);

  const load = useCallback(() => {
    api.get("/flowcampaign").then(({ data }) => setRecords(data.flow)).catch(toastError);
  }, []);
  useEffect(load, [load]);

  const remove = async id => {
    try {
      await api.delete(`/flowcampaign/${id}`);
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const toggle = async r => {
    try {
      await api.put("/flowcampaign", { id: r.id, status: !r.status });
      load();
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page
      title={t("campaignsPhrase.campaignsFlow")}
      subtitle="Campanhas de frase (gatilho de fluxo)"
      count={records?.length}
      actions={<Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("campaigns.buttons.add")}</Button>}
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("campaignsPhrase.name")}</TableCell>
                <TableCell>Frase</TableCell>
                <TableCell>Fluxo</TableCell>
                <TableCell>Conexão</TableCell>
                <TableCell>{t("campaignsPhrase.status")}</TableCell>
                <TableCell align="right">{t("pages.common.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!records && [1, 2].map(i => <TableRow key={i}><TableCell colSpan={6}><Skeleton /></TableCell></TableRow>)}
              {records?.map(r => (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" label={r.phrase} /></TableCell>
                  <TableCell>{r.flow?.name ?? "-"}</TableCell>
                  <TableCell>{r.whatsapp?.name ?? "-"}</TableCell>
                  <TableCell><Switch size="small" checked={r.status} onChange={() => toggle(r)} inputProps={{ "aria-label": t("campaignsPhrase.status") }} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("pages.common.edit")}><IconButton size="small" onClick={() => setModal({ type: "edit", record: r })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "delete", record: r })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {records?.length === 0 && <EmptyState icon={<Campaign />} title={t("pages.common.noRecords")} />}
      </Section>
      {modal?.type === "edit" && <PhraseCampaignDialog open record={modal.record} onClose={() => { setModal(null); load(); }} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={`${t("pages.common.delete")} ${modal?.record?.name ?? ""}?`} onConfirm={() => remove(modal.record.id)}>
        {t("prompts.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default PhraseLists;
