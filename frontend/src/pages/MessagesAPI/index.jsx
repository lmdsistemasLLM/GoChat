import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { Box, Button, Grid, MenuItem, Paper, Stack, TextField, Typography, FormControlLabel, Switch } from "@mui/material";
import Send from "@mui/icons-material/Send";
import { Page, Section } from "../../components/Page";
import api, { BACKEND_URL } from "../../services/api";
import toastError from "../../errors/toastError";

const Code = ({ children }) => (
  <Paper variant="outlined" component="pre" sx={{ p: 1.5, m: 0, overflowX: "auto", fontSize: 12.5, bgcolor: "action.hover", fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}>
    {children}
  </Paper>
);

// /messages-api — documentação e teste da API externa (POST /api/messages/send)
const MessagesAPI = () => {
  const { t } = useTranslation();
  const [whatsapps, setWhatsapps] = useState([]);
  const [form, setForm] = useState({ token: "", number: "", body: "", userId: "", queueId: "", sendSignature: false, closeTicket: false });
  const [file, setFile] = useState(null);
  const endpoint = `${BACKEND_URL}/api/messages/send`;

  useEffect(() => {
    api.get("/whatsapp").then(({ data }) => setWhatsapps(data.filter(w => w.token))).catch(() => undefined);
  }, []);

  const set = key => e => setForm(f => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const send = async () => {
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => k !== "token" && fd.append(k, String(v)));
      if (file) fd.append("medias", file);
      const res = await fetch(endpoint, { method: "POST", headers: { Authorization: `Bearer ${form.token}` }, body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw { response: { data, status: res.status } };
      toast.success(data.mensagem ?? "Mensagem enviada");
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page title={t("messagesAPI.API.title")}>
      <Section sx={{ p: 2.5 }}>
        <Typography variant="h6" sx={{ mb: 1 }}>{t("messagesAPI.API.instructions.title")}</Typography>
        <Typography variant="subtitle2">{t("messagesAPI.API.instructions.comments")}</Typography>
        <Typography variant="body2" component="ul" sx={{ pl: 2.5 }}>
          <li>Antes de enviar mensagens, é necessário o cadastro do token vinculado à conexão que enviará as mensagens. Para realizar o cadastro acesse o menu 'Conexões', clique no botão editar da conexão e insira o token no devido campo.</li>
          <li>{t("messagesAPI.API.instructions.comments2")}
            <ul><li>{t("messagesAPI.API.instructions.codeCountry")}</li><li>{t("messagesAPI.API.instructions.code")}</li><li>{t("messagesAPI.API.instructions.number")}</li></ul>
          </li>
        </Typography>

        <Grid container spacing={3} sx={{ mt: 1 }}>
          <Grid item xs={12} md={6}>
            <Typography variant="subtitle1" fontWeight={600}>{t("messagesAPI.API.text.title")}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}>{t("messagesAPI.API.text.instructions")}</Typography>
            <Code>{`${t("messagesAPIInstructions.endpoint")} ${endpoint}
${t("messagesAPIInstructions.method")} ${t("messagesAPIInstructions.post")}
${t("messagesAPIInstructions.headers")} ${t("messagesAPIInstructions.headerAuthorization")}
${t("messagesAPIInstructions.body")}
{
  ${t("messagesAPIInstructions.fieldNumber")},
  ${t("messagesAPIInstructions.fieldBody")},
  ${t("messagesAPIInstructions.fieldUserId")},
  ${t("messagesAPIInstructions.fieldQueueId")},
  ${t("messagesAPIInstructions.fieldSendSignature")},
  ${t("messagesAPIInstructions.fieldCloseTicket")}
}`}</Code>
          </Grid>
          <Grid item xs={12} md={6}>
            <Typography variant="subtitle1" fontWeight={600}>{t("messagesAPI.API.media.title")}</Typography>
            <Typography variant="body2" sx={{ mb: 1 }}>Envie como multipart/form-data, com o arquivo no campo <b>medias</b>.</Typography>
            <Code>{`curl -X POST ${endpoint} \\
  -H "Authorization: Bearer SEU_TOKEN" \\
  -F number=5511999999999 \\
  -F body="Segue o arquivo" \\
  -F medias=@/caminho/arquivo.pdf`}</Code>
          </Grid>
        </Grid>
      </Section>

      <Section sx={{ p: 2.5 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>{t("messagesAPIInstructions.testSend")}</Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <TextField fullWidth select size="small" label={t("messagesAPI.textMessage.token")} value={form.token} onChange={set("token")} helperText={whatsapps.length === 0 ? "Nenhuma conexão com token cadastrado" : ""}>
              {whatsapps.map(w => <MenuItem key={w.id} value={w.token}>{w.name}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={12} md={4}><TextField fullWidth size="small" label={t("messagesAPI.textMessage.number")} placeholder="558599999999" value={form.number} onChange={set("number")} /></Grid>
          <Grid item xs={6} md={2}><TextField fullWidth size="small" label={t("messagesAPI.textMessage.userId")} value={form.userId} onChange={set("userId")} /></Grid>
          <Grid item xs={6} md={2}><TextField fullWidth size="small" label={t("messagesAPI.textMessage.queueId")} value={form.queueId} onChange={set("queueId")} /></Grid>
          <Grid item xs={12}><TextField fullWidth multiline minRows={3} size="small" label={t("messagesAPI.textMessage.body")} value={form.body} onChange={set("body")} /></Grid>
          <Grid item xs={12}>
            <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
              <FormControlLabel control={<Switch checked={form.sendSignature} onChange={set("sendSignature")} />} label={t("messagesAPIInstructions.singMessage")} />
              <FormControlLabel control={<Switch checked={form.closeTicket} onChange={set("closeTicket")} />} label={t("messagesAPIInstructions.closeTicket")} />
              <Button component="label" variant="outlined" size="small">{file ? file.name : t("messagesAPI.mediaMessage.media")}<input type="file" hidden onChange={e => setFile(e.target.files[0])} /></Button>
              <Box sx={{ flex: 1 }} />
              <Button variant="contained" startIcon={<Send />} onClick={send} disabled={!form.token || !form.number || (!form.body && !file)}>{t("messagesAPI.toSend")}</Button>
            </Stack>
          </Grid>
        </Grid>
      </Section>
    </Page>
  );
};

export default MessagesAPI;
