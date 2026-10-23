import React, { useEffect, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Alert, Button, CircularProgress, Dialog, DialogContent, DialogTitle, MenuItem, Stack, TextField } from "@mui/material";
import api from "../../services/api";
import toastError from "../../errors/toastError";

// "Finalizando o atendimento com o cliente!" — com/sem despedida, ou enviar avaliação (NPS)
const ResolveTicketModal = ({ open, onClose, ticket }) => {
  const { t } = useTranslation();
  const history = useHistory();
  const [reasons, setReasons] = useState([]);
  const [reasonId, setReasonId] = useState("");
  const [ratingEnabled, setRatingEnabled] = useState(false);
  const [requiredTag, setRequiredTag] = useState(false);
  const [loading, setLoading] = useState(null);

  useEffect(() => {
    Promise.all([api.get("/ticketFinalizationReasons"), api.get("/settings/userRating"), api.get("/settings/requiredTag")])
      .then(([r, rating, tag]) => {
        setReasons(r.data);
        setRatingEnabled(rating.data?.value === "enabled" && Boolean(ticket.whatsapp?.ratingMessage));
        setRequiredTag(tag.data?.value === "enabled");
      })
      .catch(() => undefined);
  }, [ticket.whatsapp?.ratingMessage]);

  const missingTag = requiredTag && !(ticket.tags ?? []).some(tag => !tag.kanban);

  const resolve = async (mode, data) => {
    setLoading(mode);
    try {
      await api.put(`/tickets/${ticket.id}`, { status: "closed", finalizationReasonId: reasonId || null, ...data });
      onClose();
      history.push("/tickets");
    } catch (err) {
      toastError(err);
    } finally {
      setLoading(null);
    }
  };

  const btn = (mode, label, data, props = {}) => (
    <Button fullWidth size="large" disabled={Boolean(loading) || missingTag} onClick={() => resolve(mode, data)} {...props}>
      {loading === mode ? <CircularProgress size={20} color="inherit" /> : label}
    </Button>
  );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{ratingEnabled ? t("messagesList.header.dialogRatingTitle") : t("messagesList.header.dialogClosingTitle")}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mt: 1 }}>
          {missingTag && <Alert severity="warning">{t("messagesList.header.buttons.requiredTag")}</Alert>}
          {reasons.length > 0 && (
            <TextField select size="small" label="Motivo de finalização" value={reasonId} onChange={e => setReasonId(e.target.value)}>
              <MenuItem value="">—</MenuItem>
              {reasons.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
            </TextField>
          )}
          {ratingEnabled && btn("rating", t("messagesList.header.dialogRatingSuccess"), { sendRating: true }, { variant: "contained", color: "secondary", sx: { color: "#fff" } })}
          {btn("farewell", t("messagesList.header.dialogRatingCancel"), { sendFarewellMessage: true }, { variant: "contained" })}
          {btn("silent", t("messagesList.header.dialogRatingWithoutFarewellMsg"), { sendFarewellMessage: false }, { variant: "outlined" })}
          <Button color="inherit" onClick={onClose}>{t("ticketsList.buttons.cancel")}</Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export default ResolveTicketModal;
