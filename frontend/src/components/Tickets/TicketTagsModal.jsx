import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Autocomplete, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import api from "../../services/api";
import toastError from "../../errors/toastError";

const TicketTagsModal = ({ open, onClose, ticket }) => {
  const { t } = useTranslation();
  const [tags, setTags] = useState([]);
  const [selected, setSelected] = useState((ticket.tags ?? []).filter(tag => !tag.kanban));

  useEffect(() => {
    api.get("/tags/list", { params: { kanban: 0 } }).then(({ data }) => setTags(data)).catch(toastError);
  }, []);

  const save = async () => {
    try {
      await api.post(`/ticket-tags/${ticket.id}/sync`, { tags: selected.map(s => s.id) });
      onClose();
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{t("tags.title")}</DialogTitle>
      <DialogContent>
        <Autocomplete
          multiple
          sx={{ mt: 1 }}
          options={tags}
          value={selected}
          onChange={(_e, v) => setSelected(v)}
          getOptionLabel={o => o.name}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderTags={(value, getProps) => value.map((tag, i) => (
            <Chip {...getProps({ index: i })} key={tag.id} label={tag.name} size="small" sx={{ bgcolor: tag.color, color: "#fff" }} />
          ))}
          renderInput={params => <TextField {...params} size="small" label={t("tags.title")} />}
        />
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("pages.common.cancel")}</Button>
        <Button variant="contained" onClick={save}>{t("pages.common.save")}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default TicketTagsModal;
