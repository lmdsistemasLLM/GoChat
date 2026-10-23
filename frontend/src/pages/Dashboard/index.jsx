import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { format, subDays } from "date-fns";
import * as XLSX from "xlsx";
import {
  Avatar, Box, Button, Card, CardContent, Chip, Grid, LinearProgress, Skeleton, Stack, Tab, Table, TableBody, TableCell,
  TableHead, TableRow, Tabs, TextField, Typography, useTheme
} from "@mui/material";
import FileDownload from "@mui/icons-material/FileDownloadOutlined";
import Forum from "@mui/icons-material/ForumOutlined";
import HourglassEmpty from "@mui/icons-material/HourglassEmptyOutlined";
import TaskAlt from "@mui/icons-material/TaskAlt";
import PersonAdd from "@mui/icons-material/PersonAddAlt";
import TrendingUp from "@mui/icons-material/TrendingUp";
import TrendingDown from "@mui/icons-material/TrendingDown";
import Star from "@mui/icons-material/StarRounded";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis
} from "recharts";
import { Page, Section } from "../../components/Page";
import api from "../../services/api";
import toastError from "../../errors/toastError";
import { minutesToText } from "../../utils/format";
import useCompanySocket from "../../hooks/useCompanySocket";

const StatCard = ({ label, value, variation, icon, color }) => {
  const up = (variation ?? 0) >= 0;
  return (
    <Card variant="outlined" sx={{ height: "100%" }}>
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
          <Box>
            <Typography variant="body2" color="text.secondary">{label}</Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5, fontSize: 30 }}>{value ?? <Skeleton width={60} />}</Typography>
          </Box>
          <Avatar variant="rounded" sx={{ bgcolor: `${color}1f`, color, width: 44, height: 44 }}>{icon}</Avatar>
        </Stack>
        {variation !== undefined && (
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 1, color: up ? "success.main" : "error.main" }}>
            {up ? <TrendingUp fontSize="small" /> : <TrendingDown fontSize="small" />}
            <Typography variant="caption" fontWeight={600}>{up ? "+" : ""}{variation}%</Typography>
            <Typography variant="caption" color="text.secondary">vs. semana anterior</Typography>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
};

const MiniStat = ({ label, value }) => (
  <Box sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="h6" sx={{ fontWeight: 700 }}>{value}</Typography>
  </Box>
);

