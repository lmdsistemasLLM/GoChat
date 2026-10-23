import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItem, ListItemText, Typography } from "@mui/material";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { dateTime } from "../../utils/format";

// showTicketLogModal — linha do tempo do ticket
const TicketLogModal = ({ open, onClose, ticket }) => {
  const { t } = useTranslation();
  const [logs, setLogs] = useState(null);

  useEffect(() => {
    api.get(`/tickets-log/${ticket.id}`).then(({ data }) => setLogs(data)).catch(err => { toastError(err); setLogs([]); });
  }, [ticket.id]);

  const describe = log => {
    const who = log.user?.name ?? "";
    const queue = log.queue?.name ? ` (${log.queue.name})` : "";
    const key = `showTicketLogModal.options.${log.type}`;
    const text = t(key);
    if (["create", "chatBot", "clientClosed"].includes(log.type)) return `${text}${queue}`;
    if (log.type === "queue") return `${log.queue?.name ?? ""}${text}`;
    if (log.type === "redirect") return `${who} ${text}`;
    return `${who || "Sistema"} ${text}${queue}`;
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t("showTicketLogModal.title.header")} — #{ticket.id}</DialogTitle>
      <DialogContent dividers>
        {!logs && <Box sx={{ textAlign: "center", py: 3 }}><CircularProgress /></Box>}
        {logs?.length === 0 && <Typography color="text.secondary">{t("mainDrawer.appBar.notRegister")}</Typography>}
        <List dense>
          {logs?.map(log => (
            <ListItem key={log.id} divider>
              <ListItemText primary={describe(log)} secondary={dateTime(log.createdAt)} />
            </ListItem>
          ))}
        </List>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{t("ticketsList.buttons.closed")}</Button></DialogActions>
    </Dialog>
  );
};

export default TicketLogModal;
