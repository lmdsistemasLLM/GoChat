import React, { useEffect, useState } from "react";
import { Link as RouterLink, useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Formik, Form, Field } from "formik";
import * as Yup from "yup";
import { toast } from "react-toastify";
import {
  Box, Button, Checkbox, FormControlLabel, FormHelperText, Link, Paper, Stack, TextField, Typography, CircularProgress, Alert
} from "@mui/material";
import { openApi } from "../../services/api";
import toastError from "../../errors/toastError";
import { AuthShell } from "../Login";

const schema = Yup.object({
  companyName: Yup.string().min(2, "Muito curto").required("Obrigatório"),
  name: Yup.string().min(2, "Muito curto").required("Obrigatório"),
  email: Yup.string().email("Email inválido").required("Obrigatório"),
  password: Yup.string()
    .required("Obrigatório")
    .min(8, "Mínimo de 8 caracteres")
    .matches(/[A-Za-z]/, "Use pelo menos uma letra")
    .matches(/\d/, "Use pelo menos um número"),
  acceptPrivacy: Yup.boolean().oneOf([true], "É preciso aceitar a Política de Privacidade"),
  phone: Yup.string()
    .required("Obrigatório")
    .test("phone", "Informe DDD + número", v => [10, 11].includes(String(v ?? "").replace(/\D/g, "").length))
});

// (32) 99821-7641 ou (32) 9821-7641
const maskPhone = value => {
  const d = String(value ?? "").replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  const ddd = `(${d.slice(0, 2)}) `;
  const rest = d.slice(2);
  if (rest.length <= 4) return ddd + rest;
  const split = rest.length === 9 ? 5 : 4;
  return `${ddd}${rest.slice(0, split)}-${rest.slice(split)}`;
};

const Signup = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    openApi.get("/public-settings/userCreation").then(({ data }) => setEnabled(data !== "disabled")).catch(() => undefined);
  }, []);

  const submit = async (values, { setSubmitting }) => {
    try {
      if (values.document) {
        const { data } = await openApi.post("/auth/validate-cnpj", { document: values.document });
        if (!data.valid) {
          toast.error(t("backendErrors.ERR_INVALID_DOCUMENT"));
          return;
        }
      }
      await openApi.post("/auth/signup", { ...values, phone: values.phone.replace(/\D/g, "") });
      toast.success(t("signup.toasts.success"));
      history.push("/login");
    } catch (err) {
      if (err?.response?.data?.error === "ERR_USER_CREATION_DISABLED") toast.error(t("signup.toasts.disabled"));
      else toastError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const field = (name, label, props = {}) => (
    <Field name={name}>
      {({ field: f, meta }) => (
        <TextField {...f} {...props} label={label} fullWidth size="small" error={meta.touched && Boolean(meta.error)} helperText={meta.touched && meta.error} />
      )}
    </Field>
  );

  return (
    <AuthShell>
      <Paper variant="outlined" sx={{ width: "100%", maxWidth: 440, p: { xs: 3, sm: 4 } }}>
        <Typography component="h1" variant="h5" sx={{ mb: 2 }}>{t("signup.title")}</Typography>
        {!enabled && <Alert severity="warning" sx={{ mb: 2 }}>{t("signup.toasts.disabled")}</Alert>}
        <Formik
          initialValues={{ companyName: "", name: "", email: "", password: "", phone: "", document: "", acceptPrivacy: false }}
          validationSchema={schema}
          onSubmit={submit}
        >
          {({ isSubmitting }) => (
            <Form noValidate>
              <Stack spacing={1.75}>
                {field("companyName", t("signup.form.company"))}
                {field("name", t("signup.form.name"))}
                {field("email", t("signup.form.email"), { type: "email", autoComplete: "email" })}
                {field("password", t("signup.form.password"), { type: "password", autoComplete: "new-password", placeholder: "8+ caracteres, letras e números" })}
                <Field name="phone">
                  {({ field: f, form, meta }) => (
                    <TextField
                      {...f}
                      onChange={e => form.setFieldValue("phone", maskPhone(e.target.value))}
                      label={t("signup.form.phone")} placeholder="(00) 00000-0000" fullWidth size="small"
                      inputProps={{ inputMode: "tel", autoComplete: "tel-national" }}
                      error={meta.touched && Boolean(meta.error)} helperText={meta.touched && meta.error}
                    />
                  )}
                </Field>
                {field("document", t("compaies.table.document"))}
                <Field name="acceptPrivacy">
                  {({ field: f, form, meta }) => (
                    <Box>
                      <FormControlLabel
                        control={<Checkbox size="small" checked={Boolean(f.value)} onChange={e => form.setFieldValue("acceptPrivacy", e.target.checked)} />}
                        label={
                          <Typography variant="body2">
                            Li e aceito a{" "}
                            <Link component={RouterLink} to="/privacidade" target="_blank" rel="noopener">Política de Privacidade</Link>
                          </Typography>
                        }
                      />
                      {meta.touched && meta.error && <FormHelperText error>{meta.error}</FormHelperText>}
                    </Box>
                  )}
                </Field>
                <Button type="submit" variant="contained" size="large" disabled={isSubmitting || !enabled}>
                  {isSubmitting ? <CircularProgress size={22} color="inherit" /> : t("signup.buttons.submit")}
                </Button>
                <Box textAlign="center">
                  <Link component={RouterLink} to="/login" variant="body2">{t("signup.buttons.login")}</Link>
                </Box>
              </Stack>
            </Form>
          )}
        </Formik>
      </Paper>
    </AuthShell>
  );
};

export default Signup;
