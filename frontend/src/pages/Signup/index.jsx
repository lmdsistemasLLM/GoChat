import React, { useEffect, useState } from "react";
import { Link as RouterLink, useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Formik, Form, Field } from "formik";
import * as Yup from "yup";
import { toast } from "react-toastify";
import { Box, Button, Link, MenuItem, Paper, Stack, TextField, Typography, CircularProgress, Alert } from "@mui/material";
import { openApi } from "../../services/api";
import toastError from "../../errors/toastError";
import { AuthShell } from "../Login";

const schema = Yup.object({
  companyName: Yup.string().min(2, "Muito curto").required("Obrigatório"),
  name: Yup.string().min(2, "Muito curto").required("Obrigatório"),
  email: Yup.string().email("Email inválido").required("Obrigatório"),
  password: Yup.string().min(5, "Mínimo de 5 caracteres").required("Obrigatório"),
  phone: Yup.string().min(10, "Informe DDD + número").required("Obrigatório"),
  planId: Yup.string().required("Obrigatório")
});

const Signup = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const [plans, setPlans] = useState([]);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    openApi.get("/plans/list").then(({ data }) => setPlans(data)).catch(() => undefined);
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
      await openApi.post("/auth/signup", values);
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
          initialValues={{ companyName: "", name: "", email: "", password: "", phone: "", document: "", planId: "" }}
          validationSchema={schema}
          onSubmit={submit}
        >
          {({ isSubmitting }) => (
            <Form noValidate>
              <Stack spacing={1.75}>
                {field("companyName", t("signup.form.company"))}
                {field("name", t("signup.form.name"))}
                {field("email", t("signup.form.email"), { type: "email", autoComplete: "email" })}
                {field("password", t("signup.form.password"), { type: "password", autoComplete: "new-password" })}
                {field("phone", t("signup.form.phone"), { inputMode: "tel" })}
                {field("document", t("compaies.table.document"))}
                <Field name="planId">
                  {({ field: f, meta }) => (
                    <TextField {...f} select label={t("companies.form.plan")} size="small" fullWidth error={meta.touched && Boolean(meta.error)} helperText={meta.touched && meta.error}>
                      {plans.length === 0 && <MenuItem disabled value="">Nenhum plano público disponível</MenuItem>}
                      {plans.map(p => (
                        <MenuItem key={p.id} value={p.id}>
                          {p.name} — {t("plans.form.users")}: {p.users} · {t("plans.form.connections")}: {p.connections} · R$ {Number(p.value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </MenuItem>
                      ))}
                    </TextField>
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
