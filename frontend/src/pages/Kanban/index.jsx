import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Avatar, Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import Settings from "@mui/icons-material/ViewColumnOutlined";
import Add from "@mui/icons-material/Add";
import { Page, SearchField } from "../../components/Page";
import NewTicketModal from "../../components/Tickets/NewTicketModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useCompanySocket from "../../hooks/useCompanySocket";
import { money, shortDate } from "../../utils/format";

// Kanban / Funil (CRM): uma coluna "Em aberto" + uma por lane (tag kanban); arraste o card entre colunas
const Kanban = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const [lanes, setLanes] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState("");
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  const [newOpen, setNewOpen] = useState(false);

  const load = useCallback(() => {
    Promise.all([api.get("/tag/kanban"), api.get("/ticket/kanban")])
      .then(([l, tk]) => { setLanes(l.data.lista); setTickets(tk.data.tickets); })
      .catch(toastError);
  }, []);
  useEffect(load, [load]);
  useCompanySocket("ticket", data => {
    if (data.action === "update" && data.ticket) {
      setTickets(prev => {
        const active = ["open", "pending"].includes(data.ticket.status);
        const rest = prev.filter(tk => tk.id !== data.ticket.id);
        return active ? [data.ticket, ...rest] : rest;
      });
    }
    if (data.action === "delete") setTickets(prev => prev.filter(tk => tk.id !== data.ticketId));
  });

  const laneOf = ticket => (ticket.tags ?? []).find(tag => tag.kanban === 1)?.id ?? "open";

  const filtered = useMemo(() => {
    const term = search.toLowerCase();
    return tickets.filter(tk => !term || tk.contact?.name?.toLowerCase().includes(term) || tk.contact?.number?.includes(term));
  }, [tickets, search]);

  const columns = [{ id: "open", name: t("tagsKanban.laneDefault"), color: "#9e9e9e" }, ...lanes];

  const drop = async laneId => {
    const ticket = dragging;
    setDragging(null);
    setOver(null);
    if (!ticket || laneOf(ticket) === laneId) return;
    try {
      if (laneId === "open") {
        const current = laneOf(ticket);
        await api.delete(`/ticket-tags/${ticket.id}`, { params: { tagId: current } });
      } else {
        await api.put(`/ticket-tags/${ticket.id}/${laneId}`);
      }
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Page
      title={t("kanban.title")}
      subtitle="Funil de atendimento (CRM)"
      actions={
        <>
          <SearchField value={search} onChange={setSearch} placeholder={t("kanban.searchPlaceholder")} />
          <Button variant="outlined" startIcon={<Settings />} onClick={() => history.push("/TagsKanban")}>{t("kanban.subMenus.tags")}</Button>
          <Button variant="contained" startIcon={<Add />} onClick={() => setNewOpen(true)}>Novo Lead</Button>
        </>
      }
    >
      <Box sx={{ display: "flex", gap: 1.5, overflowX: "auto", pb: 1, minHeight: 480 }}>
        {columns.map(col => {
          const items = filtered.filter(tk => laneOf(tk) === col.id);
          const total = items.reduce((sum, tk) => sum + Number(tk.amount || 0), 0);
          return (
            <Paper
              key={col.id}
              variant="outlined"
              onDragOver={e => { e.preventDefault(); setOver(col.id); }}
              onDragLeave={() => setOver(o => (o === col.id ? null : o))}
              onDrop={() => drop(col.id)}
              sx={{ width: 290, flexShrink: 0, display: "flex", flexDirection: "column", bgcolor: over === col.id ? "action.hover" : "background.paper", borderTop: 4, borderTopColor: col.color }}
            >
              <Box sx={{ p: 1.5, borderBottom: 1, borderColor: "divider" }}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <Typography fontWeight={600} sx={{ flex: 1 }} noWrap>{col.name}</Typography>
                  <Chip size="small" label={items.length} />
                </Stack>
                <Typography variant="caption" color="text.secondary">Valor Total {money(total)}</Typography>
              </Box>
              <Stack spacing={1} sx={{ p: 1, overflowY: "auto", flex: 1 }}>
                {items.map(tk => (
                  <Paper
                    key={tk.id}
                    variant="outlined"
                    draggable
                    onDragStart={() => setDragging(tk)}
                    onDragEnd={() => { setDragging(null); setOver(null); }}
                    onClick={() => history.push(`/tickets/${tk.uuid}`)}
                    sx={{ p: 1.25, cursor: "grab", opacity: dragging?.id === tk.id ? 0.5 : 1, "&:hover": { boxShadow: 2 } }}
                  >
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Avatar src={tk.contact?.profilePicUrl} sx={{ width: 30, height: 30 }}>{tk.contact?.name?.charAt(0)}</Avatar>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" fontWeight={600} noWrap>{tk.contact?.name}</Typography>
                        <Typography variant="caption" color="text.secondary" noWrap component="div">{tk.lastMessage}</Typography>
                      </Box>
                    </Stack>
                    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 1 }}>
                      <Chip size="small" label={tk.amount ? money(tk.amount) : "Atribuir valor"} variant={tk.amount ? "filled" : "outlined"} color={tk.amount ? "success" : "default"} sx={{ height: 20, fontSize: 11 }} />
                      <Box sx={{ flex: 1 }} />
                      <Typography variant="caption" color="text.secondary">{tk.user?.name ?? "—"} · {shortDate(tk.updatedAt)}</Typography>
                    </Stack>
                  </Paper>
                ))}
                {items.length === 0 && <Typography variant="caption" color="text.secondary" textAlign="center" sx={{ py: 2 }}>Arraste tickets para cá</Typography>}
              </Stack>
            </Paper>
          );
        })}
      </Box>
      {newOpen && <NewTicketModal open onClose={() => setNewOpen(false)} />}
    </Page>
  );
};

export default Kanban;
