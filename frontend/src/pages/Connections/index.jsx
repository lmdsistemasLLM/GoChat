import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Card, CardActions, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, IconButton, LinearProgress, Menu, MenuItem, Skeleton, Stack, TextField, Tooltip, Typography
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import WhatsApp from "@mui/icons-material/WhatsApp";
import RestartAlt from "@mui/icons-material/RestartAlt";
import SupportAgent from "@mui/icons-material/SupportAgent";
import SwapHoriz from "@mui/icons-material/SwapHoriz";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import QrCode from "@mui/icons-material/QrCode2";
import LinkOff from "@mui/icons-material/LinkOff";
import Star from "@mui/icons-material/Star";
import Verified from "@mui/icons-material/Verified";
import CloudOff from "@mui/icons-material/CloudOff";
import { Page, EmptyState } from "../../components/Page";
import WhatsAppModal from "../../components/WhatsAppModal";
import QrcodeModal from "../../components/QrcodeModal";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useCompanySocket from "../../hooks/useCompanySocket";
import { dateTime, formatPhone } from "../../utils/format";
import { SHOW_WHATSAPP_OFICIAL } from "../../config/features";

const SUPPORT = import.meta.env.REACT_APP_NUMBER_SUPPORT;

const statusInfo = (status, t) => {
  switch (status) {
    case "CONNECTED": return { label: "Conectado", color: "success", tip: t("connections.toolTips.connected.title") };
    case "qrcode": return { label: "Aguardando QR Code", color: "warning", tip: t("connections.toolTips.qrcode.content") };
    case "PAIRING": return { label: "Aguardando código", color: "warning", tip: t("pages.connections.pairingHelp") };
    case "OPENING": return { label: t("connections.buttons.connecting"), color: "info", tip: "" };
    case "TIMEOUT": return { label: "Sem conexão", color: "error", tip: t("connections.toolTips.timeout.content") };
    default: return { label: "Desconectado", color: "error", tip: t("connections.toolTips.disconnected.content") };
  }
};

const Metric = ({ label, value, children }) => (
  <Box>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="body2" fontWeight={600}>{value}</Typography>
    {children}
  </Box>
);

const ConnectionCard = ({ whatsapp, onEdit, onQr, onDisconnect, onDelete, onStart }) => {
  const { t } = useTranslation();
  const [health, setHealth] = useState(null);
  const info = statusInfo(whatsapp.status, t);
  const oficial = whatsapp.channel === "whatsapp_oficial";

  useEffect(() => {
    if (whatsapp.status !== "CONNECTED") {
      setHealth({ healthScore: 0, latency: null });
      return;
    }
    api.get(`/whatsapp/${whatsapp.id}/health`).then(({ data }) => setHealth(data)).catch(() => undefined);
  }, [whatsapp.id, whatsapp.status]);

  const score = health?.healthScore ?? whatsapp.healthScore ?? 0;

  return (
    <Card variant="outlined" sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <CardContent sx={{ flex: 1 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1.5 }}>
          <Box sx={{ width: 42, height: 42, borderRadius: 2, bgcolor: "#25D36622", color: "#25D366", display: "grid", placeItems: "center" }}>
            {oficial ? <Verified /> : <WhatsApp />}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={0.5} alignItems="center">
              <Typography noWrap fontWeight={600}>{whatsapp.name}</Typography>
              {whatsapp.isDefault && <Tooltip title={t("connections.table.default")}><Star sx={{ fontSize: 16, color: "#f5b301" }} /></Tooltip>}
            </Stack>
            <Typography variant="body2" color="text.secondary" noWrap>
              {whatsapp.number ? `🇧🇷 ${formatPhone(whatsapp.number)}` : oficial ? "API Oficial" : "—"}
            </Typography>
          </Box>
          <Tooltip title={info.tip}><Chip size="small" color={info.color} label={info.label} /></Tooltip>
        </Stack>

        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 1.5 }}>
          <Metric label={t("pages.connections.sent")} value={whatsapp.sentMessages ?? 0} />
          <Metric label={t("pages.connections.received")} value={whatsapp.receivedMessages ?? 0} />
          <Metric label={t("pages.connections.healthScore")} value={`${score}%`}>
            <LinearProgress variant="determinate" value={score} color={score >= 80 ? "success" : score >= 50 ? "warning" : "error"} sx={{ mt: 0.5, height: 5, borderRadius: 3 }} />
          </Metric>
          <Metric label={t("pages.connections.latency")} value={health?.latency != null ? `${health.latency} ms` : "—"} />
          <Box sx={{ gridColumn: "span 2" }}>
            <Metric label={t("pages.connections.lastSync")} value={whatsapp.lastSync ? dateTime(whatsapp.lastSync) : "—"} />
          </Box>
        </Box>

        {(whatsapp.queues ?? []).length > 0 && (
          <Stack direction="row" spacing={0.5} sx={{ mt: 1.5, flexWrap: "wrap", rowGap: 0.5 }}>
            {whatsapp.queues.map(q => <Chip key={q.id} size="small" label={q.name} sx={{ bgcolor: q.color, color: "#fff", height: 20, fontSize: 11 }} />)}
          </Stack>
        )}
      </CardContent>
      <CardActions sx={{ borderTop: 1, borderColor: "divider", justifyContent: "space-between" }}>
        <Box>
          {!oficial && (whatsapp.status === "qrcode" || whatsapp.status === "PAIRING") && (
            <Button size="small" variant="contained" startIcon={<QrCode />} onClick={onQr}>{t("connections.buttons.qrcode")}</Button>
          )}
          {!oficial && (whatsapp.status === "DISCONNECTED" || whatsapp.status === "TIMEOUT") && (
            <Button size="small" variant="outlined" onClick={onStart}>{t("connections.buttons.tryAgain")}</Button>
          )}
          {!oficial && whatsapp.status === "OPENING" && <CircularProgress size={20} sx={{ ml: 1 }} />}
          {!oficial && whatsapp.status === "CONNECTED" && (
            <Button size="small" color="error" startIcon={<LinkOff />} onClick={onDisconnect}>{t("connections.buttons.disconnect")}</Button>
          )}
        </Box>
        <Box>
          <Tooltip title={t("pages.common.edit")}><IconButton size="small" onClick={onEdit} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
          <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={onDelete} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
        </Box>
      </CardActions>
    </Card>
  );
};

