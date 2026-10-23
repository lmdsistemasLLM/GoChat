import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { QRCodeSVG } from "qrcode.react";
import {
  Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Tab, Tabs, TextField, Typography
} from "@mui/material";
import CheckCircle from "@mui/icons-material/CheckCircle";
import api from "../services/api";
import toastError from "../errors/toastError";
import useCompanySocket from "../hooks/useCompanySocket";

// Leitura do QR Code ou pareamento por código (whatsappsession/:id/pairing-code)
const QrcodeModal = ({ open, onClose, whatsappId }) => {
  const { t } = useTranslation();
  const [session, setSession] = useState(null);
  const [mode, setMode] = useState("qr");
  const [phone, setPhone] = useState("");
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    api.get(`/whatsapp/${whatsappId}`).then(({ data }) => setSession(data)).catch(toastError);
  }, [whatsappId]);

  useCompanySocket("whatsappSession", data => {
    if (data.action === "update" && data.session?.id === whatsappId) setSession(prev => ({ ...prev, ...data.session }));
  });

  useEffect(() => {
    if (session?.status === "CONNECTED") {
      const id = setTimeout(onClose, 1500);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [session?.status, onClose]);

  const requestCode = async () => {
    setRequesting(true);
    try {
      await api.post(`/whatsappsession/${whatsappId}/pairing-code`, { phoneNumber: phone });
    } catch (err) {
      toastError(err);
    } finally {
      setRequesting(false);
    }
  };

  const newQr = async () => {
    try {
      await api.put(`/whatsappsession/${whatsappId}`);
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{session?.name ?? t("connections.buttons.qrcode")}</DialogTitle>
      <Tabs value={mode} onChange={(_e, v) => setMode(v)} sx={{ px: 3 }}>
        <Tab value="qr" label={t("pages.connections.useQr")} />
        <Tab value="pairing" label={t("pages.connections.usePairing")} />
      </Tabs>
      <DialogContent dividers>
        {session?.status === "CONNECTED" ? (
          <Stack alignItems="center" spacing={1} sx={{ py: 4 }}>
            <CheckCircle color="success" sx={{ fontSize: 64 }} />
            <Typography variant="h6">{t("connections.toolTips.connected.title")}</Typography>
          </Stack>
        ) : mode === "qr" ? (
          <Stack direction={{ xs: "column", sm: "row" }} spacing={3} alignItems="center">
            <Box sx={{ flex: 1 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>{t("qrCode.message")}</Typography>
              <Typography variant="body2" color="text.secondary" component="ol" sx={{ pl: 2, "& li": { mb: 0.5 } }}>
                <li>Abra o WhatsApp no celular</li>
                <li>Toque em <b>Mais opções</b> ou <b>Configurações</b> e selecione <b>Dispositivos conectados</b></li>
                <li>Toque em <b>Conectar dispositivo</b></li>
                <li>Aponte o celular para esta tela para capturar o código</li>
              </Typography>
            </Box>
            <Box sx={{ p: 2, bgcolor: "#fff", borderRadius: 2, width: 272, height: 272, display: "grid", placeItems: "center" }}>
              {session?.qrcode ? (
                <QRCodeSVG value={session.qrcode} size={240} aria-label="QR Code do WhatsApp" />
              ) : (
                <Stack alignItems="center" spacing={1}>
                  <CircularProgress />
                  <Typography variant="caption" color="#555">{t("connections.buttons.connecting")}…</Typography>
                </Stack>
              )}
            </Box>
          </Stack>
        ) : (
          <Stack spacing={2} sx={{ py: 1 }}>
            <Typography variant="body2" color="text.secondary">{t("pages.connections.pairingHelp")}</Typography>
            <Stack direction="row" spacing={1}>
              <TextField fullWidth size="small" label={t("pages.connections.phoneForPairing")} placeholder="5511999999999" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, ""))} inputMode="tel" />
              <Button variant="contained" onClick={requestCode} disabled={phone.length < 10 || requesting}>
                {requesting ? <CircularProgress size={20} color="inherit" /> : t("pages.connections.requestCode")}
              </Button>
            </Stack>
            {session?.pairingCode && (
              <Box sx={{ textAlign: "center", py: 2 }}>
                <Typography variant="overline" color="text.secondary">{t("pages.connections.pairingCode")}</Typography>
                <Typography sx={{ fontFamily: "monospace", fontSize: 36, letterSpacing: 6, fontWeight: 700 }}>
                  {session.pairingCode.length === 8 ? `${session.pairingCode.slice(0, 4)}-${session.pairingCode.slice(4)}` : session.pairingCode}
                </Typography>
              </Box>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {mode === "qr" && session?.status !== "CONNECTED" && <Button onClick={newQr}>{t("connections.buttons.newQr")}</Button>}
        <Button onClick={onClose}>{t("pages.common.close")}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default QrcodeModal;
