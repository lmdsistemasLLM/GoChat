import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography
} from "@mui/material";
import api from "../../services/api";
import toastError from "../../errors/toastError";

// triggerFlowModal — executa um fluxo ativo no ticket (status "chatbot" durante a execução)
const TriggerFlowModal = ({ open, onClose, ticketId }) => {
  const { t } = useTranslation();
  const [flows, setFlows] = useState(null);
  const [flowId, setFlowId] = useState("");
  const [triggering, setTriggering] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFlowId("");
    api.get("/flowbuilder").then(({ data }) => setFlows(data.flows.filter(f => f.active))).catch(err => {
      setFlows([]);
      toastError(err);
    });
  }, [open]);

  const trigger = async () => {
    setTriggering(true);
    try {
      await api.post(`/flowbuilder/trigger/${ticketId}`, { flowId });
      toast.success(t("triggerFlowModal.success"));
      onClose();
    } catch (err) {
      toastError(err);
      toast.error(t("triggerFlowModal.error"));
    } finally {
      setTriggering(false);
    }
  };

  const selected = flows?.find(f => f.id === flowId);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{t("triggerFlowModal.title")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          <Typography variant="body2" color="text.secondary">{t("triggerFlowModal.description")}</Typography>
          {flows === null && <CircularProgress size={24} sx={{ alignSelf: "center" }} />}
          {flows?.length === 0 && <Alert severity="info">{t("triggerFlowModal.noFlows")}</Alert>}
          {flows?.length > 0 && (
            <TextField select size="small" label={t("triggerFlowModal.selectFlow")} value={flowId} onChange={e => setFlowId(e.target.value)}>
              {flows.map(f => <MenuItem key={f.id} value={f.id}>{f.name}</MenuItem>)}
            </TextField>
          )}
          {selected && (
            <Alert severity="success" icon={false}>
              <strong>{t("triggerFlowModal.selectedFlow")}:</strong> {selected.name} — {t("triggerFlowModal.flowId")}: {selected.id}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("triggerFlowModal.cancel")}</Button>
        <Button variant="contained" onClick={trigger} disabled={!flowId || triggering}>
          {triggering ? t("triggerFlowModal.triggering") : t("triggerFlowModal.trigger")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default TriggerFlowModal;
