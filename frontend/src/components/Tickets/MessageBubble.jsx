import React, { useState } from "react";
import ImageViewer from "./ImageViewer";
import { useTranslation } from "react-i18next";
import { Box, IconButton, Link, Stack, Tooltip, Typography } from "@mui/material";
import Done from "@mui/icons-material/Done";
import DoneAll from "@mui/icons-material/DoneAll";
import AccessTime from "@mui/icons-material/AccessTime";
import ExpandMore from "@mui/icons-material/ExpandMore";
import Block from "@mui/icons-material/Block";
import Description from "@mui/icons-material/DescriptionOutlined";
import LocationOn from "@mui/icons-material/LocationOn";
import Person from "@mui/icons-material/Person";
import PhoneMissed from "@mui/icons-material/PhoneMissed";
import Lock from "@mui/icons-material/LockOutlined";
import Reply from "@mui/icons-material/Reply";
import { format } from "date-fns";
import { toDate } from "../../utils/format";
import { mediaUrl } from "../../services/api";

const Ack = ({ ack }) => {
  if (ack === 0) return <AccessTime sx={{ fontSize: 14 }} titleAccess="Pendente" />;
  if (ack === 1) return <Done sx={{ fontSize: 15 }} titleAccess="Enviada" />;
  if (ack === 2) return <DoneAll sx={{ fontSize: 15 }} titleAccess="Entregue" />;
  return <DoneAll sx={{ fontSize: 15, color: "#53bdeb" }} titleAccess="Lida" />;
};

