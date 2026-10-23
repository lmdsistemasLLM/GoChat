import React, { useEffect, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Autocomplete, Box, Button, Chip, FormControlLabel, Grid, IconButton, MenuItem, Switch, Table, TableBody, TableCell,
  TableHead, TablePagination, TableRow, TextField, Tooltip, Typography
} from "@mui/material";
import FileDownload from "@mui/icons-material/FileDownloadOutlined";
import FilterAlt from "@mui/icons-material/FilterAlt";
import ClearAll from "@mui/icons-material/ClearAll";
import Visibility from "@mui/icons-material/VisibilityOutlined";
import { Page, Section, EmptyState } from "../../components/Page";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { dateTime, minutesToText, money } from "../../utils/format";

const EMPTY = { contactId: null, whatsappIds: [], status: "", userIds: [], queueIds: [], rate: "", dateFrom: "", dateTo: "", onlyRated: false };

// /reports — Relatório de Atendimentos (colunas e filtros do §11)
const Reports = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const [filters, setFilters] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [options, setOptions] = useState({ users: [], queues: [], whatsapps: [], contacts: [] });

  useEffect(() => {
    Promise.all([api.get("/users/list"), api.get("/queue"), api.get("/whatsapp/filter"), api.get("/contacts/list")])
      .then(([u, q, w, c]) => setOptions({ users: u.data, queues: q.data, whatsapps: w.data, contacts: c.data }))
      .catch(() => undefined);
  }, []);

  const params = f => ({
    contactId: f.contactId?.id,
    whatsappIds: JSON.stringify(f.whatsappIds.map(x => x.id)),
    userIds: JSON.stringify(f.userIds.map(x => x.id)),
    queueIds: JSON.stringify(f.queueIds.map(x => x.id)),
    status: f.status || undefined,
    rate: f.rate === "" ? undefined : f.rate,
    dateFrom: f.dateFrom || undefined,
    dateTo: f.dateTo || undefined,
    onlyRated: f.onlyRated ? "true" : undefined
  });

  useEffect(() => {
    api.get("/ticketreport/reports", { params: { ...params(applied), pageNumber: page + 1, pageSize } })
      .then(({ data }) => { setRows(data.tickets); setTotal(data.totalTickets); })
      .catch(toastError);
  }, [applied, page, pageSize]);

  const exportExcel = async () => {
    try {
      const { data } = await api.get("/ticketreport/reports/export", { params: params(applied), responseType: "blob" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(data);
      a.download = "relatorio_atendimentos.xlsx";
      a.click();
    } catch (err) {
      toastError(err);
    }
  };

  const multi = (key, label, list) => (
    <Autocomplete
      multiple size="small" options={list} value={filters[key]} onChange={(_e, v) => setFilters(f => ({ ...f, [key]: v }))}
      getOptionLabel={o => o.name} isOptionEqualToValue={(a, b) => a.id === b.id} limitTags={2}
      renderInput={p => <TextField {...p} label={label} />}
    />
  );

  return (
    <Page
      title={t("reports.title")}
      actions={<Button variant="contained" startIcon={<FileDownload />} onClick={exportExcel}>Exportar para Excel</Button>}
    >
      <Section sx={{ p: 2 }}>
        <Grid container spacing={1.5}>
          <Grid item xs={12} sm={6} md={3}>
            <Autocomplete size="small" options={options.contacts} value={filters.contactId} onChange={(_e, v) => setFilters(f => ({ ...f, contactId: v }))} getOptionLabel={o => o.name} renderInput={p => <TextField {...p} label="Contato" />} />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>{multi("whatsappIds", t("reports.table.whatsapp"), options.whatsapps)}</Grid>
          <Grid item xs={12} sm={6} md={3}>{multi("userIds", "Usuários", options.users)}</Grid>
          <Grid item xs={12} sm={6} md={3}>{multi("queueIds", "Filas", options.queues)}</Grid>
          <Grid item xs={6} md={2}>
            <TextField fullWidth select size="small" label={t("reports.table.status")} value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}>
              <MenuItem value="">Todos</MenuItem>
              <MenuItem value="open">{t("tickets.search.filterConectionsOptions.open")}</MenuItem>
              <MenuItem value="pending">{t("tickets.search.filterConectionsOptions.pending")}</MenuItem>
              <MenuItem value="closed">{t("tickets.search.filterConectionsOptions.closed")}</MenuItem>
            </TextField>
          </Grid>
          <Grid item xs={6} md={2}>
            <TextField fullWidth select size="small" label="Nota (0 a 10)" value={filters.rate} onChange={e => setFilters(f => ({ ...f, rate: e.target.value }))}>
              <MenuItem value="">Todas</MenuItem>
              {Array.from({ length: 11 }, (_x, i) => <MenuItem key={i} value={i}>{i}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={6} md={2}><TextField fullWidth type="date" size="small" label={t("reports.startDate")} value={filters.dateFrom} onChange={e => setFilters(f => ({ ...f, dateFrom: e.target.value }))} InputLabelProps={{ shrink: true }} /></Grid>
          <Grid item xs={6} md={2}><TextField fullWidth type="date" size="small" label={t("reports.endDate")} value={filters.dateTo} onChange={e => setFilters(f => ({ ...f, dateTo: e.target.value }))} InputLabelProps={{ shrink: true }} /></Grid>
          <Grid item xs={12} md={4} sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
            <FormControlLabel control={<Switch checked={filters.onlyRated} onChange={e => setFilters(f => ({ ...f, onlyRated: e.target.checked }))} />} label={t("reports.buttons.onlyRated")} />
            <Button variant="contained" startIcon={<FilterAlt />} onClick={() => { setPage(0); setApplied(filters); }}>{t("reports.buttons.filter")}</Button>
            <Button startIcon={<ClearAll />} onClick={() => { setFilters(EMPTY); setApplied(EMPTY); setPage(0); }}>Limpar filtros</Button>
          </Grid>
        </Grid>
      </Section>

      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small" sx={{ minWidth: 1500 }}>
            <TableHead>
              <TableRow>
                {["id", "whatsapp", "contact", "user", "queue"].map(k => <TableCell key={k}>{t(`reports.table.${k}`)}</TableCell>)}
                <TableCell>{t("contacts.table.wallet")}</TableCell>
                <TableCell>{t("reports.table.status")}</TableCell>
                <TableCell>{t("reports.table.lastMessage")}</TableCell>
                <TableCell>{t("reports.table.dateOpen")}</TableCell>
                <TableCell>{t("reports.table.dateClose")}</TableCell>
                <TableCell>{t("reports.table.supportTime")}</TableCell>
                <TableCell>{t("reports.table.NPS")}</TableCell>
                <TableCell>Valor da venda</TableCell>
                <TableCell>Motivo da não venda</TableCell>
                <TableCell>{t("reports.table.resumoAtendimento")}</TableCell>
                <TableCell>Finalizado com venda</TableCell>
                <TableCell align="right">{t("reports.table.actions")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map(r => (
                <TableRow key={r.id} hover>
                  <TableCell>#{r.id}</TableCell>
                  <TableCell>{r.whatsapp}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{r.contact}</TableCell>
                  <TableCell>{r.user || "-"}</TableCell>
                  <TableCell>{r.queue || "-"}</TableCell>
                  <TableCell>{r.wallet || "-"}</TableCell>
                  <TableCell><Chip size="small" label={r.statusLabel} /></TableCell>
                  <TableCell sx={{ maxWidth: 200 }}><Typography variant="body2" noWrap>{r.lastMessage}</Typography></TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{dateTime(r.createdAt)}</TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{r.closedAt ? dateTime(r.closedAt) : "-"}</TableCell>
                  <TableCell>{r.supportTime !== null ? minutesToText(r.supportTime) : "-"}</TableCell>
                  <TableCell>{r.nps ?? "-"}</TableCell>
                  <TableCell>{r.saleValue ? money(r.saleValue) : "-"}</TableCell>
                  <TableCell>{r.nonSaleReason || "-"}</TableCell>
                  <TableCell sx={{ maxWidth: 200 }}><Typography variant="body2" noWrap>{r.summary || "-"}</Typography></TableCell>
                  <TableCell>{r.finishedWithSale === null ? "-" : r.finishedWithSale ? "Sim" : "Não"}</TableCell>
                  <TableCell align="right">
                    <Tooltip title="Ver ticket"><IconButton size="small" onClick={() => history.push(`/tickets/${r.uuid}`)} aria-label="Ver ticket"><Visibility fontSize="small" /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {rows.length === 0 && <EmptyState title={t("mainDrawer.appBar.notRegister")} />}
        <TablePagination
          component="div" count={total} page={page} rowsPerPage={pageSize} onPageChange={(_e, p) => setPage(p)}
          onRowsPerPageChange={e => { setPageSize(Number(e.target.value)); setPage(0); }} rowsPerPageOptions={[10, 20, 50, 100]}
          labelRowsPerPage="Resultados por página"
        />
      </Section>
    </Page>
  );
};

export default Reports;
