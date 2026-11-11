import React, { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Badge, Collapse, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Tooltip
} from "@mui/material";
import DashboardOutlined from "@mui/icons-material/DashboardOutlined";
import WhatsApp from "@mui/icons-material/WhatsApp";
import SyncAlt from "@mui/icons-material/SyncAlt";
import FlashOn from "@mui/icons-material/FlashOn";
import ContactPhoneOutlined from "@mui/icons-material/ContactPhoneOutlined";
import AccountBalanceWalletOutlined from "@mui/icons-material/AccountBalanceWalletOutlined";
import AccountTreeOutlined from "@mui/icons-material/AccountTreeOutlined";
import LocalOffer from "@mui/icons-material/LocalOffer";
import PeopleAltOutlined from "@mui/icons-material/PeopleAltOutlined";
import SettingsOutlined from "@mui/icons-material/SettingsOutlined";
import HelpOutline from "@mui/icons-material/HelpOutline";
import CodeRounded from "@mui/icons-material/CodeRounded";
import EventAvailable from "@mui/icons-material/EventAvailable";
import Forum from "@mui/icons-material/Forum";
import AttachMoney from "@mui/icons-material/AttachMoney";
import ViewKanban from "@mui/icons-material/ViewKanban";
import Business from "@mui/icons-material/Business";
import Announcement from "@mui/icons-material/Announcement";
import Assessment from "@mui/icons-material/Assessment";
import Speed from "@mui/icons-material/Speed";
import ExpandLess from "@mui/icons-material/ExpandLess";
import ExpandMore from "@mui/icons-material/ExpandMore";
import DevicesOther from "@mui/icons-material/DevicesOther";
import CampaignIcon from "@mui/icons-material/Campaign";
import { useAuth } from "../context/AuthContext";
import { SHOW_API_MENU, SHOW_BILLING } from "../config/features";
import { getSocket } from "../services/socket";
import api from "../services/api";

const Item = ({ to, icon, label, collapsed, badge }) => {
  const location = useLocation();
  const active = to === "/" ? location.pathname === "/" : location.pathname.toLowerCase().startsWith(to.toLowerCase());
  const button = (
    <ListItemButton
      component={NavLink}
      to={to}
      data-tour={to}
      selected={active}
      sx={{ borderRadius: 1.5, mx: 1, mb: 0.25, minHeight: 40, "&.Mui-selected": { bgcolor: "action.selected" } }}
    >
      <ListItemIcon sx={{ minWidth: 36, color: active ? "primary.main" : "text.secondary" }}>
        {badge ? <Badge badgeContent={badge} color="error" max={99}>{icon}</Badge> : icon}
      </ListItemIcon>
      {!collapsed && <ListItemText primary={label} primaryTypographyProps={{ fontSize: 13.5, fontWeight: active ? 600 : 500 }} />}
    </ListItemButton>
  );
  return collapsed ? <Tooltip title={label} placement="right">{button}</Tooltip> : button;
};

