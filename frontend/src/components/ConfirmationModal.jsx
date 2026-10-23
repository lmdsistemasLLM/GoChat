import React from "react";
import { useTranslation } from "react-i18next";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";

const ConfirmationModal = ({ title, children, open, onClose, onConfirm, confirmLabel, color = "primary" }) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={() => onClose(false)} maxWidth="xs" fullWidth aria-labelledby="confirm-title">
      <DialogTitle id="confirm-title">{title}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2">{children}</Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onClose(false)} color="inherit">{t("confirmationModal.buttons.cancel")}</Button>
        <Button
          variant="contained"
          color={color}
          onClick={() => {
            onClose(false);
            onConfirm();
          }}
        >
          {confirmLabel ?? t("confirmationModal.buttons.confirm")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ConfirmationModal;
