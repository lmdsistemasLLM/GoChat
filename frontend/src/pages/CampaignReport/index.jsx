import React, { useCallback, useEffect, useState } from "react";
import { useHistory, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Alert, Box, Button, Chip, Grid, LinearProgress, MenuItem, Paper, Skeleton, Stack, Table, TableBody, TableCell, TableHead,
  TablePagination, TableRow, TextField, Tooltip, Typography
} from "@mui/material";
import ArrowBack from "@mui/icons-material/ArrowBack";
import Groups from "@mui/icons-material/GroupsOutlined";
import DoneAll from "@mui/icons-material/DoneAll";
import HelpOutline from "@mui/icons-material/HelpOutline";
import ThumbUp from "@mui/icons-material/ThumbUpOutlined";
import ErrorOutline from "@mui/icons-material/ErrorOutline";
import Schedule from "@mui/icons-material/Schedule";
import { Page, Section } from "../../components/Page";
import api from "../../services/api";
import useCompanySocket from "../../hooks/useCompanySocket";
import { dateTime } from "../../utils/format";
import { STATUS, recurrenceLabel } from "../Campaigns";

const Stat = ({ icon, label, value, color = "primary.main" }) => (
  <Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
    <Stack direction="row" spacing={1.5} alignItems="center">
      <Box sx={{ color, display: "flex" }}>{icon}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="caption" color="text.secondary" noWrap component="div">{label}</Typography>
        <Typography variant="h5" component="div" sx={{ fontVariantNumeric: "tabular-nums" }}>{value ?? <Skeleton width={40} />}</Typography>
      </Box>
    </Stack>
  </Paper>
);

const Info = ({ label, value }) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="caption" color="text.secondary" component="div">{label}</Typography>
    <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>{value || "—"}</Typography>
  </Box>
);

const shippingState = (s, t) => {
  if (s.failedAt) return <Tooltip title={s.errorMessage ?? ""}><Chip size="small" color="error" label={t("campaignReport.failed")} /></Tooltip>;
  if (s.confirmedAt) return <Chip size="small" color="success" label={t("campaignReport.confirmations")} />;
  if (s.deliveredAt) return <Chip size="small" color="success" variant="outlined" label={t("campaignReport.deliver")} />;
  if (s.confirmationRequestedAt) return <Chip size="small" color="info" variant="outlined" label={t("campaignReport.confirmationsRequested")} />;
  return <Chip size="small" variant="outlined" label={t("campaignReport.pending")} />;
};

