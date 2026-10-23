import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, InputAdornment, Stack, Switch, TextField } from "@mui/material";
import api from "../../services/api";
import toastError from "../../errors/toastError";

// mode "notes": Observações do Ticket · mode "crm": Valor de prospecção / venda
const AppointmentsModal = ({ open, onClose, ticket, mode }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    appointments: ticket.appointments ?? "",
    amount: ticket.amount ?? "",
    saleValue: ticket.saleValue ?? "",
    finishedWithSale: Boolean(ticket.finishedWithSale),
    nonSaleReason: ticket.nonSaleReason ?? "",
    summary: ticket.summary ?? ""
  });
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const save = async () => {
    try {
      const data = mode === "notes"
        ? { appointments: form.appointments }
        : { ...form, amount: form.amount || null, saleValue: form.saleValue || null, appointments: undefined };
      await api.patch(`/tickets/${ticket.id}/crm`, data);
      toast.success(t("settings.success"));
      onClose();
    } catch (err) {
      toastError(err);
    }
  };

  const money = { startAdornment: <InputAdornment position="start">R$</InputAdornment> };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{mode === "notes" ? t("ticketOptionsMenu.appointmentsModal.title") : t("messagesList.header.amount")}</DialogTitle>
      <DialogContent>
        {mode === "notes" ? (
          <TextField
            sx={{ mt: 1 }}
            fullWidth
            multiline
            minRows={5}
            label={t("ticketOptionsMenu.appointmentsModal.textarea")}
            placeholder={t("ticketOptionsMenu.appointmentsModal.placeholder")}
            value={form.appointments}
            onChange={set("appointments")}
          />
        ) : (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField type="number" size="small" label={t("messagesList.header.amount")} value={form.amount} onChange={set("amount")} InputProps={money} />
            <FormControlLabel control={<Switch checked={form.finishedWithSale} onChange={set("finishedWithSale")} />} label="Finalizado com venda" />
            {form.finishedWithSale ? (
              <TextField type="number" size="small" label="Valor da venda" value={form.saleValue} onChange={set("saleValue")} InputProps={money} />
            ) : (
              <TextField size="small" label="Motivo da não venda" value={form.nonSaleReason} onChange={set("nonSaleReason")} />
            )}
            <TextField multiline minRows={3} size="small" label={t("reports.table.resumoAtendimento")} value={form.summary} onChange={set("summary")} />
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("pages.common.cancel")}</Button>
        <Button variant="contained" onClick={save}>{t("pages.common.save")}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default AppointmentsModal;
