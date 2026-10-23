import React, { useEffect, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Autocomplete, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from "@mui/material";
import api from "../../services/api";
import toastError from "../../errors/toastError";

// transferTicketModal — fila, atendente, conexão e observação interna
const TransferTicketModal = ({ open, onClose, ticket }) => {
  const { t } = useTranslation();
  const history = useHistory();
  const [users, setUsers] = useState([]);
  const [queues, setQueues] = useState([]);
  const [whatsapps, setWhatsapps] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [queueId, setQueueId] = useState("");
  const [whatsappId, setWhatsappId] = useState(ticket.whatsappId ?? "");
  const [msgTransfer, setMsgTransfer] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([api.get("/users/list"), api.get("/queue"), api.get("/whatsapp/filter")])
      .then(([u, q, w]) => { setUsers(u.data); setQueues(q.data); setWhatsapps(w.data); })
      .catch(toastError);
  }, []);

  // Ao escolher o atendente, sugere a fila dele
  useEffect(() => {
    if (selectedUser?.queues?.length === 1) setQueueId(selectedUser.queues[0].id);
  }, [selectedUser]);

  const userQueues = selectedUser ? queues.filter(q => (selectedUser.queues ?? []).some(uq => uq.id === q.id)) : queues;

  const submit = async () => {
    if (!queueId && !selectedUser) return;
    setLoading(true);
    try {
      await api.put(`/tickets/${ticket.id}`, {
        userId: selectedUser?.id ?? null,
        queueId: queueId || ticket.queueId,
        whatsappId: whatsappId || ticket.whatsappId,
        status: selectedUser ? "open" : "pending",
        msgTransfer: msgTransfer || undefined,
        isTransfered: true
      });
      onClose();
      history.push("/tickets");
    } catch (err) {
      toastError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{t("transferTicketModal.title")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Autocomplete
            options={users}
            value={selectedUser}
            onChange={(_e, v) => setSelectedUser(v)}
            getOptionLabel={o => o.name}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            noOptionsText={t("transferTicketModal.noOptions")}
            renderInput={params => <TextField {...params} size="small" label={t("transferTicketModal.fieldLabel")} />}
          />
          <TextField select size="small" label={t("transferTicketModal.fieldQueueLabel")} value={queueId} onChange={e => setQueueId(e.target.value)}>
            <MenuItem value="" disabled>{t("transferTicketModal.fieldQueuePlaceholder")}</MenuItem>
            {userQueues.map(q => <MenuItem key={q.id} value={q.id}>{q.name}</MenuItem>)}
          </TextField>
          <TextField select size="small" label={t("transferTicketModal.fieldWhatsapp")} value={whatsappId} onChange={e => setWhatsappId(e.target.value)}>
            {whatsapps.map(w => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
          </TextField>
          <TextField multiline minRows={3} size="small" label={t("transferTicketModal.msgTransfer")} value={msgTransfer} onChange={e => setMsgTransfer(e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("transferTicketModal.buttons.cancel")}</Button>
        <Button variant="contained" onClick={submit} disabled={loading || (!queueId && !selectedUser)}>
          {loading ? <CircularProgress size={20} color="inherit" /> : t("transferTicketModal.buttons.ok")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default TransferTicketModal;