const Dashboard = () => {
  const { t } = useTranslation();
  const theme = useTheme();
  const [tab, setTab] = useState("indicators");
  const [range, setRange] = useState({ date_from: format(subDays(new Date(), 6), "yyyy-MM-dd"), date_to: format(new Date(), "yyyy-MM-dd") });
  const [data, setData] = useState(null);
  const [days, setDays] = useState([]);
  const [queues, setQueues] = useState([]);
  const [users, setUsers] = useState([]);
  const reloadTimer = useRef(null);

  const load = () => {
    Promise.all([
      api.get("/dashboard", { params: range }),
      api.get("/dashboard/ticketsDay", { params: range }),
      api.get("/dashboard/ticketsQueues", { params: range }),
      api.get("/dashboard/ticketsUsers", { params: range })
    ]).then(([d, day, q, u]) => {
      setData(d.data.counters);
      setDays(day.data.data);
      setQueues(q.data);
      setUsers(u.data);
    }).catch(toastError);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [range.date_from, range.date_to]);
  useCompanySocket("ticket", () => {
    clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(load, 1500);
  });

  const exportReport = () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([{
      [t("pages.dashboard.activeTickets")]: data?.inAttendance,
      [t("pages.dashboard.waiting")]: data?.waiting,
      [t("pages.dashboard.finalized")]: data?.finalized,
      [t("pages.dashboard.newContacts")]: data?.newContacts,
      [t("dashboard.cards.averageServiceTime")]: minutesToText(data?.averageServiceTime),
      [t("dashboard.cards.averageWaitingTime")]: minutesToText(data?.averageWaitingTime)
    }]), "Indicadores");
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(days.map(d => ({ Data: d.label, Atendimentos: d.total }))), "Volume");
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(queues.map(q => ({ Fila: q.name, Tickets: q.total }))), "Filas");
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(users.map(u => ({ Atendente: u.name, Atendimentos: u.totalAttendances, Abertos: u.openNow, Finalizados: u.closed, Nota: u.rating?.toFixed(1) ?? "" }))), "Atendentes");
    XLSX.writeFile(book, `dashboard_${range.date_from}_${range.date_to}.xlsx`);
  };

  const nps = data?.nps;

  return (
    <Page
      title={t("mainDrawer.listItems.dashboard")}
      subtitle={t("pages.dashboard.subtitle")}
      actions={
        <>
          <TextField type="date" size="small" label={t("dashboard.date.initialDate")} value={range.date_from} onChange={e => setRange(r => ({ ...r, date_from: e.target.value }))} InputLabelProps={{ shrink: true }} />
          <TextField type="date" size="small" label={t("dashboard.date.finalDate")} value={range.date_to} onChange={e => setRange(r => ({ ...r, date_to: e.target.value }))} InputLabelProps={{ shrink: true }} />
          <Button variant="contained" startIcon={<FileDownload />} onClick={exportReport} disabled={!data}>{t("pages.dashboard.exportReport")}</Button>
        </>
      }
    >
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6} lg={3}><StatCard label={t("pages.dashboard.activeTickets")} value={data?.inAttendance} variation={data?.variation.inAttendance} icon={<Forum />} color={theme.palette.primary.main} /></Grid>
        <Grid item xs={12} sm={6} lg={3}><StatCard label={t("pages.dashboard.waiting")} value={data?.waiting} variation={data?.variation.waiting} icon={<HourglassEmpty />} color="#ed6c02" /></Grid>
        <Grid item xs={12} sm={6} lg={3}><StatCard label={t("pages.dashboard.finalized")} value={data?.finalized} variation={data?.variation.finalized} icon={<TaskAlt />} color="#2e7d32" /></Grid>
        <Grid item xs={12} sm={6} lg={3}><StatCard label={t("pages.dashboard.newContacts")} value={data?.newContacts} variation={data?.variation.newContacts} icon={<PersonAdd />} color="#7b1fa2" /></Grid>
      </Grid>

      <Section>
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: "divider" }}>
          <Tab value="indicators" label={t("dashboard.tabs.indicators")} />
          <Tab value="nps" label={t("dashboard.tabs.assessments")} />
          <Tab value="attendants" label={t("dashboard.tabs.attendants")} />
        </Tabs>
        <Box sx={{ p: 2 }}>
          {tab === "indicators" && (
            <Grid container spacing={2}>
              <Grid item xs={12} lg={8}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>{t("pages.dashboard.volumeTitle")}</Typography>
                <Box sx={{ height: 280 }}>
                  <ResponsiveContainer>
                    <AreaChart data={days} margin={{ left: -20, right: 8, top: 8 }}>
                      <defs>
                        <linearGradient id="vol" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={theme.palette.primary.main} stopOpacity={0.3} />
                          <stop offset="100%" stopColor={theme.palette.primary.main} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: theme.palette.text.secondary }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: theme.palette.text.secondary }} axisLine={false} tickLine={false} />
                      <ChartTooltip contentStyle={{ background: theme.palette.background.paper, border: `1px solid ${theme.palette.divider}`, borderRadius: 8 }} />
                      <Area type="monotone" dataKey="total" name="Atendimentos" stroke={theme.palette.primary.main} strokeWidth={2} fill="url(#vol)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </Box>
              </Grid>
              <Grid item xs={12} lg={4}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>{t("pages.dashboard.queueTitle")}</Typography>
                <Box sx={{ height: 280 }}>
                  {queues.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" sx={{ pt: 4, textAlign: "center" }}>{t("mainDrawer.appBar.notRegister")}</Typography>
                  ) : (
                    <ResponsiveContainer>
                      <BarChart data={queues} layout="vertical" margin={{ left: 8, right: 16 }}>
                        <XAxis type="number" allowDecimals={false} hide />
                        <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 12, fill: theme.palette.text.secondary }} axisLine={false} tickLine={false} />
                        <ChartTooltip cursor={{ fill: theme.palette.action.hover }} contentStyle={{ background: theme.palette.background.paper, border: `1px solid ${theme.palette.divider}`, borderRadius: 8 }} />
                        <Bar dataKey="total" name="Tickets" radius={[0, 4, 4, 0]} barSize={18}>
                          {queues.map(q => <Cell key={q.name} fill={q.color} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </Box>
              </Grid>
              <Grid item xs={12}>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(6, 1fr)" }, gap: 1.5 }}>
                  <MiniStat label={t("dashboard.cards.averageServiceTime")} value={minutesToText(data?.averageServiceTime)} />
                  <MiniStat label={t("dashboard.cards.averageWaitingTime")} value={minutesToText(data?.averageWaitingTime)} />
                  <MiniStat label={t("dashboard.cards.totalReceivedMessages")} value={data?.totalReceivedMessages ?? "-"} />
                  <MiniStat label={t("dashboard.cards.totalSentMessages")} value={data?.totalSentMessages ?? "-"} />
                  <MiniStat label={t("dashboard.cards.activeAttendants")} value={data?.activeAttendants ?? "-"} />
                  <MiniStat label={t("dashboard.cards.groups")} value={data?.groups ?? "-"} />
                </Box>
              </Grid>
            </Grid>
          )}

          {tab === "nps" && nps && (
            <Grid container spacing={2}>
              <Grid item xs={12} md={4}>
                <Card variant="outlined" sx={{ textAlign: "center", p: 3 }}>
                  <Typography variant="body2" color="text.secondary">{t("dashboard.assessments.score")} NPS</Typography>
                  <Typography variant="h2" sx={{ fontWeight: 700, color: nps.score >= 50 ? "success.main" : nps.score >= 0 ? "warning.main" : "error.main" }}>{nps.score}</Typography>
                  <Stack direction="row" justifyContent="center" alignItems="center" spacing={0.5}>
                    <Star sx={{ color: "#f5b301" }} />
                    <Typography>{nps.average.toFixed(1)} / 10</Typography>
                  </Stack>
                </Card>
              </Grid>
              <Grid item xs={12} md={8}>
                <Stack spacing={2}>
                  {[["prosecutors", nps.promoters, "success"], ["neutral", nps.neutral, "warning"], ["detractors", nps.detractors, "error"]].map(([key, value, color]) => (
                    <Box key={key}>
                      <Stack direction="row" justifyContent="space-between"><Typography variant="body2">{t(`dashboard.assessments.${key}`)}</Typography><Typography variant="body2" fontWeight={600}>{value}</Typography></Stack>
                      <LinearProgress variant="determinate" color={color} value={nps.ratedCalls ? (value / nps.ratedCalls) * 100 : 0} sx={{ height: 8, borderRadius: 4 }} />
                    </Box>
                  ))}
                  <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" }, gap: 1.5 }}>
                    <MiniStat label={t("dashboard.assessments.totalCalls")} value={nps.totalCalls} />
                    <MiniStat label={t("dashboard.assessments.ratedCalls")} value={nps.ratedCalls} />
                    <MiniStat label={t("dashboard.assessments.callsWaitRating")} value={nps.callsWaitRating} />
                    <MiniStat label={t("dashboard.assessments.evaluationIndex")} value={`${nps.evaluationIndex}%`} />
                  </Box>
                </Stack>
              </Grid>
            </Grid>
          )}

          {tab === "attendants" && (
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{t("dashboard.users.name")}</TableCell>
                    <TableCell align="center">{t("dashboard.users.statusNow")}</TableCell>
                    <TableCell align="center">{t("dashboard.users.totalAttendances")}</TableCell>
                    <TableCell align="center">{t("dashboard.cards.inAttendance")}</TableCell>
                    <TableCell align="center">{t("dashboard.cards.finalized")}</TableCell>
                    <TableCell align="center">{t("dashboard.cards.averageServiceTime")}</TableCell>
                    <TableCell align="center">NPS</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {users.map(u => (
                    <TableRow key={u.id} hover>
                      <TableCell>{u.name}</TableCell>
                      <TableCell align="center"><Chip size="small" color={u.online ? "success" : "default"} label={u.online ? "Online" : "Offline"} /></TableCell>
                      <TableCell align="center">{u.totalAttendances}</TableCell>
                      <TableCell align="center">{u.openNow}</TableCell>
                      <TableCell align="center">{u.closed}</TableCell>
                      <TableCell align="center">{u.avgServiceTime ? minutesToText(u.avgServiceTime) : "-"}</TableCell>
                      <TableCell align="center">{u.rating ? u.rating.toFixed(1) : "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </Box>
      </Section>
    </Page>
  );
};

export default Dashboard;
