import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Avatar, Box, Button, Chip, IconButton, Menu, MenuItem, Skeleton, Stack, Table, TableBody, TableCell, TableHead,
  TablePagination, TableRow, Tooltip, Typography, Autocomplete, TextField
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import WhatsApp from "@mui/icons-material/WhatsApp";
import Block from "@mui/icons-material/Block";
import LockOpen from "@mui/icons-material/LockOpen";
import ImportExport from "@mui/icons-material/ImportExport";
import FilterList from "@mui/icons-material/FilterList";
import { Page, Section, SearchField, EmptyState } from "../../components/Page";
import ContactModal from "../../components/ContactModal";
import NewTicketModal from "../../components/Tickets/NewTicketModal";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";
import { formatPhone } from "../../utils/format";

const PAGE = 20;

const Contacts = () => {
  const { t } = useTranslation();
  const [contacts, setContacts] = useState(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState([]);
  const [tags, setTags] = useState([]);
  const [showFilters, setShowFilters] = useState(false);
  const [modal, setModal] = useState(null);
  const [ioMenu, setIoMenu] = useState(null);
  const fileRef = useRef(null);
  const debounced = useDebounce(search);

  const load = useCallback(() => {
    api.get("/contacts", { params: { searchParam: debounced, pageNumber: page + 1, tagsIds: JSON.stringify(tagFilter.map(tg => tg.id)) } })
      .then(({ data }) => { setContacts(data.contacts); setCount(data.count); })
      .catch(toastError);
  }, [debounced, page, tagFilter]);

  useEffect(load, [load]);
  useEffect(() => { setPage(0); }, [debounced, tagFilter]);
  useEffect(() => { api.get("/tags/list", { params: { kanban: 0 } }).then(({ data }) => setTags(data)).catch(() => undefined); }, []);
  useCompanySocket("contact", data => {
    if (data.action === "update" && data.contact) setContacts(prev => prev?.map(c => (c.id === data.contact.id ? { ...c, ...data.contact } : c)));
    else if (data.action === "delete") setContacts(prev => prev?.filter(c => c.id !== data.contactId));
    else load();
  });

  const run = async (fn, msg) => {
    try {
      await fn();
      if (msg) toast.success(msg);
    } catch (err) {
      toastError(err);
    }
  };

  const importFile = async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    await run(async () => {
      const { data } = await api.post("/contacts/import", fd);
      toast.success(`${data.created} de ${data.total} contato(s) importado(s)`);
    });
  };

  const exportFile = async () => {
    setIoMenu(null);
    await run(async () => {
      const { data } = await api.get("/contacts-export", { responseType: "blob" });
      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = "contatos.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  const downloadModel = () => {
    setIoMenu(null);
    const csv = "nome;numero;email\nMaria Silva;5511999999999;maria@exemplo.com\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "modelo_contatos.csv";
    a.click();
  };

  return (
    <Page
      title={t("contacts.title")}
      count={count}
      actions={
        <>
          <SearchField value={search} onChange={setSearch} placeholder="Buscar por nome, telefone ou email" sx={{ minWidth: 260 }} />
          <Button variant="outlined" startIcon={<FilterList />} onClick={() => setShowFilters(s => !s)}>Filtros</Button>
          <Button variant="outlined" startIcon={<ImportExport />} onClick={e => setIoMenu(e.currentTarget)}>{t("contacts.menu.importexport")}</Button>
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>Novo Contato</Button>
          <input ref={fileRef} type="file" hidden accept=".xlsx,.xls,.csv" onChange={importFile} />
          <Menu anchorEl={ioMenu} open={Boolean(ioMenu)} onClose={() => setIoMenu(null)}>
            <MenuItem onClick={() => { setIoMenu(null); fileRef.current?.click(); }}>Importar CSV / Excel</MenuItem>
            <MenuItem onClick={downloadModel}>{t("contactImportWpModal.buttons.downloadModel")}</MenuItem>
            <MenuItem onClick={exportFile}>{t("contacts.buttons.export")}</MenuItem>
            <MenuItem onClick={() => { setIoMenu(null); setModal({ type: "sync" }); }}>{t("contacts.menu.importYourPhone")}</MenuItem>
          </Menu>
        </>
      }
    >
      {showFilters && (
        <Autocomplete
          multiple
          size="small"
          options={tags}
          value={tagFilter}
          onChange={(_e, v) => setTagFilter(v)}
          getOptionLabel={o => o.name}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderInput={params => <TextField {...params} label="Filtrar por tags" />}
          sx={{ maxWidth: 480 }}
        />
      )}
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Contato</TableCell>
                <TableCell>WhatsApp</TableCell>
                <TableCell>{t("contacts.table.email")}</TableCell>
                <TableCell>Tags</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>{t("contacts.table.wallet")}</TableCell>
                <TableCell align="right">{t("contacts.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!contacts && [1, 2, 3].map(i => <TableRow key={i}><TableCell colSpan={8}><Skeleton /></TableCell></TableRow>)}
              {contacts?.map(c => (
                <TableRow key={c.id} hover>
                  <TableCell>{c.id}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1.25} alignItems="center">
                      <Avatar src={c.profilePicUrl} sx={{ width: 32, height: 32 }}>{c.name.charAt(0)}</Avatar>
                      <Typography variant="body2" fontWeight={600}>{c.name}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{formatPhone(c.number)}</TableCell>
                  <TableCell>{c.email || "-"}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                      {(c.tags ?? []).map(tg => <Chip key={tg.id} size="small" label={tg.name} sx={{ height: 20, fontSize: 11, bgcolor: tg.color, color: "#fff" }} />)}
                    </Stack>
                  </TableCell>
                  <TableCell><Chip size="small" color={c.active ? "success" : "error"} variant="outlined" label={c.active ? "Ativo" : "Bloqueado"} /></TableCell>
                  <TableCell>{c.contactWallets?.[0]?.wallet?.name ?? "-"}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title="Abrir conversa"><IconButton size="small" onClick={() => setModal({ type: "ticket", contact: c })} aria-label="Abrir conversa"><WhatsApp fontSize="small" sx={{ color: "#25D366" }} /></IconButton></Tooltip>
                    <Tooltip title={t("pages.common.edit")}><IconButton size="small" onClick={() => setModal({ type: "edit", id: c.id })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={c.active ? t("contactDrawer.buttons.block") : t("contactDrawer.buttons.unblock")}>
                      <IconButton size="small" onClick={() => setModal({ type: "block", contact: c })} aria-label={c.active ? t("contactDrawer.buttons.block") : t("contactDrawer.buttons.unblock")}>
                        {c.active ? <Block fontSize="small" /> : <LockOpen fontSize="small" />}
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "delete", id: c.id })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {contacts?.length === 0 && <EmptyState title={t("mainDrawer.appBar.notRegister")} />}
        <TablePagination component="div" count={count} page={page} onPageChange={(_e, p) => setPage(p)} rowsPerPage={PAGE} rowsPerPageOptions={[PAGE]} />
      </Section>

      {modal?.type === "edit" && <ContactModal open contactId={modal.id} onClose={() => { setModal(null); load(); }} />}
      {modal?.type === "ticket" && <NewTicketModal open initialContact={modal.contact} onClose={() => setModal(null)} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={t("contacts.confirmationModal.deleteTitle")} onConfirm={() => run(() => api.delete(`/contacts/${modal.id}`), t("contacts.toasts.deleted"))}>
        {t("contacts.confirmationModal.deleteMessage")}
      </ConfirmationModal>
      <ConfirmationModal
        open={modal?.type === "block"}
        onClose={() => setModal(null)}
        title={modal?.contact?.active ? t("contactDrawer.buttons.block") : t("contactDrawer.buttons.unblock")}
        onConfirm={() => run(() => api.put(`/contacts/block/${modal.contact.id}`, { active: !modal.contact.active }))}
      >
        {modal?.contact?.active ? t("contacts.confirmationModal.blockContact") : t("contacts.confirmationModal.unblockContact")}
      </ConfirmationModal>
      <ConfirmationModal open={modal?.type === "sync"} onClose={() => setModal(null)} title={t("contacts.confirmationModal.importTitlte")} onConfirm={() => run(() => api.post("/contacts/sync"), t("pages.common.loading"))}>
        {t("contacts.confirmationModal.importMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Contacts;
