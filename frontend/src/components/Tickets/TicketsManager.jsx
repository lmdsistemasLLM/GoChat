import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Badge, Box, Button, Checkbox, Divider, FormControlLabel, IconButton, InputAdornment, ListItemText, MenuItem,
  Popover, Select, Stack, Switch, Tab, Tabs, TextField, Tooltip, Typography, OutlinedInput, Chip
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import Search from "@mui/icons-material/Search";
import FilterList from "@mui/icons-material/FilterList";
import SwapVert from "@mui/icons-material/SwapVert";
import Visibility from "@mui/icons-material/VisibilityOutlined";
import VisibilityOff from "@mui/icons-material/VisibilityOffOutlined";
import DoneAll from "@mui/icons-material/DoneAll";
import TicketsList from "./TicketsList";
import NewTicketModal from "./NewTicketModal";
import ConfirmationModal from "../ConfirmationModal";
import { useAuth } from "../../context/AuthContext";
import useDebounce from "../../hooks/useDebounce";
import api from "../../services/api";
import toastError from "../../errors/toastError";

const TABS = ["open", "pending", "group"];

const TicketsManager = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isAdmin = user?.profile === "admin" || user?.super;
  const userQueues = useMemo(() => user?.queues ?? [], [user?.queues]);

  const [tab, setTab] = useState("open");
  const [showClosed, setShowClosed] = useState(false);
  const [search, setSearch] = useState("");
  const [searchOnMessages, setSearchOnMessages] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedQueues, setSelectedQueues] = useState(() => userQueues.map(q => q.id));
  const [counts, setCounts] = useState({ open: 0, pending: 0, group: 0 });
  const [newOpen, setNewOpen] = useState(false);
  const [filterAnchor, setFilterAnchor] = useState(null);
  const [filters, setFilters] = useState({ tags: [], users: [], whatsapps: [], unread: false });
  const [options, setOptions] = useState({ tags: [], users: [], whatsapps: [], queues: [] });
  const [closeAllOpen, setCloseAllOpen] = useState(false);
  const debounced = useDebounce(search, 450);

  useEffect(() => {
    Promise.all([
      api.get("/tags/list", { params: { kanban: 0 } }),
      api.get("/users/list"),
      api.get("/whatsapp/filter"),
      api.get("/queue")
    ]).then(([tags, users, whatsapps, queues]) => {
      setOptions({ tags: tags.data, users: users.data, whatsapps: whatsapps.data, queues: queues.data });
      if (isAdmin && userQueues.length === 0) setSelectedQueues(queues.data.map(q => q.id));
    }).catch(() => undefined);
  }, [isAdmin, userQueues.length]);

  const status = showClosed ? "closed" : tab;
  const queueList = isAdmin ? options.queues : userQueues;
  const filterCount = filters.tags.length + filters.users.length + filters.whatsapps.length + (filters.unread ? 1 : 0);

  const params = {
    searchParam: debounced,
    searchOnMessages: searchOnMessages ? "true" : undefined,
    showAll: showAll ? "true" : undefined,
    sortTickets: sortAsc ? "ASC" : "DESC",
    queueIds: JSON.stringify(selectedQueues),
    tags: filters.tags.length ? JSON.stringify(filters.tags) : undefined,
    users: filters.users.length ? JSON.stringify(filters.users) : undefined,
    whatsapps: filters.whatsapps.length ? JSON.stringify(filters.whatsapps) : undefined,
    withUnreadMessages: filters.unread ? "true" : undefined
  };

  const closeAll = async () => {
    try {
      await api.post("/tickets/closeAll", { status: tab, queueIds: selectedQueues });
    } catch (err) {
      toastError(err);
    }
  };

  const toggleFilter = (key, id) =>
    setFilters(f => ({ ...f, [key]: f[key].includes(id) ? f[key].filter(x => x !== id) : [...f[key], id] }));

  const tabLabel = key => {
    const titles = { open: t("ticketsList.assignedHeader"), pending: t("ticketsList.pendingHeader"), group: t("ticketsList.groupingHeader") };
    return (
      <Stack direction="row" spacing={0.75} alignItems="center">
        <span>{titles[key]}</span>
        <Badge badgeContent={counts[key]} color={key === "pending" ? "error" : "primary"} max={999} sx={{ "& .MuiBadge-badge": { position: "static", transform: "none" } }} />
      </Stack>
    );
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <Box sx={{ p: 1.5, pb: 1 }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
          <Typography component="h1" variant="h6" sx={{ flex: 1, fontSize: 17 }}>Conversas</Typography>
          <Tooltip title={t("tickets.inbox.newTicket")}>
            <IconButton color="primary" onClick={() => setNewOpen(true)} aria-label={t("tickets.inbox.newTicket")} sx={{ bgcolor: "action.hover" }}><Add /></IconButton>
          </Tooltip>
          {isAdmin && (
            <Tooltip title={showAll ? "Ocultar tickets de outros" : `${t("tickets.buttons.showAll")}`}>
              <IconButton onClick={() => setShowAll(s => !s)} aria-pressed={showAll} aria-label={t("tickets.buttons.showAll")} color={showAll ? "primary" : "default"}>
                {showAll ? <Visibility /> : <VisibilityOff />}
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title={sortAsc ? "Mais antigos primeiro" : "Mais recentes primeiro"}>
            <IconButton onClick={() => setSortAsc(s => !s)} aria-label="Ordenar"><SwapVert /></IconButton>
          </Tooltip>
          <Tooltip title={t("tickets.search.filterConections")}>
            <IconButton onClick={e => setFilterAnchor(e.currentTarget)} aria-label="Filtro avançado">
              <Badge color="primary" badgeContent={filterCount}><FilterList /></Badge>
            </IconButton>
          </Tooltip>
        </Stack>

        <TextField
          fullWidth
          size="small"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t("tickets.search.placeholder")}
          inputProps={{ "aria-label": t("tickets.search.placeholder") }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>,
            endAdornment: (
              <Tooltip title="Buscar também no conteúdo das mensagens">
                <Switch size="small" checked={searchOnMessages} onChange={e => setSearchOnMessages(e.target.checked)} inputProps={{ "aria-label": "Buscar nas mensagens" }} />
              </Tooltip>
            )
          }}
        />

        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
          <Button size="small" variant={!showClosed ? "contained" : "outlined"} onClick={() => setShowClosed(false)}>{t("tickets.inbox.open")}</Button>
          <Button size="small" variant={showClosed ? "contained" : "outlined"} onClick={() => setShowClosed(true)}>{t("tickets.inbox.resolverd")}</Button>
          <Select
            multiple
            size="small"
            displayEmpty
            value={selectedQueues}
            onChange={e => setSelectedQueues(e.target.value)}
            input={<OutlinedInput />}
            renderValue={sel => (sel.length ? `${t("ticketsQueueSelect.placeholder")} (${sel.length})` : t("ticketsQueueSelect.placeholder"))}
            sx={{ flex: 1, minWidth: 0, fontSize: 13 }}
            inputProps={{ "aria-label": t("ticketsQueueSelect.placeholder") }}
          >
            {queueList.map(q => (
              <MenuItem key={q.id} value={q.id} dense>
                <Checkbox size="small" checked={selectedQueues.includes(q.id)} />
                <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: q.color, mr: 1 }} />
                <ListItemText primary={q.name} />
              </MenuItem>
            ))}
          </Select>
          {!showClosed && isAdmin && tab !== "group" && (
            <Tooltip title={t("ticketsManager.buttons.resolveAll")}>
              <IconButton size="small" onClick={() => setCloseAllOpen(true)} aria-label={t("ticketsManager.buttons.resolveAll")}><DoneAll fontSize="small" /></IconButton>
            </Tooltip>
          )}
        </Stack>
      </Box>

      {!showClosed && (
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} variant="fullWidth" sx={{ minHeight: 40, borderBottom: 1, borderColor: "divider", "& .MuiTab-root": { minHeight: 40, fontSize: 13 } }}>
          {TABS.filter(k => k !== "group" || isAdmin || user?.allowGroup).map(k => <Tab key={k} value={k} label={tabLabel(k)} />)}
        </Tabs>
      )}
      {showClosed && <Divider />}

      <Box sx={{ flex: 1, minHeight: 0, position: "relative" }}>
        {/* Listas montadas em paralelo para manter os contadores das abas atualizados */}
        {TABS.map(k => (
          <TicketsList
            key={k}
            status={k}
            hidden={showClosed || tab !== k}
            params={params}
            selectedQueues={selectedQueues}
            showAll={showAll}
            onCount={c => setCounts(prev => (prev[k] === c ? prev : { ...prev, [k]: c }))}
          />
        ))}
        {showClosed && <TicketsList status="closed" params={params} selectedQueues={selectedQueues} showAll={showAll} />}
      </Box>

      <Popover open={Boolean(filterAnchor)} anchorEl={filterAnchor} onClose={() => setFilterAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <Box sx={{ p: 2, width: 300, maxHeight: 480, overflow: "auto" }}>
          <FormControlLabel control={<Checkbox checked={filters.unread} onChange={e => setFilters(f => ({ ...f, unread: e.target.checked }))} />} label="Somente não lidas" />
          {[
            ["tags", "Tags", options.tags],
            ["users", t("tickets.search.filterUsers"), options.users],
            ["whatsapps", t("tickets.search.filterConections"), options.whatsapps]
          ].map(([key, label, list]) => (
            <Box key={key} sx={{ mt: 1.5 }}>
              <Typography variant="overline" color="text.secondary">{label}</Typography>
              <Stack direction="row" flexWrap="wrap" gap={0.75}>
                {list.length === 0 && <Typography variant="caption" color="text.secondary">—</Typography>}
                {list.map(item => (
                  <Chip
                    key={item.id}
                    size="small"
                    label={item.name}
                    onClick={() => toggleFilter(key, item.id)}
                    color={filters[key].includes(item.id) ? "primary" : "default"}
                    variant={filters[key].includes(item.id) ? "filled" : "outlined"}
                    sx={key === "tags" && !filters[key].includes(item.id) ? { borderColor: item.color } : undefined}
                  />
                ))}
              </Stack>
            </Box>
          ))}
          <Button sx={{ mt: 2 }} fullWidth onClick={() => setFilters({ tags: [], users: [], whatsapps: [], unread: false })}>Limpar filtros</Button>
        </Box>
      </Popover>

      {newOpen && <NewTicketModal open onClose={() => setNewOpen(false)} />}
      <ConfirmationModal open={closeAllOpen} onClose={setCloseAllOpen} onConfirm={closeAll} title={t("tickets.inbox.closedAllTickets")} confirmLabel={t("tickets.inbox.yes")}>
        {t("ticketsManager.questionCloseTicket")}
      </ConfirmationModal>
    </Box>
  );
};

export default TicketsManager;