// /campaign/:campaignId/report — campaignReport.*
const CampaignReport = () => {
  const { t } = useTranslation();
  const { campaignId } = useParams();
  const history = useHistory();
  const [campaign, setCampaign] = useState(null);
  const [stats, setStats] = useState(null);
  const [shipping, setShipping] = useState(null);
  const [shippingCount, setShippingCount] = useState(0);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    Promise.all([api.get(`/campaigns/${campaignId}`), api.get(`/campaigns/${campaignId}/stats`)])
      .then(([c, s]) => { setCampaign(c.data); setStats(s.data); setError(false); })
      .catch(() => setError(true));
  }, [campaignId]);

  const loadShipping = useCallback(() => {
    api.get(`/campaigns/${campaignId}/shipping`, { params: { pageNumber: page + 1, status: filter || undefined } })
      .then(({ data }) => { setShipping(data.records); setShippingCount(data.count); })
      .catch(() => undefined);
  }, [campaignId, page, filter]);

  useEffect(load, [load]);
  useEffect(loadShipping, [loadShipping]);
  useCompanySocket("campaign", data => {
    if (Number(data.id) !== Number(campaignId)) return;
    load();
    loadShipping();
  });

  const showConfirmation = campaign?.confirmation;
  return (
    <Page
      title={`${t("campaignReport.title")} ${campaign?.name ?? ""}`}
      subtitle={campaign ? `${t(`campaignReport.${(STATUS[campaign.status] ?? STATUS.INATIVA).key}`)} · ${recurrenceLabel(campaign, t)}` : null}
      actions={<Button variant="outlined" startIcon={<ArrowBack />} onClick={() => history.push("/campaigns")}>{t("campaignReport.backButton")}</Button>}
    >
      {error && <Alert severity="error">{t("campaignReport.fetchError")}</Alert>}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack direction="row" justifyContent="space-between" sx={{ mb: 1 }}>
          <Typography variant="subtitle2">{t("campaignReport.progress")}</Typography>
          <Typography variant="subtitle2" sx={{ fontVariantNumeric: "tabular-nums" }}>
            {stats ? `${stats.total - stats.pending} / ${stats.total} (${stats.percent}%)` : ""}
          </Typography>
        </Stack>
        <LinearProgress variant="determinate" value={stats?.percent ?? 0} sx={{ height: 8, borderRadius: 4 }}
          aria-label={t("campaignReport.progress")} />
      </Paper>

      <Grid container spacing={2}>
        <Grid item xs={6} md={showConfirmation ? 2.4 : 3}><Stat icon={<Groups />} label={t("campaignReport.validContacts")} value={stats?.validContacts} /></Grid>
        {showConfirmation && (
          <>
            <Grid item xs={6} md={2.4}><Stat icon={<HelpOutline />} label={t("campaignReport.confirmationsRequested")} value={stats?.confirmationRequested} color="info.main" /></Grid>
            <Grid item xs={6} md={2.4}><Stat icon={<ThumbUp />} label={t("campaignReport.confirmations")} value={stats?.confirmed} color="success.main" /></Grid>
          </>
        )}
        <Grid item xs={6} md={showConfirmation ? 2.4 : 3}><Stat icon={<DoneAll />} label={t("campaignReport.deliver")} value={stats?.delivered} color="success.main" /></Grid>
        <Grid item xs={6} md={showConfirmation ? 2.4 : 3}><Stat icon={<ErrorOutline />} label={t("campaignReport.failed")} value={stats?.failed} color="error.main" /></Grid>
        {!showConfirmation && <Grid item xs={6} md={3}><Stat icon={<Schedule />} label={t("campaignReport.pending")} value={stats?.pending} color="warning.main" /></Grid>}
      </Grid>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Grid container spacing={2}>
          <Grid item xs={6} md={3}><Info label={t("campaignReport.connection")} value={campaign?.whatsapp?.name} /></Grid>
          <Grid item xs={6} md={3}><Info label={t("campaignReport.contactLists")} value={campaign?.contactList?.name} /></Grid>
          <Grid item xs={6} md={2}><Info label={t("campaignReport.schedule")} value={campaign?.scheduledAt && dateTime(campaign.scheduledAt)} /></Grid>
          <Grid item xs={6} md={2}><Info label={t("campaignReport.conclusion")} value={campaign?.completedAt && dateTime(campaign.completedAt)} /></Grid>
          <Grid item xs={6} md={2}><Info label={t("campaignReport.execution")} value={stats?.execution ? String(stats.execution) : ""} /></Grid>
        </Grid>
      </Paper>

      <Section>
        <Stack direction="row" spacing={2} alignItems="center" justifyContent="space-between" sx={{ p: 1.5 }}>
          <Typography variant="subtitle2">{t("campaignReport.shipping")}</Typography>
          <TextField select size="small" value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }} sx={{ minWidth: 160 }}
            SelectProps={{ displayEmpty: true }} inputProps={{ "aria-label": t("campaignReport.status") }}>
            <MenuItem value="">{t("campaigns.filters.allStatus")}</MenuItem>
            <MenuItem value="delivered">{t("campaignReport.deliver")}</MenuItem>
            <MenuItem value="confirmed">{t("campaignReport.confirmations")}</MenuItem>
            <MenuItem value="failed">{t("campaignReport.failed")}</MenuItem>
            <MenuItem value="pending">{t("campaignReport.pending")}</MenuItem>
          </TextField>
        </Stack>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("campaignReport.contact")}</TableCell>
                <TableCell>{t("campaignReport.number")}</TableCell>
                <TableCell>{t("campaignReport.message")}</TableCell>
                <TableCell>{t("campaignReport.status")}</TableCell>
                <TableCell>{t("campaignReport.deliveredAt")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!shipping && [1, 2].map(i => <TableRow key={i}><TableCell colSpan={5}><Skeleton /></TableCell></TableRow>)}
              {shipping?.map(s => (
                <TableRow key={s.id} hover>
                  <TableCell>{s.contactListItem?.name ?? s.contact?.name ?? "—"}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{s.number}</TableCell>
                  <TableCell sx={{ maxWidth: 360 }}>
                    <Typography variant="body2" noWrap title={s.message}>{s.message}</Typography>
                  </TableCell>
                  <TableCell>{shippingState(s, t)}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{s.deliveredAt ? dateTime(s.deliveredAt) : s.failedAt ? dateTime(s.failedAt) : "—"}</TableCell>
                </TableRow>
              ))}
              {shipping?.length === 0 && (
                <TableRow><TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.secondary" }}>{t("pages.common.noRecords")}</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </Box>
        <TablePagination component="div" count={shippingCount} page={page} rowsPerPage={20} rowsPerPageOptions={[20]}
          onPageChange={(_e, p) => setPage(p)} labelRowsPerPage={t("pages.common.itemsPerPage")} />
      </Section>
    </Page>
  );
};

export default CampaignReport;
