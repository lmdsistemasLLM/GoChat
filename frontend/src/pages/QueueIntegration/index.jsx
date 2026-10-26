import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Chip, IconButton, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, Tooltip
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import Extension from "@mui/icons-material/ExtensionOutlined";
import { format } from "date-fns";
import { Page, Section, SearchField, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import QueueIntegrationModal, { INTEGRATION_LABELS } from "../../components/QueueIntegrationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";

const TYPE_COLORS = {
  chatbot: "default", flowbuilder: "primary", openai: "success", dialogflow: "warning", n8n: "secondary", webhook: "info", typebot: "error"
};

// Integrações de fila (/queue-integration)
const QueueIntegration = () => {
  const { t } = useTranslation();
  const [records, setRecords] = useState(null);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const debounced = useDebounce(search);

  const load = useCallback(() => {
    api.get("/queueIntegration", { params: { searchParam: debounced } })
      .then(({ data }) => setRecords(data.queueIntegrations))
      .catch(toastError);
  }, [debounced]);
  useEffect(load, [load]);
  useCompanySocket("queueIntegration", load);

  const remove = async id => {
    try {
      await api.delete(`/queueIntegration/${id}`);
      toast.success(t("pages.common.delete"));
      load();
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page
      title={t("queueIntegration.title")}
      count={records?.length}
      actions={
        <>
          <SearchField value={search} onChange={setSearch} placeholder={t("queueIntegration.searchPlaceholder")} />
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("queueIntegration.buttons.add")}</Button>
        </>
      }
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("queueIntegration.table.id")}</TableCell>
                <TableCell>{t("queueIntegration.table.type")}</TableCell>
                <TableCell>{t("queueIntegration.table.name")}</TableCell>
                <TableCell>{t("queueIntegration.table.projectName")}</TableCell>
                <TableCell>{t("queueIntegration.table.language")}</TableCell>
                <TableCell>{t("queueIntegration.table.lastUpdate")}</TableCell>
                <TableCell align="right">{t("queueIntegration.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!records && [1, 2].map(i => <TableRow key={i}><TableCell colSpan={7}><Skeleton /></TableCell></TableRow>)}
              {records?.map(r => (
                <TableRow key={r.id} hover>
                  <TableCell>{r.id}</TableCell>
                  <TableCell><Chip size="small" color={TYPE_COLORS[r.type]} label={INTEGRATION_LABELS[r.type] ?? r.type} /></TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                  <TableCell>{r.projectName || r.typebotSlug || "-"}</TableCell>
                  <TableCell>{r.type === "dialogflow" ? r.language : "-"}</TableCell>
                  <TableCell>{format(new Date(r.updatedAt), "dd/MM/yyyy HH:mm")}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("pages.common.edit")}><IconButton size="small" onClick={() => setModal({ type: "edit", record: r })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "delete", record: r })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {records?.length === 0 && <EmptyState icon={<Extension />} title={t("pages.common.noRecords")} />}
      </Section>
      {modal?.type === "edit" && <QueueIntegrationModal open integrationId={modal.record?.id} onClose={() => { setModal(null); load(); }} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={`${t("queueIntegration.confirmationModal.deleteTitle")} ${modal?.record?.name ?? ""}?`} onConfirm={() => remove(modal.record.id)}>
        {t("queueIntegration.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default QueueIntegration;
