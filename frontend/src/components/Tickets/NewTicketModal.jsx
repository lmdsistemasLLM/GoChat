import React, { useEffect, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Autocomplete, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography
} from "@mui/material";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import { useAuth } from "../../context/AuthContext";
import ContactModal from "../ContactModal";
import { formatPhone } from "../../utils/format";

// newTicketModal — "Criar Ticket"
const NewTicketModal = ({ open, onClose, initialContact }) => {
  const { t } = useTranslation();
  const history = useHistory();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState([]);
  const [contact, setContact] = useState(initialContact ?? null);
  const [queueId, setQueueId] = useState(user.queues?.length === 1 ? user.queues[0].id : "");
  const [whatsappId, setWhatsappId] = useState(user.whatsappId ?? "");
  const [whatsapps, setWhatsapps] = useState([]);
  const [queues, setQueues] = useState(user.queues ?? []);
  const [loading, setLoading] = useState(false);
  const [contactModal, setContactModal] = useState(false);
  const debounced = useDebounce(search, 350);

  useEffect(() => {
    api.get("/whatsapp/filter").then(({ data }) => {
      setWhatsapps(data);
      if (!whatsappId && data.length === 1) setWhatsappId(data[0].id);
    }).catch(() => undefined);
    if (user.profile === "admin" && !(user.queues ?? []).length) api.get("/queue").then(({ data }) => setQueues(data)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    api.get("/contacts/list", { params: { searchParam: debounced } }).then(({ data }) => setOptions(data)).catch(() => undefined);
  }, [debounced, open]);

  const save = async () => {
    if (!contact) return;
    setLoading(true);
    try {
      const { data } = await api.post("/tickets", { contactId: contact.id, status: "open", userId: user.id, queueId: queueId || null, whatsappId: whatsappId || null });
      onClose();
      history.push(`/tickets/${data.uuid}`);
    } catch (err) {
      // showTicketOpenModal: contato já em atendimento
      let info = null;
      try { info = JSON.parse(err?.response?.data?.error); } catch { /* */ }
      if (info?.code === "ERR_OTHER_OPEN_TICKET") {
        if (info.status === "pending") toast.info(t("showTicketOpenModal.form.messageWait"));
        else toast.info(`${t("showTicketOpenModal.form.message")} ${t("showTicketOpenModal.form.user")}: ${info.user ?? "-"} · ${t("showTicketOpenModal.form.queue")}: ${info.queue ?? "-"}`);
        if (info.userId === user.id || user.profile === "admin") history.push(`/tickets/${info.uuid}`);
        onClose();
      } else {
        toastError(err);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
        <DialogTitle>{t("newTicketModal.title")}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Autocomplete
              options={options}
              value={contact}
              onChange={(_e, v) => setContact(v)}
              onInputChange={(_e, v) => setSearch(v)}
              getOptionLabel={o => `${o.name} ${o.number ? `- ${formatPhone(o.number)}` : ""}`}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              filterOptions={x => x}
              noOptionsText={
                <Button size="small" onClick={() => setContactModal(true)}>{t("newTicketModal.add")} “{search}”</Button>
              }
              renderInput={params => <TextField {...params} autoFocus label={t("newTicketModal.fieldLabel")} size="small" />}
            />
            <TextField select size="small" label={t("showTicketOpenModal.form.queue")} value={queueId} onChange={e => setQueueId(e.target.value)}>
              <MenuItem value="">{t("queueSelect.withoutQueue")}</MenuItem>
              {queues.map(q => <MenuItem key={q.id} value={q.id}>{q.name}</MenuItem>)}
            </TextField>
            <TextField select size="small" label={t("transferTicketModal.fieldWhatsapp")} value={whatsappId} onChange={e => setWhatsappId(e.target.value)}>
              {whatsapps.map(w => <MenuItem key={w.id} value={w.id}>{w.name} {w.status !== "CONNECTED" ? "(desconectada)" : ""}</MenuItem>)}
            </TextField>
            {whatsapps.length === 0 && <Typography variant="caption" color="error">{t("backendErrors.ERR_NO_DEF_WAPP_FOUND")}</Typography>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={onClose}>{t("newTicketModal.buttons.cancel")}</Button>
          <Button variant="contained" onClick={save} disabled={!contact || loading}>
            {loading ? <CircularProgress size={20} color="inherit" /> : t("newTicketModal.buttons.ok")}
          </Button>
        </DialogActions>
      </Dialog>
      {contactModal && (
        <ContactModal
          open
          initialValues={{ name: /\d/.test(search) ? "" : search, number: /\d/.test(search) ? search : "" }}
          onClose={() => setContactModal(false)}
          onSave={c => { setContact(c); setContactModal(false); }}
        />
      )}
    </>
  );
};

export default NewTicketModal;
