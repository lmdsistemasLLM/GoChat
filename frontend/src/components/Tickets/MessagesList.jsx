import React, { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Box, Chip, CircularProgress, Divider, ListItemIcon, Menu, MenuItem, Stack, Typography } from "@mui/material";
import ReplyIcon from "@mui/icons-material/Reply";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import Forward from "@mui/icons-material/Shortcut";
import MessageBubble from "./MessageBubble";
import EditMessageModal from "./EditMessageModal";
import ForwardMessageModal from "./ForwardMessageModal";
import ConfirmationModal from "../ConfirmationModal";
import { useAuth } from "../../context/AuthContext";
import { getSocket } from "../../services/socket";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { dayLabel, toDate } from "../../utils/format";

const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

const reducer = (state, action) => {
  switch (action.type) {
    case "RESET": return [];
    case "PREPEND": {
      const ids = new Set(state.map(m => m.id));
      return [...action.messages.filter(m => !ids.has(m.id)), ...state];
    }
    case "ADD":
      if (state.some(m => m.id === action.message.id)) return state.map(m => (m.id === action.message.id ? action.message : m));
      return [...state, action.message];
    case "UPDATE":
      return state.map(m => (m.id === action.message.id ? { ...m, ...action.message } : m));
    default: return state;
  }
};

