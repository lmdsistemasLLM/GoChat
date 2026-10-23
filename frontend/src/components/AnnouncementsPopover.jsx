import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Box, Chip, IconButton, Popover, Stack, Tooltip, Typography } from "@mui/material";
import Campaign from "@mui/icons-material/CampaignOutlined";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { getSocket } from "../services/socket";

const PRIORITY = { 1: ["high", "error"], 2: ["medium", "warning"], 3: ["low", "default"] };

// Informativos publicados pelo super admin (evento company-announcement)
const AnnouncementsPopover = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [anchor, setAnchor] = useState(null);
  const [items, setItems] = useState([]);
  const [unseen, setUnseen] = useState(0);

  const load = () => api.get("/announcements/for-company").then(({ data }) => setItems(data)).catch(() => undefined);

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!user?.companyId) return undefined;
    const socket = getSocket(user.companyId);
    const fn = () => { load(); setUnseen(n => n + 1); };
    socket.on("company-announcement", fn);
    return () => socket.off("company-announcement", fn);
  }, [user?.companyId]);

  return (
    <>
      <Tooltip title={t("announcements.title")}>
        <IconButton onClick={e => { setAnchor(e.currentTarget); setUnseen(0); }} aria-label={t("announcements.title")}>
          <Badge badgeContent={unseen} color="error"><Campaign /></Badge>
        </IconButton>
      </Tooltip>
      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <Box sx={{ width: 360, maxHeight: 460, overflow: "auto", p: 1.5 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>{t("announcements.title")}</Typography>
          {items.length === 0 && <Typography variant="body2" color="text.secondary">{t("mainDrawer.appBar.notRegister")}</Typography>}
          <Stack spacing={1}>
            {items.map(a => {
              const [label, color] = PRIORITY[a.priority] ?? PRIORITY[3];
              return (
                <Box key={a.id} sx={{ p: 1.25, border: 1, borderColor: "divider", borderRadius: 1 }}>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
                    <Typography variant="subtitle2" sx={{ flex: 1 }}>{a.title}</Typography>
                    <Chip size="small" color={color} label={t(`announcements.dialog.form.${label}`)} />
                  </Stack>
                  <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{a.text}</Typography>
                </Box>
              );
            })}
          </Stack>
        </Box>
      </Popover>
    </>
  );
};

export default AnnouncementsPopover;
