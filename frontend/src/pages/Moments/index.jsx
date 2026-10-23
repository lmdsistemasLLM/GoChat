import React, { useCallback, useEffect, useState } from "react";
import { useHistory } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Avatar, Badge, Box, Button, Card, CardContent, CardHeader, Chip, Grid, List, ListItemButton, ListItemAvatar, ListItemText, Typography } from "@mui/material";
import Refresh from "@mui/icons-material/Refresh";
import { Page } from "../../components/Page";
import api, { BACKEND_URL } from "../../services/api";
import toastError from "../../errors/toastError";
import useCompanySocket from "../../hooks/useCompanySocket";
import { shortDate } from "../../utils/format";

// Painel em tempo real (/moments): atendimentos por atendente + pendentes + sem fila
const Moments = () => {
  const { t } = useTranslation();
  const history = useHistory();
  const [tickets, setTickets] = useState([]);
  const [users, setUsers] = useState([]);

  const load = useCallback(() => {
    Promise.all([api.get("/dashboard/moments"), api.get("/usersMoments")])
      .then(([tk, us]) => { setTickets(tk.data); setUsers(us.data); })
      .catch(toastError);
  }, []);
  useEffect(load, [load]);
  useCompanySocket("ticket", load);
  useCompanySocket("user", load);

  const column = (key, title, items, avatar, online) => (
    <Grid item xs={12} sm={6} lg={4} xl={3} key={key}>
      <Card variant="outlined" sx={{ height: "100%" }}>
        <CardHeader
          avatar={
            <Badge color="success" variant="dot" invisible={!online} overlap="circular" anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
              <Avatar src={avatar}>{title.charAt(0)}</Avatar>
            </Badge>
          }
          title={<Typography fontWeight={600}>{title}</Typography>}
          subheader={`${t("momentsUser.services")} ${items.length}`}
          sx={{ borderBottom: 1, borderColor: "divider" }}
        />
        <CardContent sx={{ p: 0, "&:last-child": { pb: 0 }, maxHeight: 360, overflowY: "auto" }}>
          <List dense disablePadding>
            {items.map(tk => (
              <ListItemButton key={tk.id} onClick={() => history.push(`/tickets/${tk.uuid}`)} divider>
                <ListItemAvatar><Avatar src={tk.contact?.profilePicUrl} sx={{ width: 32, height: 32 }} /></ListItemAvatar>
                <ListItemText primary={tk.contact?.name} secondary={tk.lastMessage} secondaryTypographyProps={{ noWrap: true }} />
                <Box sx={{ textAlign: "right", ml: 1 }}>
                  <Typography variant="caption" color="text.secondary" component="div">{shortDate(tk.updatedAt)}</Typography>
                  {tk.queue && <Chip size="small" label={tk.queue.name} sx={{ height: 18, fontSize: 10, bgcolor: tk.queue.color, color: "#fff" }} />}
                </Box>
              </ListItemButton>
            ))}
            {items.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>{t("mainDrawer.appBar.notRegister")}</Typography>}
          </List>
        </CardContent>
      </Card>
    </Grid>
  );

  const pending = tickets.filter(tk => tk.status === "pending");
  return (
    <Page title={t("servicePanel.allowRealTime")} actions={<Button variant="outlined" startIcon={<Refresh />} onClick={load}>{t("mainDrawer.appBar.refresh")}</Button>}>
      <Grid container spacing={2}>
        {column("pending", t("momentsUser.pending"), pending, undefined, false)}
        {column("noqueue", t("momentsUser.noqueue"), tickets.filter(tk => tk.status === "open" && !tk.queueId), undefined, false)}
        {users.map(u => column(u.id, u.name, tickets.filter(tk => tk.status === "open" && tk.userId === u.id), u.profileImage ? `${BACKEND_URL}/public/${u.profileImage}` : undefined, u.online))}
      </Grid>
    </Page>
  );
};

export default Moments;