const MessagesList = ({ ticket, onReply }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [messages, dispatch] = useReducer(reducer, []);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(null);
  const [modal, setModal] = useState(null);
  const scrollRef = useRef(null);
  const stickToBottom = useRef(true);
  const prevHeight = useRef(0);

  useEffect(() => {
    dispatch({ type: "RESET" });
    setPage(1);
    stickToBottom.current = true;
  }, [ticket.id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    if (scrollRef.current) prevHeight.current = scrollRef.current.scrollHeight;
    api.get(`/messages/${ticket.id}`, { params: { pageNumber: page } })
      .then(({ data }) => {
        if (!active) return;
        dispatch({ type: "PREPEND", messages: data.messages });
        setHasMore(data.hasMore);
      })
      .catch(err => active && toastError(err))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [ticket.id, page]);

  // Mantém a posição ao carregar mensagens antigas; desce ao chegar mensagem nova
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (stickToBottom.current) el.scrollTop = el.scrollHeight;
    else if (prevHeight.current && page > 1 && !loading) {
      el.scrollTop = el.scrollHeight - prevHeight.current;
      prevHeight.current = 0;
    }
  }, [messages, loading, page]);

  useEffect(() => {
    if (!user?.companyId) return undefined;
    const socket = getSocket(user.companyId);
    const handler = data => {
      if (!data.message || data.message.ticketId !== ticket.id) {
        // Histórico do mesmo contato: mensagens de outro ticket do contato
        if (!(data.action === "create" && data.ticket?.contactId === ticket.contactId && data.ticket?.whatsappId === ticket.whatsappId)) return;
      }
      if (data.action === "create") {
        const el = scrollRef.current;
        stickToBottom.current = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 200 || data.message.fromMe;
        dispatch({ type: "ADD", message: data.message });
        // Marca como lida quando o ticket está aberto na tela
        if (!data.message.fromMe && ticket.userId === user.id) api.get(`/messages/${ticket.id}`, { params: { pageNumber: 1 } }).catch(() => undefined);
      }
      if (data.action === "update") dispatch({ type: "UPDATE", message: data.message });
    };
    socket.on(`company-${user.companyId}-appMessage`, handler);
    return () => socket.off(`company-${user.companyId}-appMessage`, handler);
  }, [user?.companyId, user?.id, ticket.id, ticket.contactId, ticket.whatsappId, ticket.userId]);

  const onScroll = e => {
    const el = e.currentTarget;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 60 && hasMore && !loading) setPage(p => p + 1);
  };

  const goToMessage = id => {
    const el = document.getElementById(`msg-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.animate([{ background: "rgba(37,211,102,.25)" }, { background: "transparent" }], { duration: 1500 });
    }
  };

  const react = async emoji => {
    const message = menu.message;
    setMenu(null);
    try {
      await api.post(`/messages/${message.id}/reactions`, { emoji });
    } catch (err) {
      toastError(err);
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/messages/${modal.message.id}`);
    } catch (err) {
      toastError(err);
    }
  };

  const closed = ticket.status === "closed";

  return (
    <Box ref={scrollRef} onScroll={onScroll} sx={{ flex: 1, overflowY: "auto", bgcolor: "chat.bg", py: 1.5, minHeight: 0 }}>
      {loading && page > 1 && <Box sx={{ textAlign: "center", py: 1 }}><CircularProgress size={22} /></Box>}
      {loading && page === 1 && messages.length === 0 && <Box sx={{ textAlign: "center", py: 6 }}><CircularProgress /></Box>}
      {!loading && messages.length === 0 && (
        <Typography variant="body2" color="text.secondary" textAlign="center" sx={{ py: 6 }}>{t("chatMessages.noMessages")}</Typography>
      )}

      {messages.map((message, i) => {
        const prev = messages[i - 1];
        const newDay = !prev || toDate(prev.createdAt).toDateString() !== toDate(message.createdAt).toDateString();
        const newTicket = prev && prev.ticketId !== message.ticketId;
        return (
          <React.Fragment key={message.id}>
            {newTicket && (
              <Divider sx={{ my: 1.5, mx: 3 }}>
                <Chip size="small" label={`${t("ticketsList.called")} #${message.ticketId}`} />
              </Divider>
            )}
            {newDay && (
              <Stack alignItems="center" sx={{ my: 1 }}>
                <Chip size="small" label={dayLabel(message.createdAt)} sx={{ bgcolor: "background.paper", boxShadow: 1 }} />
              </Stack>
            )}
            <Box sx={{ mb: message.reactions?.length ? 1.5 : 0 }}>
              <MessageBubble
                message={message}
                showSender={ticket.isGroup}
                onQuotedClick={goToMessage}
                onMenu={(e, m) => setMenu({ anchor: e.currentTarget, message: m })}
              />
            </Box>
          </React.Fragment>
        );
      })}

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)}>
        {!menu?.message?.isPrivate && !closed && (
          <Stack direction="row" spacing={0.5} sx={{ px: 1.5, pb: 1 }}>
            {REACTIONS.map(e => (
              <Box key={e} component="button" onClick={() => react(e)} aria-label={`Reagir com ${e}`} sx={{ border: 0, bgcolor: "transparent", fontSize: 20, cursor: "pointer", borderRadius: 1, "&:hover": { bgcolor: "action.hover" } }}>{e}</Box>
            ))}
          </Stack>
        )}
        {!closed && (
          <MenuItem onClick={() => { onReply(menu.message); setMenu(null); }}><ListItemIcon><ReplyIcon fontSize="small" /></ListItemIcon>{t("messageOptionsMenu.reply")}</MenuItem>
        )}
        <MenuItem onClick={() => { setModal({ type: "forward", message: menu.message }); setMenu(null); }}><ListItemIcon><Forward fontSize="small" /></ListItemIcon>{t("messageOptionsMenu.forward")}</MenuItem>
        {menu?.message?.fromMe && menu.message.mediaType === "chat" && !menu.message.isDeleted && (
          <MenuItem onClick={() => { setModal({ type: "edit", message: menu.message }); setMenu(null); }}><ListItemIcon><Edit fontSize="small" /></ListItemIcon>{t("messageOptionsMenu.edit")}</MenuItem>
        )}
        {menu?.message?.fromMe && !menu.message.isDeleted && (
          <MenuItem onClick={() => { setModal({ type: "delete", message: menu.message }); setMenu(null); }} sx={{ color: "error.main" }}>
            <ListItemIcon><Delete fontSize="small" color="error" /></ListItemIcon>{t("messageOptionsMenu.delete")}
          </MenuItem>
        )}
      </Menu>

      {modal?.type === "edit" && <EditMessageModal open message={modal.message} onClose={() => setModal(null)} />}
      {modal?.type === "forward" && <ForwardMessageModal open message={modal.message} onClose={() => setModal(null)} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} onConfirm={remove} color="error" title={t("messageOptionsMenu.confirmationModal.title")}>
        {t("messageOptionsMenu.confirmationModal.message")}
      </ConfirmationModal>
    </Box>
  );
};

export default MessagesList;
