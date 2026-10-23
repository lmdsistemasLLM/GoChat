import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { Avatar, Box, Button, Chip, Divider, IconButton, Stack, Typography } from "@mui/material";
import Close from "@mui/icons-material/Close";
import Edit from "@mui/icons-material/EditOutlined";
import Block from "@mui/icons-material/Block";
import LockOpen from "@mui/icons-material/LockOpen";
import ContentCopy from "@mui/icons-material/ContentCopy";
import AccountBalanceWallet from "@mui/icons-material/AccountBalanceWalletOutlined";
import ContactModal from "../ContactModal";
import ConfirmationModal from "../ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { formatPhone } from "../../utils/format";
import { useAuth } from "../../context/AuthContext";

// contactDrawer — "Dados do contato"
const ContactDrawer = ({ ticket, onClose }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const contact = ticket.contact ?? {};
  const [editOpen, setEditOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const wallet = contact.contactWallets?.[0]?.wallet;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contact.number);
      toast.success(t("ticketInfo.phonecopied"));
    } catch {
      toast.error(t("ticketInfo.copyError"));
    }
  };

  const toggleBlock = async () => {
    try {
      await api.put(`/contacts/block/${contact.id}`, { active: !contact.active });
    } catch (err) {
      toastError(err);
    }
  };

  const linkWallet = async () => {
    try {
      await api.put(`/contacts/wallet/${contact.id}`, { userId: user.id });
      toast.success(t("contactModal.walletLinked"));
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Box sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
        <Typography variant="subtitle1" sx={{ flex: 1, fontWeight: 600 }}>{t("contactDrawer.header")}</Typography>
        <IconButton onClick={onClose} aria-label={t("pages.common.close")}><Close /></IconButton>
      </Stack>

      <Stack alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <Avatar src={contact.profilePicUrl} alt="" sx={{ width: 96, height: 96 }}>{contact.name?.charAt(0)}</Avatar>
        <Typography variant="h6" textAlign="center">{contact.name}</Typography>
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <Typography variant="body2" color="text.secondary">{formatPhone(contact.number)}</Typography>
          <IconButton size="small" onClick={copy} aria-label={t("ticketInfo.copyPhone")}><ContentCopy sx={{ fontSize: 16 }} /></IconButton>
        </Stack>
        {contact.email && <Typography variant="body2" color="text.secondary">{contact.email}</Typography>}
        {!contact.active && <Chip color="error" size="small" label="Bloqueado" />}
      </Stack>

      <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
        <Button fullWidth variant="outlined" size="small" startIcon={<Edit />} onClick={() => setEditOpen(true)}>{t("contactDrawer.buttons.edit")}</Button>
        <Button fullWidth variant="outlined" size="small" color={contact.active ? "error" : "success"} startIcon={contact.active ? <Block /> : <LockOpen />} onClick={() => setBlockOpen(true)}>
          {contact.active ? t("contactDrawer.buttons.block") : t("contactDrawer.buttons.unblock")}
        </Button>
      </Stack>

      <Divider sx={{ mb: 1.5 }} />
      <Typography variant="overline" color="text.secondary">{t("wallets.wallet")}</Typography>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
        <AccountBalanceWallet fontSize="small" color="action" />
        <Typography variant="body2" sx={{ flex: 1 }}>{wallet?.name ?? "—"}</Typography>
        {!wallet && <Button size="small" onClick={linkWallet}>{t("contactModal.form.assignWallet")}</Button>}
      </Stack>

      <Typography variant="overline" color="text.secondary">Tags</Typography>
      <Stack direction="row" flexWrap="wrap" gap={0.5} sx={{ mb: 1.5 }}>
        {(ticket.tags ?? []).length === 0 && <Typography variant="body2" color="text.secondary">—</Typography>}
        {(ticket.tags ?? []).map(tag => <Chip key={tag.id} size="small" label={tag.name} sx={{ bgcolor: tag.color, color: "#fff" }} />)}
      </Stack>

      {ticket.appointments && (
        <>
          <Typography variant="overline" color="text.secondary">{t("ticketOptionsMenu.appointmentsModal.title")}</Typography>
          <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", mb: 1.5 }}>{ticket.appointments}</Typography>
        </>
      )}

      {(contact.extraInfo ?? []).length > 0 && (
        <>
          <Typography variant="overline" color="text.secondary">{t("contactDrawer.extraInfo")}</Typography>
          <Stack spacing={1}>
            {contact.extraInfo.map(info => (
              <Box key={info.id} sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography variant="caption" color="text.secondary">{info.name}</Typography>
                <Typography variant="body2">{info.value}</Typography>
              </Box>
            ))}
          </Stack>
        </>
      )}

      {editOpen && <ContactModal open contactId={contact.id} onClose={() => setEditOpen(false)} />}
      <ConfirmationModal
        open={blockOpen}
        onClose={setBlockOpen}
        onConfirm={toggleBlock}
        color={contact.active ? "error" : "primary"}
        title={contact.active ? t("contactDrawer.buttons.block") : t("contactDrawer.buttons.unblock")}
      >
        {contact.active ? t("contacts.confirmationModal.blockContact") : t("contacts.confirmationModal.unblockContact")}
      </ConfirmationModal>
    </Box>
  );
};

export default ContactDrawer;