// Texto com *negrito*, _itálico_, ~riscado~ e links (formatação do WhatsApp)
export const WhatsText = ({ text }) => {
  if (!text) return null;
  const parts = String(text).split(/(https?:\/\/[^\s]+)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (/^https?:\/\//.test(part)) {
          return <Link key={i} href={part} target="_blank" rel="noopener noreferrer" sx={{ wordBreak: "break-all" }}>{part}</Link>;
        }
        const html = part
          .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
          .replace(/\*([^*\n]+)\*/g, "<b>$1</b>")
          .replace(/(^|\s)_([^_\n]+)_/g, "$1<i>$2</i>")
          .replace(/~([^~\n]+)~/g, "<s>$1</s>")
          .replace(/```([^`]+)```/g, "<code>$1</code>");
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </>
  );
};

const vcardInfo = body => {
  const name = body.match(/FN:(.*)/)?.[1]?.trim();
  const phone = body.match(/waid=(\d+)/)?.[1] ?? body.match(/TEL[^:]*:(.*)/)?.[1]?.replace(/\D/g, "");
  return { name, phone };
};

const Media = ({ message }) => {
  const { t } = useTranslation();
  const url = mediaUrl(message.mediaUrl);
  const [viewerOpen, setViewerOpen] = useState(false);
  switch (message.mediaType) {
    case "image":
    case "sticker":
      return url ? (
        <>
          <Box
            component="button" type="button" onClick={() => setViewerOpen(true)} aria-label="Abrir imagem"
            sx={{ display: "block", width: "100%", p: 0, mb: 0.5, border: 0, bgcolor: "transparent", cursor: "zoom-in" }}
          >
            <Box component="img" src={url} alt={message.body || "Imagem"} loading="lazy" sx={{ maxWidth: message.mediaType === "sticker" ? 160 : 300, maxHeight: 320, width: "100%", borderRadius: 1, objectFit: "cover", display: "block" }} />
          </Box>
          <ImageViewer open={viewerOpen} onClose={() => setViewerOpen(false)} src={url} title={message.body || "Imagem"} />
        </>
      ) : null;
    case "video":
      return url ? <Box component="video" src={url} controls sx={{ maxWidth: 320, width: "100%", borderRadius: 1, mb: 0.5 }} /> : null;
    case "audio":
      return url ? <Box component="audio" src={url} controls sx={{ width: 260, maxWidth: "100%" }} /> : null;
    case "document":
      return (
        <Stack direction="row" spacing={1} alignItems="center" component="a" href={url} target="_blank" rel="noopener noreferrer" sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1, textDecoration: "none", color: "inherit", mb: 0.5 }}>
          <Description />
          <Typography variant="body2" noWrap sx={{ maxWidth: 220 }}>{message.body || "Documento"}</Typography>
        </Stack>
      );
    case "location":
      return (
        <Stack direction="row" spacing={1} alignItems="center">
          <LocationOn color="error" />
          <Link href={message.body} target="_blank" rel="noopener noreferrer">{t("mainDrawer.appBar.message.location")}</Link>
        </Stack>
      );
    case "vcard":
    case "contactsArray": {
      const { name, phone } = vcardInfo(message.body);
      return (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
          <Person />
          <Box>
            <Typography variant="body2" fontWeight={600}>{name ?? t("mainDrawer.appBar.message.contact")}</Typography>
            {phone && <Typography variant="caption">{phone}</Typography>}
          </Box>
        </Stack>
      );
    }
    case "call_log":
      return (
        <Stack direction="row" spacing={1} alignItems="center">
          <PhoneMissed color="error" fontSize="small" />
          <Typography variant="body2">{message.body}</Typography>
        </Stack>
      );
    default:
      return null;
  }
};

const MessageBubble = ({ message, onMenu, onQuotedClick, showSender }) => {
  const { t } = useTranslation();
  const mine = message.fromMe;
  const textHidden = ["document", "location", "vcard", "contactsArray", "call_log"].includes(message.mediaType);
  const mediaWithoutCaption = ["image", "video", "audio", "sticker"].includes(message.mediaType) && (!message.body || message.body === message.mediaUrl?.split("/").pop() || /^\d+_/.test(message.body));

  return (
    <Box id={`msg-${message.id}`} sx={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", px: { xs: 1, md: 3 }, py: 0.25 }}>
      <Box
        sx={{
          position: "relative",
          maxWidth: { xs: "88%", md: "65%" },
          bgcolor: message.isPrivate ? "chat.private" : mine ? "chat.sent" : "chat.received",
          color: "text.primary",
          px: 1.25,
          pt: 0.75,
          pb: 0.5,
          borderRadius: 2,
          borderTopRightRadius: mine ? 4 : 16,
          borderTopLeftRadius: mine ? 16 : 4,
          boxShadow: "0 1px 0.5px rgba(11,20,26,.13)",
          "&:hover .msg-menu": { opacity: 1 }
        }}
      >
        <IconButton className="msg-menu" size="small" onClick={e => onMenu(e, message)} aria-label="Opções da mensagem" sx={{ position: "absolute", top: 0, right: 0, opacity: 0, p: 0.25, "&:focus-visible": { opacity: 1 } }}>
          <ExpandMore fontSize="small" />
        </IconButton>

        {message.isPrivate && (
          <Typography variant="caption" sx={{ display: "flex", alignItems: "center", gap: 0.5, fontWeight: 600, color: "warning.dark" }}>
            <Lock sx={{ fontSize: 13 }} /> {t("messagesInput.privateMessage")}
          </Typography>
        )}
        {showSender && !mine && message.contact?.name && (
          <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main", display: "block" }}>{message.contact.name}</Typography>
        )}
        {message.isForwarded && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "flex", alignItems: "center", gap: 0.5, fontStyle: "italic" }}>
            <Reply sx={{ fontSize: 13, transform: "scaleX(-1)" }} /> {t("forwardMessage.text")}
          </Typography>
        )}

        {message.quotedMsg && (
          <Box
            role="button"
            tabIndex={0}
            onClick={() => onQuotedClick(message.quotedMsg.id)}
            onKeyDown={e => e.key === "Enter" && onQuotedClick(message.quotedMsg.id)}
            sx={{ borderLeft: 4, borderColor: "primary.main", bgcolor: "action.hover", borderRadius: 1, px: 1, py: 0.5, mb: 0.5, cursor: "pointer" }}
          >
            <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
              {message.quotedMsg.fromMe ? "Você" : message.quotedMsg.contact?.name ?? ""}
            </Typography>
            <Typography variant="body2" noWrap sx={{ fontSize: 12.5, color: "text.secondary", maxWidth: 360 }}>
              {message.quotedMsg.isDeleted ? t("chatMessages.deleted") : message.quotedMsg.body}
            </Typography>
          </Box>
        )}

        {message.isDeleted ? (
          <Typography variant="body2" sx={{ fontStyle: "italic", color: "text.secondary", display: "flex", alignItems: "center", gap: 0.5, pr: 3 }}>
            <Block sx={{ fontSize: 15 }} /> {t("chatMessages.deleted")}
          </Typography>
        ) : (
          <>
            <Media message={message} />
            {!textHidden && !mediaWithoutCaption && (
              <Typography variant="body2" component="div" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 14, pr: 3 }}>
                <WhatsText text={message.body} />
              </Typography>
            )}
          </>
        )}

        <Stack direction="row" spacing={0.5} alignItems="center" justifyContent="flex-end" sx={{ color: "text.secondary", mt: 0.25 }}>
          {message.isEdited && <Typography variant="caption" sx={{ fontSize: 11 }}>{t("chatMessages.edited")}</Typography>}
          {mine && message.user?.name && <Typography variant="caption" sx={{ fontSize: 11 }}>{message.user.name} ·</Typography>}
          <Tooltip title={format(toDate(message.createdAt), "dd/MM/yyyy HH:mm:ss")}>
            <Typography variant="caption" sx={{ fontSize: 11 }}>{format(toDate(message.createdAt), "HH:mm")}</Typography>
          </Tooltip>
          {mine && !message.isPrivate && <Ack ack={message.ack} />}
        </Stack>

        {message.reactions?.length > 0 && (
          <Box sx={{ position: "absolute", bottom: -12, [mine ? "left" : "right"]: 8, bgcolor: "background.paper", borderRadius: 3, px: 0.5, boxShadow: 1, fontSize: 13, lineHeight: "20px" }}>
            {Array.from(new Set(message.reactions.map(r => r.emoji))).join("")}
            {message.reactions.length > 1 && <span style={{ fontSize: 11, marginLeft: 2 }}>{message.reactions.length}</span>}
          </Box>
        )}
      </Box>
    </Box>
  );
};

export default MessageBubble;
