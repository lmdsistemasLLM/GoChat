import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from "@mui/material";

const AcceptTicketModal = ({ open, onClose, onConfirm, queues = [] }) => {
  const { t } = useTranslation();
  const [queueId, setQueueId] = useState(queues[0]?.id ?? "");
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth onClick={e => e.stopPropagation()}>
      <DialogTitle>{t("ticketsList.acceptModal.title")}</DialogTitle>
      <DialogContent>
        <TextField select fullWidth size="small" sx={{ mt: 1 }} label={t("ticketsList.acceptModal.queue")} value={queueId} onChange={e => setQueueId(e.target.value)}>
          {queues.map(q => <MenuItem key={q.id} value={q.id}>{q.name}</MenuItem>)}
        </TextField>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("ticketsList.buttons.cancel")}</Button>
        <Button variant="contained" disabled={!queueId} onClick={() => onConfirm(queueId)}>{t("ticketsList.buttons.start")}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default AcceptTicketModal;
