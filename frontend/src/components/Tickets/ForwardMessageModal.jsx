import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import { useAuth } from "../../context/AuthContext";

// forwardMessageModal — escolhe um contato; abre (ou reaproveita) o ticket e encaminha
const ForwardMessageModal = ({ open, onClose, message }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState([]);
  const [contact, setContact] = useState(null);
  const [loading, setLoading] = useState(false);
  const debounced = useDebounce(search, 350);

  useEffect(() => {
    api.get("/contacts/list", { params: { searchParam: debounced } }).then(({ data }) => setOptions(data)).catch(() => undefined);
  }, [debounced]);

  const forward = async () => {
    setLoading(true);
    try {
      let ticketId;
      try {
        const { data } = await api.post("/tickets", { contactId: contact.id, status: "open", userId: user.id });
        ticketId = data.id;
      } catch (err) {
        const info = JSON.parse(err?.response?.data?.error ?? "{}");
        if (info.code !== "ERR_OTHER_OPEN_TICKET") throw err;
        ticketId = info.ticketId;
      }
      await api.post("/messages/forward", { messageId: message.id, ticketId });
      toast.success(t("forwardMessage.text"));
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{t("forwardMessageModal.title")}</DialogTitle>
      <DialogContent>
        <Autocomplete
          sx={{ mt: 1 }}
          options={options}
          value={contact}
          onChange={(_e, v) => setContact(v)}
          onInputChange={(_e, v) => setSearch(v)}
          filterOptions={x => x}
          getOptionLabel={o => `${o.name} - ${o.number}`}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderInput={params => <TextField {...params} autoFocus size="small" label={t("newTicketModal.fieldLabel")} />}
        />
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("pages.common.cancel")}</Button>
        <Button variant="contained" onClick={forward} disabled={!contact || loading}>{t("forwardMessageModal.buttons.ok")}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default ForwardMessageModal;
