import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { Avatar, Box, Button, Chip, IconButton, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, Tooltip } from "@mui/material";
import Add from "@mui/icons-material/PersonAddAlt";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import Forum from "@mui/icons-material/ForumOutlined";
import { Page, Section, SearchField } from "../../components/Page";
import UserModal from "../../components/UserModal";
import ConfirmationModal from "../../components/ConfirmationModal";
import api, { BACKEND_URL } from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";
import { useAuth } from "../../context/AuthContext";

const Users = () => {
  const { t } = useTranslation();
  const { user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const debounced = useDebounce(search);

  const load = useCallback(() => {
    api.get("/users", { params: { searchParam: debounced } }).then(({ data }) => setUsers(data.users)).catch(toastError);
  }, [debounced]);
  useEffect(load, [load]);
  useCompanySocket("user", data => {
    if (data.action === "update-online") setUsers(prev => prev?.map(u => (u.id === data.userId ? { ...u, online: data.online } : u)));
    else load();
  });

  const remove = async id => {
    try {
      await api.delete(`/users/${id}`);
      toast.success(t("users.toasts.deleted"));
    } catch (err) {
      toastError(err);
    }
  };

  // "Gerar Chats Existentes": cria conversa 1:1 do chat interno com cada usuário
  const generateChats = async () => {
    try {
      const others = (users ?? []).filter(u => u.id !== me.id);
      for (const u of others) await api.post("/chats", { users: [u.id] });
      toast.success(`${others.length} conversa(s) prontas no Chat Interno`);
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page
      title={t("users.title")}
      count={users?.length}
      actions={
        <>
          <SearchField value={search} onChange={setSearch} placeholder={t("pages.common.search")} />
          <Button variant="outlined" startIcon={<Forum />} onClick={generateChats}>Gerar Chats Existentes</Button>
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("users.buttons.add")}</Button>
        </>
      }
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("users.table.ID")}</TableCell>
                <TableCell>{t("users.table.status")}</TableCell>
                <TableCell>Avatar</TableCell>
                <TableCell>{t("users.table.name")}</TableCell>
                <TableCell>{t("users.table.email")}</TableCell>
                <TableCell>{t("users.table.profile")}</TableCell>
                <TableCell>{t("users.table.startWork")}</TableCell>
                <TableCell>{t("users.table.endWork")}</TableCell>
                <TableCell align="right">{t("users.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!users && [1, 2].map(i => <TableRow key={i}><TableCell colSpan={9}><Skeleton /></TableCell></TableRow>)}
              {users?.map(u => (
                <TableRow key={u.id} hover>
                  <TableCell>{u.id}</TableCell>
                  <TableCell><Chip size="small" color={u.online ? "success" : "default"} label={u.online ? "Online" : "Offline"} /></TableCell>
                  <TableCell><Avatar src={u.profileImage ? `${BACKEND_URL}/public/${u.profileImage}` : undefined} sx={{ width: 32, height: 32 }}>{u.name.charAt(0)}</Avatar></TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>
                    {u.name}
                    <Box sx={{ display: "flex", gap: 0.5, mt: 0.5, flexWrap: "wrap" }}>
                      {(u.queues ?? []).map(q => <Chip key={q.id} size="small" label={q.name} sx={{ height: 18, fontSize: 10.5, bgcolor: q.color, color: "#fff" }} />)}
                    </Box>
                  </TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell sx={{ textTransform: "capitalize" }}>{u.super ? "super" : u.profile}</TableCell>
                  <TableCell>{u.startWork}</TableCell>
                  <TableCell>{u.endWork}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("pages.common.edit")}><IconButton size="small" onClick={() => setModal({ type: "edit", id: u.id })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
                    {!u.super && u.id !== me.id && (
                      <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "delete", id: u.id, name: u.name })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      </Section>
      {modal?.type === "edit" && <UserModal open userId={modal.id} onClose={() => { setModal(null); load(); }} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={`${t("users.confirmationModal.deleteTitle")} ${modal?.name ?? ""}?`} onConfirm={() => remove(modal.id)}>
        {t("users.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Users;
