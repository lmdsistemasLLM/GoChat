import React, { useCallback, useEffect, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Chip, IconButton, MenuItem, Skeleton, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, TextField, Tooltip
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import Assessment from "@mui/icons-material/AssessmentOutlined";
import PauseCircle from "@mui/icons-material/PauseCircleOutline";
import PlayCircle from "@mui/icons-material/PlayCircleOutline";
import EventBusy from "@mui/icons-material/EventBusy";
import Campaign from "@mui/icons-material/Campaign";
import { Page, Section, SearchField, EmptyState } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import CampaignModal from "../../components/CampaignModal";
import CampaignsNav from "../../components/CampaignsNav";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";
import { dateTime } from "../../utils/format";

// Status do backend → chave campaignReport.* e cor do chip
export const STATUS = {
  INATIVA: { key: "inactive", color: "default" },
  PROGRAMADA: { key: "scheduled", color: "info" },
  EM_ANDAMENTO: { key: "process", color: "warning" },
  CANCELADA: { key: "cancelled", color: "error" },
  FINALIZADA: { key: "finished", color: "success" }
};

export const StatusChip = ({ status }) => {
  const { t } = useTranslation();
  const s = STATUS[status] ?? STATUS.INATIVA;
  return <Chip size="small" label={t(`campaignReport.${s.key}`)} color={s.color} variant={s.color === "default" ? "outlined" : "filled"} />;
};

export const recurrenceLabel = (campaign, t) => {
  if (!campaign.isRecurring || !campaign.recurrenceType) return t("campaigns.filters.single");
  return `${campaign.recurrenceInterval || 1} ${t(`recurrenceSection.options.${campaign.recurrenceType}`)}`;
};

const Campaigns = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const [campaigns, setCampaigns] = useState(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [recurrence, setRecurrence] = useState("");
  const [modal, setModal] = useState(null);
  const debounced = useDebounce(search);

  const load = useCallback(() => {
    api.get("/campaigns", { params: { searchParam: debounced, pageNumber: page + 1, status: status || undefined, isRecurring: recurrence || undefined } })
      .then(({ data }) => { setCampaigns(data.records); setCount(data.count); })
      .catch(toastError);
  }, [debounced, page, status, recurrence]);
  useEffect(load, [load]);
  useCompanySocket("campaign", data => {
    if (data.action === "shipping") return;
    load();
  });

  const action = async (fn, message) => {
    try {
      await fn();
      if (message) toast.success(message);
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const cancel = id => action(() => api.post(`/campaigns/${id}/cancel`), t("campaigns.toasts.cancel"));
  const restart = id => action(() => api.post(`/campaigns/${id}/restart`), t("campaigns.toasts.restart"));
  const stopRecurrence = id => action(() => api.post(`/campaigns/${id}/stop-recurrence`), t("campaigns.toasts.stopRecurrence"));
  const remove = id => action(() => api.delete(`/campaigns/${id}`), t("campaigns.toasts.deleted"));

  const cols = 10;
  return (
    <Page
      title={t("campaigns.title")}
      count={count}
      actions={
        <>
          <SearchField value={search} onChange={v => { setSearch(v); setPage(0); }} placeholder={t("campaigns.searchPlaceholder")} />
          <TextField select size="small" value={status} onChange={e => { setStatus(e.target.value); setPage(0); }} sx={{ minWidth: 160 }}
            SelectProps={{ displayEmpty: true }} inputProps={{ "aria-label": t("campaigns.table.status") }}>
            <MenuItem value="">{t("campaigns.filters.allStatus")}</MenuItem>
            {Object.entries(STATUS).map(([value, s]) => <MenuItem key={value} value={value}>{t(`campaignReport.${s.key}`)}</MenuItem>)}
          </TextField>
          <TextField select size="small" value={recurrence} onChange={e => { setRecurrence(e.target.value); setPage(0); }} sx={{ minWidth: 140 }}
            SelectProps={{ displayEmpty: true }} inputProps={{ "aria-label": t("campaigns.table.recurrence") }}>
            <MenuItem value="">{t("campaigns.filters.allRecurrence")}</MenuItem>
            <MenuItem value="true">{t("campaigns.filters.recurring")}</MenuItem>
            <MenuItem value="false">{t("campaigns.filters.single")}</MenuItem>
          </TextField>
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("campaigns.buttons.add")}</Button>
        </>
      }
    >
      <CampaignsNav />
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("campaigns.table.name")}</TableCell>
                <TableCell>{t("campaigns.table.status")}</TableCell>
                <TableCell>{t("campaigns.table.recurrence")}</TableCell>
                <TableCell>{t("campaigns.table.contactList")}</TableCell>
                <TableCell>{t("campaigns.table.whatsapp")}</TableCell>
                <TableCell>{t("campaigns.table.scheduledAt")}</TableCell>
                <TableCell>{t("campaigns.table.nextExecution")}</TableCell>
                <TableCell>{t("campaigns.table.completedAt")}</TableCell>
                <TableCell>{t("campaigns.table.confirmation")}</TableCell>
                <TableCell align="right">{t("campaigns.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!campaigns && [1, 2, 3].map(i => <TableRow key={i}><TableCell colSpan={cols}><Skeleton /></TableCell></TableRow>)}
              {campaigns?.map(c => (
                <TableRow key={c.id} hover>
                  <TableCell sx={{ fontWeight: 500 }}>{c.name}</TableCell>
                  <TableCell><StatusChip status={c.status} /></TableCell>
                  <TableCell>{recurrenceLabel(c, t)}</TableCell>
                  <TableCell>{c.contactList?.name ?? t("campaigns.table.option")}</TableCell>
                  <TableCell>{c.whatsapp?.name ?? t("campaigns.table.option")}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{c.scheduledAt ? dateTime(c.scheduledAt) : "—"}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{c.isRecurring && c.nextScheduledAt ? dateTime(c.nextScheduledAt) : "—"}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{c.completedAt ? dateTime(c.completedAt) : t("campaigns.table.option")}</TableCell>
                  <TableCell>{c.confirmation ? t("campaigns.table.enabled") : t("campaigns.table.disabled")}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip title={t("campaigns.buttons.report")}>
                      <IconButton size="small" aria-label={t("campaigns.buttons.report")} onClick={() => history.push(`/campaign/${c.id}/report`)}><Assessment fontSize="small" /></IconButton>
                    </Tooltip>
                    {c.status === "EM_ANDAMENTO" && (
                      <Tooltip title={t("campaigns.dialog.buttons.cancel")}>
                        <IconButton size="small" aria-label={t("campaigns.dialog.buttons.cancel")} onClick={() => setModal({ type: "cancel", campaign: c })}><PauseCircle fontSize="small" /></IconButton>
                      </Tooltip>
                    )}
                    {["CANCELADA", "FINALIZADA"].includes(c.status) && (
                      <Tooltip title={t("campaigns.dialog.buttons.restart")}>
                        <IconButton size="small" aria-label={t("campaigns.dialog.buttons.restart")} onClick={() => restart(c.id)}><PlayCircle fontSize="small" /></IconButton>
                      </Tooltip>
                    )}
                    {c.isRecurring && (
                      <Tooltip title={t("campaigns.buttons.stopRecurrence")}>
                        <IconButton size="small" aria-label={t("campaigns.buttons.stopRecurrence")} onClick={() => stopRecurrence(c.id)}><EventBusy fontSize="small" /></IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title={t("pages.common.edit")}>
                      <IconButton size="small" aria-label={t("pages.common.edit")} onClick={() => setModal({ type: "edit", campaign: c })}><Edit fontSize="small" /></IconButton>
                    </Tooltip>
                    <Tooltip title={t("pages.common.delete")}>
                      <IconButton size="small" aria-label={t("pages.common.delete")} onClick={() => setModal({ type: "delete", campaign: c })}><Delete fontSize="small" /></IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {campaigns?.length === 0 && (
          <EmptyState icon={<Campaign />} title={t("pages.common.noRecords")}
            action={<Button variant="outlined" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("campaigns.buttons.add")}</Button>} />
        )}
        <TablePagination component="div" count={count} page={page} rowsPerPage={20} rowsPerPageOptions={[20]}
          onPageChange={(_e, p) => setPage(p)} labelRowsPerPage={t("pages.common.itemsPerPage")} />
      </Section>

      {modal?.type === "edit" && <CampaignModal open campaignId={modal.campaign?.id} onClose={() => setModal(null)} onSaved={load} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error"
        title={`${t("campaigns.confirmationModal.deleteTitle")} ${modal?.campaign?.name ?? ""}?`} onConfirm={() => remove(modal.campaign.id)}>
        {t("campaigns.confirmationModal.deleteMessage")}
      </ConfirmationModal>
      <ConfirmationModal open={modal?.type === "cancel"} onClose={() => setModal(null)} color="warning"
        title={t("campaigns.confirmationModal.cancelTitle")} onConfirm={() => cancel(modal.campaign.id)} confirmLabel={t("campaigns.dialog.buttons.cancel")}>
        {t("campaigns.confirmationModal.cancelMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Campaigns;
