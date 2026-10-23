import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { Alert, Box, Button, Chip, Table, TableBody, TableCell, TableHead, TableRow } from "@mui/material";
import Payment from "@mui/icons-material/Payment";
import Logout from "@mui/icons-material/Logout";
import { Page, Section, EmptyState } from "../../components/Page";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { useAuth } from "../../context/AuthContext";
import { money } from "../../utils/format";
import useCompanySocket from "../../hooks/useCompanySocket";

const STATUS = { open: ["Em aberto", "warning"], paid: ["Paga", "success"], overdue: ["Vencida", "error"], refunded: ["Estornada", "default"] };

// /financeiro e /financeiro-aberto (bloqueio por inadimplência)
const Financeiro = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const { user, handleLogout, refreshUser } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const blocked = location.pathname === "/financeiro-aberto";

  const load = () => api.get("/invoices/all").then(({ data }) => setInvoices(data)).catch(toastError);
  useEffect(() => { load(); }, []);
  useCompanySocket("payment", () => { load(); refreshUser().catch(() => undefined); });

  const pay = async invoice => {
    try {
      const { data } = await api.post(`/invoices/${invoice.id}/payment-link`);
      if (data.paymentLink) window.open(data.paymentLink, "_blank", "noopener");
      else toast.info("Link de pagamento ainda não disponível. Fale com o suporte.");
    } catch (err) {
      toastError(err);
    }
  };

  const markPaid = async invoice => {
    try {
      await api.post(`/invoices/${invoice.id}/mark-paid`);
      load();
    } catch (err) {
      toastError(err);
    }
  };

  const statusOf = inv => (inv.status === "open" && new Date(`${inv.dueDate}T23:59:59`) < new Date() ? "overdue" : inv.status);

  return (
    <Page
      title={t("mainDrawer.listItems.financeiro")}
      subtitle={`Plano: ${user?.company?.plan?.name ?? "-"} · Vencimento: ${user?.company?.dueDate ? new Date(`${user.company.dueDate}T12:00:00`).toLocaleDateString("pt-BR") : "-"}`}
      actions={blocked && <Button variant="outlined" color="error" startIcon={<Logout />} onClick={handleLogout}>Sair da conta</Button>}
    >
      {blocked && <Alert severity="error">Sua assinatura está vencida. Regularize a fatura em aberto para voltar a usar o sistema.</Alert>}
      <Section>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("financial.details")}</TableCell>
                <TableCell>Plano</TableCell>
                <TableCell>{t("financial.value")}</TableCell>
                <TableCell>Vencimento</TableCell>
                <TableCell>{t("financial.status")}</TableCell>
                <TableCell align="right">{t("financial.action")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {invoices.map(inv => {
                const [label, color] = STATUS[statusOf(inv)] ?? STATUS.open;
                return (
                  <TableRow key={inv.id} hover>
                    <TableCell>#{inv.id}{user.super && inv.company ? ` · ${inv.company.name}` : ""}</TableCell>
                    <TableCell>{inv.detail} ({inv.users} {t("financial.users").toLowerCase()} · {inv.connections} {t("financial.connections").toLowerCase()})</TableCell>
                    <TableCell>{money(inv.value)}</TableCell>
                    <TableCell>{new Date(`${inv.dueDate}T12:00:00`).toLocaleDateString("pt-BR")}</TableCell>
                    <TableCell><Chip size="small" color={color} label={label} /></TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      {inv.status !== "paid" && <Button size="small" variant="contained" startIcon={<Payment />} onClick={() => pay(inv)}>Pagar</Button>}
                      {inv.status !== "paid" && user.super && <Button size="small" sx={{ ml: 1 }} onClick={() => markPaid(inv)}>Marcar como paga</Button>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
        {invoices.length === 0 && <EmptyState title="Nenhuma fatura" message="As faturas da assinatura aparecem aqui." />}
      </Section>
    </Page>
  );
};

export default Financeiro;
