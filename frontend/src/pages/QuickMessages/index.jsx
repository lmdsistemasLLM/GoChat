import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Skeleton, Stack, Switch,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import AttachFile from "@mui/icons-material/AttachFile";
import { Page, Section, SearchField, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";
import { useAuth } from "../../context/AuthContext";

// quickMessages.dialog — Atalho, Resposta, Geral (Permitir editar), Permitir visão, anexo
const QuickMessageDialog = ({ open, onClose, record }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ shortcode: record?.shortcode ?? "", message: record?.message ?? "", geral: record?.geral ?? false, visao: record?.visao ?? true });
  const [file, setFile] = useState(null);
  const [removeMedia, setRemoveMedia] = useState(false);

  const save = async () => {
    try {
      const { data } = record ? await api.put(`/quick-messages/${record.id}`, form) : await api.post("/quick-messages", form);
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        await api.post(`/quick-messages/${data.id}/media-upload`, fd);
      } else if (removeMedia) {
        await api.delete(`/quick-messages/${data.id}/media-upload`);
      }
      toast.success(t("quickMessages.toasts.success"));
      onClose();
    } catch (err) {
      toastError(err);
    }
  };

  const currentMedia = !removeMedia && record?.mediaName;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t("quickMessages.dialog.title")} — {record ? t("quickMessages.dialog.edit") : t("quickMessages.dialog.add")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField size="small" autoFocus label={t("quickMessages.dialog.shortcode")} value={form.shortcode} onChange={e => setForm(f => ({ ...f, shortcode: e.target.value.replace(/\s/g, "") }))} helperText="Digite / no atendimento para usar" />
          <TextField multiline minRows={4} size="small" label={t("quickMessages.dialog.message")} value={form.message} onChange={e => setForm(f => ({ ...f, message: e.target.value }))} helperText="Variáveis: {{name}}, {{firstName}}, {{greeting}}, {{user}}, {{protocol}}" />
          <Stack direction="row" spacing={2}>
            <FormControlLabel control={<Switch checked={form.geral} onChange={e => setForm(f => ({ ...f, geral: e.target.checked }))} />} label={t("quickMessages.dialog.geral")} />
            <FormControlLabel control={<Switch checked={form.visao} onChange={e => setForm(f => ({ ...f, visao: e.target.checked }))} />} label={t("quickMessages.dialog.visao")} />
          </Stack>
          <Stack direction="row" spacing={1} alignItems="center">
            <Button component="label" variant="outlined" size="small" startIcon={<AttachFile />}>
              {t("quickMessages.buttons.attach")}
              <input type="file" hidden onChange={e => setFile(e.target.files[0])} />
            </Button>
            {(file || currentMedia) && (
              <Chip label={file?.name ?? record.mediaName} onDelete={() => { setFile(null); setRemoveMedia(true); }} />
            )}
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("quickMessages.dialog.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={!form.shortcode || (!form.message && !file && !currentMedia)}>{t("quickMessages.dialog.save")}</Button>
      </DialogActions>
    </Dialog>
  );
};

const QuickMessages = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [records, setRecords] = useState(null);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const debounced = useDebounce(search);

  const load = useCallback(() => {
    api.get("/quick-messages", { params: { searchParam: debounced } }).then(({ data }) => setRecords(data.records)).catch(toastError);
  }, [debounced]);
  useEffect(load, [load]);
  useCompanySocket("quickemessage", load);

  const remove = async id => {
    try {
      await api.delete(`/quick-messages/${id}`);
      toast.success(t("quickMessages.toasts.deleted"));
    } catch (err) {
      toastError(err);
    }
  };

  const canEdit = r => r.userId === user.id || r.geral || user.profile === "admin";

  return (
    <Page
      title={t("quickMessages.title")}
      count={records?.length}
      actions={
        <>
          <SearchField value={search} onChange={setSearch} placeholder={t("quickMessages.searchPlaceholder")} />
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("quickMessages.buttons.add")}</Button>
        </>
      }
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("quickMessages.table.shortcode")}</TableCell>
                <TableCell>{t("quickMessages.table.message")}</TableCell>
                <TableCell>Mídia</TableCell>
                <TableCell>{t("quickMessages.table.status")}</TableCell>
                <TableCell align="right">{t("quickMessages.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!records && [1, 2].map(i => <TableRow key={i}><TableCell colSpan={5}><Skeleton /></TableCell></TableRow>)}
              {records?.map(r => (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>/{r.shortcode}</TableCell>
                  <TableCell sx={{ maxWidth: 420 }}><Typography variant="body2" noWrap>{r.message}</Typography></TableCell>
                  <TableCell>{r.mediaName ?? t("quickMessages.noAttachment")}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5}>
                      {r.geral && <Chip size="small" color="primary" label={t("quickMessages.global")} />}
                      {r.userId !== user.id && <Chip size="small" variant="outlined" label={r.user?.name ?? "-"} />}
                    </Stack>
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    {canEdit(r) && (
                      <>
                        <Tooltip title={t("quickMessages.buttons.edit")}><IconButton size="small" onClick={() => setModal({ type: "edit", record: r })} aria-label={t("quickMessages.buttons.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
                        <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "delete", record: r })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {records?.length === 0 && <EmptyState title={t("quickMessages.noQuickMessages")} />}
      </Section>
      {modal?.type === "edit" && <QuickMessageDialog open record={modal.record} onClose={() => { setModal(null); load(); }} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={t("quickMessages.confirmationModal.deleteTitle")} onConfirm={() => remove(modal.record.id)}>
        {t("quickMessages.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default QuickMessages;