const Group = ({ label, icon, collapsed, children, defaultOpen = false, badge }) => {
  const [open, setOpen] = useState(defaultOpen);
  if (collapsed) return <>{children}</>;
  return (
    <>
      <ListItemButton onClick={() => setOpen(o => !o)} sx={{ borderRadius: 1.5, mx: 1, minHeight: 40 }}>
        <ListItemIcon sx={{ minWidth: 36, color: "text.secondary" }}>{badge ? <Badge badgeContent={badge} color="warning" max={99}>{icon}</Badge> : icon}</ListItemIcon>
        <ListItemText primary={label} primaryTypographyProps={{ fontSize: 13.5, fontWeight: 500 }} />
        {open ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
      </ListItemButton>
      <Collapse in={open} timeout="auto" unmountOnExit>
        <List disablePadding sx={{ pl: 1 }}>{children}</List>
      </Collapse>
    </>
  );
};

const MainListItems = ({ collapsed }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [chatUnread, setChatUnread] = useState(0);
  const [pendingCompanies, setPendingCompanies] = useState(0);

  // Super admin: contador de novos cadastros aguardando aprovação
  useEffect(() => {
    if (!user?.super || !user?.companyId) return undefined;
    const load = () => api.get("/companies/pending-count").then(({ data }) => setPendingCompanies(data.count)).catch(() => undefined);
    load();
    const socket = getSocket(user.companyId);
    socket.on("super-companyApproval", load);
    return () => socket.off("super-companyApproval", load);
  }, [user?.super, user?.companyId]);
  const isAdmin = user?.profile === "admin" || user?.super;
  const plan = user?.company?.plan ?? {};
  const has = flag => user?.super || plan[flag] !== false;
  const l = key => t(`mainDrawer.listItems.${key}`);

  // Contador de mensagens não lidas do chat interno
  useEffect(() => {
    if (!user?.companyId) return undefined;
    const socket = getSocket(user.companyId);
    const event = `company-${user.companyId}-chat-user-${user.id}`;
    const handler = data => {
      if (data.action === "new-message" && data.newMessage?.senderId !== user.id) setChatUnread(n => n + 1);
      if (data.action === "update") setChatUnread(0);
    };
    socket.on(event, handler);
    return () => socket.off(event, handler);
  }, [user?.companyId, user?.id]);

  return (
    <List component="nav" dense sx={{ py: 1 }}>
      {(isAdmin || user?.showDashboard === "enabled") && (
        <Item to="/" icon={<DashboardOutlined />} label={l("dashboard")} collapsed={collapsed} />
      )}
      <Item to="/tickets" icon={<WhatsApp />} label={l("tickets")} collapsed={collapsed} />
      <Item to="/quick-messages" icon={<FlashOn />} label={l("quickMessages")} collapsed={collapsed} />
      {has("useKanban") && <Item to="/Kanban" icon={<ViewKanban />} label={l("kanban")} collapsed={collapsed} />}
      {(isAdmin || user?.showContacts === "enabled") && (
        <Item to="/contacts" icon={<ContactPhoneOutlined />} label={l("contacts")} collapsed={collapsed} />
      )}
      {has("useSchedules") && <Item to="/schedules" icon={<EventAvailable />} label={l("schedules")} collapsed={collapsed} />}
      {has("useCampaigns") && (isAdmin || user?.showCampaign === "enabled") && (
        <Item to="/campaigns" icon={<CampaignIcon />} label={l("campaigns")} collapsed={collapsed} />
      )}
      <Item to="/tags" icon={<LocalOffer />} label={l("tags")} collapsed={collapsed} />
      {has("useInternalChat") && <Item to="/chats" icon={<Forum />} label={l("chats")} collapsed={collapsed} badge={chatUnread} />}
      <Item to="/helps" icon={<HelpOutline />} label={l("helps")} collapsed={collapsed} />

      {(isAdmin || user?.allowRealTime === "enabled") && (
        <>
          {!collapsed && <ListSubheader sx={{ bgcolor: "transparent", lineHeight: "32px", mt: 1 }}>{l("management")}</ListSubheader>}
          <Item to="/moments" icon={<Speed />} label={l("chatsTempoReal")} collapsed={collapsed} />
          {isAdmin && <Item to="/reports" icon={<Assessment />} label={l("reports")} collapsed={collapsed} />}
        </>
      )}

      {(isAdmin || user?.allowConnections === "enabled") && (
        <>
          {!collapsed && <ListSubheader sx={{ bgcolor: "transparent", lineHeight: "32px", mt: 1 }}>{l("administration")}</ListSubheader>}
          <Item to="/connections" icon={<SyncAlt />} label={l("connections")} collapsed={collapsed} />
        </>
      )}
      {isAdmin && (
        <>
          <Item to="/queues" icon={<AccountTreeOutlined />} label={l("queues")} collapsed={collapsed} />
          <Item to="/users" icon={<PeopleAltOutlined />} label={l("users")} collapsed={collapsed} />
          {!user?.super && <Item to="/announcements" icon={<Announcement />} label={l("annoucements")} collapsed={collapsed} />}
          <Item to="/wallets" icon={<AccountBalanceWalletOutlined />} label={l("wallets")} collapsed={collapsed} />
          {SHOW_API_MENU && has("useExternalApi") && <Item to="/messages-api" icon={<CodeRounded />} label={l("messagesAPI")} collapsed={collapsed} />}
          {SHOW_BILLING && <Item to="/financeiro" icon={<AttachMoney />} label={l("financeiro")} collapsed={collapsed} />}
          <Item to="/settings" icon={<SettingsOutlined />} label={l("settings")} collapsed={collapsed} />
        </>
      )}
      {user?.super && (
        <Group label="Super Admin" icon={<Business />} collapsed={collapsed} badge={pendingCompanies} defaultOpen={pendingCompanies > 0}>
          <Item to="/companies" icon={<Business />} label={l("companies")} collapsed={collapsed} badge={pendingCompanies} />
          <Item to="/allConnections" icon={<DevicesOther />} label={l("allConnections")} collapsed={collapsed} />
          <Item to="/announcements" icon={<Announcement />} label={l("annoucements")} collapsed={collapsed} />
        </Group>
      )}
    </List>
  );
};

export default MainListItems;
