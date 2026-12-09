import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Box, Button, Chip, Stack, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, IconButton, MenuItem, Switch,
  Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Edit from "@mui/icons-material/EditOutlined";
import Delete from "@mui/icons-material/DeleteOutline";
import Receipt from "@mui/icons-material/ReceiptLongOutlined";
import CheckCircle from "@mui/icons-material/CheckCircleOutline";
import Block from "@mui/icons-material/Block";
import { Page, Section, SearchField } from "../../components/Page";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";
import { dateTime, money } from "../../utils/format";
import { NO_BILLING_DUE_DATE, SHOW_BILLING } from "../../config/features";
import { mascaraDocumento, rotuloDocumento } from "../../utils/documento";

const RECURRENCES = ["monthly", "bimonthly", "quarterly", "semester", "yearly"];
const FLAGS = ["useWhatsapp", "useFacebook", "useInstagram", "useCampaigns", "useSchedules", "useInternalChat", "useExternalApi", "useKanban", "useOpenAi", "useIntegrations"];

const PlanDialog = ({ open, onClose, plan }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: "", users: 5, connections: 1, queues: 3, value: 0, recurrence: "monthly", trial: false, trialDays: 7, isPublic: true,
    ...Object.fromEntries(FLAGS.map(f => [f, true])), ...plan
  });
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const save = async () => {
    try {
      if (plan?.id) await api.put(`/plans/${plan.id}`, form);
      else await api.post("/plans", form);
      onClose();
    } catch (err) {
      toastError(err);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{plan?.id ? "Editar plano" : "Novo plano"}</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ mt: 0 }}>
          <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={t("plans.form.name")} value={form.name} onChange={set("name")} /></Grid>
          <Grid item xs={6} sm={3}><TextField fullWidth size="small" type="number" label={`${t("plans.form.money")}`} value={form.value} onChange={set("value")} /></Grid>
          <Grid item xs={6} sm={3}>
            <TextField fullWidth select size="small" label={t("compaies.table.recurrence")} value={form.recurrence} onChange={set("recurrence")}>
              {RECURRENCES.map(r => <MenuItem key={r} value={r}>{t(`compaies.table.${r}`)}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={4}><TextField fullWidth size="small" type="number" label={t("plans.form.users")} value={form.users} onChange={set("users")} /></Grid>
          <Grid item xs={4}><TextField fullWidth size="small" type="number" label={t("plans.form.connections")} value={form.connections} onChange={set("connections")} /></Grid>
          <Grid item xs={4}><TextField fullWidth size="small" type="number" label={t("compaies.table.numberQueues")} value={form.queues} onChange={set("queues")} /></Grid>
          <Grid item xs={12} sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            <FormControlLabel control={<Switch checked={form.isPublic} onChange={set("isPublic")} />} label={t("plans.form.public")} />
            <FormControlLabel control={<Switch checked={form.trial} onChange={set("trial")} />} label={t("plans.form.trial")} />
            {form.trial && <TextField size="small" type="number" label={t("plans.form.trialDays")} value={form.trialDays} onChange={set("trialDays")} sx={{ width: 120 }} />}
          </Grid>
          {FLAGS.map(flag => (
            <Grid item xs={6} sm={4} key={flag}>
              <FormControlLabel control={<Switch size="small" checked={Boolean(form[flag])} onChange={set(flag)} />} label={t(`compaies.table.${flag}`, flag.replace("use", ""))} />
            </Grid>
          ))}
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("plans.form.clear")}</Button>
        <Button variant="contained" onClick={save} disabled={!form.name}>{t("plans.form.save")}</Button>
      </DialogActions>
    </Dialog>
  );
};

