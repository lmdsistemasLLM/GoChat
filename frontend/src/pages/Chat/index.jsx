import React, { useCallback, useEffect, useRef, useState } from "react";
import { useHistory, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Autocomplete, Avatar, AvatarGroup, Badge, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton,
  InputBase, List, ListItemAvatar, ListItemButton, ListItemText, Menu, MenuItem, Paper, Stack, Tab, Tabs, TextField,
  Tooltip, Typography, useMediaQuery, useTheme, CircularProgress
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import GroupAdd from "@mui/icons-material/GroupAdd";
import Send from "@mui/icons-material/Send";
import AttachFile from "@mui/icons-material/AttachFile";
import ArrowBack from "@mui/icons-material/ArrowBack";
import MoreVert from "@mui/icons-material/MoreVert";
import ExpandMore from "@mui/icons-material/ExpandMore";
import Forum from "@mui/icons-material/ForumOutlined";
import { formatDistanceToNowStrict, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { SearchField, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import api, { BACKEND_URL, mediaUrl } from "../../services/api";
import toastError from "../../errors/toastError";
import { useAuth } from "../../context/AuthContext";
import { getSocket } from "../../services/socket";

const avatarUrl = u => (u?.profileImage ? `${BACKEND_URL}/public/${u.profileImage}` : undefined);

const chatName = (chat, me) => {
  if (chat.isGroup || chat.title) return chat.title || "Grupo";
  return chat.users?.find(u => u.userId !== me.id)?.user?.name ?? "Conversa";
};

// chatInternal — "Criar Grupo" / "Criar novo chat"
const NewChatDialog = ({ open, onClose, group, chat, onSaved }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(chat ? chat.users.filter(u => u.userId !== user.id).map(u => u.user) : []);
  const [title, setTitle] = useState(chat?.title ?? "");

  useEffect(() => {
    api.get("/users/list").then(({ data }) => setUsers(data.filter(u => u.id !== user.id))).catch(toastError);
  }, [user.id]);

  const save = async () => {
    try {
      const payload = { users: selected.map(u => u.id), title, isGroup: group || selected.length > 1 };
      const { data } = chat ? await api.put(`/chats/${chat.id}`, payload) : await api.post("/chats", payload);
      onSaved(data);
      onClose();
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{chat ? t("chatIndex.editGroup") : group ? t("chatInternal.new") : t("chatList.createNewChat")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {group && <TextField size="small" label={t("chatInternal.modal.title")} value={title} onChange={e => setTitle(e.target.value)} autoFocus />}
          <Autocomplete
            multiple={group}
            options={users}
            value={group ? selected : selected[0] ?? null}
            onChange={(_e, v) => setSelected(group ? v : v ? [v] : [])}
            getOptionLabel={o => o.name}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            noOptionsText={t("chatList.noUserFound")}
            renderInput={params => <TextField {...params} size="small" label={group ? t("chatInternal.modal.filterUsers") : t("chatList.searchUser")} />}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("chatInternal.modal.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={!selected.length || (group && !title.trim())}>{t("chatInternal.modal.save")}</Button>
      </DialogActions>
    </Dialog>
  );
};

const ChatMessages = ({ chat, onBack }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [messages, setMessages] = useState(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [menu, setMenu] = useState(null);
  const [editing, setEditing] = useState(null);
  const bottom = useRef(null);

  useEffect(() => {
    setMessages(null);
    api.get(`/chats/${chat.id}/messages`).then(({ data }) => setMessages(data.records)).catch(toastError);
    api.post(`/chats/${chat.id}/read`).catch(() => undefined);
  }, [chat.id]);

  useEffect(() => {
    const socket = getSocket(user.companyId);
    const event = `company-${user.companyId}-chat-${chat.id}`;
    const fn = data => {
      if (data.action === "new-message") {
        setMessages(prev => (prev?.some(m => m.id === data.newMessage.id) ? prev : [...(prev ?? []), data.newMessage]));
        if (data.newMessage.senderId !== user.id) api.post(`/chats/${chat.id}/read`).catch(() => undefined);
      }
      if (data.action === "update-message") setMessages(prev => prev?.map(m => (m.id === data.message.id ? data.message : m)));
    };
    socket.on(event, fn);
    return () => socket.off(event, fn);
  }, [chat.id, user.companyId, user.id]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [messages?.length]);

  const send = async () => {
    if (!text.trim()) return;
    try {
      if (editing) {
        await api.put(`/chats/messages/${editing.id}`, { message: text });
        setEditing(null);
      } else {
        await api.post(`/chats/${chat.id}/messages`, { message: text, replyToId: replyTo?.id });
      }
      setText("");
      setReplyTo(null);
    } catch (err) {
      toastError(err);
    }
  };

  const upload = async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("chatId", chat.id);
    try { await api.post("/chats/upload", fd); } catch (err) { toastError(err); }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ p: 1.5, borderBottom: 1, borderColor: "divider" }}>
        {onBack && <IconButton onClick={onBack} aria-label="Voltar"><ArrowBack /></IconButton>}
        <AvatarGroup max={3} sx={{ "& .MuiAvatar-root": { width: 34, height: 34, fontSize: 14 } }}>
          {chat.users.filter(u => u.userId !== user.id).map(u => <Avatar key={u.userId} src={avatarUrl(u.user)}>{u.user?.name?.charAt(0)}</Avatar>)}
        </AvatarGroup>
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={600} noWrap>{chatName(chat, user)}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap component="div">{chat.users.map(u => u.user?.name).join(", ")}</Typography>
        </Box>
      </Stack>
      <Box sx={{ flex: 1, overflowY: "auto", p: 2, bgcolor: "chat.bg", minHeight: 0 }}>
        {!messages && <Box sx={{ textAlign: "center" }}><CircularProgress /></Box>}
        {messages?.length === 0 && <Typography color="text.secondary" textAlign="center">{t("chatMessages.noMessages")}</Typography>}
        {messages?.map(m => {
          const mine = m.senderId === user.id;
          return (
            <Box key={m.id} sx={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", mb: 1 }} onDoubleClick={() => setReplyTo(m)}>
              <Paper elevation={0} sx={{ position: "relative", px: 1.5, py: 1, maxWidth: "70%", bgcolor: mine ? "chat.sent" : "chat.received", "&:hover .cm": { opacity: 1 } }}>
                <IconButton className="cm" size="small" onClick={e => setMenu({ anchor: e.currentTarget, message: m })} sx={{ position: "absolute", top: 0, right: 0, opacity: 0, p: 0.25 }} aria-label="Opções"><ExpandMore fontSize="small" /></IconButton>
                {!mine && chat.isGroup && <Typography variant="caption" color="primary" fontWeight={700}>{m.sender?.name}</Typography>}
                {m.isForwarded && <Typography variant="caption" color="text.secondary" component="div" fontStyle="italic">{t("chatMessages.forwarded")}</Typography>}
                {m.replyTo && (
                  <Box sx={{ borderLeft: 3, borderColor: "primary.main", pl: 1, mb: 0.5, bgcolor: "action.hover", borderRadius: 0.5 }}>
                    <Typography variant="caption" fontWeight={700}>{m.replyTo.sender?.name}</Typography>
                    <Typography variant="body2" noWrap color="text.secondary">{m.replyTo.message}</Typography>
                  </Box>
                )}
                {m.isDeleted ? (
                  <Typography variant="body2" fontStyle="italic" color="text.secondary">{t("chatMessages.deleted")}</Typography>
                ) : (
                  <>
                    {m.mediaPath && (/\.(png|jpe?g|gif|webp)$/i.test(m.mediaPath)
                      ? <Box component="img" src={mediaUrl(m.mediaPath)} alt={m.mediaName} sx={{ maxWidth: 260, borderRadius: 1, display: "block" }} />
                      : <a href={mediaUrl(m.mediaPath)} target="_blank" rel="noopener noreferrer">{m.mediaName}</a>)}
                    {m.message && <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", pr: 2 }}>{m.message}</Typography>}
                  </>
                )}
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "right", fontSize: 10.5 }}>
                  {m.isEdited && `${t("chatMessages.edited")} `}{format(new Date(m.createdAt), "dd/MM HH:mm")}
                </Typography>
              </Paper>
            </Box>
          );
        })}
        <div ref={bottom} />
      </Box>
      {replyTo && (
        <Stack direction="row" alignItems="center" sx={{ px: 2, py: 0.75, bgcolor: "action.hover" }}>
          <Typography variant="caption" sx={{ flex: 1 }} noWrap>{t("chatMessages.replyingTo")} {replyTo.sender?.name}: {replyTo.message}</Typography>
          <Button size="small" onClick={() => setReplyTo(null)}>{t("chatMessages.cancel")}</Button>
        </Stack>
      )}
      <Stack direction="row" spacing={1} alignItems="center" sx={{ p: 1, borderTop: 1, borderColor: "divider" }}>
        <IconButton component="label" aria-label="Anexar"><AttachFile /><input type="file" hidden onChange={upload} /></IconButton>
        <InputBase
          fullWidth multiline maxRows={5} value={text} onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder={editing ? t("chatMessages.editMessage") : t("chatMessages.typeMessage")}
          inputProps={{ "aria-label": t("chatMessages.typeMessage") }}
          sx={{ px: 1.5, py: 1, bgcolor: "action.hover", borderRadius: 3 }}
        />
        <IconButton color="primary" onClick={send} disabled={!text.trim()} aria-label={t("chatMessages.send")}><Send /></IconButton>
      </Stack>
      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { setReplyTo(menu.message); setMenu(null); }}>{t("chatPopover.reply")}</MenuItem>
        {menu?.message?.senderId === user.id && !menu.message.isDeleted && (
          <MenuItem onClick={() => { setEditing(menu.message); setText(menu.message.message); setMenu(null); }}>{t("chatPopover.edit")}</MenuItem>
        )}
        {(menu?.message?.senderId === user.id || user.profile === "admin") && (
          <MenuItem onClick={async () => { const id = menu.message.id; setMenu(null); try { await api.delete(`/chats/messages/${id}`); } catch (err) { toastError(err); } }}>{t("chatPopover.delete")}</MenuItem>
        )}
      </Menu>
    </Box>
  );
};

const Chat = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const { id } = useParams();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("md"));
  const { user } = useAuth();
  const [chats, setChats] = useState(null);
  const [tab, setTab] = useState("chats");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState(null);
  const [menu, setMenu] = useState(null);

  const load = useCallback(() => {
    api.get("/chats").then(({ data }) => setChats(data.records)).catch(toastError);
  }, []);
  useEffect(load, [load]);

  useEffect(() => {
    const socket = getSocket(user.companyId);
    const event = `company-${user.companyId}-chat-user-${user.id}`;
    socket.on(event, load);
    return () => socket.off(event, load);
  }, [user.companyId, user.id, load]);

  const current = chats?.find(c => String(c.id) === id || c.uuid === id);
  const unreadOf = c => c.users?.find(u => u.userId === user.id)?.unreads ?? 0;
  const visible = (chats ?? [])
    .filter(c => (tab === "groups" ? c.isGroup : !c.isGroup))
    .filter(c => chatName(c, user).toLowerCase().includes(search.toLowerCase()));

  const remove = async () => {
    try {
      await api.delete(`/chats/${current.id}`);
      history.push("/chats");
      load();
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Box sx={{ height: "100%", p: { xs: 0, md: 1.5 }, display: "flex", gap: 1.5, minHeight: 0 }}>
      {(!mobile || !current) && (
        <Paper variant="outlined" sx={{ width: { xs: "100%", md: 340 }, display: "flex", flexDirection: "column", minHeight: 0 }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ p: 1.5 }}>
            <Typography component="h1" variant="h6" sx={{ flex: 1, fontSize: 17 }}>{t("mainDrawer.listItems.chats")}</Typography>
            <Tooltip title={t("chatList.createNewChat")}><IconButton color="primary" onClick={() => setDialog({ group: false })} aria-label={t("chatList.createNewChat")}><Add /></IconButton></Tooltip>
            <Tooltip title={t("chatIndex.createGroup")}><IconButton onClick={() => setDialog({ group: true })} aria-label={t("chatIndex.createGroup")}><GroupAdd /></IconButton></Tooltip>
          </Stack>
          <Box sx={{ px: 1.5 }}><SearchField value={search} onChange={setSearch} placeholder={t("chatList.searchChat")} sx={{ width: "100%" }} /></Box>
          <Tabs value={tab} onChange={(_e, v) => setTab(v)} variant="fullWidth" sx={{ borderBottom: 1, borderColor: "divider", mt: 1 }}>
            <Tab value="chats" label={t("chatIndex.chats")} />
            <Tab value="groups" label={t("chatIndex.groups")} />
          </Tabs>
          <List sx={{ flex: 1, overflowY: "auto" }} disablePadding>
            {visible.map(c => {
              const other = c.users?.find(u => u.userId !== user.id)?.user;
              return (
                <ListItemButton key={c.id} selected={current?.id === c.id} onClick={() => history.push(`/chats/${c.uuid}`)} divider>
                  <ListItemAvatar>
                    <Badge color="success" variant="dot" invisible={c.isGroup || !other?.online} overlap="circular" anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
                      <Avatar src={c.isGroup ? undefined : avatarUrl(other)}>{chatName(c, user).charAt(0)}</Avatar>
                    </Badge>
                  </ListItemAvatar>
                  <ListItemText
                    primary={chatName(c, user)}
                    secondary={c.lastMessage || t("chatList.noMessages")}
                    primaryTypographyProps={{ fontWeight: unreadOf(c) ? 700 : 500, noWrap: true }}
                    secondaryTypographyProps={{ noWrap: true }}
                  />
                  <Stack alignItems="flex-end" spacing={0.5} sx={{ ml: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>{formatDistanceToNowStrict(new Date(c.updatedAt), { locale: ptBR })}</Typography>
                    {unreadOf(c) > 0 && <Badge color="secondary" badgeContent={unreadOf(c)} sx={{ mr: 1 }} />}
                  </Stack>
                </ListItemButton>
              );
            })}
            {chats && visible.length === 0 && <EmptyState message={tab === "groups" ? t("chatIndex.noGroups") : t("chatIndex.noChats")} />}
          </List>
        </Paper>
      )}
      {(!mobile || current) && (
        <Paper variant="outlined" sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" }}>
          {current ? (
            <>
              <IconButton onClick={e => setMenu(e.currentTarget)} sx={{ position: "absolute", top: 12, right: 8, zIndex: 1 }} aria-label="Opções do chat"><MoreVert /></IconButton>
              <ChatMessages chat={current} onBack={mobile ? () => history.push("/chats") : null} />
              <Menu anchorEl={menu} open={Boolean(menu)} onClose={() => setMenu(null)}>
                {current.isGroup && <MenuItem onClick={() => { setMenu(null); setDialog({ group: true, chat: current }); }}>{t("chatList.edit")}</MenuItem>}
                <MenuItem onClick={() => { setMenu(null); setDialog({ delete: true }); }} sx={{ color: "error.main" }}>{t("chatList.deleteChat")}</MenuItem>
              </Menu>
            </>
          ) : (
            <EmptyState icon={<Forum />} message="Selecione ou crie uma conversa" />
          )}
        </Paper>
      )}
      {dialog && !dialog.delete && (
        <NewChatDialog open group={dialog.group} chat={dialog.chat} onClose={() => setDialog(null)} onSaved={c => { load(); history.push(`/chats/${c.uuid}`); }} />
      )}
      <ConfirmationModal open={Boolean(dialog?.delete)} onClose={() => setDialog(null)} color="error" title={t("chatInternal.modalDelete.title")} onConfirm={remove}>
        {t("chatInternal.modalDelete.message")}
      </ConfirmationModal>
    </Box>
  );
};

export default Chat;
