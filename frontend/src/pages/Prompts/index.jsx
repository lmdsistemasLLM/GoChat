import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Chip, IconButton, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, Tooltip
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import SmartToy from "@mui/icons-material/SmartToyOutlined";
import { Page, Section, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import PromptModal from "../../components/PromptModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useCompanySocket from "../../hooks/useCompanySocket";

// Talk.Ai (/prompts)
const Prompts = () => {
  const { t } = useTranslation();
  const [records, setRecords] = useState(null);
  const [modal, setModal] = useState(null);

  const load = useCallback(() => {
    api.get("/prompt").then(({ data }) => setRecords(data.prompts)).catch(toastError);
  }, []);
  useEffect(load, [load]);
  useCompanySocket("prompt", load);

  const remove = async id => {
    try {
      await api.delete(`/prompt/${id}`);
      toast.success(t("pages.common.delete"));
      load();
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page
      title={t("prompts.title")}
      count={records?.length}
      actions={<Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("prompts.buttons.add")}</Button>}
    >
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("prompts.table.name")}</TableCell>
                <TableCell>{t("prompts.table.queue")}</TableCell>
                <TableCell>{t("prompts.table.max_tokens")}</TableCell>
                <TableCell align="right">{t("prompts.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!records && [1, 2].map(i => <TableRow key={i}><TableCell colSpan={4}><Skeleton /></TableCell></TableRow>)}
              {records?.map(r => (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                  <TableCell>
                    {r.queue ? <Chip size="small" label={r.queue.name} sx={{ bgcolor: r.queue.color, color: "#fff" }} /> : "-"}
                  </TableCell>
                  <TableCell>{r.maxTokens}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("pages.common.edit")}><IconButton size="small" onClick={() => setModal({ type: "edit", record: r })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "delete", record: r })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {records?.length === 0 && <EmptyState icon={<SmartToy />} title={t("pages.common.noRecords")} />}
      </Section>
      {modal?.type === "edit" && <PromptModal open promptId={modal.record?.id} onClose={() => { setModal(null); load(); }} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={`${t("prompts.confirmationModal.deleteTitle")} ${modal?.record?.name ?? ""}?`} onConfirm={() => remove(modal.record.id)}>
        {t("prompts.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Prompts;
