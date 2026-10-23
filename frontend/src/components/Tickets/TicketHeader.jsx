import React, { useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Avatar, Box, Button, ButtonBase, CircularProgress, Divider, IconButton, ListItemIcon, Menu, MenuItem, Stack, Tooltip, Typography,
  useMediaQuery, useTheme
} from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";
import MoreVert from "@mui/icons-material/MoreVert";
import Replay from "@mui/icons-material/Replay";
import CheckCircle from "@mui/icons-material/CheckCircleOutline";
import SwapHoriz from "@mui/icons-material/SwapHoriz";
import Undo from "@mui/icons-material/Undo";
import Event from "@mui/icons-material/EventOutlined";
import History from "@mui/icons-material/History";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import NoteAlt from "@mui/icons-material/NoteAltOutlined";
import Mic from "@mui/icons-material/MicNoneOutlined";
import ContentCopy from "@mui/icons-material/ContentCopy";
import LocalOffer from "@mui/icons-material/LocalOfferOutlined";
import AttachMoney from "@mui/icons-material/AttachMoney";
import TransferTicketModal from "./TransferTicketModal";
import ResolveTicketModal from "./ResolveTicketModal";
import TicketLogModal from "./TicketLogModal";
import AppointmentsModal from "./AppointmentsModal";
import TicketTagsModal from "./TicketTagsModal";
import ScheduleModal from "../ScheduleModal";
import ConfirmationModal from "../ConfirmationModal";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { formatPhone } from "../../utils/format";

