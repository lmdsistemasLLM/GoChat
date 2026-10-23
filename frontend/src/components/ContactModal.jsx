import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { Formik, Form, Field, FieldArray } from "formik";
import * as Yup from "yup";
import {
  Autocomplete, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  IconButton, Stack, Switch, TextField, Typography
} from "@mui/material";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import api from "../services/api";
import toastError from "../errors/toastError";
import { dateTime } from "../utils/format";

const schema = Yup.object({
  name: Yup.string().min(2, "Muito curto").required("Obrigatório"),
  number: Yup.string().min(8, "Número inválido").required("Obrigatório"),
  email: Yup.string().email("Email inválido")
});

const EMPTY = { name: "", number: "", email: "", birthday: "", disableBot: false, acceptAudioMessage: true, extraInfo: [], tags: [] };

// contactModal — Dados do contato + Informações adicionais
const ContactModal = ({ open, onClose, contactId, initialValues, onSave }) => {
  const { t } = useTranslation();
  const [contact, setContact] = useState({ ...EMPTY, ...initialValues });
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(Boolean(contactId));

  useEffect(() => {
    api.get("/tags/list", { params: { kanban: 0 } }).then(({ data }) => setTags(data)).catch(() => undefined);
    if (!contactId) return;
    api.get(`/contacts/${contactId}`)
      .then(({ data }) => setContact({ ...EMPTY, ...data, email: data.email ?? "", birthday: data.birthday ?? "" }))
      .catch(toastError)
      .finally(() => setLoading(false));
  }, [contactId]);

  const submit = async (values, { setSubmitting }) => {
    try {
      const payload = { ...values, tags: values.tags.map(tg => tg.id) };
      const { data } = contactId ? await api.put(`/contacts/${contactId}`, payload) : await api.post("/contacts", payload);
      toast.success(t("contactModal.success"));
      onSave?.(data);
      onClose();
    } catch (err) {
      toastError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const field = (name, label, props = {}) => (
    <Field name={name}>
      {({ field: f, meta }) => <TextField {...f} {...props} size="small" fullWidth label={label} error={meta.touched && Boolean(meta.error)} helperText={meta.touched && meta.error} />}
    </Field>
  );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{contactId ? t("contactModal.title.edit") : t("contactModal.title.add")}</DialogTitle>
      {loading ? (
        <DialogContent sx={{ textAlign: "center", py: 4 }}><CircularProgress /></DialogContent>
      ) : (
        <Formik initialValues={contact} enableReinitialize validationSchema={schema} onSubmit={submit}>
          {({ values, isSubmitting, setFieldValue }) => (
            <Form noValidate>
              <DialogContent dividers>
                <Typography variant="subtitle2" sx={{ mb: 1.5 }}>{t("contactModal.form.mainInfo")}</Typography>
                <Stack spacing={2}>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                    {field("name", t("contactModal.form.name"), { autoFocus: true })}
                    {field("number", t("contactModal.form.number"), { placeholder: "5511999999999", inputMode: "tel" })}
                  </Stack>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                    {field("email", t("contactModal.form.email"), { type: "email" })}
                    {field("birthday", "Data de aniversário", { type: "date", InputLabelProps: { shrink: true } })}
                  </Stack>
                  <Autocomplete
                    multiple
                    options={tags}
                    value={values.tags ?? []}
                    onChange={(_e, v) => setFieldValue("tags", v)}
                    getOptionLabel={o => o.name}
                    isOptionEqualToValue={(a, b) => a.id === b.id}
                    renderTags={(value, getProps) => value.map((tag, i) => <Chip {...getProps({ index: i })} key={tag.id} size="small" label={tag.name} sx={{ bgcolor: tag.color, color: "#fff" }} />)}
                    renderInput={params => <TextField {...params} size="small" label="Tags" />}
                  />
                  <Stack direction="row" spacing={2} flexWrap="wrap">
                    <FormControlLabel control={<Switch checked={Boolean(values.disableBot)} onChange={e => setFieldValue("disableBot", e.target.checked)} />} label={t("contactModal.form.chatBotContact")} />
                    <FormControlLabel control={<Switch checked={Boolean(values.acceptAudioMessage)} onChange={e => setFieldValue("acceptAudioMessage", e.target.checked)} />} label={t("ticketOptionsMenu.acceptAudioMessage")} />
                  </Stack>
                  {contact.lgpdAcceptedAt && (
                    <Typography variant="caption" color="text.secondary">{t("contactModal.form.termsLGDP")} {dateTime(contact.lgpdAcceptedAt)}</Typography>
                  )}
                  {contact.whatsapp?.name && (
                    <Typography variant="caption" color="text.secondary">{t("contactModal.form.whatsapp")}{contact.whatsapp.name}</Typography>
                  )}
                </Stack>

                <Typography variant="subtitle2" sx={{ mt: 3, mb: 1.5 }}>{t("contactModal.form.extraInfo")}</Typography>
                <FieldArray name="extraInfo">
                  {({ push, remove }) => (
                    <Stack spacing={1.5}>
                      {(values.extraInfo ?? []).map((_info, index) => (
                        <Stack key={index} direction="row" spacing={1} alignItems="center">
                          {field(`extraInfo[${index}].name`, t("contactModal.form.extraName"))}
                          {field(`extraInfo[${index}].value`, t("contactModal.form.extraValue"))}
                          <IconButton onClick={() => remove(index)} aria-label="Remover campo"><DeleteOutline /></IconButton>
                        </Stack>
                      ))}
                      <Button variant="outlined" size="small" onClick={() => push({ name: "", value: "" })} sx={{ alignSelf: "flex-start" }}>
                        {t("contactModal.buttons.addExtraInfo")}
                      </Button>
                    </Stack>
                  )}
                </FieldArray>
              </DialogContent>
              <DialogActions>
                <Button color="inherit" onClick={onClose}>{t("contactModal.buttons.cancel")}</Button>
                <Button type="submit" variant="contained" disabled={isSubmitting}>
                  {isSubmitting ? <CircularProgress size={20} color="inherit" /> : contactId ? t("contactModal.buttons.okEdit") : t("contactModal.buttons.okAdd")}
                </Button>
              </DialogActions>
            </Form>
          )}
        </Formik>
      )}
    </Dialog>
  );
};

export default ContactModal;
