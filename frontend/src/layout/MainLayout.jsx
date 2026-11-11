import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AppBar, Avatar, Box, Divider, Drawer, IconButton, Menu, MenuItem, Toolbar, Tooltip, Typography,
  useMediaQuery, useTheme, ListItemIcon
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import ChevronLeft from "@mui/icons-material/ChevronLeft";
import DarkMode from "@mui/icons-material/DarkModeOutlined";
import LightMode from "@mui/icons-material/LightModeOutlined";
import Logout from "@mui/icons-material/Logout";
import PersonOutline from "@mui/icons-material/PersonOutline";
import Translate from "@mui/icons-material/Translate";
import MainListItems from "./MainListItems";
import NotificationsPopover from "../components/NotificationsPopover";
import AnnouncementsPopover from "../components/AnnouncementsPopover";
import UserModal from "../components/UserModal";
import { useAuth } from "../context/AuthContext";
import { useColorMode } from "../context/ColorModeContext";
import { BACKEND_URL } from "../services/api";
import api from "../services/api";
import { i18n } from "../translate/i18n";
import { SHOW_BILLING, SHOW_LANGUAGE } from "../config/features";
import HelpButton from "../help/HelpButton";
import OnboardingTour from "../help/OnboardingTour";

const DRAWER = 248;
const DRAWER_COLLAPSED = 68;
const APP_NAME = import.meta.env.REACT_APP_NAME_SYSTEM || "ConnexaChat";

const MainLayout = ({ children }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("md"));
  const { user, handleLogout } = useAuth();
  const { mode, toggle, setMode } = useColorMode();
  const [open, setOpen] = useState(user?.defaultMenu !== "closed");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const [langAnchor, setLangAnchor] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    if (user?.defaultTheme) setMode(user.defaultTheme === "dark" ? "dark" : "light");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.defaultTheme]);

  const collapsed = !mobile && !open;
  const width = mobile ? DRAWER : open ? DRAWER : DRAWER_COLLAPSED;

  const toggleMenu = () => {
    if (mobile) {
      setMobileOpen(o => !o);
      return;
    }
    const next = !open;
    setOpen(next);
    api.put(`/users/toggleChangeWidht/${user.id}`, { defaultMenu: next ? "open" : "closed" }).catch(() => undefined);
  };

  const changeLanguage = lng => {
    i18n.changeLanguage(lng);
    try { localStorage.setItem("language", lng); } catch { /* ignora */ }
    setLangAnchor(null);
  };

  const drawerContent = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Toolbar sx={{ px: collapsed ? 1 : 2, justifyContent: collapsed ? "center" : "space-between", minHeight: 64 }}>
        {!collapsed && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <img src="/favicon.svg" alt="" width={30} height={30} />
            <Typography variant="h6" sx={{ fontWeight: 700, color: "primary.main", fontSize: 18 }}>{APP_NAME}</Typography>
          </Box>
        )}
        {!mobile && (
          <IconButton size="small" onClick={toggleMenu} aria-label={open ? "Recolher menu" : "Expandir menu"}>
            {open ? <ChevronLeft /> : <MenuIcon />}
          </IconButton>
        )}
      </Toolbar>
      <Divider />
      <Box sx={{ flex: 1, overflowY: "auto", overflowX: "hidden" }}>
        <MainListItems collapsed={collapsed} />
      </Box>
      {!collapsed && (
        <Typography variant="caption" color="text.secondary" sx={{ p: 2, textAlign: "center" }}>
          {t("mainDrawer.listItems.version")} 5.1
        </Typography>
      )}
    </Box>
  );

  const firstName = user?.name?.split(" ")[0] ?? "";

  return (
    <Box sx={{ display: "flex", height: "100vh", bgcolor: "background.default" }}>
      {mobile ? (
        <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} PaperProps={{ sx: { width: DRAWER } }} onClick={() => setMobileOpen(false)}>
          {drawerContent}
        </Drawer>
      ) : (
        <Drawer
          variant="permanent"
          PaperProps={{ sx: { width, transition: "width .2s", overflowX: "hidden", borderRight: 1, borderColor: "divider" } }}
          sx={{ width, flexShrink: 0, transition: "width .2s" }}
        >
          {drawerContent}
        </Drawer>
      )}

      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <AppBar position="static" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: "divider" }}>
          <Toolbar sx={{ gap: 1, minHeight: 64 }}>
            {mobile && (
              <IconButton edge="start" onClick={toggleMenu} aria-label="Abrir menu"><MenuIcon /></IconButton>
            )}
            <Typography sx={{ flex: 1, fontSize: 14 }} noWrap>
              {t("mainDrawer.appBar.user.message")} <b>{firstName}</b>, {t("mainDrawer.appBar.user.messageEnd")} <b>{user?.company?.name ?? APP_NAME}</b>
              {SHOW_BILLING && user?.company?.dueDate && !user?.super && (
                <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1, display: { xs: "none", lg: "inline" } }}>
                  ({t("mainDrawer.appBar.user.active")} {new Date(`${user.company.dueDate}T12:00:00`).toLocaleDateString("pt-BR")})
                </Typography>
              )}
            </Typography>

            {SHOW_LANGUAGE && (
              <Tooltip title={t("languages.undefined")}>
                <IconButton onClick={e => setLangAnchor(e.currentTarget)} aria-label={t("languages.undefined")}><Translate /></IconButton>
              </Tooltip>
            )}
            <Menu anchorEl={langAnchor} open={Boolean(langAnchor)} onClose={() => setLangAnchor(null)}>
              {["pt-BR", "en", "es"].map(lng => (
                <MenuItem key={lng} selected={i18n.language === lng} onClick={() => changeLanguage(lng)}>{t(`languages.${lng}`)}</MenuItem>
              ))}
            </Menu>

            <HelpButton />
            <Tooltip title={mode === "light" ? "Tema escuro" : "Tema claro"}>
              <IconButton onClick={toggle} aria-label="Alternar tema">{mode === "light" ? <DarkMode /> : <LightMode />}</IconButton>
            </Tooltip>
            <AnnouncementsPopover />
            <NotificationsPopover />

            <IconButton onClick={e => setAnchor(e.currentTarget)} aria-label={t("mainDrawer.appBar.user.profile")}>
              <Avatar src={user?.profileImage ? `${BACKEND_URL}/public/${user.profileImage}` : undefined} sx={{ width: 32, height: 32, bgcolor: "primary.main", fontSize: 14 }}>
                {firstName.charAt(0)}
              </Avatar>
            </IconButton>
            <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
              <MenuItem onClick={() => { setAnchor(null); setProfileOpen(true); }}>
                <ListItemIcon><PersonOutline fontSize="small" /></ListItemIcon>{t("mainDrawer.appBar.user.profile")}
              </MenuItem>
              <MenuItem onClick={() => { setAnchor(null); handleLogout(); }}>
                <ListItemIcon><Logout fontSize="small" /></ListItemIcon>{t("mainDrawer.appBar.user.logout")}
              </MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>
        <Box component="main" sx={{ flex: 1, overflow: "auto", minHeight: 0 }}>
          {children}
        </Box>
        <OnboardingTour />
      </Box>
      {profileOpen && <UserModal open userId={user?.id} onClose={() => setProfileOpen(false)} selfEdit />}
    </Box>
  );
};

export default MainLayout;
