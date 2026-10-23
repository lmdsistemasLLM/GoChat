import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import api from "../../services/api";
import toastError from "../../errors/toastError";

const EditMessageModal = ({ open, onClose, message }) => {
  const { t } = useTranslation();
  const [body, setBody] = useState(message.body);

  const save = async () => {
    try {
      await api.post(`/messages/edit/${message.id}`, { body });
      onClose();
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t("chatMessages.editMessage")}</DialogTitle>
      <DialogContent>
        <TextField autoFocus fullWidth multiline minRows={3} sx={{ mt: 1 }} value={body} onChange={e => setBody(e.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("chatMessages.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={!body.trim()}>{t("chatMessages.save")}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default EditMessageModal;
