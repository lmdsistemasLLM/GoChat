import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import {
  Box, Chip, CircularProgress, IconButton, InputBase, List, ListItemButton, ListItemText, Menu, MenuItem, Paper,
  Popover, Stack, Tooltip, Typography, ListItemIcon
} from "@mui/material";
import Send from "@mui/icons-material/Send";
import AttachFile from "@mui/icons-material/AttachFile";
import Mic from "@mui/icons-material/Mic";
import Stop from "@mui/icons-material/Stop";
import Close from "@mui/icons-material/Close";
import Mood from "@mui/icons-material/MoodOutlined";
import Draw from "@mui/icons-material/DrawOutlined";
import Lock from "@mui/icons-material/LockOutlined";
import DataObject from "@mui/icons-material/DataObject";
import Image from "@mui/icons-material/Image";
import Description from "@mui/icons-material/Description";
import Add from "@mui/icons-material/Add";
import Mp3Recorder from "../../utils/mp3Recorder";
import { useAuth } from "../../context/AuthContext";
import api, { mediaUrl } from "../../services/api";
import toastError from "../../errors/toastError";

const EmojiPicker = lazy(() => import("./EmojiPicker"));

const VARIABLES = [
  ["contactFirstName", "{{firstName}}"],
  ["contactName", "{{name}}"],
  ["user", "{{user}}"],
  ["greeting", "{{greeting}}"],
  ["protocolNumber", "{{protocol}}"],
  ["date", "{{date}}"],
  ["hour", "{{hour}}"],
  ["ticket_id", "{{ticket_id}}"],
  ["queue", "{{queue}}"],
  ["connection", "{{connection}}"]
];

const readSign = () => {
  try { return localStorage.getItem("signOption") !== "false"; } catch { return true; }
};

