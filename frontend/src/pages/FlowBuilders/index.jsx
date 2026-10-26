import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Card, CardActionArea, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton,
  ListItemIcon, Menu, MenuItem, Skeleton, Stack, Switch, TextField, Tooltip, Typography
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import AccountTree from "@mui/icons-material/AccountTreeOutlined";
import MoreVert from "@mui/icons-material/MoreVert";
import Edit from "@mui/icons-material/EditOutlined";
import ContentCopy from "@mui/icons-material/ContentCopy";
import Download from "@mui/icons-material/FileDownloadOutlined";
import Upload from "@mui/icons-material/FileUploadOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import { format } from "date-fns";
import { Page, SearchField, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";

const NameDialog = ({ open, onClose, record }) => {
  const { t } = useTranslation();
  const history = useHistory();
  const [name, setName] = useState(record?.name ?? "");

  const save = async () => {
    try {
      if (record) {
        await api.put("/flowbuilder", { flowId: record.id, name });
        onClose(true);
      } else {
        const { data } = await api.post("/flowbuilder", { name });
        history.push(`/flowbuilder/${data.id}`);
      }
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Dialog open={open} onClose={() => onClose(false)} maxWidth="xs" fullWidth>
      <DialogTitle>{record ? t("contacts.editFlow") : t("contacts.addFlow")}</DialogTitle>
      <DialogContent>
        <TextField
          fullWidth size="small" autoFocus label={t("campaignsPhrase.name")} value={name} sx={{ mt: 1 }}
          onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && name.trim()) save(); }}
        />
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={() => onClose(false)}>{t("pages.common.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={!name.trim()}>{t("pages.common.save")}</Button>
      </DialogActions>
    </Dialog>
  );
};

// Fluxos de Conversa (/flowbuilders) — lista em cards
const FlowBuilders = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const [flows, setFlows] = useState(null);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [menu, setMenu] = useState(null);
  const importRef = useRef(null);

  const load = useCallback(() => {
    api.get("/flowbuilder").then(({ data }) => setFlows(data.flows)).catch(toastError);
  }, []);
  useEffect(load, [load]);

  const filtered = useMemo(
    () => flows?.filter(f => f.name.toLowerCase().includes(search.trim().toLowerCase())),
    [flows, search]
  );

  const action = async (fn, success) => {
    setMenu(null);
    try {
      await fn();
      if (success) toast.success(success);
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const exportFlow = async flow => {
    const { data } = await api.get(`/flowbuilder/${flow.id}/export`);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${flow.name.replace(/[^\w-]+/g, "_") || "fluxo"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFlow = async file => {
    const fd = new FormData();
    fd.append("file", file);
    await action(() => api.post("/flowbuilder/import", fd), "Fluxo importado");
  };

  return (
    <Page
      title={t("contacts.conversationFlows")}
      count={flows?.length}
      actions={
        <>
          <SearchField value={search} onChange={setSearch} placeholder="Buscar fluxos" />
          <Button variant="outlined" startIcon={<Upload />} onClick={() => importRef.current?.click()}>Importar</Button>
          <input ref={importRef} type="file" accept=".json,application/json" hidden onChange={e => { if (e.target.files[0]) importFlow(e.target.files[0]); e.target.value = ""; }} />
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "name" })}>Novo Fluxo</Button>
        </>
      }
    >
      {!flows && (
        <Grid container spacing={2}>
          {[1, 2, 3].map(i => <Grid item xs={12} sm={6} md={4} key={i}><Skeleton variant="rounded" height={130} /></Grid>)}
        </Grid>
      )}
      {flows?.length === 0 && (
        <EmptyState
          icon={<AccountTree />} title="Nenhum fluxo criado" message="Monte automações visuais com mensagens, menus, filas e integrações."
          action={<Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "name" })}>Criar Primeiro Fluxo</Button>}
        />
      )}
      <Grid container spacing={2}>
        {filtered?.map(flow => (
          <Grid item xs={12} sm={6} md={4} lg={3} key={flow.id}>
            <Card variant="outlined" sx={{ height: "100%", display: "flex", flexDirection: "column", opacity: flow.active ? 1 : 0.7 }}>
              <CardActionArea onClick={() => history.push(`/flowbuilder/${flow.id}`)} sx={{ flex: 1 }}>
                <CardContent>
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Box sx={{ width: 40, height: 40, borderRadius: 2, display: "grid", placeItems: "center", bgcolor: "primary.main", color: "primary.contrastText", flexShrink: 0 }}>
                      <AccountTree />
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="subtitle1" fontWeight={600} noWrap>{flow.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {flow.nodesCount} blocos · {format(new Date(flow.updatedAt), "dd/MM/yyyy HH:mm")}
                      </Typography>
                    </Box>
                  </Stack>
                </CardContent>
              </CardActionArea>
              <Stack direction="row" alignItems="center" sx={{ px: 1.5, pb: 1 }}>
                <Chip size="small" color={flow.active ? "success" : "default"} label={flow.active ? "Ativo" : "Inativo"} />
                <Box sx={{ flex: 1 }} />
                <Tooltip title={flow.active ? "Desativar" : "Ativar"}>
                  <Switch size="small" checked={flow.active} onChange={() => action(() => api.put(`/flowbuilder/${flow.id}/toggle-active`))} inputProps={{ "aria-label": "Ativar fluxo" }} />
                </Tooltip>
                <IconButton size="small" onClick={e => setMenu({ anchor: e.currentTarget, flow })} aria-label="Mais ações"><MoreVert fontSize="small" /></IconButton>
              </Stack>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { setModal({ type: "name", record: menu.flow }); setMenu(null); }}>
          <ListItemIcon><Edit fontSize="small" /></ListItemIcon>{t("contacts.editFlow")}
        </MenuItem>
        <MenuItem onClick={() => action(() => api.post("/flowbuilder/duplicate", { flowId: menu.flow.id }), "Fluxo duplicado")}>
          <ListItemIcon><ContentCopy fontSize="small" /></ListItemIcon>Duplicar
        </MenuItem>
        <MenuItem onClick={() => action(() => exportFlow(menu.flow))}>
          <ListItemIcon><Download fontSize="small" /></ListItemIcon>Exportar
        </MenuItem>
        <MenuItem onClick={() => { setModal({ type: "delete", record: menu.flow }); setMenu(null); }} sx={{ color: "error.main" }}>
          <ListItemIcon><Delete fontSize="small" color="error" /></ListItemIcon>{t("pages.common.delete")}
        </MenuItem>
      </Menu>

      {modal?.type === "name" && <NameDialog open record={modal.record} onClose={changed => { setModal(null); if (changed) load(); }} />}
      <ConfirmationModal
        open={modal?.type === "delete"} onClose={() => setModal(null)} color="error"
        title={`${t("pages.common.delete")} ${modal?.record?.name ?? ""}?`}
        onConfirm={() => action(() => api.delete(`/flowbuilder/${modal.record.id}`))}
      >
        Campanhas de frase ligadas a este fluxo também serão removidas. {t("prompts.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default FlowBuilders;
