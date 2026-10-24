import React, { useCallback, useEffect, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Autocomplete, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Skeleton, Stack, Table, TableBody,
  TableCell, TableHead, TablePagination, TableRow, TextField, Tooltip, Typography
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import People from "@mui/icons-material/PeopleAltOutlined";
import ContactPhone from "@mui/icons-material/ContactPhoneOutlined";
import { Page, Section, SearchField, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import CampaignsNav from "../../components/CampaignsNav";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";

// contactListDialog — Nova Lista / Editar
const ContactListModal = ({ list, onClose }) => {
  const { t } = useTranslation();
  const [name, setName] = useState(list?.name ?? "");
  const save = async () => {
    try {
      if (list) await api.put(`/contact-lists/${list.id}`, { name });
      else await api.post("/contact-lists", { name });
      toast.success(t("campaigns.toasts.success"));
      onClose(true);
    } catch (err) {
      toastError(err);
    }
  };
  return (
    <Dialog open onClose={() => onClose(false)} maxWidth="xs" fullWidth>
      <DialogTitle>{list ? t("contactLists.dialog.edit") : t("contactLists.dialog.add")}</DialogTitle>
      <DialogContent>
        <TextField fullWidth size="small" autoFocus sx={{ mt: 1 }} label={t("contactLists.dialog.name")} value={name}
          onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && name.trim()) save(); }} />
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={() => onClose(false)}>{t("contactLists.dialog.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={!name.trim()}>{list ? t("contactLists.dialog.okEdit") : t("contactLists.dialog.okAdd")}</Button>
      </DialogActions>
    </Dialog>
  );
};

// "Contatos salvos": cria lista com os contatos da agenda (filtro opcional por tags)
const SavedContactsModal = ({ onClose }) => {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [tags, setTags] = useState([]);
  const [selected, setSelected] = useState([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api.get("/tags/list", { params: { kanban: 0 } }).then(({ data }) => setTags(data)).catch(() => undefined);
  }, []);
  const save = async () => {
    setSaving(true);
    try {
      const { data } = await api.post("/contact-lists/from-contacts", { name, tagIds: selected.map(s => s.id) });
      toast.success(`${data.name}: ${data.contactsCount ?? 0} ${t("contactLists.table.contacts").toLowerCase()}`);
      onClose(true);
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open onClose={() => onClose(false)} maxWidth="sm" fullWidth>
      <DialogTitle>{t("contactLists.savedContacts.title")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Typography variant="body2" color="text.secondary">{t("contactLists.savedContacts.help")}</Typography>
          <TextField size="small" autoFocus label={t("contactLists.dialog.name")} value={name} onChange={e => setName(e.target.value)} />
          <Autocomplete
            multiple options={tags} value={selected} onChange={(_e, v) => setSelected(v)}
            getOptionLabel={o => o.name} isOptionEqualToValue={(a, b) => a.id === b.id}
            renderTags={(value, getTagProps) => value.map((o, i) => <Chip {...getTagProps({ index: i })} key={o.id} size="small" label={o.name} sx={{ bgcolor: o.color, color: "#fff" }} />)}
            renderInput={params => <TextField {...params} size="small" label={t("contactLists.savedContacts.tags")} />}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={() => onClose(false)}>{t("contactLists.dialog.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={saving}>{t("contactLists.dialog.okAdd")}</Button>
      </DialogActions>
    </Dialog>
  );
};

const ContactLists = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const [lists, setLists] = useState(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const debounced = useDebounce(search);

  const load = useCallback(() => {
    api.get("/contact-lists", { params: { searchParam: debounced, pageNumber: page + 1 } })
      .then(({ data }) => { setLists(data.records); setCount(data.count); })
      .catch(toastError);
  }, [debounced, page]);
  useEffect(load, [load]);
  useCompanySocket("ContactList", load);

  const remove = async id => {
    try {
      await api.delete(`/contact-lists/${id}`);
      toast.success(t("contactLists.toasts.deleted"));
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const close = changed => { setModal(null); if (changed) load(); };

  return (
    <Page
      title={t("contactLists.title")}
      count={count}
      actions={
        <>
          <SearchField value={search} onChange={v => { setSearch(v); setPage(0); }} placeholder={t("contactLists.searchPlaceholder")} />
          <Button variant="outlined" startIcon={<ContactPhone />} onClick={() => setModal({ type: "saved" })}>{t("contactLists.buttons.savedContacts")}</Button>
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("contactLists.buttons.add")}</Button>
        </>
      }
    >
      <CampaignsNav />
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("contactLists.table.name")}</TableCell>
                <TableCell align="center">{t("contactLists.table.contacts")}</TableCell>
                <TableCell align="right">{t("contactLists.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!lists && [1, 2].map(i => <TableRow key={i}><TableCell colSpan={3}><Skeleton /></TableCell></TableRow>)}
              {lists?.map(list => (
                <TableRow key={list.id} hover>
                  <TableCell sx={{ fontWeight: 500 }}>{list.name}</TableCell>
                  <TableCell align="center">{list.contactsCount ?? 0}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("contactListItems.title")}>
                      <IconButton size="small" aria-label={t("contactListItems.title")} onClick={() => history.push(`/contact-lists/${list.id}/contacts`)}><People fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title={t("pages.common.edit")}>
                      <IconButton size="small" aria-label={t("pages.common.edit")} onClick={() => setModal({ type: "edit", list })}><Edit fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title={t("pages.common.delete")}>
                      <IconButton size="small" aria-label={t("pages.common.delete")} onClick={() => setModal({ type: "delete", list })}><Delete fontSize="small" /></IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {lists?.length === 0 && (
          <EmptyState icon={<People />} title={t("pages.common.noRecords")}
            action={<Button variant="outlined" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("contactLists.buttons.add")}</Button>} />
        )}
        <TablePagination component="div" count={count} page={page} rowsPerPage={20} rowsPerPageOptions={[20]}
          onPageChange={(_e, p) => setPage(p)} labelRowsPerPage={t("pages.common.itemsPerPage")} />
      </Section>

      {modal?.type === "edit" && <ContactListModal list={modal.list} onClose={close} />}
      {modal?.type === "saved" && <SavedContactsModal onClose={close} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error"
        title={`${t("contactLists.confirmationModal.deleteTitle")} ${modal?.list?.name ?? ""}?`} onConfirm={() => remove(modal.list.id)}>
        {t("contactLists.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default ContactLists;