const MessageInput = ({ ticket, replyTo, onCancelReply, droppedFiles }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [sign, setSign] = useState(readSign);
  const [allowSignToggle, setAllowSignToggle] = useState(true);
  const [isPrivate, setIsPrivate] = useState(false);
  const [quickMessages, setQuickMessages] = useState([]);
  const [emojiAnchor, setEmojiAnchor] = useState(null);
  const [varsAnchor, setVarsAnchor] = useState(null);
  const [attachAnchor, setAttachAnchor] = useState(null);
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  // Id da mensagem em envio: se der erro de rede e o atendente tentar de novo a MESMA mensagem,
  // o servidor reconhece o id e não manda duplicado para o cliente
  const pending = useRef(null);
  const timer = useRef(null);
  const recorder = useRef(null);

  // Arquivos soltos sobre a conversa (Ticket.jsx)
  useEffect(() => {
    if (!droppedFiles?.files?.length) return;
    setFiles(prev => [...prev, ...droppedFiles.files]);
    inputRef.current?.focus();
  }, [droppedFiles]);

  const canSend = ticket.status === "open" || (ticket.status === "group" && Boolean(ticket.userId)) || isPrivate;

  useEffect(() => {
    api.get("/quick-messages/list").then(({ data }) => setQuickMessages(data)).catch(() => undefined);
    // "Permite atendente escolher ENVIAR Assinatura": quando desabilitado, sempre assina
    api.get("/settings/sendSignMessage").then(({ data }) => {
      const allowed = data?.value !== "disabled";
      setAllowSignToggle(allowed);
      if (!allowed) setSign(true);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  useEffect(() => () => clearInterval(timer.current), []);

  // "/" no início abre as respostas rápidas
  const quickFilter = text.startsWith("/") ? text.slice(1).toLowerCase() : null;
  const quickMatches = useMemo(
    () => (quickFilter === null ? [] : quickMessages.filter(q => q.shortcode.toLowerCase().includes(quickFilter)).slice(0, 8)),
    [quickFilter, quickMessages]
  );

  const toggleSign = () => {
    const next = !sign;
    setSign(next);
    try { localStorage.setItem("signOption", String(next)); } catch { /* */ }
  };

  const insert = value => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + value + text.slice(end));
    setTimeout(() => {
      el?.focus();
      el?.setSelectionRange(start + value.length, start + value.length);
    }, 0);
  };

  const pickQuick = async quick => {
    setText(quick.message ?? "");
    if (quick.mediaPath) {
      try {
        // credentials: o arquivo só é entregue com o cookie de sessão
        const res = await fetch(mediaUrl(quick.mediaPath), { credentials: "include" });
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        setFiles(prev => [...prev, new File([blob], quick.mediaName || "arquivo", { type: blob.type })]);
      } catch {
        /* mídia indisponível */
      }
    }
    inputRef.current?.focus();
  };

  const messageId = () => {
    const signature = JSON.stringify([ticket.id, text.trim(), isPrivate, files.map(f => `${f.name}:${f.size}`)]);
    if (!pending.current || pending.current.signature !== signature) {
      const id = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      pending.current = { id, signature };
    }
    return pending.current.id;
  };

  const send = async () => {
    if (sending || (!text.trim() && files.length === 0)) return;
    setSending(true);
    try {
      if (files.length) {
        const form = new FormData();
        files.forEach(f => form.append("medias", f));
        form.append("body", text);
        form.append("signMessage", String(sign && !isPrivate));
        form.append("isPrivate", String(isPrivate));
        form.append("clientMessageId", messageId());
        if (replyTo) form.append("quotedMsg", JSON.stringify({ id: replyTo.id }));
        await api.post(`/messages/${ticket.id}`, form);
      } else {
        await api.post(`/messages/${ticket.id}`, {
          body: text.trim(),
          signMessage: sign && !isPrivate,
          isPrivate,
          quotedMsg: replyTo ? { id: replyTo.id } : undefined,
          clientMessageId: messageId()
        });
      }
      setText("");
      setFiles([]);
      pending.current = null;
      onCancelReply();
    } catch (err) {
      toastError(err);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const onKeyDown = e => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (quickMatches.length) pickQuick(quickMatches[0]);
      else send();
    }
    if (e.key === "Escape" && replyTo) onCancelReply();
  };

  const onPaste = e => {
    const pasted = Array.from(e.clipboardData?.files ?? []);
    if (pasted.length) {
      e.preventDefault();
      setFiles(prev => [...prev, ...pasted]);
    }
  };

  const startRecording = async () => {
    // O navegador só libera o microfone em HTTPS ou em localhost. Aberto pelo IP da rede
    // (http://192.168.x.x) o navigator.mediaDevices nem existe.
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error("Gravação de áudio indisponível: o navegador só libera o microfone em conexão segura (HTTPS) ou em localhost. Pelo IP da rede, use HTTPS ou anexe um arquivo de áudio.", { toastId: "mic-insecure", autoClose: 9000 });
      return;
    }
    try {
      recorder.current = new Mp3Recorder(128);
      await recorder.current.start();
      setRecording(true);
      setRecordSeconds(0);
      timer.current = setInterval(() => setRecordSeconds(s => s + 1), 1000);
    } catch (err) {
      toastError(err);
    }
  };

  const stopRecording = async (cancel = false) => {
    clearInterval(timer.current);
    setRecording(false);
    try {
      const blob = await recorder.current.stop();
      if (cancel || blob.size < 1000) return;
      setSending(true);
      const form = new FormData();
      form.append("medias", new File([blob], `audio-record-site-${Date.now()}.mp3`, { type: "audio/mpeg" }));
      form.append("body", "");
      await api.post(`/messages/${ticket.id}`, form);
    } catch (err) {
      toastError(err);
    } finally {
      setSending(false);
    }
  };

  if (!canSend && !isPrivate) {
    return (
      <Stack direction="row" alignItems="center" spacing={1} sx={{ p: 1.5, borderTop: 1, borderColor: "divider", bgcolor: "background.paper" }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, textAlign: "center" }}>{t("messagesInput.placeholderClosed")}</Typography>
        {ticket.status !== "closed" && (
          <Tooltip title={t("messageInput.tooltip.privateMessage")}>
            <IconButton onClick={() => setIsPrivate(true)} aria-label={t("messagesInput.privateMessage")}><Lock /></IconButton>
          </Tooltip>
        )}
      </Stack>
    );
  }

  const mm = String(Math.floor(recordSeconds / 60)).padStart(2, "0");
  const ss = String(recordSeconds % 60).padStart(2, "0");

  return (
    <Box sx={{ borderTop: 1, borderColor: "divider", bgcolor: isPrivate ? "chat.private" : "background.paper", position: "relative" }}>
      {quickMatches.length > 0 && (
        <Paper elevation={4} sx={{ position: "absolute", bottom: "100%", left: 8, right: 8, mb: 1, maxHeight: 280, overflow: "auto", zIndex: 2 }}>
          <List dense aria-label={t("quickMessages.selectMessage")}>
            {quickMatches.map(q => (
              <ListItemButton key={q.id} onClick={() => pickQuick(q)}>
                <ListItemText primary={`/${q.shortcode}`} secondary={q.message} secondaryTypographyProps={{ noWrap: true }} />
                {q.mediaPath && <Chip size="small" label={t("quickMessages.hasMedia")} />}
              </ListItemButton>
            ))}
          </List>
        </Paper>
      )}

      {replyTo && (
        <Stack direction="row" alignItems="center" sx={{ mx: 1.5, mt: 1, p: 1, borderLeft: 4, borderColor: "primary.main", bgcolor: "action.hover", borderRadius: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="caption" color="primary" fontWeight={700}>{t("chatMessages.replyingTo")} {replyTo.fromMe ? "você" : replyTo.contact?.name}</Typography>
            <Typography variant="body2" noWrap color="text.secondary">{replyTo.body}</Typography>
          </Box>
          <IconButton size="small" onClick={onCancelReply} aria-label="Cancelar resposta"><Close fontSize="small" /></IconButton>
        </Stack>
      )}

      {files.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ px: 1.5, pt: 1, flexWrap: "wrap", rowGap: 1 }}>
          {files.map((f, i) => (
            <Chip
              key={`${f.name}-${i}`}
              icon={f.type.startsWith("image/") ? <Image /> : <Description />}
              label={f.name}
              onDelete={() => setFiles(prev => prev.filter((_x, j) => j !== i))}
              sx={{ maxWidth: 240 }}
            />
          ))}
        </Stack>
      )}

      <Stack direction="row" alignItems="flex-end" spacing={0.5} sx={{ p: 1 }}>
        {recording ? (
          <Stack direction="row" alignItems="center" spacing={1} sx={{ flex: 1, px: 1 }}>
            <IconButton color="error" onClick={() => stopRecording(true)} aria-label="Cancelar gravação"><Close /></IconButton>
            <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "error.main", animation: "pulse 1s infinite", "@keyframes pulse": { "50%": { opacity: 0.3 } } }} />
            <Typography variant="body2" sx={{ flex: 1 }}>Gravando… {mm}:{ss}</Typography>
            <IconButton color="primary" onClick={() => stopRecording(false)} aria-label="Enviar áudio"><Send /></IconButton>
          </Stack>
        ) : (
          <>
            <Tooltip title="Emoji">
              <IconButton onClick={e => setEmojiAnchor(e.currentTarget)} aria-label="Inserir emoji"><Mood /></IconButton>
            </Tooltip>
            <Tooltip title={t("uploads.titles.titleFileList")}>
              <IconButton onClick={e => setAttachAnchor(e.currentTarget)} aria-label="Anexar"><AttachFile /></IconButton>
            </Tooltip>
            <input ref={fileRef} type="file" multiple hidden onChange={e => { setFiles(prev => [...prev, ...Array.from(e.target.files)]); e.target.value = ""; }} />
            {allowSignToggle && !isPrivate && (
              <Tooltip title={t("messageInput.tooltip.signature")}>
                <IconButton onClick={toggleSign} color={sign ? "primary" : "default"} aria-pressed={sign} aria-label={t("messagesInput.signMessage")}><Draw /></IconButton>
              </Tooltip>
            )}
            <Tooltip title={t("messageInput.tooltip.privateMessage")}>
              <IconButton onClick={() => setIsPrivate(p => !p)} color={isPrivate ? "warning" : "default"} aria-pressed={isPrivate} aria-label={t("messagesInput.privateMessage")}><Lock /></IconButton>
            </Tooltip>
            <InputBase
              inputRef={inputRef}
              multiline
              maxRows={6}
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              placeholder={isPrivate ? t("messagesInput.placeholderPrivateMessage") : t("messagesInput.placeholderOpen")}
              inputProps={{ "aria-label": t("messagesInput.placeholderOpen") }}
              sx={{ flex: 1, px: 1.5, py: 1, bgcolor: "action.hover", borderRadius: 3, fontSize: 14 }}
            />
            {text.trim() || files.length ? (
              <IconButton color="primary" onClick={send} disabled={sending} aria-label="Enviar">
                {sending ? <CircularProgress size={22} /> : <Send />}
              </IconButton>
            ) : (
              <Tooltip title="Gravar áudio">
                <span>
                  <IconButton onClick={startRecording} disabled={sending || isPrivate} aria-label="Gravar áudio"><Mic /></IconButton>
                </span>
              </Tooltip>
            )}
          </>
        )}
      </Stack>

      <Popover open={Boolean(emojiAnchor)} anchorEl={emojiAnchor} onClose={() => setEmojiAnchor(null)} anchorOrigin={{ vertical: "top", horizontal: "left" }} transformOrigin={{ vertical: "bottom", horizontal: "left" }}>
        <Suspense fallback={<Box sx={{ p: 4 }}><CircularProgress size={24} /></Box>}>
          <EmojiPicker onSelect={emoji => insert(emoji)} />
        </Suspense>
      </Popover>

      <Menu anchorEl={attachAnchor} open={Boolean(attachAnchor)} onClose={() => setAttachAnchor(null)} anchorOrigin={{ vertical: "top", horizontal: "left" }} transformOrigin={{ vertical: "bottom", horizontal: "left" }}>
        <MenuItem onClick={() => { setAttachAnchor(null); fileRef.current?.setAttribute("accept", "image/*,video/*"); fileRef.current?.click(); }}>
          <ListItemIcon><Image fontSize="small" /></ListItemIcon>{t("messageInput.type.imageVideo")}
        </MenuItem>
        <MenuItem onClick={() => { setAttachAnchor(null); fileRef.current?.removeAttribute("accept"); fileRef.current?.click(); }}>
          <ListItemIcon><Add fontSize="small" /></ListItemIcon>Documento
        </MenuItem>
        <MenuItem onClick={e => { setAttachAnchor(null); setVarsAnchor(e.currentTarget); }}>
          <ListItemIcon><DataObject fontSize="small" /></ListItemIcon>{t("messageVariablesPicker.label")}
        </MenuItem>
      </Menu>

      <Menu anchorEl={varsAnchor} open={Boolean(varsAnchor)} onClose={() => setVarsAnchor(null)}>
        {VARIABLES.map(([key, token]) => (
          <MenuItem key={key} onClick={() => { setVarsAnchor(null); insert(token); }} dense>
            <ListItemText primary={t(`messageVariablesPicker.vars.${key}`)} secondary={token} />
          </MenuItem>
        ))}
      </Menu>
    </Box>
  );
};

export default MessageInput;
