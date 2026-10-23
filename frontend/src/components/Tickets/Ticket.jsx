import React, { useCallback, useEffect, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { Box, CircularProgress, Drawer, useMediaQuery, useTheme } from "@mui/material";
import TicketHeader from "./TicketHeader";
import MessagesList from "./MessagesList";
import MessageInput from "./MessageInput";
import ContactDrawer from "./ContactDrawer";
import { useAuth } from "../../context/AuthContext";
import { getSocket } from "../../services/socket";
import api from "../../services/api";
import toastError from "../../errors/toastError";

const Ticket = ({ ticketId }) => {
  const { t } = useTranslation();
  const history = useHistory();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("lg"));
  const { user } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [replyTo, setReplyTo] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/tickets/u/${ticketId}`);
      setTicket(data);
    } catch (err) {
      toastError(err);
      history.push("/tickets");
    } finally {
      setLoading(false);
    }
  }, [ticketId, history]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!user?.companyId || !ticket?.id) return undefined;
    const socket = getSocket(user.companyId);
    socket.emit("joinChatBox", String(ticket.id));
    const onTicket = data => {
      if (data.action === "update" && data.ticket?.id === ticket.id) setTicket(data.ticket);
      if (data.action === "delete" && data.ticketId === ticket.id && !data.oldStatus) {
        toast.warn(t("tickets.toasts.deleted"));
        history.push("/tickets");
      }
    };
    const onContact = data => {
      if (data.action === "update" && data.contact?.id === ticket.contactId) {
        setTicket(prev => ({ ...prev, contact: { ...prev.contact, ...data.contact } }));
      }
    };
    socket.on(`company-${user.companyId}-ticket`, onTicket);
    socket.on(`company-${user.companyId}-contact`, onContact);
    return () => {
      socket.emit("leaveChatBox", String(ticket.id));
      socket.off(`company-${user.companyId}-ticket`, onTicket);
      socket.off(`company-${user.companyId}-contact`, onContact);
    };
  }, [user?.companyId, ticket?.id, ticket?.contactId, history, t]);

  if (loading || !ticket) {
    return <Box sx={{ flex: 1, display: "grid", placeItems: "center" }}><CircularProgress /></Box>;
  }

  return (
    <Box sx={{ display: "flex", flex: 1, minHeight: 0 }}>
      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <TicketHeader ticket={ticket} onOpenContact={() => setDrawerOpen(o => !o)} onTicketChange={setTicket} />
        <MessagesList ticket={ticket} onReply={setReplyTo} />
        <MessageInput ticket={ticket} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} />
      </Box>
      {wide ? (
        drawerOpen && (
          <Box sx={{ width: 320, borderLeft: 1, borderColor: "divider", overflowY: "auto" }}>
            <ContactDrawer ticket={ticket} onClose={() => setDrawerOpen(false)} />
          </Box>
        )
      ) : (
        <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)} PaperProps={{ sx: { width: 320 } }}>
          <ContactDrawer ticket={ticket} onClose={() => setDrawerOpen(false)} />
        </Drawer>
      )}
    </Box>
  );
};

export default Ticket;