const TicketHeader = ({ ticket, onOpenContact }) => {
  const { t } = useTranslation();
  const history = useHistory();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("md"));
  const { user } = useAuth();
  const [menu, setMenu] = useState(null);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null); // transfer | resolve | log | schedule | delete | notes | tags

  const isAdmin = user.profile === "admin" || user.super;
  const canClosePending = user.userClosePendingTicket !== "disabled" || isAdmin;

  const update = async (data, redirect) => {
    setLoading(true);
    try {
      await api.put(`/tickets/${ticket.id}`, data);
      if (redirect) history.push(redirect);
    } catch (err) {
      toastError(err);
    } finally {
      setLoading(false);
    }
  };

  const copyPhone = async () => {
    setMenu(null);
    if (!ticket.contact?.number) {
      toast.info(t("ticketInfo.noPhone"));
      return;
    }
    try {
      await navigator.clipboard.writeText(ticket.contact.number);
      toast.success(t("ticketInfo.phonecopied"));
    } catch {
      toast.error(t("ticketInfo.copyError"));
    }
  };

  const toggleAudio = async () => {
    setMenu(null);
    try {
      await api.put(`/contacts/${ticket.contact.id}`, { acceptAudioMessage: !ticket.contact.acceptAudioMessage });
    } catch (err) {
      toastError(err);
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/tickets/${ticket.id}`);
      history.push("/tickets");
    } catch (err) {
      toastError(err);
    }
  };

  const actions = () => {
    if (ticket.status === "closed" || ticket.status === "nps") {
      return (
        <Button size="small" variant="outlined" startIcon={<Replay />} disabled={loading} onClick={() => update({ status: "open", userId: user.id })}>
          {t("messagesList.header.buttons.reopen")}
        </Button>
      );
    }
    if (ticket.status === "pending" || (ticket.status === "group" && !ticket.userId)) {
      return (
        <>
          {canClosePending && (
            <Button size="small" color="inherit" disabled={loading} onClick={() => setModal("resolve")}>
              {t("ticketsList.buttons.closed")}
            </Button>
          )}
          <Button size="small" variant="contained" color="secondary" sx={{ color: "#fff" }} disabled={loading} onClick={() => update({ status: "open", userId: user.id })}>
            {t("messagesList.header.buttons.accept")}
          </Button>
        </>
      );
    }
    return (
      <>
        {user.showReturnQueueButton !== "disabled" && !ticket.isGroup && (
          <Tooltip title={t("tickets.buttons.returnQueue")}>
            <span>
              <IconButton size="small" disabled={loading} onClick={() => update({ status: "pending", userId: null })} aria-label={t("tickets.buttons.returnQueue")}><Undo /></IconButton>
            </span>
          </Tooltip>
        )}
        {user.showTransferTicketButton !== "disabled" && (
          <Tooltip title={t("ticketsList.buttons.transfer")}>
            <IconButton size="small" onClick={() => setModal("transfer")} aria-label={t("ticketsList.buttons.transfer")}><SwapHoriz /></IconButton>
          </Tooltip>
        )}
        <Button size="small" variant="contained" startIcon={loading ? <CircularProgress size={14} color="inherit" /> : <CheckCircle />} disabled={loading} onClick={() => setModal("resolve")}>
          {t("messagesList.header.buttons.resolve")}
        </Button>
      </>
    );
  };

  return (
    <>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 1.5, py: 1, borderBottom: 1, borderColor: "divider", minHeight: 64 }}>
        {mobile && <IconButton onClick={() => history.push("/tickets")} aria-label="Voltar"><ArrowBack /></IconButton>}
        <ButtonBase onClick={onOpenContact} sx={{ display: "flex", alignItems: "center", gap: 1.25, flex: 1, minWidth: 0, justifyContent: "flex-start", borderRadius: 1, p: 0.5, textAlign: "left" }} aria-label={t("contactDrawer.header")}>
          <Avatar src={ticket.contact?.profilePicUrl} alt="" sx={{ width: 40, height: 40 }}>{ticket.contact?.name?.charAt(0)}</Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 600, fontSize: 15 }}>
              {ticket.contact?.name} <Typography component="span" variant="caption" color="text.secondary">#{ticket.id}</Typography>
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap component="div">
              {ticket.user ? `${t("messagesList.header.assignedTo")} ${ticket.user.name}` : formatPhone(ticket.contact?.number)}
              {ticket.queue && ` · ${ticket.queue.name}`}
              {ticket.whatsapp && ` · ${ticket.whatsapp.name}`}
            </Typography>
          </Box>
        </ButtonBase>
        <Stack direction="row" spacing={0.5} alignItems="center">{actions()}</Stack>
        <IconButton onClick={e => setMenu(e.currentTarget)} aria-label="Mais opções"><MoreVert /></IconButton>
      </Stack>

      <Menu anchorEl={menu} open={Boolean(menu)} onClose={() => setMenu(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <MenuItem onClick={() => { setMenu(null); setModal("schedule"); }}><ListItemIcon><Event fontSize="small" /></ListItemIcon>{t("ticketOptionsMenu.schedule")}</MenuItem>
        <MenuItem onClick={() => { setMenu(null); setModal("transfer"); }}><ListItemIcon><SwapHoriz fontSize="small" /></ListItemIcon>{t("ticketOptionsMenu.transfer")}</MenuItem>
        <MenuItem onClick={() => { setMenu(null); setModal("tags"); }}><ListItemIcon><LocalOffer fontSize="small" /></ListItemIcon>Tags</MenuItem>
        <MenuItem onClick={() => { setMenu(null); setModal("notes"); }}><ListItemIcon><NoteAlt fontSize="small" /></ListItemIcon>{t("ticketOptionsMenu.registerAppointment")}</MenuItem>
        <MenuItem onClick={() => { setMenu(null); setModal("crm"); }}><ListItemIcon><AttachMoney fontSize="small" /></ListItemIcon>{t("messagesList.header.amount")}</MenuItem>
        <MenuItem onClick={() => { setMenu(null); setModal("log"); }}><ListItemIcon><History fontSize="small" /></ListItemIcon>{t("messagesList.header.buttons.logTicket")}</MenuItem>
        <MenuItem onClick={copyPhone}><ListItemIcon><ContentCopy fontSize="small" /></ListItemIcon>{t("ticketInfo.copyPhone")}</MenuItem>
        <MenuItem onClick={toggleAudio}>
          <ListItemIcon><Mic fontSize="small" /></ListItemIcon>
          {t("ticketOptionsMenu.acceptAudioMessage")} ({ticket.contact?.acceptAudioMessage ? t("pages.common.yes") : t("pages.common.no")})
        </MenuItem>
        {ticket.status === "open" && (
          <MenuItem onClick={() => { setMenu(null); update({ status: "closed", sendFarewellMessage: false }); }}>
            <ListItemIcon><CheckCircle fontSize="small" /></ListItemIcon>{t("ticketOptionsMenu.resolveWithNoFarewell")}
          </MenuItem>
        )}
        {isAdmin && <Divider />}
        {isAdmin && (
          <MenuItem onClick={() => { setMenu(null); setModal("delete"); }} sx={{ color: "error.main" }}>
            <ListItemIcon><DeleteOutline fontSize="small" color="error" /></ListItemIcon>{t("ticketOptionsMenu.delete")}
          </MenuItem>
        )}
      </Menu>

      {modal === "transfer" && <TransferTicketModal open ticket={ticket} onClose={() => setModal(null)} />}
      {modal === "resolve" && <ResolveTicketModal open ticket={ticket} onClose={() => setModal(null)} />}
      {modal === "log" && <TicketLogModal open ticket={ticket} onClose={() => setModal(null)} />}
      {(modal === "notes" || modal === "crm") && <AppointmentsModal open mode={modal} ticket={ticket} onClose={() => setModal(null)} />}
      {modal === "tags" && <TicketTagsModal open ticket={ticket} onClose={() => setModal(null)} />}
      {modal === "schedule" && <ScheduleModal open contactId={ticket.contact?.id} onClose={() => setModal(null)} />}
      <ConfirmationModal
        open={modal === "delete"}
        onClose={() => setModal(null)}
        onConfirm={remove}
        color="error"
        confirmLabel={t("ticketOptionsMenu.buttons.delete")}
        title={`${t("ticketOptionsMenu.confirmationModal.title")} #${ticket.id} ${t("ticketOptionsMenu.confirmationModal.titleFrom")} ${ticket.contact?.name ?? ""}`}
      >
        {t("ticketOptionsMenu.confirmationModal.message")}
      </ConfirmationModal>
    </>
  );
};

export default TicketHeader;
