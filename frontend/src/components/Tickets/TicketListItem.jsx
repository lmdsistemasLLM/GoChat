import React, { useState } from "react";
import { useHistory, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Avatar, Badge, Box, Button, Chip, ListItemAvatar, ListItemButton, Stack, Tooltip, Typography } from "@mui/material";
import SmartToy from "@mui/icons-material/SmartToyOutlined";
import Groups from "@mui/icons-material/Groups";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { shortDate } from "../../utils/format";
import AcceptTicketModal from "./AcceptTicketModal";

const TicketListItem = ({ ticket }) => {
  const { t } = useTranslation();
  const history = useHistory();
  const { ticketId } = useParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [acceptOpen, setAcceptOpen] = useState(false);
  const selected = ticketId === ticket.uuid || ticketId === String(ticket.id);

  const accept = async queueId => {
    setLoading(true);
    try {
      await api.put(`/tickets/${ticket.id}`, { status: "open", userId: user.id, ...(queueId ? { queueId } : {}) });
      history.push(`/tickets/${ticket.uuid}`);
    } catch (err) {
      toastError(err);
    } finally {
      setLoading(false);
    }
  };

  const onAccept = e => {
    e.stopPropagation();
    // Sem fila definida: pede para escolher o setor (ticketsList.acceptModal)
    if (!ticket.queueId && (user.queues ?? []).length > 1) setAcceptOpen(true);
    else accept(ticket.queueId ? null : user.queues?.[0]?.id);
  };

  const lastMessage = ticket.lastMessage || "";
  const isBot = ticket.status === "pending" && ticket.chatbot;

  return (
    <>
      <ListItemButton
        selected={selected}
        onClick={() => history.push(`/tickets/${ticket.uuid}`)}
        sx={{ alignItems: "flex-start", gap: 0.5, py: 1.25, borderLeft: 4, borderColor: ticket.queue?.color ?? "transparent", borderBottom: "1px solid", borderBottomColor: "divider" }}
      >
        <ListItemAvatar sx={{ minWidth: 52 }}>
          <Badge overlap="circular" invisible={!ticket.isGroup} badgeContent={<Groups sx={{ fontSize: 14 }} />} anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
            <Avatar src={ticket.contact?.profilePicUrl} alt="" sx={{ width: 42, height: 42 }}>{ticket.contact?.name?.charAt(0)}</Avatar>
          </Badge>
        </ListItemAvatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography noWrap sx={{ flex: 1, fontWeight: ticket.unreadMessages ? 700 : 600, fontSize: 14 }}>
              {ticket.contact?.name}
            </Typography>
            <Typography variant="caption" color={ticket.unreadMessages ? "secondary.main" : "text.secondary"} sx={{ flexShrink: 0, fontWeight: ticket.unreadMessages ? 700 : 400 }}>
              {shortDate(ticket.updatedAt)}
            </Typography>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography variant="body2" color="text.secondary" noWrap sx={{ flex: 1, fontSize: 13 }}>
              {isBot && <SmartToy sx={{ fontSize: 14, verticalAlign: "text-bottom", mr: 0.5 }} />}
              {lastMessage.startsWith("BEGIN:VCARD") ? "📇 Contato" : lastMessage}
            </Typography>
            {ticket.unreadMessages > 0 && (
              <Box component="span" aria-label={`${ticket.unreadMessages} não lidas`} sx={{ bgcolor: "secondary.main", color: "#fff", borderRadius: 10, px: 0.8, minWidth: 20, textAlign: "center", fontSize: 11, fontWeight: 700, lineHeight: "20px" }}>
                {ticket.unreadMessages}
              </Box>
            )}
          </Stack>
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.75, flexWrap: "wrap", rowGap: 0.5 }}>
            {ticket.whatsapp?.name && <Chip size="small" variant="outlined" label={ticket.whatsapp.name} sx={{ height: 20, fontSize: 11 }} />}
            <Chip
              size="small"
              label={ticket.queue?.name ?? t("ticketsList.noQueue")}
              sx={{ height: 20, fontSize: 11, bgcolor: ticket.queue?.color ?? "action.selected", color: ticket.queue ? "#fff" : "text.secondary" }}
            />
            {ticket.user?.name && ticket.status !== "pending" && (
              <Chip size="small" variant="outlined" label={ticket.user.name} sx={{ height: 20, fontSize: 11 }} />
            )}
            {(ticket.tags ?? []).slice(0, 3).map(tag => (
              <Tooltip key={tag.id} title={tag.name}>
                <Chip size="small" label={tag.name} sx={{ height: 20, fontSize: 11, bgcolor: tag.color, color: "#fff" }} />
              </Tooltip>
            ))}
            <Box sx={{ flex: 1 }} />
            {ticket.status === "pending" && (
              <Button size="small" variant="contained" color="secondary" onClick={onAccept} disabled={loading} sx={{ minWidth: 0, py: 0.25, px: 1.25, color: "#fff" }}>
                {t("ticketsList.buttons.accept")}
              </Button>
            )}
          </Stack>
        </Box>
      </ListItemButton>
      {acceptOpen && (
        <AcceptTicketModal open onClose={() => setAcceptOpen(false)} queues={user.queues} onConfirm={queueId => { setAcceptOpen(false); accept(queueId); }} />
      )}
    </>
  );
};

export default TicketListItem;
