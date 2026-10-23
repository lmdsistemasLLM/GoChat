import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfDay, startOfMonth, startOfWeek
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Box, Button, ButtonGroup, Chip, IconButton, List, ListItemButton, ListItemText, Stack, Tooltip, Typography
} from "@mui/material";
import Add from "@mui/icons-material/Add";
import ChevronLeft from "@mui/icons-material/ChevronLeft";
import ChevronRight from "@mui/icons-material/ChevronRight";
import Delete from "@mui/icons-material/DeleteOutline";
import { Page, Section, SearchField, EmptyState } from "../../components/Page";
import ScheduleModal from "../../components/ScheduleModal";
import ConfirmationModal from "../../components/ConfirmationModal";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import useDebounce from "../../hooks/useDebounce";
import useCompanySocket from "../../hooks/useCompanySocket";

const STATUS_COLOR = { PENDENTE: "warning", AGENDADA: "info", ENVIADA: "success", ERRO: "error" };

const Schedules = () => {
  const { t } = useTranslation();
  const [view, setView] = useState("month");
  const [cursor, setCursor] = useState(new Date());
  const [schedules, setSchedules] = useState([]);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const debounced = useDebounce(search);

  const range = useMemo(() => {
    if (view === "month") return [startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 }), endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 })];
    if (view === "week") return [startOfWeek(cursor), endOfWeek(cursor)];
    if (view === "day") return [startOfDay(cursor), addDays(startOfDay(cursor), 1)];
    return [startOfDay(cursor), addMonths(cursor, 3)];
  }, [view, cursor]);

  const load = useCallback(() => {
    api.get("/schedules", { params: { start: range[0].toISOString(), end: range[1].toISOString(), searchParam: debounced } })
      .then(({ data }) => setSchedules(data.schedules))
      .catch(toastError);
  }, [range, debounced]);
  useEffect(load, [load]);
  useCompanySocket(id => `company${id}-schedule`, load);

  const move = dir => {
    const fn = view === "month" ? addMonths : view === "week" ? addWeeks : addDays;
    setCursor(c => fn(c, dir * (view === "agenda" ? 30 : 1)));
  };

  const remove = async id => {
    try {
      await api.delete(`/schedules/${id}`);
      toast.success(t("schedules.toasts.deleted"));
    } catch (err) {
      toastError(err);
    }
  };

  const eventChip = s => (
    <Tooltip key={s.id} title={`${format(new Date(s.sendAt), "HH:mm")} · ${s.contact?.name ?? ""} — ${s.body}`}>
      <Chip
        size="small"
        color={STATUS_COLOR[s.status] ?? "default"}
        label={`${format(new Date(s.sendAt), "HH:mm")} ${s.contact?.name ?? ""}`}
        onClick={e => { e.stopPropagation(); setModal({ type: "edit", id: s.id }); }}
        onDelete={e => { e.stopPropagation(); setModal({ type: "delete", id: s.id }); }}
        deleteIcon={<Delete />}
        sx={{ width: "100%", justifyContent: "space-between", height: 22, fontSize: 11 }}
      />
    </Tooltip>
  );

  const days = [];
  for (let d = range[0]; d <= range[1] && days.length < 42; d = addDays(d, 1)) days.push(d);
  const title = view === "day" ? format(cursor, "EEEE, dd 'de' MMMM yyyy", { locale: ptBR }) : format(cursor, "MMMM yyyy", { locale: ptBR });

  return (
    <Page
      title={t("schedules.title")}
      count={schedules.length}
      actions={
        <>
          <SearchField value={search} onChange={setSearch} placeholder={t("pages.common.search")} />
          <Button variant="contained" startIcon={<Add />} onClick={() => setModal({ type: "edit" })}>{t("schedules.buttons.add")}</Button>
        </>
      }
    >
      <Section>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} justifyContent="space-between" sx={{ p: 1.5, borderBottom: 1, borderColor: "divider" }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Button size="small" variant="outlined" onClick={() => setCursor(new Date())}>{t("schedules.today")}</Button>
            <Tooltip title={t("schedules.previous")}><IconButton size="small" onClick={() => move(-1)} aria-label={t("schedules.previous")}><ChevronLeft /></IconButton></Tooltip>
            <Tooltip title={t("schedules.next")}><IconButton size="small" onClick={() => move(1)} aria-label={t("schedules.next")}><ChevronRight /></IconButton></Tooltip>
            <Typography variant="subtitle1" sx={{ textTransform: "capitalize", fontWeight: 600 }}>{title}</Typography>
          </Stack>
          <ButtonGroup size="small">
            {["month", "week", "day", "agenda"].map(v => (
              <Button key={v} variant={view === v ? "contained" : "outlined"} onClick={() => setView(v)}>{t(`schedules.${v}`)}</Button>
            ))}
          </ButtonGroup>
        </Stack>

        {view === "agenda" || view === "day" ? (
          schedules.length === 0 ? <EmptyState message={t("schedules.noEventsInRange")} /> : (
            <List dense>
              {schedules.map(s => (
                <ListItemButton key={s.id} onClick={() => setModal({ type: "edit", id: s.id })} divider>
                  <ListItemText
                    primary={`${format(new Date(s.sendAt), "dd/MM/yyyy HH:mm")} — ${s.contact?.name ?? ""}`}
                    secondary={s.body}
                    secondaryTypographyProps={{ noWrap: true }}
                  />
                  <Chip size="small" color={STATUS_COLOR[s.status] ?? "default"} label={s.status} sx={{ ml: 1 }} />
                </ListItemButton>
              ))}
            </List>
          )
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(110px, 1fr))", minWidth: 770 }}>
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map(d => (
                <Typography key={d} variant="caption" sx={{ p: 1, fontWeight: 600, textAlign: "center", borderBottom: 1, borderColor: "divider" }}>{d}</Typography>
              ))}
              {days.map(day => {
                const items = schedules.filter(s => isSameDay(new Date(s.sendAt), day));
                const muted = view === "month" && !isSameMonth(day, cursor);
                return (
                  <Box
                    key={day.toISOString()}
                    role="button"
                    tabIndex={0}
                    onClick={() => setModal({ type: "edit", date: format(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9), "yyyy-MM-dd'T'HH:mm") })}
                    onKeyDown={e => e.key === "Enter" && setModal({ type: "edit" })}
                    sx={{
                      minHeight: view === "week" ? 320 : 104, p: 0.75, borderRight: 1, borderBottom: 1, borderColor: "divider", cursor: "pointer",
                      bgcolor: isSameDay(day, new Date()) ? "action.selected" : "transparent", opacity: muted ? 0.45 : 1,
                      "&:hover": { bgcolor: "action.hover" }
                    }}
                  >
                    <Typography variant="caption" fontWeight={isSameDay(day, new Date()) ? 700 : 400}>{format(day, "d")}</Typography>
                    <Stack spacing={0.5} sx={{ mt: 0.5 }}>{items.slice(0, view === "week" ? 12 : 3).map(eventChip)}</Stack>
                    {items.length > 3 && view === "month" && <Typography variant="caption" color="text.secondary">+{items.length - 3}</Typography>}
                  </Box>
                );
              })}
            </Box>
          </Box>
        )}
      </Section>

      {modal?.type === "edit" && <ScheduleModal open scheduleId={modal.id} defaultDate={modal.date} onClose={() => setModal(null)} onSaved={load} />}
      <ConfirmationModal open={modal?.type === "delete"} onClose={() => setModal(null)} color="error" title={t("schedules.confirmationModal.deleteTitle")} onConfirm={() => remove(modal.id)}>
        {t("schedules.confirmationModal.deleteMessage")}
      </ConfirmationModal>
    </Page>
  );
};

export default Schedules;
