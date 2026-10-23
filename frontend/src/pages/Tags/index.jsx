import React, { useCallback, useEffect, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Skeleton, Stack, Table,
  TableBody, TableCell, TableHead, TablePagination, TableRow, TextField, Tooltip
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import ArrowBack from "@mui/icons-material/ArrowBack";
import Download from "@mui/icons-material/Download";
import { Page, Section, SearchField, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";

const tagEvent = companyId => `company${companyId}-tag`;

// tagModal — Nova Tag / Nova Lane
const TagModal = ({ open, onClose, tag, kanban, lanes }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: tag?.name ?? "", color: tag?.color ?? "#2196F3", timeLane: tag?.timeLane ?? 0, nextLaneId: tag?.nextLaneId ?? "",
    greetingMessageLane: tag?.greetingMessageLane ?? "", rollbackLaneId: tag?.rollbackLaneId ?? ""
  });
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));

  const save = async () => {
    try {
      const payload = { ...form, kanban: kanban ? 1 : 0, nextLaneId: form.nextLaneId || null, rollbackLaneId: form.rollbackLaneId || null, timeLane: Number(form.timeLane) || 0 };
      if (tag) await api.put(`/tags/${tag.id}`, payload);
      else await api.post("/tags", payload);
      toast.success(kanban ? t("tagModal.successKanban") : t("tagModal.success"));
      onClose();
    } catch (err) {
      toastError(err);
    }
  };

  const otherLanes = (lanes ?? []).filter(l => l.id !== tag?.id);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{kanban ? (tag ? t("tagModal.title.editKanban") : t("tagModal.title.addKanban")) : tag ? t("tagModal.title.edit") : t("tagModal.title.add")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField size="small" autoFocus label={t("tagModal.form.name")} value={form.name} onChange={set("name")} />
          <TextField size="small" type="color" label={t("tagModal.form.color")} value={form.color} onChange={set("color")} />
          {kanban && (
            <>
              <TextField size="small" type="number" label={t("tagModal.form.timeLane")} value={form.timeLane} onChange={set("timeLane")} />
              <TextField size="small" select label={t("tagModal.form.nextLaneId")} value={form.nextLaneId} onChange={set("nextLaneId")}>
                <MenuItem value="">—</MenuItem>
                {otherLanes.map(l => <MenuItem key={l.id} value={l.id}>{l.name}</MenuItem>)}
              </TextField>
              <TextField size="small" multiline minRows={2} label={t("tagModal.form.greetingMessageLane")} value={form.greetingMessageLane} onChange={set("greetingMessageLane")} />
              <TextField size="small" select label={t("tagModal.form.rollbackLaneId")} value={form.rollbackLaneId} onChange={set("rollbackLaneId")}>
                <MenuItem value="">—</MenuItem>
                {otherLanes.map(l => <MenuItem key={l.id} value={l.id}>{l.name}</MenuItem>)}
              </TextField>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("tagModal.buttons.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={!form.name.trim()}>{tag ? t("tagModal.buttons.okEdit") : t("tagModal.buttons.okAdd")}</Button>
      </DialogActions>
    </Dialog>
  );
};

// /tags (kanban=0) e /TagsKanban (lanes, kanban=1)
const Tags = ({ kanban = false }) => {
  const { t } = useTranslation();
  const history = useHistory();
  const [tags, setTags] = useState(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(20);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const debounced = useDebounce(search);

  const load = useCallback(() => {
    api.get("/tags", { params: { searchParam: debounced, pageNumber: page + 1, limit: rows, kanban: kanban ? 1 : 0 } })
      .then(({ data }) => { setTags(data.tags); setCount(data.count); })
      .catch(toastError);
  }, [debounced, page, rows, kanban]);
  useEffect(load, [load]);
  useCompanySocket(tagEvent, load);

  const remove = async id => {
    try {
      await api.delete(`/tags/${id}`);
      toast.success(kanban ? t("tagsKanban.toasts.deleted") : t("tags.toasts.deleted"));
    } catch (err) {
      toastError(err);
    }
  };

  const importLabels = async () => {
    try {
      const { data: whatsapps } = await api.get("/whatsapp/filter", { params: { session: 1 } });
      if (!whatsapps.length) throw new Error(t("backendErrors.ERR_WAPP_NOT_INITIALIZED"));
      const { data } = await api.post(`/tags/import-labels/${whatsapps[0].id}`);
      toast.success(`${data.created} label(s) importada(s)`);
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page
      title={kanban ? t("tagsKanban.title") : t("tags.title")}
      count={count}
      actions={
        <>
          <SearchField value={search} onChange={setSearch} placeholder={t("pages.common.search")} />
          {kanban ? (
            <Button variant="outlined" startIcon={<ArrowBack />} onClick={() => history.push("/Kanban")}>{t("tagsKanban.backToKanban")}</Button>
          ) : (
            <Button variant="outlined" startIcon={<Download />} onClick={importLabels}>Importar Labels</Button>
          )}
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{kanban ? t("tagsKanban.buttons.add") : t("tags.buttons.add")}</Button>
        </>
      }
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("tags.table.name")}</TableCell>
                <TableCell>{t("tags.table.color")}</TableCell>
                <TableCell align="center">{kanban ? t("tagsKanban.table.tickets") : t("tags.table.contacts")}</TableCell>
                <TableCell align="right">{t("tags.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!tags && [1, 2].map(i => <TableRow key={i}><TableCell colSpan={4}><Skeleton /></TableCell></TableRow>)}
              {tags?.map(tag => (
                <TableRow key={tag.id} hover>
                  <TableCell><Chip label={tag.name} size="small" sx={{ bgcolor: tag.color, color: "#fff", fontWeight: 600 }} /></TableCell>
                  <TableCell>{tag.color}</TableCell>
                  <TableCell align="center">{kanban ? tag.ticketsCount : tag.contactsCount}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("pages.common.edit")}><IconButton size="small" onClick={() => setModal({ type: "edit", tag })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "delete", tag })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {tags?.length === 0 && <EmptyState title={t("mainDrawer.appBar.notRegister")} />}
        <TablePagination
          component="div" count={count} page={page} rowsPerPage={rows}
          onPageChange={(_e, p) => setPage(p)} onRowsPerPageChange={e => { setRows(Number(e.target.value)); setPage(0); }}
          rowsPerPageOptions={[10, 20, 50]} labelRowsPerPage={t("pages.common.itemsPerPage")}
        />
      </Section>
      {modal?.type === "edit" && <TagModal open tag={modal.tag} kanban={kanban} lanes={tags} onClose={() => { setModal(null); load(); }} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={kanban ? t("tagsKanban.confirmationModal.deleteTitle") : t("tags.confirmationModal.deleteTitle")} onConfirm={() => remove(modal.tag.id)}>
        {t("tags.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Tags;