const CompanyDialog = ({ open, onClose, company, plans }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: "", email: "", password: "", phone: "", document: "", planId: plans[0]?.id ?? "", dueDate: "", recurrence: "monthly", status: true,
    ...company, password: ""
  });
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const save = async () => {
    try {
      const payload = { ...form, dueDate: form.dueDate || (SHOW_BILLING ? null : NO_BILLING_DUE_DATE) };
      if (company?.id) {
        delete payload.password;
        await api.put(`/companies/${company.id}`, payload);
      } else {
        await api.post("/companies", payload);
      }
      toast.success(t("companyModal.success"));
      onClose();
    } catch (err) {
      toastError(err);
    }
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{company?.id ? t("companyModal.title.edit") : t("companyModal.title.add")}</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ mt: 0 }}>
          <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={t("companyModal.form.name")} value={form.name} onChange={set("name")} /></Grid>
          <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={t("companyModal.form.email")} value={form.email} onChange={set("email")} disabled={Boolean(company?.id)} /></Grid>
          {!company?.id && <Grid item xs={12} sm={6}><TextField fullWidth size="small" type="password" label={t("companyModal.form.passwordDefault")} value={form.password} onChange={set("password")} helperText="Senha do admin da empresa: 8+ caracteres, letras e números" /></Grid>}
          <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={t("compaies.table.phone")} value={form.phone ?? ""} onChange={set("phone")} /></Grid>
          <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={rotuloDocumento(form.document)} value={mascaraDocumento(form.document)} onChange={e => setForm(f => ({ ...f, document: mascaraDocumento(e.target.value) }))} inputProps={{ maxLength: 18 }} /></Grid>
          {SHOW_BILLING && (<>
          <Grid item xs={12} sm={6}>
            <TextField fullWidth select size="small" label={t("compaies.table.plan")} value={form.planId ?? ""} onChange={set("planId")}>
              {plans.map(p => <MenuItem key={p.id} value={p.id}>{p.name} — {money(p.value)}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={6} sm={3}><TextField fullWidth size="small" type="date" label={t("compaies.table.dueDate")} value={form.dueDate ?? ""} onChange={set("dueDate")} InputLabelProps={{ shrink: true }} /></Grid>
          <Grid item xs={6} sm={3}>
            <TextField fullWidth select size="small" label={t("compaies.table.recurrence")} value={form.recurrence} onChange={set("recurrence")}>
              {RECURRENCES.map(r => <MenuItem key={r} value={r}>{t(`compaies.table.${r}`)}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={12}><FormControlLabel control={<Switch checked={Boolean(form.status)} onChange={set("status")} />} label={t("compaies.table.active")} /></Grid>
          </>)}
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>{t("companyModal.buttons.cancel")}</Button>
        <Button variant="contained" onClick={save} disabled={!form.name || !form.email}>{company?.id ? t("companyModal.buttons.okEdit") : t("companyModal.buttons.okAdd")}</Button>
      </DialogActions>
    </Dialog>
  );
};

// Evento enviado aos super admins quando há cadastro novo / aprovado / recusado
const approvalEvent = () => "super-companyApproval";

const APPROVAL = {
  pending: ["Novo cadastro", "warning", "filled"],
  approved: ["Aprovada", "success", "outlined"],
  rejected: ["Recusada", "error", "outlined"]
};
const ApprovalChip = ({ status }) => {
  const [label, color, variant] = APPROVAL[status] ?? APPROVAL.approved;
  return <Chip size="small" label={label} color={color} variant={variant} />;
};

// Super admin: empresas (tenants) e planos
const Companies = () => {
  const { t } = useTranslation();
  const [tab, setTab] = useState("companies");
  const [companies, setCompanies] = useState([]);
  const [plans, setPlans] = useState([]);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [approvalFilter, setApprovalFilter] = useState("all");
  const debounced = useDebounce(search);

  const load = useCallback(() => {
    api.get("/companies/list", { params: { searchParam: debounced } }).then(({ data }) => setCompanies(data)).catch(toastError);
    api.get("/plans/all").then(({ data }) => setPlans(data)).catch(toastError);
  }, [debounced]);
  useEffect(load, [load]);
  // Novo cadastro feito pela tela pública aparece na hora
  useCompanySocket(approvalEvent, data => {
    if (data.action === "new") toast.info(`Novo cadastro: ${data.company?.name}`, { toastId: `new-company-${data.company?.id}` });
    load();
  });

  const pendingCount = companies.filter(c => c.approvalStatus === "pending").length;
  const visible = companies
    .filter(c => approvalFilter === "all" || c.approvalStatus === approvalFilter)
    .sort((a, b) => (a.approvalStatus === "pending" ? 0 : 1) - (b.approvalStatus === "pending" ? 0 : 1) || a.id - b.id);

  const run = async (fn, msg) => {
    try {
      await fn();
      if (msg) toast.success(msg);
      load();
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page
      title={t("compaies.title")}
      count={tab === "companies" ? companies.length : plans.length}
      actions={
        <>
          {tab === "companies" && <SearchField value={search} onChange={setSearch} placeholder={t("pages.common.search")} />}
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: tab === "companies" ? "company" : "plan" })}>
            {tab === "companies" ? t("compaies.buttons.add") : "Novo plano"}
          </Button>
        </>
      }
    >
      <Section>
        {SHOW_BILLING && <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: "divider" }}>
          <Tab value="companies" label={t("settings.tabs.companies")} />
          <Tab value="plans" label={t("settings.tabs.plans")} />
        </Tabs>}
        {tab === "companies" && (
          <Stack direction="row" spacing={1} sx={{ px: 2, pt: 1.5, pb: 1 }} flexWrap="wrap" useFlexGap>
            {[["all", "Todas"], ["pending", `Novos cadastros (${pendingCount})`], ["approved", "Aprovadas"], ["rejected", "Recusadas"]].map(([value, label]) => (
              <Chip
                key={value} label={label} size="small" clickable
                color={approvalFilter === value ? (value === "pending" ? "warning" : "primary") : "default"}
                variant={approvalFilter === value ? "filled" : "outlined"}
                onClick={() => setApprovalFilter(value)}
              />
            ))}
          </Stack>
        )}
        <Box sx={{ overflowX: "auto" }}>
          {tab === "companies" ? (
            <Table size="small">
              <TableHead>
                <TableRow>
                  {(SHOW_BILLING ? ["ID", "name", "email", "phone", "plan", "value", "status", "dueDate", "recurrence", "lastLogin", "createdAt"] : ["ID", "name", "email", "phone", "status", "lastLogin", "createdAt"]).map(k => (
                    <TableCell key={k}>{k === "ID" ? "ID" : t(`compaies.table.${k}`)}</TableCell>
                  ))}
                  <TableCell>Cadastro</TableCell>
                  <TableCell align="right">{t("compaies.table.actions")}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.length === 0 && (
                  <TableRow><TableCell colSpan={20} align="center" sx={{ py: 4, color: "text.secondary" }}>{t("pages.common.noRecords")}</TableCell></TableRow>
                )}
                {visible.map(c => (
                  <TableRow key={c.id} hover sx={c.approvalStatus === "pending" ? { "& td": { bgcolor: theme => `${theme.palette.warning.main}14` } } : undefined}>
                    <TableCell>{c.id}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{c.name}</TableCell>
                    <TableCell>{c.email}</TableCell>
                    <TableCell>{c.phone || "-"}</TableCell>
                    {SHOW_BILLING && <TableCell>{c.plan?.name ?? "-"}</TableCell>}
                    {SHOW_BILLING && <TableCell>{money(c.plan?.value)}</TableCell>}
                    <TableCell><Chip size="small" color={c.status ? "success" : "default"} label={c.status ? t("compaies.table.yes") : t("compaies.table.no")} /></TableCell>
                    {SHOW_BILLING && <TableCell>{c.dueDate ? new Date(`${c.dueDate}T12:00:00`).toLocaleDateString("pt-BR") : "-"}</TableCell>}
                    {SHOW_BILLING && <TableCell>{t(`compaies.table.${c.recurrence}`, c.recurrence)}</TableCell>}
                    <TableCell>{c.lastLogin ? dateTime(c.lastLogin) : "-"}</TableCell>
                    <TableCell>{dateTime(c.createdAt)}</TableCell>
                    <TableCell><ApprovalChip status={c.approvalStatus} /></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      {c.approvalStatus !== "approved" && (
                        <Button size="small" color="success" variant="contained" startIcon={<CheckCircle />} sx={{ mr: 0.5 }}
                          onClick={() => run(() => api.post(`/companies/${c.id}/approve`), `Acesso de ${c.name} aprovado`)}>
                          Aprovar
                        </Button>
                      )}
                      {c.approvalStatus === "pending" && (
                        <Button size="small" color="error" variant="outlined" startIcon={<Block />} sx={{ mr: 0.5 }}
                          onClick={() => setModal({ type: "rejectCompany", company: c })}>
                          Recusar
                        </Button>
                      )}
                      {SHOW_BILLING && <Tooltip title={t("compaies.table.generateInvoice")}><IconButton size="small" onClick={() => run(() => api.post(`/companies/${c.id}/generate-invoice`), "Fatura gerada")} aria-label={t("compaies.table.generateInvoice")}><Receipt fontSize="small" /></IconButton></Tooltip>}
                      <Tooltip title={t("pages.common.edit")}><IconButton size="small" onClick={() => setModal({ type: "company", company: c })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton></Tooltip>
                      {c.id !== 1 && <Tooltip title={t("pages.common.delete")}><IconButton size="small" onClick={() => setModal({ type: "deleteCompany", company: c })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton></Tooltip>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{t("plans.form.name")}</TableCell>
                  <TableCell>{t("plans.form.users")}</TableCell>
                  <TableCell>{t("plans.form.connections")}</TableCell>
                  <TableCell>{t("compaies.table.numberQueues")}</TableCell>
                  <TableCell>{t("compaies.table.value")}</TableCell>
                  <TableCell>{t("plans.form.public")}</TableCell>
                  <TableCell>{t("plans.form.trial")}</TableCell>
                  <TableCell align="right">{t("compaies.table.actions")}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {plans.map(p => (
                  <TableRow key={p.id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{p.name}</TableCell>
                    <TableCell>{p.users}</TableCell>
                    <TableCell>{p.connections}</TableCell>
                    <TableCell>{p.queues}</TableCell>
                    <TableCell>{money(p.value)}</TableCell>
                    <TableCell>{p.isPublic ? t("plans.form.yes") : t("plans.form.no")}</TableCell>
                    <TableCell>{p.trial ? `${p.trialDays} dias` : t("plans.form.no")}</TableCell>
                    <TableCell align="right">
                      <IconButton size="small" onClick={() => setModal({ type: "plan", plan: p })} aria-label={t("pages.common.edit")}><Edit fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={() => setModal({ type: "deletePlan", plan: p })} aria-label={t("pages.common.delete")}><Delete fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Box>
      </Section>
      {modal?.type === "company" && <CompanyDialog open company={modal.company} plans={plans} onClose={() => { setModal(null); load(); }} />}
      {modal?.type === "plan" && <PlanDialog open plan={modal.plan} onClose={() => { setModal(null); load(); }} />}
      <ConfirmationModal open={modal?.type === "rejectCompany"} onClose={() => setModal(null)} color="error" confirmLabel="Recusar acesso"
        title={`Recusar o acesso de ${modal?.company?.name ?? ""}?`}
        onConfirm={() => run(() => api.post(`/companies/${modal.company.id}/reject`), "Cadastro recusado")}>
        A empresa não poderá entrar na plataforma. Você pode aprovar depois, se mudar de ideia, ou excluir o cadastro.
      </ConfirmationModal>
      <ConfirmationModal open={modal?.type === "deleteCompany"} onClose={() => setModal(null)} color="error" title={t("compaies.confirmationModal.deleteTitle")} onConfirm={() => run(() => api.delete(`/companies/${modal.company.id}`), t("compaies.toasts.deleted"))}>
        {t("compaies.confirmationModal.deleteMessage")}
      </ConfirmationModal>
      <ConfirmationModal open={modal?.type === "deletePlan"} onClose={() => setModal(null)} color="error" title={t("plans.form.delete")} onConfirm={() => run(() => api.delete(`/plans/${modal.plan.id}`))}>
        {t("connections.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Companies;
