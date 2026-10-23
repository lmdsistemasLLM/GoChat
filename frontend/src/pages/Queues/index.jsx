import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { Box, Button, IconButton, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import { Page, Section, EmptyState } from "../../components/Page";
import QueueModal from "../../components/QueueModal";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useCompanySocket from "../../hooks/useCompanySocket";

const Queues = () => {
  const { t } = useTranslation();
  const [queues, setQueues] = useState(null);
  const [modal, setModal] = useState(null);

  const load = useCallback(() => {
    api.get("/queue").then(({ data }) => setQueues(data)).catch(toastError);
  }, []);
  useEffect(load, [load]);
  useCompanySocket("queue", load);

  const remove = async id => {
    try {
      await api.delete(`/queue/${id}`);
      toast.success(t("queues.toasts.deleted").replace("[ida", "ída"));
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page
      title={t("queues.title")}
      count={queues?.length}
      actions={<Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("queues.buttons.add")}</Button>}
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell width={60}>{t("queues.table.ID")}</TableCell>
                <TableCell>{t("queues.table.name")}</TableCell>
                <TableCell align="center">{t("queues.table.color")}</TableCell>
                <TableCell align="center">{t("queues.table.orderQueue")}</TableCell>
                <TableCell>{t("queues.table.greeting")}</TableCell>
                <TableCell align="right">{t("queues.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!queues && [1, 2, 3].map(i => <TableRow key={i}><TableCell colSpan={6}><Skeleton /></TableCell></TableRow>)}
              {queues?.map(q => (
                <TableRow key={q.id} hover>
                  <TableCell>{q.id}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{q.name}</TableCell>
                  <TableCell align="center">
                    <Box sx={{ width: 56, height: 20, bgcolor: q.color, borderRadius: 1, mx: "auto" }} aria-label={q.color} />
                  </TableCell>
                  <TableCell align="center">{q.orderQueue || "-"}</TableCell>
                  <TableCell sx={{ maxWidth: 360 }}><Typography variant="body2" noWrap>{q.greetingMessage || "-"}</Typography></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("pages.common.edit")}><IconButton size="small" onClick={() => setModal({ type: "edit", id: q.id })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "delete", id: q.id, name: q.name })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {queues?.length === 0 && <EmptyState title={t("mainDrawer.appBar.notRegister")} action={<Button startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("queues.buttons.add")}</Button>} />}
      </Section>

      {modal?.type === "edit" && <QueueModal open queueId={modal.id} onClose={() => { setModal(null); load(); }} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={`${t("queues.confirmationModal.deleteTitle")} ${modal?.name ?? ""}?`} onConfirm={() => remove(modal.id)}>
        {t("queues.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Queues;
