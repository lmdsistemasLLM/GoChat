import React, { useCallback, useEffect, useRef, useState } from "react";
import { useHistory, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Skeleton, Stack, Table, TableBody,
  TableCell, TableHead, TablePagination, TableRow, TextField, Tooltip
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import ArrowBack from "@mui/icons-material/ArrowBack";
import UploadFile from "@mui/icons-material/UploadFile";
import People from "@mui/icons-material/PeopleAltOutlined";
import { Page, Section, SearchField, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";
import { formatPhone } from "../../utils/format";

// contactListItems.dialog — Novo / Editar contato da lista
const ItemModal = ({ contactListId, item, onClose }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ name: item?.name ?? "", number: item?.number ?? "", email: item?.email ?? "" });
  const [saving, setSaving] = useState(false);
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));
  const save = async () => {
    setSaving(true);
    try {
      if (item) await api.put(`/contact-list-items/${item.id}`, form);
      else await api.post("/contact-list-items", { ...form, contactListId });
      toast.success(t("contactListItems.toasts.saved"));
      onClose(true);
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open onClose={() => onClose(false)} maxWidth="xs" fullWidth>
      <DialogTitle>{item ? t("contactListItems.dialog.edit") : t("contactListItems.dialog.add")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField size="small" autoFocus label={t("contactListItems.dialog.name")} value={form.name} onChange={set("name")} />
          <TextField size="small" label={t("contactListItems.dialog.number")} value={form.number} onChange={set("number")}
            placeholder="5511999999999" inputProps={{ inputMode: "tel" }} required />
          <TextField size="small" type="email" label={t("contactListItems.dialog.email")} value={form.email} onChange={set("email")} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={() => onClose(false)}>{t("contactListItems.dialog.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={saving || form.number.replace(/\D/g, "").length < 8}>
          {saving ? <CircularProgress size={20} color="inherit" /> : item ? t("contactListItems.dialog.okEdit") : t("contactListItems.dialog.okAdd")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// /contact-lists/:contactListId/contacts
const ContactListItems = () => {
  const { t } = useTranslation();
  const { contactListId } = useParams();
  const history = useHistory();
  const fileRef = useRef(null);
  const [list, setList] = useState(null);
  const [items, setItems] = useState(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [importing, setImporting] = useState(false);
  const debounced = useDebounce(search);

  useEffect(() => {
    api.get(`/contact-lists/${contactListId}`).then(({ data }) => setList(data)).catch(toastError);
  }, [contactListId]);

  const load = useCallback(() => {
    api.get("/contact-list-items", { params: { contactListId, searchParam: debounced, pageNumber: page + 1 } })
      .then(({ data }) => { setItems(data.contacts); setCount(data.count); })
      .catch(toastError);
  }, [contactListId, debounced, page]);
  useEffect(load, [load]);
  useCompanySocket("ContactListItem", load);

  const remove = async id => {
    try {
      await api.delete(`/contact-list-items/${id}`);
      toast.success(t("contactListItems.toasts.deleted"));
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const importFile = async file => {
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { data } = await api.post(`/contact-lists/${contactListId}/upload`, fd);
      toast.success(t("contactListItems.toasts.imported", { created: data.created, total: data.total }));
      load();
    } catch (err) {
      toastError(err);
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const close = changed => { setModal(null); if (changed) load(); };

  return (
    <Page
      title={list ? `${t("contactListItems.title")} — ${list.name}` : t("contactListItems.title")}
      count={count}
      subtitle={t("contactListItems.importHelp")}
      actions={
        <>
          <SearchField value={search} onChange={v => { setSearch(v); setPage(0); }} placeholder={t("contactListItems.searchPlaceholder")} />
          <Button variant="outlined" startIcon={<ArrowBack />} onClick={() => history.push("/contact-lists")}>{t("contactListItems.buttons.lists")}</Button>
          <Button variant="outlined" startIcon={importing ? <CircularProgress size={16} /> : <UploadFile />} disabled={importing} onClick={() => fileRef.current?.click()}>
            {t("contactListItems.buttons.import")}
          </Button>
          <input ref={fileRef} type="file" hidden accept=".xlsx,.xls,.csv"
            onChange={e => { const f = e.target.files[0]; if (f) setModal({ type: "import", file: f }); }} />
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("contactListItems.buttons.add")}</Button>
        </>
      }
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("contactListItems.table.name")}</TableCell>
                <TableCell>{t("contactListItems.table.number")}</TableCell>
                <TableCell>{t("contactListItems.table.email")}</TableCell>
                <TableCell align="center">{t("contactListItems.table.whatsapp")}</TableCell>
                <TableCell align="right">{t("contactListItems.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!items && [1, 2].map(i => <TableRow key={i}><TableCell colSpan={5}><Skeleton /></TableCell></TableRow>)}
              {items?.map(item => (
                <TableRow key={item.id} hover>
                  <TableCell sx={{ fontWeight: 500 }}>{item.name}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{formatPhone(item.number)}</TableCell>
                  <TableCell>{item.email || "—"}</TableCell>
                  <TableCell align="center">
                    <Chip size="small" variant="outlined" color={item.isWhatsappValid ? "success" : "error"}
                      label={item.isWhatsappValid ? t("contactListItems.valid") : t("contactListItems.invalid")} />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("pages.common.edit")}>
                      <IconButton size="small" aria-label={t("pages.common.edit")} onClick={() => setModal({ type: "edit", item })}><Edit fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title={t("pages.common.delete")}>
                      <IconButton size="small" aria-label={t("pages.common.delete")} onClick={() => setModal({ type: "delete", item })}><Delete fontSize="small" /></IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {items?.length === 0 && (
          <EmptyState icon={<People />} title={t("pages.common.noRecords")} message={t("contactListItems.importHelp")} />
        )}
        <TablePagination component="div" count={count} page={page} rowsPerPage={20} rowsPerPageOptions={[20]}
          onPageChange={(_e, p) => setPage(p)} labelRowsPerPage={t("pages.common.itemsPerPage")} />
      </Section>

      {modal?.type === "edit" && <ItemModal contactListId={Number(contactListId)} item={modal.item} onClose={close} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error"
        title={`${t("contactListItems.confirmationModal.deleteTitle")} ${modal?.item?.name ?? ""}?`} onConfirm={() => remove(modal.item.id)}>
        {t("contactListItems.confirmationModal.deleteMessage")}
      </ConfirmationModal>
      <ConfirmationModal open={modal?.type === "import"} title={t("contactListItems.confirmationModal.importTitlte")}
        onClose={() => { setModal(null); if (fileRef.current) fileRef.current.value = ""; }}
        onConfirm={() => importFile(modal.file)}>
        {t("contactListItems.confirmationModal.importMessage")} ({modal?.file?.name})
      </ConfirmationModal>
    </Page>
  );
};

export default ContactListItems;
