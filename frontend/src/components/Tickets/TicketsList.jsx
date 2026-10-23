import React, { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Box, CircularProgress, List, Typography } from "@mui/material";
import TicketListItem from "./TicketListItem";
import { useAuth } from "../../context/AuthContext";
import { getSocket } from "../../services/socket";
import api from "../../services/api";
import toastError from "../../errors/toastError";

const STATUS_GROUP = {
  open: ["open"],
  pending: ["pending", "lgpd", "chatbot"],
  group: ["group"],
  closed: ["closed", "nps"]
};

const reducer = (state, action) => {
  switch (action.type) {
    case "RESET":
      return [];
    case "LOAD": {
      const map = new Map(state.map(t => [t.id, t]));
      action.tickets.forEach(t => map.set(t.id, t));
      return Array.from(map.values());
    }
    case "UPSERT": {
      const rest = state.filter(t => t.id !== action.ticket.id);
      return action.toTop ? [action.ticket, ...rest] : state.some(t => t.id === action.ticket.id)
        ? state.map(t => (t.id === action.ticket.id ? action.ticket : t))
        : [action.ticket, ...rest];
    }
    case "REMOVE":
      return state.filter(t => t.id !== action.ticketId);
    default:
      return state;
  }
};

const TicketsList = ({ status, params, hidden, selectedQueues, showAll, onCount }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [tickets, dispatch] = useReducer(reducer, []);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const paramsKey = JSON.stringify(params);
  const ref = useRef({ selectedQueues, showAll });
  ref.current = { selectedQueues, showAll };

  useEffect(() => {
    dispatch({ type: "RESET" });
    setPage(1);
  }, [paramsKey, status]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get("/tickets", { params: { ...params, status, pageNumber: page } })
      .then(({ data }) => {
        if (!active) return;
        dispatch({ type: "LOAD", tickets: data.tickets });
        setHasMore(data.hasMore);
        setCount(data.count);
      })
      .catch(err => active && toastError(err))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey, status, page]);

  useEffect(() => { onCount?.(count); }, [count, onCount]);

  // Regras de visibilidade equivalentes às do backend (ListTicketsService)
  const belongs = useCallback(ticket => {
    if (!STATUS_GROUP[status].includes(ticket.status)) return false;
    const isAdmin = user.profile === "admin" || user.super;
    const { selectedQueues: queues, showAll: all } = ref.current;
    if (isAdmin && all) return true;
    const queueOk = ticket.queueId ? queues.includes(ticket.queueId) : user.allTicket === "enabled";
    if (status === "open") return ticket.userId === user.id || (user.allUserChat === "enabled" && queueOk);
    if (status === "pending") return ticket.userId === user.id || (!ticket.userId && queueOk);
    if (status === "closed") return ticket.userId === user.id || user.allHistoric === "enabled";
    return true;
  }, [status, user]);

  useEffect(() => {
    if (!user?.companyId) return undefined;
    const socket = getSocket(user.companyId);
    const statusRoom = status;
    socket.emit("joinTickets", statusRoom);

    const onTicket = data => {
      if (data.action === "delete") {
        dispatch({ type: "REMOVE", ticketId: data.ticketId });
        return;
      }
      if (data.action === "update" && data.ticket) {
        if (belongs(data.ticket)) dispatch({ type: "UPSERT", ticket: data.ticket, toTop: false });
        else dispatch({ type: "REMOVE", ticketId: data.ticket.id });
      }
    };
    const onMessage = data => {
      if (data.action === "create" && data.ticket && belongs(data.ticket) && !data.message?.isPrivate) {
        dispatch({ type: "UPSERT", ticket: { ...data.ticket, lastMessage: data.message.body }, toTop: true });
      }
    };
    socket.on(`company-${user.companyId}-ticket`, onTicket);
    socket.on(`company-${user.companyId}-appMessage`, onMessage);
    return () => {
      socket.emit("leaveTickets", statusRoom);
      socket.off(`company-${user.companyId}-ticket`, onTicket);
      socket.off(`company-${user.companyId}-appMessage`, onMessage);
    };
  }, [user?.companyId, status, belongs]);

  // Contador acompanha inserções/remoções em tempo real
  useEffect(() => {
    if (!loading) setCount(c => (hasMore ? Math.max(c, tickets.length) : tickets.length));
  }, [tickets.length, hasMore, loading]);

  const onScroll = e => {
    const el = e.currentTarget;
    if (hasMore && !loading && el.scrollHeight - el.scrollTop - el.clientHeight < 120) setPage(p => p + 1);
  };

  if (hidden) return null;

  return (
    <Box onScroll={onScroll} sx={{ position: "absolute", inset: 0, overflowY: "auto" }}>
      <List disablePadding>
        {tickets.map(ticket => <TicketListItem key={ticket.id} ticket={ticket} />)}
      </List>
      {loading && (
        <Box sx={{ display: "flex", justifyContent: "center", p: 2 }}><CircularProgress size={24} /></Box>
      )}
      {!loading && tickets.length === 0 && (
        <Box role="status" sx={{ p: 4, textAlign: "center" }}>
          <Typography variant="subtitle2">{t("ticketsList.noTicketsTitle")}</Typography>
          <Typography variant="body2" color="text.secondary">{t("ticketsList.noTicketsMessage")}</Typography>
        </Box>
      )}
    </Box>
  );
};

export default TicketsList;
