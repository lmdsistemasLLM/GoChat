import React, { useEffect, useRef, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Badge, IconButton, List, ListItemButton, ListItemAvatar, ListItemText, Avatar, Popover, Tooltip, Typography } from "@mui/material";
import NotificationsNone from "@mui/icons-material/NotificationsNone";
import { useAuth } from "../context/AuthContext";
import { getSocket } from "../services/socket";
import api from "../services/api";

// Notificações de novas mensagens e de tickets pendentes (Web Notification API)
const NotificationsPopover = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const { user } = useAuth();
  const [anchor, setAnchor] = useState(null);
  const [items, setItems] = useState([]);
  const showPending = useRef(true);

  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => undefined);
    api.get("/settings/showNotificationPending").then(({ data }) => { showPending.current = data?.value !== "disabled"; }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!user?.companyId) return undefined;
    const socket = getSocket(user.companyId);
    socket.emit("joinNotification");
    const isMine = ticket =>
      ticket && (ticket.userId === user.id || (!ticket.userId && (!ticket.queueId || (user.queues ?? []).some(q => q.id === ticket.queueId))));

    const notify = (title, body, ticket) => {
      setItems(prev => [{ id: `${ticket.id}-${Date.now()}`, title, body, ticket }, ...prev.filter(i => i.ticket.id !== ticket.id)].slice(0, 20));
      if (document.visibilityState === "visible" && window.location.pathname.includes(ticket.uuid)) return;
      if ("Notification" in window && Notification.permission === "granted") {
        const n = new Notification(title, { body, icon: ticket.contact?.profilePicUrl || "/favicon.svg", tag: String(ticket.id) });
        n.onclick = () => { window.focus(); history.push(`/tickets/${ticket.uuid}`); n.close(); };
      }
    };

    const onMessage = data => {
      if (data.action !== "create" || data.message?.fromMe || !isMine(data.ticket) || data.ticket?.isGroup) return;
      if (data.ticket.status === "pending" && !showPending.current) return;
      const body = data.message.body?.slice(0, 120) || t("notifications.messageHidden");
      notify(`${t("notifications.newMessage")} ${data.contact?.name ?? ""}`, body, data.ticket);
    };
    const onTicket = data => {
      if (data.action === "update" && data.ticket?.status === "pending" && showPending.current && isMine(data.ticket) && !data.ticket.isGroup && data.ticket.unreadMessages === 1) {
        notify(`${t("notifications.pendingTicketTitle")} ${data.ticket.contact?.name ?? ""}`, t("notifications.pendingTicketBody"), data.ticket);
      }
    };
    socket.on(`company-${user.companyId}-appMessage`, onMessage);
    socket.on(`company-${user.companyId}-ticket`, onTicket);
    return () => {
      socket.off(`company-${user.companyId}-appMessage`, onMessage);
      socket.off(`company-${user.companyId}-ticket`, onTicket);
    };
  }, [user, history, t]);

  return (
    <>
      <Tooltip title="Notificações">
        <IconButton onClick={e => setAnchor(e.currentTarget)} aria-label="Notificações">
          <Badge badgeContent={items.length} color="error" max={20}><NotificationsNone /></Badge>
        </IconButton>
      </Tooltip>
      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <List sx={{ width: 340, maxHeight: 420, overflow: "auto" }} dense>
          {items.length === 0 && <Typography sx={{ p: 2 }} variant="body2" color="text.secondary">{t("notifications.noTickets")}</Typography>}
          {items.map(item => (
            <ListItemButton key={item.id} onClick={() => { setAnchor(null); setItems(prev => prev.filter(i => i.id !== item.id)); history.push(`/tickets/${item.ticket.uuid}`); }}>
              <ListItemAvatar><Avatar src={item.ticket.contact?.profilePicUrl} /></ListItemAvatar>
              <ListItemText primary={item.title} secondary={item.body} secondaryTypographyProps={{ noWrap: true }} />
            </ListItemButton>
          ))}
        </List>
      </Popover>
    </>
  );
};

export default NotificationsPopover;
