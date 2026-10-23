import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Avatar, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Tooltip, Typography
} from "@mui/material";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import { Page, Section, SearchField, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import { formatPhone } from "../../utils/format";

// Carteiras: contato vinculado a um atendente fixo
const Wallets = () => {
  const { t } = useTranslation();
  const [wallets, setWallets] = useState([]);
  const [users, setUsers] = useState([]);
  const [queues, setQueues] = useState([]);
  const [search, setSearch] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [modal, setModal] = useState(null);
  const debounced = useDebounce(search);

  const load = useCallback(() => {
    api.get("/contacts/wallets", { params: { searchParam: debounced, userId: userFilter || undefined } }).then(({ data }) => setWallets(data)).catch(toastError);
  }, [debounced, userFilter]);
  useEffect(load, [load]);
  useEffect(() => {
    api.get("/users/list").then(({ data }) => setUsers(data)).catch(() => undefined);
    api.get("/queue").then(({ data }) => setQueues(data)).catch(() => undefined);
  }, []);

  const save = async () => {
    try {
      await api.put(`/contacts/wallet/${modal.wallet.contactId}`, { userId: modal.userId, queueId: modal.queueId });
      toast.success(t("wallets.updateSuccess"));
      setModal(null);
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const remove = async contactId => {
    try {
      await api.delete(`/contacts/wallet/${contactId}`);
      toast.success(t("wallets.deleteSuccess"));
      load();
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page
      title={t("wallets.title")}
      count={wallets.length}
      actions={
        <>
          <SearchField value={search} onChange={setSearch} placeholder={t("wallets.searchPlaceholder")} />
          <TextField select size="small" label={t("wallets.filterByUser")} value={userFilter} onChange={e => setUserFilter(e.target.value)} sx={{ minWidth: 200 }}>
            <MenuItem value="">{t("wallets.allUsers")}</MenuItem>
            {users.map(u => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}
          </TextField>
        </>
      }
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("wallets.contact")}</TableCell>
                <TableCell>{t("wallets.user")}</TableCell>
                <TableCell>{t("wallets.queue")}</TableCell>
                <TableCell>{t("wallets.phone")}</TableCell>
                <TableCell>{t("wallets.email")}</TableCell>
                <TableCell align="right">{t("wallets.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {wallets.map(w => (
                <TableRow key={w.id} hover>
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Avatar src={w.contact?.profilePicUrl} sx={{ width: 28, height: 28 }} />
                      <Typography variant="body2" fontWeight={600}>{w.contact?.name}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>{w.wallet?.name}</TableCell>
                  <TableCell>{w.queue?.name ?? "-"}</TableCell>
                  <TableCell>{formatPhone(w.contact?.number)}</TableCell>
                  <TableCell>{w.contact?.email || "-"}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("wallets.editWallet")}><IconButton size="small" onClick={() => setModal({ type: "edit", wallet: w, userId: w.walletId, queueId: w.queueId ?? "" })} aria-label={t("wallets.editWallet")}><Edit fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "delete", wallet: w })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {wallets.length === 0 && <EmptyState title={t("mainDrawer.appBar.notRegister")} message="Vincule contatos a atendentes pelo cadastro do contato ou pelo painel do ticket." />}
      </Section>

      <Dialog open={modal?.type === "edit"} onClose={() => setModal(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{t("wallets.editWallet")}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select size="small" label={t("wallets.selectUser")} value={modal?.userId ?? ""} onChange={e => setModal(m => ({ ...m, userId: e.target.value }))}>
              {users.map(u => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}
            </TextField>
            <TextField select size="small" label={t("wallets.selectQueue")} value={modal?.queueId ?? ""} onChange={e => setModal(m => ({ ...m, queueId: e.target.value }))}>
              {queues.map(q => <MenuItem key={q.id} value={q.id}>{q.name}</MenuItem>)}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setModal(null)}>{t("wallets.cancel")}</Button>
          <Button variant="contained" onClick={save} disabled={!modal?.userId || !modal?.queueId}>{t("wallets.save")}</Button>
        </DialogActions>
      </Dialog>
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={t("wallets.confirmDeleteTitle")} onConfirm={() => remove(modal.wallet.contactId)}>
        {t("wallets.confirmDeleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Wallets;
