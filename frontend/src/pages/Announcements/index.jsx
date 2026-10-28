import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Typography
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import { Page, Section, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { useAuth } from "../../context/AuthContext";

const PRIORITY = { 1: ["high", "error"], 2: ["medium", "warning"], 3: ["low", "default"] };

const Announcements = () => {
  const { t } = useTranslation();
  const [records, setRecords] = useState([]);
  const [modal, setModal] = useState(null);
  const { user } = useAuth();

  const load = () => api.get("/announcements").then(({ data }) => setRecords(data.records)).catch(toastError);
  useEffect(() => { load(); }, []);

  const save = async () => {
    const { record } = modal;
    try {
      if (record.id) await api.put(`/announcements/${record.id}`, record);
      else await api.post("/announcements", record);
      toast.success(t("announcements.toasts.success"));
      setModal(null);
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const remove = async id => {
    try {
      await api.delete(`/announcements/${id}`);
      toast.success(t("announcements.toasts.deleted"));
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const setField = key => e => setModal(m => ({ ...m, record: { ...m.record, [key]: e.target.value } }));

  return (
    <Page
      title={t("announcements.title")}
      count={records.length}
      subtitle={user?.super
        ? "Informativos criados aqui aparecem para todas as empresas (avisos de manutenção e mudanças no sistema)."
        : `Informativos criados aqui aparecem apenas para os usuários da ${user?.company?.name ?? "sua empresa"}.`}
      actions={<Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit", record: { title: "", text: "", priority: 3, status: true } })}>{t("announcements.buttons.add")}</Button>}
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("announcements.table.priority")}</TableCell>
                <TableCell>{t("announcements.dialog.form.title")}</TableCell>
                <TableCell>{t("announcements.table.text")}</TableCell>
                <TableCell>{t("announcements.table.status")}</TableCell>
                <TableCell align="right">{t("announcements.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {records.map(r => {
                const [label, color] = PRIORITY[r.priority] ?? PRIORITY[3];
                return (
                  <TableRow key={r.id} hover>
                    <TableCell><Chip size="small" color={color} label={t(`announcements.dialog.form.${label}`)} /></TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{r.title}</TableCell>
                    <TableCell sx={{ maxWidth: 420 }}><Typography variant="body2" noWrap>{r.text}</Typography></TableCell>
                    <TableCell>{r.status ? t("announcements.active") : t("announcements.inactive")}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <IconButton size="small" onClick={() => setModal({ type: "edit", record: r })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={() => setModal({ type: "delete", record: r })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
        {records.length === 0 && <EmptyState title={t("mainDrawer.appBar.notRegister")} />}
      </Section>

      <Dialog open={modal?.type === "edit"} onClose={() => setModal(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{modal?.record?.id ? t("announcements.dialog.update") : t("announcements.dialog.add")}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField size="small" label={t("announcements.dialog.form.title")} value={modal?.record?.title ?? ""} onChange={setField("title")} />
            <TextField multiline minRows={4} size="small" label={t("announcements.dialog.form.text")} value={modal?.record?.text ?? ""} onChange={setField("text")} />
            <Stack direction="row" spacing={2}>
              <TextField fullWidth select size="small" label={t("announcements.dialog.form.priority")} value={modal?.record?.priority ?? 3} onChange={setField("priority")}>
                <MenuItem value={1}>{t("announcements.dialog.form.high")}</MenuItem>
                <MenuItem value={2}>{t("announcements.dialog.form.medium")}</MenuItem>
                <MenuItem value={3}>{t("announcements.dialog.form.low")}</MenuItem>
              </TextField>
              <TextField fullWidth select size="small" label={t("announcements.dialog.form.status")} value={String(modal?.record?.status ?? true)} onChange={e => setModal(m => ({ ...m, record: { ...m.record, status: e.target.value === "true" } }))}>
                <MenuItem value="true">{t("announcements.dialog.form.active")}</MenuItem>
                <MenuItem value="false">{t("announcements.dialog.form.inactive")}</MenuItem>
              </TextField>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setModal(null)}>{t("announcements.dialog.buttons.cancel")}</Button>
          <Button variant="contained" onClick={save} disabled={!modal?.record?.title || !modal?.record?.text}>{modal?.record?.id ? t("announcements.dialog.buttons.edit") : t("announcements.dialog.buttons.add")}</Button>
        </DialogActions>
      </Dialog>
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={t("announcements.confirmationModal.deleteTitle")} onConfirm={() => remove(modal.record.id)}>
        {t("announcements.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Announcements;