const Connections = () => {
  const { t } = useTranslation();
  const [whatsapps, setWhatsapps] = useState(null);
  const [modal, setModal] = useState(null); // { type, id }
  const [newMenu, setNewMenu] = useState(null);
  const [transfer, setTransfer] = useState({ open: false, from: "", to: "" });

  const statuses = useRef({});

  const load = useCallback(() => {
    api.get("/whatsapp").then(({ data }) => {
      data.forEach(w => { statuses.current[w.id] = w.status; });
      setWhatsapps(data);
    }).catch(toastError);
  }, []);

  useEffect(load, [load]);

  useCompanySocket("whatsappSession", data => {
    if (data.action === "update" && data.session) {
      setWhatsapps(prev => {
        if (!prev) return prev;
        return prev.some(w => w.id === data.session.id)
          ? prev.map(w => (w.id === data.session.id ? { ...w, ...data.session, queues: data.session.queues ?? w.queues } : w))
          : [...prev, data.session];
      });
      // Abre o QR automaticamente só no primeiro QR após iniciar a sessão
      const previous = statuses.current[data.session.id];
      statuses.current[data.session.id] = data.session.status;
      if (data.session.status === "qrcode" && (previous === "OPENING" || previous === undefined)) {
        setModal(m => m ?? { type: "qr", id: data.session.id });
      }
    }
  });
  useCompanySocket("whatsapp", data => {
    if (data.action === "delete") setWhatsapps(prev => prev?.filter(w => w.id !== data.whatsappId));
    if (data.action === "update") load();
  });

  const run = async (fn, success) => {
    try {
      await fn();
      if (success) toast.success(success);
    } catch (err) {
      toastError(err);
    }
  };

  const connected = whatsapps?.filter(w => w.status === "CONNECTED").length ?? 0;

  return (
    <Page
      title={t("connections.title")}
      count={whatsapps?.length}
      subtitle={t("pages.connections.subtitle")}
      actions={
        <>
          <Button variant="outlined" startIcon={<SwapHoriz />} onClick={() => setTransfer({ open: true, from: "", to: "" })} disabled={(whatsapps?.length ?? 0) < 2}>
            {t("pages.connections.transferTickets")}
          </Button>
          <Button variant="outlined" startIcon={<RestartAlt />} onClick={() => run(() => api.post("/whatsapp-restart"), t("connections.waitConnection"))}>
            {t("connections.restartConnections")}
          </Button>
          {SUPPORT && (
            <Button variant="outlined" startIcon={<SupportAgent />} href={`https://wa.me/${SUPPORT}`} target="_blank" rel="noopener noreferrer">
              {t("connections.callSupport")}
            </Button>
          )}
          <Button variant="contained" startIcon={<Add />} onClick={e => (SHOW_WHATSAPP_OFICIAL ? setNewMenu(e.currentTarget) : setModal({ type: "edit" }))}>{t("connections.newConnection")}</Button>
          <Menu anchorEl={newMenu} open={Boolean(newMenu)} onClose={() => setNewMenu(null)}>
            <MenuItem onClick={() => { setNewMenu(null); setModal({ type: "edit" }); }}><WhatsApp sx={{ mr: 1, color: "#25D366" }} /> WhatsApp (QR Code)</MenuItem>
            {SHOW_WHATSAPP_OFICIAL && <MenuItem onClick={() => { setNewMenu(null); setModal({ type: "edit", oficial: true }); }}><Verified sx={{ mr: 1, color: "#25D366" }} /> WhatsApp API Oficial</MenuItem>}
          </Menu>
        </>
      }
    >
      {whatsapps && whatsapps.length > 0 && (
        <Stack direction="row" spacing={1}>
          <Chip label={`${t("connections.connectedConnections")}: ${connected}`} color="success" variant="outlined" />
          <Chip label={`${t("connections.disconnectedConnections")}: ${whatsapps.length - connected}`} color="error" variant="outlined" />
        </Stack>
      )}

      {!whatsapps ? (
        <Grid container spacing={2}>{[1, 2, 3].map(i => <Grid item xs={12} sm={6} lg={4} key={i}><Skeleton variant="rounded" height={260} /></Grid>)}</Grid>
      ) : whatsapps.length === 0 ? (
        <Card variant="outlined">
          <EmptyState
            icon={<CloudOff />}
            title={t("connections.newConnection")}
            message={t("connections.connectYourServiceChannelsToReceiveMessagesAndStartConversationsWithYourCustomers")}
            action={<Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("connections.buttons.add")}</Button>}
          />
        </Card>
      ) : (
        <Grid container spacing={2}>
          {whatsapps.map(w => (
            <Grid item xs={12} sm={6} xl={4} key={w.id}>
              <ConnectionCard
                whatsapp={w}
                onEdit={() => setModal({ type: "edit", id: w.id })}
                onQr={() => setModal({ type: "qr", id: w.id })}
                onStart={() => run(() => api.post(`/whatsappsession/${w.id}`)).then(() => setModal({ type: "qr", id: w.id }))}
                onDisconnect={() => setModal({ type: "disconnect", id: w.id })}
                onDelete={() => setModal({ type: "delete", id: w.id })}
              />
            </Grid>
          ))}
        </Grid>
      )}

      {modal?.type === "edit" && <WhatsAppModal open whatsappId={modal.id} oficial={modal.oficial} onClose={() => { setModal(null); load(); }} />}
      {modal?.type === "qr" && <QrcodeModal open whatsappId={modal.id} onClose={() => setModal(null)} />}
      <ConfirmationModal
        open={modal?.type === "disconnect"}
        onClose={() => setModal(null)}
        title={t("connections.confirmationModal.disconnectTitle")}
        color="error"
        onConfirm={() => run(() => api.delete(`/whatsappsession/${modal.id}`))}
      >
        {t("connections.confirmationModal.disconnectMessage")}
      </ConfirmationModal>
      <ConfirmationModal
        open={modal?.type === "delete"}
        onClose={() => setModal(null)}
        title={t("connections.confirmationModal.deleteTitle")}
        color="error"
        onConfirm={() => run(() => api.delete(`/whatsapp/${modal.id}`), t("connections.toasts.deleted"))}
      >
        {t("connections.confirmationModal.deleteMessage")}
      </ConfirmationModal>

      <Dialog open={transfer.open} onClose={() => setTransfer(s => ({ ...s, open: false }))} maxWidth="xs" fullWidth>
        <DialogTitle>{t("pages.connections.transferTickets")}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {["from", "to"].map(key => (
              <TextField key={key} select size="small" label={t(`pages.connections.${key}`)} value={transfer[key]} onChange={e => setTransfer(s => ({ ...s, [key]: e.target.value }))}>
                {(whatsapps ?? []).map(w => <MenuItem key={w.id} value={w.id} disabled={key === "to" && w.id === transfer.from}>{w.name}</MenuItem>)}
              </TextField>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setTransfer(s => ({ ...s, open: false }))}>{t("pages.common.cancel")}</Button>
          <Button
            variant="contained"
            disabled={!transfer.from || !transfer.to}
            onClick={async () => {
              try {
                const { data } = await api.post("/transfer-tickets", { fromWhatsappId: transfer.from, toWhatsappId: transfer.to });
                toast.success(`${data.transferred} ticket(s) transferido(s)`);
                setTransfer({ open: false, from: "", to: "" });
              } catch (err) {
                toastError(err);
              }
            }}
          >
            {t("transferTicketModal.buttons.ok")}
          </Button>
        </DialogActions>
      </Dialog>
    </Page>
  );
};

export default Connections;
